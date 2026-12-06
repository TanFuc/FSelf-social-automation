import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { loadConfig } from '../../src/config.js';
import { createSaasUser } from '../../src/saas-auth.js';
import { resolveEffectivePrompt } from '../../src/prompts.js';
import { createAppServer } from '../../src/server.js';

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('TEST_DATABASE_URL is required');

const pool = new pg.Pool({ connectionString: url });
const suffix = crypto.randomUUID().slice(0, 8);
const tempDir = await mkdtemp(join(tmpdir(), 'fself-saas-api-'));
const keyPath = join(tempDir, 'enc.key');
await writeFile(keyPath, randomBytes(32).toString('hex'), 'utf8');

const allowedChat = String(Number('5' + Math.floor(Math.random() * 1e8)));
const cfg = loadConfig({
  DATABASE_URL: url,
  INTERNAL_API_KEY: 'test-internal-key-01234567890123456789',
  SAAS_SESSION_SECRET: 's'.repeat(40),
  SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE: keyPath,
  TELEGRAM_MODE: 'mock',
  TELEGRAM_ALLOWED_CHAT_IDS: allowedChat,
  TELEGRAM_ALLOWED_USER_IDS: allowedChat
});

const server = createAppServer(pool, cfg);
await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const ownerUsername = `owner_${suffix}`;
const ownerPassword = 'SuperStrongPassword!2026';
let ownerUserId = '';
const createdBrandIds: string[] = [];

test.before(async () => {
  const user = await createSaasUser(pool, ownerUsername, ownerPassword, 'owner');
  ownerUserId = user.id;
});

test.after(async () => {
  server.close();
  if (createdBrandIds.length) {
    await pool.query('UPDATE social.prompt_templates SET active_version_id = NULL WHERE brand_id = ANY($1::uuid[])', [createdBrandIds]);
    await pool.query(`DELETE FROM social.prompt_template_versions WHERE template_id IN
      (SELECT id FROM social.prompt_templates WHERE brand_id = ANY($1::uuid[]))`, [createdBrandIds]);
    await pool.query('DELETE FROM social.prompt_templates WHERE brand_id = ANY($1::uuid[])', [createdBrandIds]);
    await pool.query(`DELETE FROM social.social_account_credentials WHERE account_id IN
      (SELECT id FROM social.social_accounts WHERE brand_id = ANY($1::uuid[]))`, [createdBrandIds]);
    await pool.query('DELETE FROM social.social_accounts WHERE brand_id = ANY($1::uuid[])', [createdBrandIds]);
    await pool.query('DELETE FROM social.telegram_chat_bindings WHERE brand_id = ANY($1::uuid[])', [createdBrandIds]);
    await pool.query('DELETE FROM social.brands WHERE id = ANY($1::uuid[])', [createdBrandIds]);
  }
  await pool.query('DELETE FROM social.saas_sessions WHERE user_id = $1', [ownerUserId]);
  await pool.query('DELETE FROM social.saas_users WHERE id = $1', [ownerUserId]);
  await pool.end();
  await rm(tempDir, { recursive: true, force: true });
});

async function api(
  method: string,
  path: string,
  opts: { cookie?: string; csrf?: string; body?: unknown } = {}
): Promise<{ status: number; json: Record<string, unknown>; setCookie?: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.cookie) headers.Cookie = opts.cookie;
  if (opts.csrf) headers['X-CSRF-Token'] = opts.csrf;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
  });
  const json = (await res.json()) as Record<string, unknown>;
  const setCookie = res.headers.get('set-cookie') ?? undefined;
  return { status: res.status, json, setCookie };
}

test('S2 E2E: auth + CSRF, N brands, N social accounts, encrypted credentials, prompts + rollback, telegram bindings, system status', async () => {
  // 1. Unauthenticated blocked
  const unauth = await api('GET', '/api/v1/brands');
  assert.equal(unauth.status, 401);

  // 2. Login succeeds and sets HttpOnly cookie
  const login = await api('POST', '/api/v1/auth/login', {
    body: { username: ownerUsername, password: ownerPassword }
  });
  assert.equal(login.status, 200);
  assert.ok(login.setCookie?.includes('HttpOnly'));
  const cookie = login.setCookie!.split(';')[0]!;
  const csrf = (login.json.data as { csrf_token: string }).csrf_token;

  // 3. /auth/me returns identity without password_hash
  const me = await api('GET', '/api/v1/auth/me', { cookie });
  assert.equal(me.status, 200);
  assert.equal((me.json.data as { username: string }).username, ownerUsername);
  assert.equal('password_hash' in (me.json.data as Record<string, unknown>), false);

  // 4. CSRF is enforced on mutating routes
  const noCsrf = await api('POST', '/api/v1/brands', {
    cookie,
    body: { slug: `blocked-${suffix}`, name: 'Should fail CSRF' }
  });
  assert.equal(noCsrf.status, 403);

  // 5. Create 2 Brands dynamically via SaaS API
  const b1 = await api('POST', '/api/v1/brands', {
    cookie,
    csrf,
    body: {
      slug: `tiem-ca-${suffix}`,
      name: 'Tiệm Cá Lưới Sài Gòn',
      profile: { tone: 'gần gũi', max_emojis: 2, price_visible: false },
      keyword_dictionary: { SP: ['cá mòi', 'cá hố'] }
    }
  });
  assert.equal(b1.status, 201);
  const brand1Id = (b1.json.data as { id: string }).id;
  createdBrandIds.push(brand1Id);

  const b2 = await api('POST', '/api/v1/brands', {
    cookie,
    csrf,
    body: { slug: `brand-hai-${suffix}`, name: 'Brand Thứ Hai' }
  });
  assert.equal(b2.status, 201);
  createdBrandIds.push((b2.json.data as { id: string }).id);

  // 6. Add MULTIPLE accounts per platform (2 FB Pages, 2 Threads, 1 IG, 1 FB Personal)
  const fb1 = await api('POST', `/api/v1/brands/${brand1Id}/social-accounts`, {
    cookie, csrf,
    body: { platform: 'facebook_page', display_name: 'Fanpage Chính', external_id: `pg-1-${suffix}`, daily_post_limit: 2, slots_config: ['08:30', '15:30'] }
  });
  const fb2 = await api('POST', `/api/v1/brands/${brand1Id}/social-accounts`, {
    cookie, csrf,
    body: { platform: 'facebook_page', display_name: 'Fanpage Phụ', external_id: `pg-2-${suffix}`, daily_post_limit: 1, slots_config: ['11:00'] }
  });
  const th1 = await api('POST', `/api/v1/brands/${brand1Id}/social-accounts`, {
    cookie, csrf,
    body: { platform: 'threads', display_name: 'Threads 1', external_id: `th-1-${suffix}`, daily_post_limit: 3 }
  });
  const th2 = await api('POST', `/api/v1/brands/${brand1Id}/social-accounts`, {
    cookie, csrf,
    body: { platform: 'threads', display_name: 'Threads 2', external_id: `th-2-${suffix}`, daily_post_limit: 2 }
  });
  const ig1 = await api('POST', `/api/v1/brands/${brand1Id}/social-accounts`, {
    cookie, csrf,
    body: { platform: 'instagram', display_name: 'IG Chính', external_id: `ig-1-${suffix}` }
  });
  const fbp = await api('POST', `/api/v1/brands/${brand1Id}/social-accounts`, {
    cookie, csrf,
    body: { platform: 'facebook_personal', display_name: 'FB Chủ Tiệm', external_id: `fbp-1-${suffix}` }
  });
  assert.equal(fb1.status, 201);
  assert.equal(fb2.status, 201);
  assert.equal(th1.status, 201);
  assert.equal(th2.status, 201);
  assert.equal(ig1.status, 201);
  assert.equal(fbp.status, 201);
  const fb1Id = (fb1.json.data as { id: string }).id;
  const fbpId = (fbp.json.data as { id: string }).id;

  // 7. Encrypted credential lifecycle (write-only, never leaked, fail-closed verification/revoke)
  const badFbpCred = await api('PUT', `/api/v1/social-accounts/${fbpId}/credentials`, {
    cookie, csrf, body: { access_token: 'never-allowed-for-personal' }
  });
  assert.equal(badFbpCred.status, 422);

  const unverifiedAllowlist = await api('PATCH', `/api/v1/social-accounts/${fb1Id}`, {
    cookie, csrf, body: { allowlisted: true, publish_mode: 'semi_auto' }
  });
  assert.equal(unverifiedAllowlist.status, 409);

  const rawToken = 'EAAG-synthetic-secret-token-never-expose-999';
  const stored = await api('PUT', `/api/v1/social-accounts/${fb1Id}/credentials`, {
    cookie, csrf,
    body: { access_token: rawToken, scopes: ['pages_manage_posts'] }
  });
  assert.equal(stored.status, 200);
  assert.ok(!JSON.stringify(stored.json).includes(rawToken));

  // Verify raw DB does NOT contain plaintext token
  const dbRow = await pool.query<{ cipher_text: string }>(
    'SELECT cipher_text FROM social.social_account_credentials WHERE account_id = $1 AND revoked_at IS NULL',
    [fb1Id]
  );
  assert.equal(dbRow.rowCount, 1);
  assert.ok(!dbRow.rows[0]!.cipher_text.includes(rawToken));

  // Verify account list masks credentials
  const listAcc = await api('GET', `/api/v1/brands/${brand1Id}/social-accounts`, { cookie });
  assert.equal(listAcc.status, 200);
  assert.equal((listAcc.json.data as unknown[]).length, 6);
  assert.ok(!JSON.stringify(listAcc.json).includes(rawToken));
  assert.ok(!JSON.stringify(listAcc.json).includes(dbRow.rows[0]!.cipher_text));

  // Verify capability → allowlist succeeds → revoke resets fail-closed
  assert.equal((await api('POST', `/api/v1/social-accounts/${fb1Id}/verify`, { cookie, csrf })).status, 200);
  assert.equal((await api('PATCH', `/api/v1/social-accounts/${fb1Id}`, { cookie, csrf, body: { allowlisted: true, publish_mode: 'semi_auto' } })).status, 200);
  const revoked = await api('POST', `/api/v1/social-accounts/${fb1Id}/revoke`, { cookie, csrf });
  assert.equal(revoked.status, 200);
  assert.equal((revoked.json.data as { allowlisted: boolean; publish_mode: string }).allowlisted, false);
  assert.equal((revoked.json.data as { publish_mode: string }).publish_mode, 'dry_run');

  // 8. Prompt templates: reject unsafe vars, create v1 -> v2, dry-run preview, rollback to v1, priority resolution
  const unsafePrompt = await api('POST', `/api/v1/brands/${brand1Id}/prompts`, {
    cookie, csrf,
    body: { scope: 'brand_default', name: 'Bad', user_prompt_template: 'Leak {{access_token}}' }
  });
  assert.equal(unsafePrompt.status, 400);

  const pV1 = await api('POST', `/api/v1/brands/${brand1Id}/prompts`, {
    cookie, csrf,
    body: {
      scope: 'brand_default',
      name: 'Mặc định Brand 1',
      system_instructions: 'Viết ngắn gọn cho {{brand_name}}',
      user_prompt_template: 'Giới thiệu {{product_name}} ({{tone}})',
      change_note: 'v1'
    }
  });
  assert.equal(pV1.status, 201);
  const templateId = (pV1.json.data as { templateId: string }).templateId;

  const pV2 = await api('POST', `/api/v1/brands/${brand1Id}/prompts`, {
    cookie, csrf,
    body: {
      scope: 'brand_default',
      name: 'Mặc định Brand 1',
      user_prompt_template: 'Bản v2 cho {{product_name}}',
      change_note: 'v2'
    }
  });
  assert.equal(pV2.status, 201);
  assert.equal((pV2.json.data as { version: number }).version, 2);

  const preview = await api('POST', `/api/v1/prompts/${templateId}/preview`, {
    cookie, csrf,
    body: { sample_facts: { product_name: 'Cá nục lưới' } }
  });
  assert.equal(preview.status, 200);
  assert.equal((preview.json.data as { lockedContractApplied: boolean }).lockedContractApplied, true);
  assert.ok((preview.json.data as { userPrompt: string }).userPrompt.includes('Cá nục lưới'));

  const rollback = await api('POST', `/api/v1/prompts/${templateId}/rollback`, {
    cookie, csrf,
    body: { version: 1 }
  });
  assert.equal(rollback.status, 200);
  assert.equal((rollback.json.data as { activeVersion: number }).activeVersion, 1);

  // Account override takes precedence over brand_default
  await api('POST', `/api/v1/brands/${brand1Id}/prompts`, {
    cookie, csrf,
    body: {
      scope: 'account',
      account_id: fb1Id,
      name: 'Prompt riêng Fanpage Chính',
      user_prompt_template: 'Fanpage Chính: {{product_name}}'
    }
  });
  const resolved = await resolveEffectivePrompt(pool, brand1Id, 'facebook_page', fb1Id);
  assert.equal(resolved.source, 'account');
  assert.ok(resolved.userPromptTemplate.includes('Fanpage Chính'));

  // 9. Telegram bindings enforce allowlist
  const badBind = await api('PUT', '/api/v1/telegram/bindings', {
    cookie, csrf,
    body: { chat_id: '999999999', brand_id: brand1Id, is_default: true }
  });
  assert.equal(badBind.status, 403);

  const goodBind = await api('PUT', '/api/v1/telegram/bindings', {
    cookie, csrf,
    body: { chat_id: allowedChat, brand_id: brand1Id, is_default: true }
  });
  assert.equal(goodBind.status, 200);

  // 10. System status & logout
  const sys = await api('GET', '/api/v1/system/status', { cookie });
  assert.equal(sys.status, 200);
  assert.equal((sys.json.data as { free_only: boolean; publish_mode: string }).free_only, true);
  assert.equal((sys.json.data as { publish_mode: string }).publish_mode, 'dry_run');

  assert.equal((await api('POST', '/api/v1/auth/logout', { cookie, csrf })).status, 200);
  assert.equal((await api('GET', '/api/v1/auth/me', { cookie })).status, 401);
});
