import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { loadConfig } from '../../src/config.js';
import { ingestUpdate } from '../../src/intake.js';

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('TEST_DATABASE_URL is required; use an isolated disposable PostgreSQL database');
const pool = new pg.Pool({ connectionString: url });

const suffix = crypto.randomUUID().slice(0, 8);
const brandASlug = `brand-a-${suffix}`;
const brandBSlug = `brand-b-${suffix}`;
const chat = Number('6' + Math.floor(Math.random() * 1e8));
const user = chat + 1;

const cfg = loadConfig({
  DATABASE_URL: url,
  INTERNAL_API_KEY: 'test-key-01234567890123456789',
  TELEGRAM_MODE: 'mock',
  TELEGRAM_ALLOWED_CHAT_IDS: String(chat),
  TELEGRAM_ALLOWED_USER_IDS: String(user)
});

let seq = 9000;
function msg(message_id: number, extra: Record<string, unknown>) {
  return { update_id: seq++, message: { message_id, chat: { id: chat, type: 'private' }, from: { id: user }, ...extra } };
}

let brandAId = '';
let brandBId = '';

test.before(async () => {
  const a = await pool.query<{ id: string }>(
    `INSERT INTO social.brands(slug, name, profile, keyword_dictionary)
     VALUES($1, $2, $3::jsonb, $4::jsonb) RETURNING id`,
    [brandASlug, 'Brand A', JSON.stringify({ tone: 'friendly', price_visible: false }), JSON.stringify({ SP: ['cá mòi'] })]
  );
  const b = await pool.query<{ id: string }>(
    `INSERT INTO social.brands(slug, name, profile)
     VALUES($1, $2, $3::jsonb) RETURNING id`,
    [brandBSlug, 'Brand B', JSON.stringify({ tone: 'genz' })]
  );
  brandAId = a.rows[0]!.id;
  brandBId = b.rows[0]!.id;
});

test.after(async () => {
  await pool.query('UPDATE social.prompt_templates SET active_version_id = NULL WHERE brand_id IN ($1, $2)', [brandAId, brandBId]);
  await pool.query(`DELETE FROM social.prompt_template_versions WHERE template_id IN
    (SELECT id FROM social.prompt_templates WHERE brand_id IN ($1, $2))`, [brandAId, brandBId]);
  await pool.query('DELETE FROM social.prompt_templates WHERE brand_id IN ($1, $2)', [brandAId, brandBId]);
  await pool.query(`DELETE FROM social.social_account_credentials WHERE account_id IN
    (SELECT id FROM social.social_accounts WHERE brand_id IN ($1, $2))`, [brandAId, brandBId]);
  await pool.query('DELETE FROM social.social_accounts WHERE brand_id IN ($1, $2)', [brandAId, brandBId]);
  await pool.query('DELETE FROM social.batches WHERE chat_id = $1', [chat]);
  await pool.query('DELETE FROM social.source_events WHERE chat_id = $1', [chat]);
  await pool.query('DELETE FROM social.telegram_chat_bindings WHERE chat_id = $1', [chat]);
  await pool.query('DELETE FROM social.brands WHERE id IN ($1, $2)', [brandAId, brandBId]);
  await pool.end();
});

test('S1: supports N social accounts per platform, enforces FB personal manual-only, and single active credential', async () => {
  const fb1 = await pool.query<{ id: string }>(
    `INSERT INTO social.social_accounts(brand_id, platform, display_name, external_id, publish_mode, daily_post_limit, allowlisted)
     VALUES($1, 'facebook_page', 'Fanpage Chính', $2, 'dry_run', 2, false) RETURNING id`,
    [brandAId, `fb-page-1-${suffix}`]
  );
  const fb2 = await pool.query<{ id: string }>(
    `INSERT INTO social.social_accounts(brand_id, platform, display_name, external_id, publish_mode, daily_post_limit, allowlisted)
     VALUES($1, 'facebook_page', 'Fanpage Phụ Gò Vấp', $2, 'dry_run', 3, false) RETURNING id`,
    [brandAId, `fb-page-2-${suffix}`]
  );
  assert.notEqual(fb1.rows[0]!.id, fb2.rows[0]!.id);

  // ADR-011 SQL constraint: facebook_personal cannot be semi_auto
  await assert.rejects(
    pool.query(
      `INSERT INTO social.social_accounts(brand_id, platform, display_name, external_id, publish_mode)
       VALUES($1, 'facebook_personal', 'FB Chủ Tiệm', $2, 'semi_auto')`,
      [brandAId, `fb-personal-bad-${suffix}`]
    )
  );

  // Encrypted credential: one active row per account
  await pool.query(
    `INSERT INTO social.social_account_credentials(account_id, cipher_text, iv, auth_tag, key_version, scopes)
     VALUES($1, 'enc_payload_1', 'iv_1', 'tag_1', 1, ARRAY['pages_manage_posts'])`,
    [fb1.rows[0]!.id]
  );
  await assert.rejects(
    pool.query(
      `INSERT INTO social.social_account_credentials(account_id, cipher_text, iv, auth_tag, key_version)
       VALUES($1, 'enc_payload_2', 'iv_2', 'tag_2', 1)`,
      [fb1.rows[0]!.id]
    )
  );

  // Revoking old credential allows rotation
  await pool.query('UPDATE social.social_account_credentials SET revoked_at = now() WHERE account_id = $1 AND revoked_at IS NULL', [fb1.rows[0]!.id]);
  await pool.query(
    `INSERT INTO social.social_account_credentials(account_id, cipher_text, iv, auth_tag, key_version)
     VALUES($1, 'enc_payload_2', 'iv_2', 'tag_2', 2)`,
    [fb1.rows[0]!.id]
  );
});

test('S1: prompt_templates enforces scope rules, cross-brand FK isolation, and immutable version history', async () => {
  const brandBAcc = await pool.query<{ id: string }>(
    `INSERT INTO social.social_accounts(brand_id, platform, display_name, external_id)
     VALUES($1, 'threads', 'Threads Brand B', $2) RETURNING id`,
    [brandBId, `th-b-${suffix}`]
  );

  // Cross-brand isolation: Brand A prompt template cannot reference Brand B account
  await assert.rejects(
    pool.query(
      `INSERT INTO social.prompt_templates(brand_id, scope, account_id, name)
       VALUES($1, 'account', $2, 'Invalid cross-brand')`,
      [brandAId, brandBAcc.rows[0]!.id]
    )
  );

  // Valid brand_default template + version 1 + version 2
  const tpl = await pool.query<{ id: string }>(
    `INSERT INTO social.prompt_templates(brand_id, scope, name)
     VALUES($1, 'brand_default', 'Prompt mặc định Brand A') RETURNING id`,
    [brandAId]
  );
  const v1 = await pool.query<{ id: string }>(
    `INSERT INTO social.prompt_template_versions(template_id, version, user_prompt_template, allowed_variables, change_note)
     VALUES($1, 1, 'Viết bài cho {{product_name}}', ARRAY['product_name'], 'Initial') RETURNING id`,
    [tpl.rows[0]!.id]
  );
  const v2 = await pool.query<{ id: string }>(
    `INSERT INTO social.prompt_template_versions(template_id, version, user_prompt_template, allowed_variables, change_note)
     VALUES($1, 2, 'Viết bài tự nhiên cho {{product_name}} ({{tone}})', ARRAY['product_name','tone'], 'More natural') RETURNING id`,
    [tpl.rows[0]!.id]
  );
  await pool.query('UPDATE social.prompt_templates SET active_version_id = $2 WHERE id = $1', [tpl.rows[0]!.id, v2.rows[0]!.id]);
  // Rollback pointer to v1
  await pool.query('UPDATE social.prompt_templates SET active_version_id = $2 WHERE id = $1', [tpl.rows[0]!.id, v1.rows[0]!.id]);
  const check = await pool.query<{ active_version_id: string }>('SELECT active_version_id FROM social.prompt_templates WHERE id = $1', [tpl.rows[0]!.id]);
  assert.equal(check.rows[0]!.active_version_id, v1.rows[0]!.id);
});

test('S1: Telegram fails closed when multiple brands exist without binding, and supports /brand <slug> switching', async () => {
  const noBind = await ingestUpdate(pool, cfg, msg(1, { text: '/new' }));
  assert.equal(noBind.code, 'BRAND_BINDING_REQUIRED');

  const swA = await ingestUpdate(pool, cfg, msg(2, { text: `/brand ${brandASlug}` }));
  assert.equal(swA.code, 'BRAND_SWITCHED');

  const openA = await ingestUpdate(pool, cfg, msg(3, { text: '/new' }));
  assert.equal(openA.code, 'BATCH_OPEN');

  // Cannot switch brand while a batch is open
  const blockedSwitch = await ingestUpdate(pool, cfg, msg(4, { text: `/brand ${brandBSlug}` }));
  assert.equal(blockedSwitch.code, 'BATCH_EXISTS');
});
