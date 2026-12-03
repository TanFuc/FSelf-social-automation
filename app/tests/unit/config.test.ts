import assert from 'node:assert/strict';
import test from 'node:test';
import { loadConfig, r2Status } from '../../src/config.js';

const base={DATABASE_URL:'postgres://local/test',INTERNAL_API_KEY:'12345678901234567890',BRAND_SLUG:'synthetic'};
test('safe bootstrap flags are enforced',()=>{
  const c=loadConfig(base);
  assert.equal(c.R2_ENABLED,'false');
  assert.equal(c.PUBLISH_MODE,'dry_run');
  assert.equal(c.TELEGRAM_MODE,'mock');
  assert.equal(r2Status(c), 'disabled');
  assert.throws(()=>loadConfig({...base,R2_ENABLED:'yes'}));
  assert.throws(()=>loadConfig({...base,PUBLISH_MODE:'live'}));
  assert.throws(()=>loadConfig({...base,ALLOW_PAID_SERVICES:'true'}));
});
test('requesting R2 keeps writes blocked with blank or populated settings', () => {
  const requested = { ...base, R2_ENABLED: 'true' };
  assert.equal(r2Status(loadConfig(requested)), 'blocked_missing_config');
  assert.equal(r2Status(loadConfig({
    ...requested,
    R2_ACCOUNT_ID: 'a'.repeat(32),
    R2_BUCKET: 'test-staging',
    R2_ACCESS_KEY_ID_FILE: '/run/secrets/r2-access-key-id',
    R2_SECRET_ACCESS_KEY_FILE: '/run/secrets/r2-secret-access-key'
  })), 'blocked_not_ready');
});
test('Telegram polling requires both allowlists',()=>{
  assert.throws(()=>loadConfig({...base,TELEGRAM_MODE:'cloud_poll',TELEGRAM_BOT_TOKEN:'test'}));
});
