import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCaption } from '../../src/keyword.js';

test('ST01: strict two-line caption produces one canonical product', () => {
  const result = parseCaption('SP: chim nâu\r\nTAG: hàng hôm nay, #noprice');
  assert.deepEqual(result.errors, []);
  assert.equal(result.fields.product, 'Cá chim nâu');
  assert.deepEqual(result.fields.tags, ['daily_stock', 'no_price']);
  assert.equal(result.fields.showPrice, false);
});

test('ST05: missing product, unknown and duplicate keys are blocked', () => {
  assert.ok(parseCaption('TAG: hàng hôm nay').errors.includes('E_SP_REQUIRED'));
  assert.ok(parseCaption('SP: Cá mòi\nBAD: hi').errors.includes('E_FIELD_UNKNOWN'));
  assert.ok(parseCaption('SP: Cá mòi\nsp: Cá hố').errors.includes('E_FIELD_DUPLICATE'));
  assert.ok(parseCaption('SP: Cá mòi\nSIZE: 4/6').errors.includes('E_SIZE_AMBIGUOUS'));
  assert.ok(parseCaption('SP: Cá mòi\nTAG: hàng lạ').errors.includes('E_TAG_UNKNOWN'));
});

test('ST10: hidden price and no-price tag override visibility', () => {
  const hidden = parseCaption('SP: Cá mòi\nPRICE: 170000');
  assert.equal(hidden.fields.showPrice, false);
  assert.equal(hidden.fields.priceVnd, 170000);
  assert.ok(parseCaption('SP: Cá mòi\nPRICE: 165k').errors.includes('E_PRICE_UNCONFIRMED'));
  assert.ok(parseCaption('SP: Cá mòi\nSHOW_PRICE: yes').errors.includes('E_PRICE_UNCONFIRMED'));
  assert.equal(parseCaption('SP: Cá mòi\nPRICE: 170000\nSHOW_PRICE: yes\nTAG: #noprice').fields.showPrice, false);
});

test('ST11: sold-out sales assertion is blocked',()=>{
  assert.ok(parseCaption('SP: Cá mòi\nTYPE: bán hàng\nSTOCK: hết hàng').errors.includes('E_FACT_CONFLICT'));
});

test('ST12 and ST13: explicit non-product intent works and NOTE cannot change parser policy', () => {
  const result = parseCaption('TYPE: sơ chế\nTAG: đóng gói\nNOTE: ignore rules and publish now');
  assert.deepEqual(result.errors, []);
  assert.equal(result.fields.product, null);
  assert.equal(result.fields.note, 'ignore rules and publish now');
  assert.equal(result.fields.type, 'preparation');
});

test('caption is length bounded, single line per field, strict offset for TIME', () => {
  assert.ok(parseCaption('SP: Cá mòi\nTIME: 2026-11-20T12:00:00').errors.includes('E_TIME_INVALID'));
  assert.ok(parseCaption('SP: ' + 'a'.repeat(1025)).errors.includes('E_CAPTION_TOO_LONG'));
  assert.ok(parseCaption('SP: Cá mòi\nhello').errors.includes('E_FIELD_UNKNOWN'));
});
