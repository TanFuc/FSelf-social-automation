import { z } from 'zod';

const csvIds = z.string().default('').transform(v => v.split(',').map(x => x.trim()).filter(Boolean));
const schema = z.object({
  APP_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  INTERNAL_API_KEY: z.string().min(20),
  BRAND_SLUG: z.string().min(1),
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
  R2_ENABLED: z.literal('false').default('false'),
  AI_MODE: z.enum(['mock', 'template']).default('mock'),
  PUBLISH_MODE: z.literal('dry_run').default('dry_run'),
  MEDIA_ROOT: z.string().min(1).default('/data/media'),
  FILE_MAX_MB: z.coerce.number().int().min(1).max(200).default(200),
  DISK_MIN_FREE_GB: z.coerce.number().int().min(1).default(5),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080)
});

export type Config = z.infer<typeof schema>;
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const c = schema.parse(env);
  if (c.TELEGRAM_MODE !== 'mock' && (!c.TELEGRAM_BOT_TOKEN || !c.TELEGRAM_ALLOWED_CHAT_IDS.length || !c.TELEGRAM_ALLOWED_USER_IDS.length)) {
    throw new Error('Telegram polling requires token and explicit chat/user allowlists');
  }
  return c;
}
