import { GetObjectCommand, PutObjectCommand, S3Client, type S3ClientConfig } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Readable } from 'node:stream';
import { z } from 'zod';

const settingsSchema = z.object({
  accountId: z.string().regex(/^[a-f0-9]{32}$/u),
  bucket: z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/u),
  accessKeyId: z.string().min(1),
  secretAccessKey: z.string().min(1)
}).strict();

interface ImageKey {
  brand: string;
  sha256: string;
}

interface StagedImage extends ImageKey {
  stream: Readable;
  bytes: number;
  contentMd5: string;
}

function keyFor(image: ImageKey): string {
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/u.test(image.brand) || !/^[a-f0-9]{64}$/u.test(image.sha256)) {
    throw new Error('R2_INVALID_OBJECT');
  }
  return `stage/${image.brand}/${image.sha256}/image.jpg`;
}

/** Transport only. The staging worker must reserve quota and persist intent before calling PUT. */
export class R2ImageTransport {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(rawSettings: unknown, requestHandler?: S3ClientConfig['requestHandler']) {
    const settings = settingsSchema.safeParse(rawSettings);
    if (!settings.success) throw new Error('R2_INVALID_SETTINGS');
    const { accountId, bucket, accessKeyId, secretAccessKey } = settings.data;
    this.bucket = bucket;
    this.client = new S3Client({
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      region: 'auto',
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
      maxAttempts: 1,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      ...(requestHandler ? { requestHandler } : {})
    });
  }

  async put(image: StagedImage): Promise<{ state: 'UPLOADED' | 'UNKNOWN' }> {
    const key = keyFor(image);
    if (!Number.isSafeInteger(image.bytes) || image.bytes < 1 || image.bytes > 200_000_000 ||
      !/^[a-zA-Z0-9+/]{22}==$/u.test(image.contentMd5)) {
      throw new Error('R2_INVALID_IMAGE');
    }
    try {
      await this.client.send(new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: image.stream,
        ContentLength: image.bytes,
        ContentType: 'image/jpeg',
        ContentMD5: image.contentMd5,
        Metadata: { sha256: image.sha256 },
        IfNoneMatch: '*',
        StorageClass: 'STANDARD'
      }), { abortSignal: AbortSignal.timeout(60_000) });
      return { state: 'UPLOADED' };
    } catch {
      // A lost response can leave an object behind. The caller must reconcile before retrying.
      return { state: 'UNKNOWN' };
    }
  }

  async signGet(image: ImageKey, expiresIn: number): Promise<string> {
    const key = keyFor(image);
    if (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 14_400) {
      throw new Error('R2_INVALID_TTL');
    }
    try {
      return await getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn });
    } catch {
      throw new Error('R2_SIGN_FAILED');
    }
  }
}
