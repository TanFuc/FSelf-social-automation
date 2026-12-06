import type { IncomingMessage, ServerResponse } from 'node:http';
import type pg from 'pg';
import { ZodError, z } from 'zod';
import type { Config } from './config.js';
import { redactSensitiveText } from './crypto.js';
import {
  ALLOWED_PROMPT_VARIABLES,
  LOCKED_OUTPUT_CONTRACT,
  listPromptTemplates,
  previewPromptTemplate,
  rollbackPromptTemplate,
  upsertPromptTemplate
} from './prompts.js';
import {
  SESSION_COOKIE_NAME,
  authenticateSession,
  buildSessionCookie,
  clearSessionCookie,
  loginSaasUser,
  logoutSaasSession,
  parseCookieHeader,
  verifyCsrfToken
} from './saas-auth.js';
import {
  ApiError,
  approveDraftFromSaas,
  cancelJobFromSaas,
  createBrand,
  createSocialAccount,
  editDraftCaption,
  getBrandSchedule,
  getSystemStatus,
  listBrandBatches,
  listBrandDrafts,
  listBrands,
  listSocialAccounts,
  listTelegramBindings,
  revokeSocialAccountCredential,
  storeSocialAccountCredential,
  updateBrand,
  updateSocialAccount,
  upsertTelegramBinding,
  verifySocialAccount
} from './saas-service.js';

const MAX_BODY_BYTES = 256 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

const loginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(256)
}).strict();

const rollbackSchema = z.object({
  version: z.number().int().min(1)
}).strict();

// Simple bounded in-memory login rate limiter (per key: max 10 failures per 5 min)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 10) return false;
  entry.count += 1;
  return true;
}

function clearLoginRateLimit(key: string): void {
  loginAttempts.delete(key);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  let raw = '';
  let size = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
    size += buf.length;
    if (size > MAX_BODY_BYTES) {
      throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds 256 KiB limit');
    }
    raw += buf.toString('utf8');
  }
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'INVALID_INPUT', 'Malformed JSON body');
  }
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.end(JSON.stringify(body));
}

function assertUuid(id: string | undefined, label: string): string {
  if (!id || !UUID_RE.test(id)) {
    throw new ApiError(400, 'INVALID_INPUT', `Invalid ${label} UUID`);
  }
  return id;
}

export async function handleSaasApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  pool: pg.Pool,
  cfg: Config,
  correlationId: string
): Promise<boolean> {
  const rawUrl = req.url ?? '/';
  if (!rawUrl.startsWith('/api/v1')) return false;

  const parsedUrl = new URL(rawUrl, 'http://localhost');
  const pathname = parsedUrl.pathname;
  const method = (req.method ?? 'GET').toUpperCase();
  const isProd = cfg.APP_ENV === 'production';

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  try {
    // Public login endpoint
    if (method === 'POST' && pathname === '/api/v1/auth/login') {
      const body = loginSchema.parse(await readJsonBody(req));
      const rateKey = `${req.socket.remoteAddress ?? 'local'}:${body.username.toLowerCase()}`;
      if (!checkLoginRateLimit(rateKey)) {
        throw new ApiError(429, 'RATE_LIMITED', 'Too many login attempts; try again later');
      }
      const login = await loginSaasUser(pool, body.username, body.password);
      if (!login) {
        throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid username or password');
      }
      clearLoginRateLimit(rateKey);
      res.setHeader('Set-Cookie', buildSessionCookie(login.sessionToken, isProd));
      sendJson(res, 200, {
        ok: true,
        data: {
          user: login.user,
          csrf_token: login.csrfToken,
          expires_at: login.expiresAt.toISOString()
        },
        correlation_id: correlationId
      });
      return true;
    }

    // All remaining /api/v1/* endpoints require a valid session cookie
    const cookies = parseCookieHeader(req.headers.cookie);
    const session = await authenticateSession(pool, cookies[SESSION_COOKIE_NAME]);
    if (!session) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Valid SaaS session is required');
    }

    // Mutating requests require a valid CSRF header bound to the session
    if (method !== 'GET' && method !== 'HEAD') {
      const csrfHeader = typeof req.headers['x-csrf-token'] === 'string' ? req.headers['x-csrf-token'] : undefined;
      if (!verifyCsrfToken(session, csrfHeader)) {
        throw new ApiError(403, 'CSRF_INVALID', 'Missing or invalid X-CSRF-Token');
      }
    }

    // Auth endpoints
    if (method === 'GET' && pathname === '/api/v1/auth/me') {
      sendJson(res, 200, {
        ok: true,
        data: { id: session.userId, username: session.username, role: session.role },
        correlation_id: correlationId
      });
      return true;
    }
    if (method === 'POST' && pathname === '/api/v1/auth/logout') {
      await logoutSaasSession(pool, session.sessionId, session.userId);
      res.setHeader('Set-Cookie', clearSessionCookie(isProd));
      sendJson(res, 200, { ok: true, data: { logged_out: true }, correlation_id: correlationId });
      return true;
    }

    // Prompt metadata (safe variable whitelist + locked contract)
    if (method === 'GET' && pathname === '/api/v1/prompts/variables') {
      sendJson(res, 200, {
        ok: true,
        data: { allowed_variables: ALLOWED_PROMPT_VARIABLES, locked_contract: LOCKED_OUTPUT_CONTRACT },
        correlation_id: correlationId
      });
      return true;
    }

    // Brands CRUD
    if (method === 'GET' && pathname === '/api/v1/brands') {
      sendJson(res, 200, { ok: true, data: await listBrands(pool), correlation_id: correlationId });
      return true;
    }
    if (method === 'POST' && pathname === '/api/v1/brands') {
      const data = await createBrand(pool, await readJsonBody(req), session);
      sendJson(res, 201, { ok: true, data, correlation_id: correlationId });
      return true;
    }

    const brandMatch = /^\/api\/v1\/brands\/([^/]+)$/u.exec(pathname);
    if (brandMatch && method === 'PATCH') {
      const brandId = assertUuid(brandMatch[1], 'brandId');
      const data = await updateBrand(pool, brandId, await readJsonBody(req), session);
      sendJson(res, 200, { ok: true, data, correlation_id: correlationId });
      return true;
    }

    // Brand-scoped Social Accounts
    const brandSocialMatch = /^\/api\/v1\/brands\/([^/]+)\/social-accounts$/u.exec(pathname);
    if (brandSocialMatch) {
      const brandId = assertUuid(brandSocialMatch[1], 'brandId');
      if (method === 'GET') {
        sendJson(res, 200, { ok: true, data: await listSocialAccounts(pool, brandId), correlation_id: correlationId });
        return true;
      }
      if (method === 'POST') {
        const data = await createSocialAccount(pool, brandId, await readJsonBody(req), session);
        sendJson(res, 201, { ok: true, data, correlation_id: correlationId });
        return true;
      }
    }

    // Individual Social Account operations
    const accountMatch = /^\/api\/v1\/social-accounts\/([^/]+)$/u.exec(pathname);
    if (accountMatch && method === 'PATCH') {
      const accountId = assertUuid(accountMatch[1], 'accountId');
      const data = await updateSocialAccount(pool, accountId, await readJsonBody(req), session);
      sendJson(res, 200, { ok: true, data, correlation_id: correlationId });
      return true;
    }

    const accountCredMatch = /^\/api\/v1\/social-accounts\/([^/]+)\/credentials$/u.exec(pathname);
    if (accountCredMatch && method === 'PUT') {
      const accountId = assertUuid(accountCredMatch[1], 'accountId');
      const data = await storeSocialAccountCredential(pool, cfg, accountId, await readJsonBody(req), session);
      sendJson(res, 200, { ok: true, data, correlation_id: correlationId });
      return true;
    }

    const accountVerifyMatch = /^\/api\/v1\/social-accounts\/([^/]+)\/verify$/u.exec(pathname);
    if (accountVerifyMatch && method === 'POST') {
      const accountId = assertUuid(accountVerifyMatch[1], 'accountId');
      const data = await verifySocialAccount(pool, cfg, accountId, session);
      sendJson(res, 200, { ok: true, data, correlation_id: correlationId });
      return true;
    }

    const accountRevokeMatch = /^\/api\/v1\/social-accounts\/([^/]+)\/revoke$/u.exec(pathname);
    if (accountRevokeMatch && method === 'POST') {
      const accountId = assertUuid(accountRevokeMatch[1], 'accountId');
      const data = await revokeSocialAccountCredential(pool, accountId, session);
      sendJson(res, 200, { ok: true, data, correlation_id: correlationId });
      return true;
    }

    // Prompt templates (Brand-scoped & template actions)
    const brandPromptsMatch = /^\/api\/v1\/brands\/([^/]+)\/prompts$/u.exec(pathname);
    if (brandPromptsMatch) {
      const brandId = assertUuid(brandPromptsMatch[1], 'brandId');
      if (method === 'GET') {
        sendJson(res, 200, { ok: true, data: await listPromptTemplates(pool, brandId), correlation_id: correlationId });
        return true;
      }
      if (method === 'POST') {
        const data = await upsertPromptTemplate(pool, brandId, await readJsonBody(req), session.userId);
        sendJson(res, 201, { ok: true, data, correlation_id: correlationId });
        return true;
      }
    }

    const promptRollbackMatch = /^\/api\/v1\/prompts\/([^/]+)\/rollback$/u.exec(pathname);
    if (promptRollbackMatch && method === 'POST') {
      const templateId = assertUuid(promptRollbackMatch[1], 'templateId');
      const body = rollbackSchema.parse(await readJsonBody(req));
      const data = await rollbackPromptTemplate(pool, templateId, body.version, session.userId);
      sendJson(res, 200, { ok: true, data, correlation_id: correlationId });
      return true;
    }

    const promptPreviewMatch = /^\/api\/v1\/prompts\/([^/]+)\/preview$/u.exec(pathname);
    if (promptPreviewMatch && method === 'POST') {
      const templateId = assertUuid(promptPreviewMatch[1], 'templateId');
      const data = await previewPromptTemplate(pool, templateId, await readJsonBody(req));
      sendJson(res, 200, { ok: true, data, correlation_id: correlationId });
      return true;
    }

    // Telegram Chat Bindings
    if (pathname === '/api/v1/telegram/bindings') {
      if (method === 'GET') {
        sendJson(res, 200, { ok: true, data: await listTelegramBindings(pool, cfg), correlation_id: correlationId });
        return true;
      }
      if (method === 'PUT') {
        const data = await upsertTelegramBinding(pool, cfg, await readJsonBody(req), session);
        sendJson(res, 200, { ok: true, data, correlation_id: correlationId });
        return true;
      }
    }

    // Batches, Drafts, Schedule
    const brandBatchesMatch = /^\/api\/v1\/brands\/([^/]+)\/batches$/u.exec(pathname);
    if (brandBatchesMatch && method === 'GET') {
      const brandId = assertUuid(brandBatchesMatch[1], 'brandId');
      sendJson(res, 200, { ok: true, data: await listBrandBatches(pool, brandId), correlation_id: correlationId });
      return true;
    }

    const brandDraftsMatch = /^\/api\/v1\/brands\/([^/]+)\/drafts$/u.exec(pathname);
    if (brandDraftsMatch && method === 'GET') {
      const brandId = assertUuid(brandDraftsMatch[1], 'brandId');
      const stateFilter = parsedUrl.searchParams.get('state') ?? undefined;
      sendJson(res, 200, { ok: true, data: await listBrandDrafts(pool, brandId, stateFilter), correlation_id: correlationId });
      return true;
    }

    const draftEditMatch = /^\/api\/v1\/drafts\/([^/]+)$/u.exec(pathname);
    if (draftEditMatch && method === 'PATCH') {
      const draftId = assertUuid(draftEditMatch[1], 'draftId');
      const data = await editDraftCaption(pool, draftId, await readJsonBody(req), session);
      sendJson(res, 200, { ok: true, data, correlation_id: correlationId });
      return true;
    }

    const draftApproveMatch = /^\/api\/v1\/drafts\/([^/]+)\/approve$/u.exec(pathname);
    if (draftApproveMatch && method === 'POST') {
      const draftId = assertUuid(draftApproveMatch[1], 'draftId');
      const data = await approveDraftFromSaas(pool, draftId, await readJsonBody(req), session);
      sendJson(res, 200, { ok: true, data, correlation_id: correlationId });
      return true;
    }

    const jobCancelMatch = /^\/api\/v1\/jobs\/([^/]+)\/cancel$/u.exec(pathname);
    if (jobCancelMatch && method === 'POST') {
      const jobId = assertUuid(jobCancelMatch[1], 'jobId');
      const data = await cancelJobFromSaas(pool, jobId, await readJsonBody(req), session);
      sendJson(res, 200, { ok: true, data, correlation_id: correlationId });
      return true;
    }

    const brandScheduleMatch = /^\/api\/v1\/brands\/([^/]+)\/schedule$/u.exec(pathname);
    if (brandScheduleMatch && method === 'GET') {
      const brandId = assertUuid(brandScheduleMatch[1], 'brandId');
      sendJson(res, 200, { ok: true, data: await getBrandSchedule(pool, brandId), correlation_id: correlationId });
      return true;
    }

    // System Guard Status
    if (method === 'GET' && pathname === '/api/v1/system/status') {
      sendJson(res, 200, { ok: true, data: await getSystemStatus(pool, cfg), correlation_id: correlationId });
      return true;
    }

    sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: 'Route not found' }, correlation_id: correlationId });
    return true;
  } catch (error) {
    if (error instanceof ApiError) {
      sendJson(res, error.statusCode, {
        ok: false,
        error: { code: error.code, message: redactSensitiveText(error.message) },
        correlation_id: correlationId
      });
      return true;
    }
    if (error instanceof ZodError) {
      sendJson(res, 400, {
        ok: false,
        error: { code: 'INVALID_INPUT', message: redactSensitiveText(error.issues[0]?.message ?? 'Invalid input') },
        correlation_id: correlationId
      });
      return true;
    }
    const errWithCode = error as { statusCode?: number; code?: string; message?: string };
    if (typeof errWithCode.statusCode === 'number' && typeof errWithCode.code === 'string') {
      sendJson(res, errWithCode.statusCode, {
        ok: false,
        error: { code: errWithCode.code, message: redactSensitiveText(errWithCode.message ?? 'Request failed') },
        correlation_id: correlationId
      });
      return true;
    }
    sendJson(res, 500, {
      ok: false,
      error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' },
      correlation_id: correlationId
    });
    return true;
  }
}
