import assert from 'node:assert/strict';
import test from 'node:test';
import {assertWebhookDisabled} from '../../src/telegram.js';

test('poller preflight rejects active or unknown webhook state',()=>{
  assert.doesNotThrow(()=>assertWebhookDisabled({url:''}));
  assert.throws(()=>assertWebhookDisabled({url:'https://example.invalid/hook'}),/WEBHOOK_ACTIVE/u);
  assert.throws(()=>assertWebhookDisabled({}),/WEBHOOK_STATUS_UNKNOWN/u);
});
