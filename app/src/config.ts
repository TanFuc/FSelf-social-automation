import { z } from 'zod';

const csvIds = z.string().default('').transform(v => v.split(',').map(x => x.trim()).filter(Boolean));
const schema = z.object({
  APP_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  INTERNAL_API_KEY: z.string().min(20),
  SAAS_SESSION_SECRET: z.string().trim().default(''),
  SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE: z.string().trim().default(''),
  BOT_ALIAS: z.string().default('primary'),
  TELEGRAM_MODE: z.enum(['mock', 'cloud_poll']).default('mock'),
  TELEGRAM_BOT_TOKEN: z.string().default(''),
  TELEGRAM_ALLOWED_CHAT_IDS: csvIds,
  TELEGRAM_ALLOWED_USER_IDS: csvIds,
  TELEGRAM_INPUT_MODE: z.literal('strict').default('strict'),
  TELEGRAM_REQUIRE_NEW_COMMAND: z.literal('true').default('true'),
  TELEGRAM_REQUIRE_DONE_COMMAND: z.literal('true').default('true'),
  TELEGRAM_IDLE_AUTO_SEAL: z.literal('false').default('false'),
  FREE_ONLY: z.literal('true').default('true'),
  ALLOW_PAID_SERVICES: z.literal('false').default('false'),
  R2_ENABLED: z.enum(['false', 'true']).default('false'),
  R2_ACCOUNT_ID: z.string().trim().default(''),
  R2_BUCKET: z.string().trim().default(''),
  R2_ACCESS_KEY_ID_FILE: z.string().trim().default(''),
  R2_SECRET_ACCESS_KEY_FILE: z.string().trim().default(''),
  AI_MODE: z.enum(['mock', 'template']).default('mock'),
  PUBLISH_MODE: z.literal('dry_run').default('dry_run'),
  MEDIA_ROOT: z.string().min(1).default('/data/media'),
  FILE_MAX_MB: z.coerce.number().int().min(1).max(200).default(200),
  DISK_MIN_FREE_GB: z.coerce.number().int().min(1).default(5),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080)
});

export type Config = z.infer<typeof schema>;

export function r2Status(config: Config): 'disabled' | 'blocked_missing_config' | 'blocked_not_ready' {
  if (config.R2_ENABLED === 'false') return 'disabled';
  if (!config.R2_ACCOUNT_ID || !config.R2_BUCKET || !config.R2_ACCESS_KEY_ID_FILE || !config.R2_SECRET_ACCESS_KEY_FILE) {
    return 'blocked_missing_config';
  }
  // The staging worker is not wired up yet, so configuration alone cannot permit writes.
  return 'blocked_not_ready';
}

export function saasSecurityStatus(config: Config): {
  sessionReady: boolean;
  credentialEncryptionReady: boolean;
} {
  return {
    sessionReady: config.SAAS_SESSION_SECRET.length >= 32,
    credentialEncryptionReady: config.SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE.length > 0
  };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const c = schema.parse(env);
  if (c.SAAS_SESSION_SECRET.length > 0 && c.SAAS_SESSION_SECRET.length < 32) {
    throw new Error('SAAS_SESSION_SECRET must be at least 32 characters when provided');
  }
  if (c.TELEGRAM_MODE !== 'mock' && (!c.TELEGRAM_BOT_TOKEN || !c.TELEGRAM_ALLOWED_CHAT_IDS.length || !c.TELEGRAM_ALLOWED_USER_IDS.length)) {
    throw new Error('Telegram polling requires token and explicit chat/user allowlists');
  }
  return c;
}
