import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import test from 'node:test';
import { R2ImageTransport } from '../../src/r2.js';

const accountId = 'a'.repeat(32);
const settings = { accountId, bucket: 'test-staging', accessKeyId: 'test', secretAccessKey: 'synthetic-test-secret' };
const bytes = Buffer.from('synthetic-content');
const image = {
  brand: 'test-brand',
  sha256: createHash('sha256').update(bytes).digest('hex'),
  contentMd5: createHash('md5').update(bytes).digest('base64'),
  bytes: bytes.length,
  stream: Readable.from([bytes])
};

test('R2 signing is local and scoped to a staging key with a bounded expiry', async () => {
  let requests = 0;
  const transport = new R2ImageTransport(settings, { handle: async () => {
    requests++;
    throw new Error('unexpected IO');
  } });
  const url = new URL(await transport.signGet(image, 120));
  assert.equal(url.hostname, `${accountId}.r2.cloudflarestorage.com`);
  assert.equal(url.pathname, `/test-staging/stage/test-brand/${image.sha256}/image.jpg`);
  assert.equal(url.searchParams.get('X-Amz-Expires'), '120');
  assert.ok(url.searchParams.has('X-Amz-Signature'));
  await assert.rejects(transport.signGet(image, 14401), { message: 'R2_INVALID_TTL' });
  await assert.rejects(transport.signGet({ ...image, brand: '../test' }, 120), { message: 'R2_INVALID_OBJECT' });
  assert.equal(requests, 0);
});

test('R2 PUT streams the body with a checksum and treats a failed request as unknown without retry', async () => {
  let requests = 0;
  let requestHeaders: Record<string, string> = {};
  let requestBody: unknown;
  const transport = new R2ImageTransport(settings, { handle: async (request: {
    headers: Record<string, string>;
    body?: unknown;
  }) => {
    requests++;
    requestHeaders = request.headers;
    requestBody = request.body;
    return { response: { statusCode: 503, headers: {}, body: Readable.from([]) } };
  } });
  assert.deepEqual(await transport.put(image), { state: 'UNKNOWN' });
  assert.equal(requests, 1);
  assert.equal(requestBody, image.stream);
  assert.equal(requestHeaders['content-md5'], image.contentMd5);
  assert.equal(requestHeaders['content-length'], String(image.bytes));
  assert.equal(requestHeaders['if-none-match'], '*');
  assert.equal(requestHeaders['x-amz-storage-class'], 'STANDARD');
});

test('R2 PUT reports success only after an acknowledged request', async () => {
  const transport = new R2ImageTransport(settings, { handle: async () => ({
    response: { statusCode: 200, headers: { etag: '"synthetic-etag"' }, body: Readable.from([]) }
  }) });
  assert.deepEqual(await transport.put({ ...image, stream: Readable.from([bytes]) }), { state: 'UPLOADED' });
});
