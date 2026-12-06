import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual
} from 'node:crypto';
import { readFileSync } from 'node:fs';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

export interface EncryptedPayload {
  cipherText: string;
  iv: string;
  authTag: string;
  keyVersion: number;
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}

export function hashPassword(password: string): string {
  if (password.length < 12) {
    throw new Error('PASSWORD_TOO_SHORT');
  }
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltHex = parts[4];
  const expectedHex = parts[5];
  if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p) || !saltHex || !expectedHex) {
    return false;
  }
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (salt.length < 8 || expected.length < 32) return false;
  const actual = scryptSync(password, salt, expected.length, { N: n, r, p });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function parseEncryptionKey(raw: Buffer | string): Buffer {
  if (Buffer.isBuffer(raw) && raw.length === 32) return raw;
  const text = (Buffer.isBuffer(raw) ? raw.toString('utf8') : raw).trim();
  if (/^[0-9a-f]{64}$/iu.test(text)) {
    return Buffer.from(text, 'hex');
  }
  const b64 = Buffer.from(text, 'base64');
  if (b64.length === 32) return b64;
  throw new Error('INVALID_ENCRYPTION_KEY_LENGTH');
}

export function loadEncryptionKeyFromFile(filePath: string): Buffer {
  if (!filePath) throw new Error('ENCRYPTION_KEY_UNCONFIGURED');
  const raw = readFileSync(filePath);
  return parseEncryptionKey(raw);
}

export function encryptSecret(plaintext: string, key: Buffer, keyVersion = 1): EncryptedPayload {
  if (key.length !== 32) throw new Error('INVALID_ENCRYPTION_KEY_LENGTH');
  if (!plaintext) throw new Error('EMPTY_SECRET');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    cipherText: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    keyVersion
  };
}

export function decryptSecret(
  payload: Pick<EncryptedPayload, 'cipherText' | 'iv' | 'authTag'>,
  key: Buffer
): string {
  if (key.length !== 32) throw new Error('INVALID_ENCRYPTION_KEY_LENGTH');
  const iv = Buffer.from(payload.iv, 'base64');
  const authTag = Buffer.from(payload.authTag, 'base64');
  const data = Buffer.from(payload.cipherText, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export function redactSensitiveText(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/giu, 'Bearer [REDACTED]')
    .replace(/access_token=[^&\s"']+/giu, 'access_token=[REDACTED]')
    .replace(/X-Amz-[A-Za-z0-9-]+=[^&\s"']+/giu, 'X-Amz-[REDACTED]')
    .replace(/bot\d+:[A-Za-z0-9_-]+/giu, 'bot[REDACTED]');
}
