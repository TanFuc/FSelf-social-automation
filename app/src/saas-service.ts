import { createHash } from 'node:crypto';
import type pg from 'pg';
import { z } from 'zod';
import { r2Status, saasSecurityStatus, type Config } from './config.js';
import { encryptSecret, loadEncryptionKeyFromFile } from './crypto.js';
import type { SaasSessionContext } from './saas-auth.js';
import type { SocialPlatform } from './prompts.js';

export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

const slugSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,63}$/u, 'Invalid slug');

const createBrandSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(1).max(120),
  timezone: z.string().trim().min(1).max(64).default('Asia/Ho_Chi_Minh'),
  profile: z.record(z.string(), z.unknown()).default({}),
  keyword_dictionary: z.record(z.string(), z.unknown()).default({}),
  enabled: z.boolean().default(true)
}).strict();

const updateBrandSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  profile: z.record(z.string(), z.unknown()).optional(),
  keyword_dictionary: z.record(z.string(), z.unknown()).optional(),
  enabled: z.boolean().optional()
}).strict();

const slotSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/u, 'Expected HH:mm');

const createSocialAccountSchema = z.object({
  platform: z.enum(['threads', 'facebook_page', 'instagram', 'facebook_personal']),
  display_name: z.string().trim().min(1).max(120),
  external_id: z.string().trim().min(1).max(128),
  daily_post_limit: z.number().int().min(0).max(50).default(1),
  slots_config: z.array(slotSchema).max(12).default([]),
  enabled: z.boolean().default(true)
}).strict();

const updateSocialAccountSchema = z.object({
  display_name: z.string().trim().min(1).max(120).optional(),
  publish_mode: z.enum(['dry_run', 'semi_auto', 'manual_pack']).optional(),
  daily_post_limit: z.number().int().min(0).max(50).optional(),
  slots_config: z.array(slotSchema).max(12).optional(),
  allowlisted: z.boolean().optional(),
  enabled: z.boolean().optional()
}).strict();

const storeCredentialSchema = z.object({
  access_token: z.string().trim().min(8).max(4096),
  token_expires_at: z.string().datetime().nullable().optional(),
  scopes: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
  key_version: z.number().int().min(1).default(1)
}).strict();

const telegramBindingSchema = z.object({
  chat_id: z.string().regex(/^-?\d{1,20}$/u, 'Invalid chat_id'),
  brand_id: z.string().uuid(),
  is_default: z.boolean().default(true)
}).strict();

const editDraftSchema = z.object({
  caption: z.string().trim().min(1).max(3500)
}).strict();

const approveDraftSchema = z.object({
  revision: z.number().int().min(1)
}).strict();

const cancelJobSchema = z.object({
  reason: z.string().trim().min(1).max(200)
}).strict();

function assertValidTimezone(tz: string): void {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    throw new ApiError(400, 'INVALID_INPUT', `Invalid IANA timezone: ${tz}`);
  }
}

export function formatLocalGmt7(date: Date | null): string | null {
  if (!date) return null;
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(date);
  return `${parts} +07:00`;
}

export async function listBrands(pool: pg.Pool) {
  const q = await pool.query<{
    id: string;
    slug: string;
    name: string;
    timezone: string;
    profile: Record<string, unknown>;
    keyword_dictionary: Record<string, unknown>;
    enabled: boolean;
    created_at: Date;
    updated_at: Date;
    accounts_count: string;
    prompts_count: string;
  }>(
    `SELECT b.id, b.slug, b.name, b.timezone, b.profile, b.keyword_dictionary, b.enabled, b.created_at, b.updated_at,
            (SELECT COUNT(*)::text FROM social.social_accounts a WHERE a.brand_id = b.id) AS accounts_count,
            (SELECT COUNT(*)::text FROM social.prompt_templates p WHERE p.brand_id = b.id) AS prompts_count
     FROM social.brands b
     ORDER BY b.created_at ASC`
  );
  return q.rows.map(r => ({
    ...r,
    accounts_count: Number(r.accounts_count),
    prompts_count: Number(r.prompts_count),
    created_at: r.created_at.toISOString(),
    updated_at: r.updated_at.toISOString()
  }));
}

export async function createBrand(pool: pg.Pool, raw: unknown, actor: SaasSessionContext) {
  const input = createBrandSchema.parse(raw);
  assertValidTimezone(input.timezone);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const q = await client.query<{
      id: string;
      slug: string;
      name: string;
      timezone: string;
      profile: Record<string, unknown>;
      keyword_dictionary: Record<string, unknown>;
      enabled: boolean;
      created_at: Date;
      updated_at: Date;
    }>(
      `INSERT INTO social.brands(slug, name, timezone, profile, keyword_dictionary, enabled)
       VALUES($1, $2, $3, $4::jsonb, $5::jsonb, $6)
       RETURNING id, slug, name, timezone, profile, keyword_dictionary, enabled, created_at, updated_at`,
      [input.slug, input.name, input.timezone, JSON.stringify(input.profile), JSON.stringify(input.keyword_dictionary), input.enabled]
    );
    const brand = q.rows[0]!;
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'brand_created', $2, $3)`,
      [`saas:${actor.userId}`, brand.id, brand.slug]
    );
    await client.query('COMMIT');
    return {
      ...brand,
      created_at: brand.created_at.toISOString(),
      updated_at: brand.updated_at.toISOString()
    };
  } catch (error) {
    await client.query('ROLLBACK');
    if ((error as { code?: string }).code === '23505') {
      throw new ApiError(409, 'CONFLICT', 'Brand slug already exists');
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function updateBrand(pool: pg.Pool, brandId: string, raw: unknown, actor: SaasSessionContext) {
  const input = updateBrandSchema.parse(raw);
  if (input.timezone) assertValidTimezone(input.timezone);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<{
      id: string;
      name: string;
      timezone: string;
      profile: Record<string, unknown>;
      keyword_dictionary: Record<string, unknown>;
      enabled: boolean;
    }>('SELECT id, name, timezone, profile, keyword_dictionary, enabled FROM social.brands WHERE id = $1 FOR UPDATE', [brandId]);
    if (!current.rows[0]) throw new ApiError(404, 'NOT_FOUND', 'Brand not found');
    const c = current.rows[0];
    const q = await client.query<{
      id: string;
      slug: string;
      name: string;
      timezone: string;
      profile: Record<string, unknown>;
      keyword_dictionary: Record<string, unknown>;
      enabled: boolean;
      updated_at: Date;
    }>(
      `UPDATE social.brands
       SET name = $2, timezone = $3, profile = $4::jsonb, keyword_dictionary = $5::jsonb, enabled = $6, updated_at = now()
       WHERE id = $1
       RETURNING id, slug, name, timezone, profile, keyword_dictionary, enabled, updated_at`,
      [
        brandId,
        input.name ?? c.name,
        input.timezone ?? c.timezone,
        JSON.stringify(input.profile ?? c.profile),
        JSON.stringify(input.keyword_dictionary ?? c.keyword_dictionary),
        input.enabled ?? c.enabled
      ]
    );
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'brand_updated', $2, 'OK')`,
      [`saas:${actor.userId}`, brandId]
    );
    await client.query('COMMIT');
    return { ...q.rows[0]!, updated_at: q.rows[0]!.updated_at.toISOString() };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listSocialAccounts(pool: pg.Pool, brandId: string) {
  const q = await pool.query<{
    id: string;
    brand_id: string;
    platform: SocialPlatform;
    display_name: string;
    external_id: string;
    publish_mode: string;
    daily_post_limit: number;
    slots_config: string[];
    allowlisted: boolean;
    enabled: boolean;
    capability_snapshot: Record<string, unknown>;
    created_at: Date;
    updated_at: Date;
    cred_id: string | null;
    key_version: number | null;
    token_expires_at: Date | null;
    scopes: string[] | null;
    last_verified_at: Date | null;
  }>(
    `SELECT a.id, a.brand_id, a.platform, a.display_name, a.external_id, a.publish_mode,
            a.daily_post_limit, a.slots_config, a.allowlisted, a.enabled, a.capability_snapshot,
            a.created_at, a.updated_at,
            c.id AS cred_id, c.key_version, c.token_expires_at, c.scopes, c.last_verified_at
     FROM social.social_accounts a
     LEFT JOIN social.social_account_credentials c
       ON c.account_id = a.id AND c.revoked_at IS NULL
     WHERE a.brand_id = $1
     ORDER BY a.platform ASC, a.created_at ASC`,
    [brandId]
  );

  // Never include encrypted ciphertext or token material in API payloads
  return q.rows.map(r => ({
    id: r.id,
    brand_id: r.brand_id,
    platform: r.platform,
    display_name: r.display_name || r.external_id,
    external_id: r.external_id,
    publish_mode: r.publish_mode,
    daily_post_limit: r.daily_post_limit,
    slots_config: r.slots_config,
    allowlisted: r.allowlisted,
    enabled: r.enabled,
    capability_snapshot: r.capability_snapshot,
    credential_status: {
      has_credential: Boolean(r.cred_id),
      key_version: r.key_version,
      token_expires_at: r.token_expires_at?.toISOString() ?? null,
      scopes: r.scopes ?? [],
      last_verified_at: r.last_verified_at?.toISOString() ?? null
    },
    created_at: r.created_at.toISOString(),
    updated_at: r.updated_at.toISOString()
  }));
}

export async function createSocialAccount(
  pool: pg.Pool,
  brandId: string,
  raw: unknown,
  actor: SaasSessionContext
) {
  const input = createSocialAccountSchema.parse(raw);
  const defaultPublishMode = input.platform === 'facebook_personal' ? 'manual_pack' : 'dry_run';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const brandExists = await client.query('SELECT 1 FROM social.brands WHERE id = $1', [brandId]);
    if (!brandExists.rowCount) throw new ApiError(404, 'NOT_FOUND', 'Brand not found');

    const q = await client.query<{
      id: string;
      brand_id: string;
      platform: SocialPlatform;
      display_name: string;
      external_id: string;
      publish_mode: string;
      daily_post_limit: number;
      slots_config: string[];
      allowlisted: boolean;
      enabled: boolean;
      created_at: Date;
    }>(
      `INSERT INTO social.social_accounts(
         brand_id, platform, display_name, external_id, publish_mode, daily_post_limit, slots_config, allowlisted, enabled
       ) VALUES($1, $2, $3, $4, $5, $6, $7::jsonb, false, $8)
       RETURNING id, brand_id, platform, display_name, external_id, publish_mode, daily_post_limit, slots_config, allowlisted, enabled, created_at`,
      [brandId, input.platform, input.display_name, input.external_id, defaultPublishMode, input.daily_post_limit, JSON.stringify(input.slots_config), input.enabled]
    );
    const acc = q.rows[0]!;
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'social_account_created', $2, $3)`,
      [`saas:${actor.userId}`, acc.id, acc.platform]
    );
    await client.query('COMMIT');
    return {
      ...acc,
      credential_status: { has_credential: false, key_version: null, token_expires_at: null, scopes: [], last_verified_at: null },
      created_at: acc.created_at.toISOString()
    };
  } catch (error) {
    await client.query('ROLLBACK');
    if ((error as { code?: string }).code === '23505') {
      throw new ApiError(409, 'CONFLICT', 'Social account external_id already exists on this platform');
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function updateSocialAccount(
  pool: pg.Pool,
  accountId: string,
  raw: unknown,
  actor: SaasSessionContext
) {
  const input = updateSocialAccountSchema.parse(raw);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<{
      id: string;
      platform: SocialPlatform;
      display_name: string;
      publish_mode: string;
      daily_post_limit: number;
      slots_config: string[];
      allowlisted: boolean;
      enabled: boolean;
    }>(
      `SELECT id, platform, display_name, publish_mode, daily_post_limit, slots_config, allowlisted, enabled
       FROM social.social_accounts WHERE id = $1 FOR UPDATE`,
      [accountId]
    );
    const acc = current.rows[0];
    if (!acc) throw new ApiError(404, 'NOT_FOUND', 'Social account not found');

    const nextMode = input.publish_mode ?? acc.publish_mode;
    const nextAllowlisted = input.allowlisted ?? acc.allowlisted;

    if (acc.platform === 'facebook_personal' && nextMode === 'semi_auto') {
      throw new ApiError(422, 'MANUAL_REQUIRED', 'Facebook personal profiles only support dry_run or manual_pack');
    }

    if ((nextMode === 'semi_auto' || nextAllowlisted) && acc.platform !== 'facebook_personal') {
      if (actor.role !== 'owner') {
        throw new ApiError(403, 'FORBIDDEN', 'Only owner role can allowlist or enable semi_auto on social accounts');
      }
      const cred = await client.query<{ last_verified_at: Date | null }>(
        `SELECT last_verified_at FROM social.social_account_credentials
         WHERE account_id = $1 AND revoked_at IS NULL`,
        [accountId]
      );
      if (!cred.rows[0]?.last_verified_at) {
        throw new ApiError(409, 'VERIFICATION_REQUIRED', 'Account requires a verified credential before allowlisting or enabling semi_auto');
      }
    }

    const q = await client.query<{
      id: string;
      brand_id: string;
      platform: SocialPlatform;
      display_name: string;
      external_id: string;
      publish_mode: string;
      daily_post_limit: number;
      slots_config: string[];
      allowlisted: boolean;
      enabled: boolean;
      updated_at: Date;
    }>(
      `UPDATE social.social_accounts
       SET display_name = $2, publish_mode = $3, daily_post_limit = $4,
           slots_config = $5::jsonb, allowlisted = $6, enabled = $7, updated_at = now()
       WHERE id = $1
       RETURNING id, brand_id, platform, display_name, external_id, publish_mode, daily_post_limit, slots_config, allowlisted, enabled, updated_at`,
      [
        accountId,
        input.display_name ?? acc.display_name,
        nextMode,
        input.daily_post_limit ?? acc.daily_post_limit,
        JSON.stringify(input.slots_config ?? acc.slots_config),
        nextAllowlisted,
        input.enabled ?? acc.enabled
      ]
    );
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'social_account_updated', $2, $3)`,
      [`saas:${actor.userId}`, accountId, nextMode]
    );
    await client.query('COMMIT');
    return { ...q.rows[0]!, updated_at: q.rows[0]!.updated_at.toISOString() };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function storeSocialAccountCredential(
  pool: pg.Pool,
  cfg: Config,
  accountId: string,
  raw: unknown,
  actor: SaasSessionContext
) {
  if (actor.role !== 'owner') {
    throw new ApiError(403, 'FORBIDDEN', 'Only owner role can store or rotate social credentials');
  }
  const input = storeCredentialSchema.parse(raw);

  let masterKey: Buffer;
  try {
    masterKey = loadEncryptionKeyFromFile(cfg.SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE);
  } catch {
    throw new ApiError(503, 'ENCRYPTION_KEY_UNAVAILABLE', 'SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE must be configured with a valid 32-byte key');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const acc = await client.query<{ id: string; platform: SocialPlatform }>(
      'SELECT id, platform FROM social.social_accounts WHERE id = $1 FOR UPDATE',
      [accountId]
    );
    if (!acc.rows[0]) throw new ApiError(404, 'NOT_FOUND', 'Social account not found');
    if (acc.rows[0].platform === 'facebook_personal') {
      throw new ApiError(422, 'MANUAL_REQUIRED', 'Facebook personal accounts do not accept API tokens');
    }

    const encrypted = encryptSecret(input.access_token, masterKey, input.key_version);
    await client.query(
      'UPDATE social.social_account_credentials SET revoked_at = now(), updated_at = now() WHERE account_id = $1 AND revoked_at IS NULL',
      [accountId]
    );
    const inserted = await client.query<{ id: string; key_version: number; token_expires_at: Date | null; scopes: string[]; created_at: Date }>(
      `INSERT INTO social.social_account_credentials(
         account_id, cipher_text, iv, auth_tag, key_version, token_expires_at, scopes
       ) VALUES($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, key_version, token_expires_at, scopes, created_at`,
      [
        accountId,
        encrypted.cipherText,
        encrypted.iv,
        encrypted.authTag,
        encrypted.keyVersion,
        input.token_expires_at ? new Date(input.token_expires_at) : null,
        input.scopes
      ]
    );
    // Fail-closed on rotation: require re-verification before live allowlist
    await client.query(
      `UPDATE social.social_accounts SET allowlisted = false, publish_mode = 'dry_run', updated_at = now() WHERE id = $1`,
      [accountId]
    );
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'social_credential_stored', $2, $3)`,
      [`saas:${actor.userId}`, accountId, `kv${encrypted.keyVersion}`]
    );
    await client.query('COMMIT');
    return {
      stored: true,
      credential_id: inserted.rows[0]!.id,
      key_version: inserted.rows[0]!.key_version,
      token_expires_at: inserted.rows[0]!.token_expires_at?.toISOString() ?? null,
      scopes: inserted.rows[0]!.scopes,
      verified: false
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function verifySocialAccount(pool: pg.Pool, cfg: Config, accountId: string, actor: SaasSessionContext) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const acc = await client.query<{ id: string; platform: SocialPlatform; external_id: string }>(
      'SELECT id, platform, external_id FROM social.social_accounts WHERE id = $1 FOR UPDATE',
      [accountId]
    );
    if (!acc.rows[0]) throw new ApiError(404, 'NOT_FOUND', 'Social account not found');

    if (acc.rows[0].platform === 'facebook_personal') {
      const snapshot = { mode: 'manual_pack', verified_via: 'local_policy', publish_api: false };
      await client.query(
        'UPDATE social.social_accounts SET capability_snapshot = $2::jsonb, updated_at = now() WHERE id = $1',
        [accountId, JSON.stringify(snapshot)]
      );
      await client.query('COMMIT');
      return { verified: true, capability_snapshot: snapshot };
    }

    const cred = await client.query<{ id: string; token_expires_at: Date | null; scopes: string[] }>(
      `SELECT id, token_expires_at, scopes FROM social.social_account_credentials
       WHERE account_id = $1 AND revoked_at IS NULL FOR UPDATE`,
      [accountId]
    );
    if (!cred.rows[0]) {
      throw new ApiError(409, 'AUTH_EXPIRED', 'No active credential stored for this social account');
    }
    if (cred.rows[0].token_expires_at && cred.rows[0].token_expires_at <= new Date()) {
      throw new ApiError(409, 'AUTH_EXPIRED', 'Stored credential has expired');
    }

    const snapshot = {
      mode: cfg.PUBLISH_MODE,
      verified_via: 'dry_run_preflight',
      platform: acc.rows[0].platform,
      scopes: cred.rows[0].scopes,
      checked_at: new Date().toISOString()
    };
    await client.query('UPDATE social.social_account_credentials SET last_verified_at = now(), updated_at = now() WHERE id = $1', [cred.rows[0].id]);
    await client.query('UPDATE social.social_accounts SET capability_snapshot = $2::jsonb, updated_at = now() WHERE id = $1', [accountId, JSON.stringify(snapshot)]);
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'social_account_verified', $2, 'OK')`,
      [`saas:${actor.userId}`, accountId]
    );
    await client.query('COMMIT');
    return { verified: true, capability_snapshot: snapshot };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function revokeSocialAccountCredential(pool: pg.Pool, accountId: string, actor: SaasSessionContext) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const acc = await client.query<{ id: string; platform: SocialPlatform }>(
      'SELECT id, platform FROM social.social_accounts WHERE id = $1 FOR UPDATE',
      [accountId]
    );
    if (!acc.rows[0]) throw new ApiError(404, 'NOT_FOUND', 'Social account not found');

    const revoked = await client.query(
      'UPDATE social.social_account_credentials SET revoked_at = now(), updated_at = now() WHERE account_id = $1 AND revoked_at IS NULL',
      [accountId]
    );
    const safeMode = acc.rows[0].platform === 'facebook_personal' ? 'manual_pack' : 'dry_run';
    await client.query(
      'UPDATE social.social_accounts SET allowlisted = false, publish_mode = $2, updated_at = now() WHERE id = $1',
      [accountId, safeMode]
    );
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'social_credential_revoked', $2, 'REVOKED')`,
      [`saas:${actor.userId}`, accountId]
    );
    await client.query('COMMIT');
    return { revoked: true, revoked_count: revoked.rowCount ?? 0, publish_mode: safeMode, allowlisted: false };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listTelegramBindings(pool: pg.Pool, cfg: Config) {
  const q = await pool.query<{
    id: string;
    bot_alias: string;
    chat_id: string;
    brand_id: string;
    brand_slug: string;
    brand_name: string;
    is_default: boolean;
    updated_at: Date;
  }>(
    `SELECT t.id, t.bot_alias, t.chat_id::text, t.brand_id, b.slug AS brand_slug, b.name AS brand_name, t.is_default, t.updated_at
     FROM social.telegram_chat_bindings t
     JOIN social.brands b ON b.id = t.brand_id
     WHERE t.bot_alias = $1
     ORDER BY t.chat_id ASC, t.is_default DESC`,
    [cfg.BOT_ALIAS]
  );
  return {
    bot_alias: cfg.BOT_ALIAS,
    allowed_chat_ids: cfg.TELEGRAM_ALLOWED_CHAT_IDS,
    bindings: q.rows.map(r => ({ ...r, updated_at: r.updated_at.toISOString() }))
  };
}

export async function upsertTelegramBinding(pool: pg.Pool, cfg: Config, raw: unknown, actor: SaasSessionContext) {
  const input = telegramBindingSchema.parse(raw);
  if (cfg.TELEGRAM_ALLOWED_CHAT_IDS.length > 0 && !cfg.TELEGRAM_ALLOWED_CHAT_IDS.includes(input.chat_id)) {
    throw new ApiError(403, 'UNAUTHORIZED_CHAT', 'chat_id is not in TELEGRAM_ALLOWED_CHAT_IDS');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const brand = await client.query<{ id: string; enabled: boolean }>('SELECT id, enabled FROM social.brands WHERE id = $1', [input.brand_id]);
    if (!brand.rows[0] || !brand.rows[0].enabled) {
      throw new ApiError(404, 'NOT_FOUND', 'Enabled brand not found');
    }
    if (input.is_default) {
      await client.query(
        'UPDATE social.telegram_chat_bindings SET is_default = false, updated_at = now() WHERE bot_alias = $1 AND chat_id = $2',
        [cfg.BOT_ALIAS, input.chat_id]
      );
    }
    const q = await client.query<{ id: string; bot_alias: string; chat_id: string; brand_id: string; is_default: boolean; updated_at: Date }>(
      `INSERT INTO social.telegram_chat_bindings(bot_alias, chat_id, brand_id, is_default)
       VALUES($1, $2, $3, $4)
       ON CONFLICT(bot_alias, chat_id, brand_id) DO UPDATE SET is_default = EXCLUDED.is_default, updated_at = now()
       RETURNING id, bot_alias, chat_id::text, brand_id, is_default, updated_at`,
      [cfg.BOT_ALIAS, input.chat_id, input.brand_id, input.is_default]
    );
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'telegram_binding_updated', $2, 'OK')`,
      [`saas:${actor.userId}`, input.brand_id]
    );
    await client.query('COMMIT');
    return { ...q.rows[0]!, updated_at: q.rows[0]!.updated_at.toISOString() };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listBrandBatches(pool: pg.Pool, brandId: string) {
  const q = await pool.query<{
    id: string;
    chat_id: string;
    state: string;
    created_at: Date;
    updated_at: Date;
    group_count: string;
    invalid_groups: string;
  }>(
    `SELECT b.id, b.chat_id::text, b.state, b.created_at, b.updated_at,
            (SELECT COUNT(*)::text FROM social.input_groups g WHERE g.batch_id = b.id AND g.status <> 'REMOVED') AS group_count,
            (SELECT COUNT(*)::text FROM social.input_groups g WHERE g.batch_id = b.id AND g.status = 'NEEDS_INPUT') AS invalid_groups
     FROM social.batches b
     WHERE b.brand_id = $1
     ORDER BY b.created_at DESC
     LIMIT 50`,
    [brandId]
  );
  return q.rows.map(r => ({
    id: r.id,
    chat_id: r.chat_id,
    state: r.state,
    group_count: Number(r.group_count),
    invalid_groups: Number(r.invalid_groups),
    created_at: r.created_at.toISOString(),
    created_at_local: formatLocalGmt7(r.created_at),
    updated_at: r.updated_at.toISOString()
  }));
}

export async function listBrandDrafts(pool: pg.Pool, brandId: string, stateFilter?: string) {
  const params: unknown[] = [brandId];
  let filterSql = '';
  if (stateFilter && ['DRAFT', 'APPROVED', 'REJECTED', 'SUPERSEDED'].includes(stateFilter)) {
    params.push(stateFilter);
    filterSql = ` AND d.state = $${params.length}`;
  }
  const q = await pool.query<{
    id: string;
    plan_id: string;
    group_id: string;
    account_id: string;
    platform: SocialPlatform;
    account_display_name: string;
    revision: number;
    caption: string;
    content_hash: string;
    ordered_asset_ids: string[];
    state: string;
    valid_until: Date | null;
    created_at: Date;
  }>(
    `SELECT d.id, d.plan_id, d.group_id, d.account_id, a.platform,
            COALESCE(NULLIF(a.display_name, ''), a.external_id) AS account_display_name,
            d.revision, d.caption, d.content_hash, d.ordered_asset_ids, d.state, d.valid_until, d.created_at
     FROM social.drafts d
     JOIN social.social_accounts a ON a.id = d.account_id
     WHERE a.brand_id = $1${filterSql}
     ORDER BY d.created_at DESC
     LIMIT 100`,
    params
  );
  return q.rows.map(r => ({
    ...r,
    valid_until: r.valid_until?.toISOString() ?? null,
    valid_until_local: formatLocalGmt7(r.valid_until),
    created_at: r.created_at.toISOString(),
    created_at_local: formatLocalGmt7(r.created_at)
  }));
}

export async function editDraftCaption(pool: pg.Pool, draftId: string, raw: unknown, actor: SaasSessionContext) {
  const input = editDraftSchema.parse(raw);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<{
      id: string;
      plan_id: string;
      group_id: string;
      account_id: string;
      revision: number;
      ordered_asset_ids: string[];
      state: string;
      valid_until: Date | null;
    }>(
      `SELECT id, plan_id, group_id, account_id, revision, ordered_asset_ids, state, valid_until
       FROM social.drafts WHERE id = $1 FOR UPDATE`,
      [draftId]
    );
    const d = current.rows[0];
    if (!d) throw new ApiError(404, 'NOT_FOUND', 'Draft not found');
    if (d.state === 'SUPERSEDED') {
      throw new ApiError(409, 'REVISION_CONFLICT', 'Draft revision is already superseded');
    }

    const nextRevQ = await client.query<{ n: number }>(
      'SELECT COALESCE(MAX(revision), 0) + 1 AS n FROM social.drafts WHERE group_id = $1 AND account_id = $2',
      [d.group_id, d.account_id]
    );
    const nextRev = nextRevQ.rows[0]!.n;
    const nextHash = createHash('sha256')
      .update(JSON.stringify([d.account_id, nextRev, input.caption, d.ordered_asset_ids]))
      .digest('hex');

    await client.query(`UPDATE social.drafts SET state = 'SUPERSEDED' WHERE id = $1`, [d.id]);
    const inserted = await client.query<{ id: string; revision: number; content_hash: string; state: string; created_at: Date }>(
      `INSERT INTO social.drafts(plan_id, group_id, account_id, revision, caption, content_hash, ordered_asset_ids, state, valid_until)
       VALUES($1, $2, $3, $4, $5, $6, $7, 'DRAFT', $8)
       RETURNING id, revision, content_hash, state, created_at`,
      [d.plan_id, d.group_id, d.account_id, nextRev, input.caption, nextHash, d.ordered_asset_ids, d.valid_until]
    );
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'draft_edited', $2, $3)`,
      [`saas:${actor.userId}`, inserted.rows[0]!.id, `r${nextRev}`]
    );
    await client.query('COMMIT');
    return {
      id: inserted.rows[0]!.id,
      previous_draft_id: d.id,
      revision: inserted.rows[0]!.revision,
      content_hash: inserted.rows[0]!.content_hash,
      caption: input.caption,
      state: inserted.rows[0]!.state,
      created_at: inserted.rows[0]!.created_at.toISOString()
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function approveDraftFromSaas(pool: pg.Pool, draftId: string, raw: unknown, actor: SaasSessionContext) {
  const input = approveDraftSchema.parse(raw);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const q = await client.query<{
      id: string;
      state: string;
      revision: number;
      content_hash: string;
      group_id: string;
      valid_until: Date | null;
      account_enabled: boolean;
    }>(
      `SELECT d.id, d.state, d.revision, d.content_hash, d.group_id, d.valid_until, a.enabled AS account_enabled
       FROM social.drafts d
       JOIN social.social_accounts a ON a.id = d.account_id
       WHERE d.id = $1 FOR UPDATE OF d`,
      [draftId]
    );
    const d = q.rows[0];
    if (!d) throw new ApiError(404, 'NOT_FOUND', 'Draft not found');
    if (!d.account_enabled) throw new ApiError(409, 'ACCOUNT_DISABLED', 'Target social account is disabled');
    if (d.revision !== input.revision) throw new ApiError(409, 'REVISION_CONFLICT', 'Draft revision mismatch');
    if (d.state === 'APPROVED') throw new ApiError(409, 'ALREADY_APPROVED', 'Draft revision is already approved');
    if (d.state !== 'DRAFT') throw new ApiError(409, 'DRAFT_NOT_APPROVABLE', `Draft state ${d.state} cannot be approved`);
    if (d.valid_until && d.valid_until <= new Date()) {
      throw new ApiError(409, 'STOCK_EXPIRED', 'Draft stock validity has expired');
    }

    const unconfirmedRights = await client.query(
      `SELECT 1 FROM social.assets WHERE group_id = $1 AND (rights_status <> 'approved' OR state <> 'READY') LIMIT 1`,
      [d.group_id]
    );
    if (unconfirmedRights.rowCount) {
      throw new ApiError(409, 'RIGHTS_UNCONFIRMED', 'All assets in group must be READY and rights-approved');
    }

    await client.query(
      `INSERT INTO social.approvals(draft_id, actor_user_id, saas_user_id, approved_hash)
       VALUES($1, 0, $2, $3)`,
      [d.id, actor.userId, d.content_hash]
    );
    await client.query(`UPDATE social.drafts SET state = 'APPROVED' WHERE id = $1`, [d.id]);
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'draft_approved_saas', $2, $3)`,
      [`saas:${actor.userId}`, d.id, `r${d.revision}`]
    );
    await client.query('COMMIT');
    return { draft_id: d.id, revision: d.revision, approved_hash: d.content_hash, state: 'APPROVED' };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function cancelJobFromSaas(pool: pg.Pool, jobId: string, raw: unknown, actor: SaasSessionContext) {
  const input = cancelJobSchema.parse(raw);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const q = await client.query<{ id: string; state: string }>(
      'SELECT id, state FROM social.jobs WHERE id = $1 FOR UPDATE',
      [jobId]
    );
    if (!q.rows[0]) throw new ApiError(404, 'NOT_FOUND', 'Job not found');
    if (q.rows[0].state !== 'QUEUED') {
      throw new ApiError(409, 'CONFLICT', `Cannot cancel job in state ${q.rows[0].state}`);
    }
    await client.query(`UPDATE social.jobs SET state = 'CANCELLED', updated_at = now() WHERE id = $1`, [jobId]);
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'job_cancelled_saas', $2, $3)`,
      [`saas:${actor.userId}`, jobId, input.reason.slice(0, 64)]
    );
    await client.query('COMMIT');
    return { id: jobId, state: 'CANCELLED' };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getBrandSchedule(pool: pg.Pool, brandId: string) {
  const q = await pool.query<{
    id: string;
    draft_id: string;
    account_id: string;
    platform: SocialPlatform;
    account_display_name: string;
    publish_mode: string;
    state: string;
    run_at: Date;
    caption: string;
    ordered_asset_ids: string[];
    valid_until: Date | null;
  }>(
    `SELECT j.id, j.draft_id, j.account_id, a.platform,
            COALESCE(NULLIF(a.display_name, ''), a.external_id) AS account_display_name,
            a.publish_mode, j.state, j.run_at, d.caption, d.ordered_asset_ids, d.valid_until
     FROM social.jobs j
     JOIN social.drafts d ON d.id = j.draft_id
     JOIN social.social_accounts a ON a.id = j.account_id
     WHERE a.brand_id = $1
     ORDER BY j.run_at DESC
     LIMIT 100`,
    [brandId]
  );
  return q.rows.map(r => ({
    id: r.id,
    draft_id: r.draft_id,
    account_id: r.account_id,
    platform: r.platform,
    account_display_name: r.account_display_name,
    publish_mode: r.publish_mode,
    state: r.state,
    run_at: r.run_at.toISOString(),
    run_at_local: formatLocalGmt7(r.run_at),
    valid_until: r.valid_until?.toISOString() ?? null,
    valid_until_local: formatLocalGmt7(r.valid_until),
    manual_pack: r.platform === 'facebook_personal'
      ? { caption: r.caption, ordered_asset_ids: r.ordered_asset_ids }
      : null
  }));
}

export async function getSystemStatus(pool: pg.Pool, cfg: Config) {
  const [counts, quotas, audits] = await Promise.all([
    pool.query<{ brands: string; accounts: string }>(
      `SELECT
         (SELECT COUNT(*)::text FROM social.brands WHERE enabled = true) AS brands,
         (SELECT COUNT(*)::text FROM social.social_accounts WHERE enabled = true) AS accounts`
    ),
    pool.query<{ id: string; scope: string; state: string; observed_at: Date }>(
      'SELECT id, scope, state, observed_at FROM social.quota_periods ORDER BY observed_at DESC LIMIT 5'
    ),
    pool.query<{ id: string; actor: string; action: string; entity_id: string | null; reason_code: string | null; created_at: Date }>(
      'SELECT id::text, actor, action, entity_id, reason_code, created_at FROM social.audit_log ORDER BY id DESC LIMIT 20'
    )
  ]);

  return {
    publish_mode: cfg.PUBLISH_MODE,
    free_only: cfg.FREE_ONLY === 'true',
    allow_paid_services: cfg.ALLOW_PAID_SERVICES !== 'false',
    ai_mode: cfg.AI_MODE,
    telegram_mode: cfg.TELEGRAM_MODE,
    r2_enabled: cfg.R2_ENABLED === 'true',
    r2_status: r2Status(cfg),
    saas_security: saasSecurityStatus(cfg),
    enabled_brands: Number(counts.rows[0]?.brands ?? 0),
    enabled_accounts: Number(counts.rows[0]?.accounts ?? 0),
    quota_periods: quotas.rows.map(q => ({
      ...q,
      observed_at: q.observed_at.toISOString(),
      observed_at_local: formatLocalGmt7(q.observed_at)
    })),
    recent_audit: audits.rows.map(a => ({
      ...a,
      created_at: a.created_at.toISOString(),
      created_at_local: formatLocalGmt7(a.created_at)
    }))
  };
}
