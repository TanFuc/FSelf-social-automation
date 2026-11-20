import assert from 'node:assert/strict';
import test from 'node:test';
import { loadConfig } from '../../src/config.js';

const base={DATABASE_URL:'postgres://local/test',INTERNAL_API_KEY:'12345678901234567890',BRAND_SLUG:'synthetic'};
test('safe bootstrap flags are enforced',()=>{
  const c=loadConfig(base);
  assert.equal(c.R2_ENABLED,'false');
  assert.equal(c.PUBLISH_MODE,'dry_run');
  assert.equal(c.TELEGRAM_MODE,'mock');
  assert.throws(()=>loadConfig({...base,R2_ENABLED:'true'}));
  assert.throws(()=>loadConfig({...base,PUBLISH_MODE:'live'}));
  assert.throws(()=>loadConfig({...base,ALLOW_PAID_SERVICES:'true'}));
});
test('Telegram polling requires both allowlists',()=>{
  assert.throws(()=>loadConfig({...base,TELEGRAM_MODE:'cloud_poll',TELEGRAM_BOT_TOKEN:'test'}));
});
