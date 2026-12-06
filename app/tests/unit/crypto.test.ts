import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  parseEncryptionKey,
  redactSensitiveText,
  verifyPassword
} from '../../src/crypto.js';

test('scrypt password hashing verifies correct passwords and rejects weak or wrong ones', () => {
  assert.throws(() => hashPassword('short'));
  const stored = hashPassword('strong-local-password-2026!');
  assert.ok(stored.startsWith('scrypt$'));
  assert.equal(verifyPassword('strong-local-password-2026!', stored), true);
  assert.equal(verifyPassword('wrong-local-password-2026!', stored), false);
  assert.equal(verifyPassword('strong-local-password-2026!', 'invalid-format'), false);
});

test('AES-256-GCM encrypts, decrypts, and rejects tampered ciphertext or wrong keys', () => {
  const key = randomBytes(32);
  const keyFromHex = parseEncryptionKey(key.toString('hex'));
  const keyFromB64 = parseEncryptionKey(key.toString('base64'));
  assert.deepEqual(keyFromHex, key);
  assert.deepEqual(keyFromB64, key);

  const secret = 'EAAGm0PX4ZCpsBA-synthetic-page-token-12345';
  const encrypted = encryptSecret(secret, key, 2);
  assert.equal(encrypted.keyVersion, 2);
  assert.ok(!encrypted.cipherText.includes(secret));
  assert.equal(decryptSecret(encrypted, key), secret);

  // Wrong key fails authentication
  assert.throws(() => decryptSecret(encrypted, randomBytes(32)));

  // Tampered auth tag fails authentication
  const tamperedTag = Buffer.from(encrypted.authTag, 'base64');
  tamperedTag[0] = (tamperedTag[0]! ^ 0xff);
  assert.throws(() => decryptSecret({ ...encrypted, authTag: tamperedTag.toString('base64') }, key));
});

test('redactSensitiveText masks bearer tokens, query tokens, signed URL params, and Telegram bot tokens', () => {
  const raw = 'Authorization: Bearer secret123 url=https://api.telegram.org/file/bot123456:ABC_def/a.jpg?access_token=tok99&X-Amz-Signature=deadbeef';
  const redacted = redactSensitiveText(raw);
  assert.ok(!redacted.includes('secret123'));
  assert.ok(!redacted.includes('ABC_def'));
  assert.ok(!redacted.includes('tok99'));
  assert.ok(!redacted.includes('deadbeef'));
});
