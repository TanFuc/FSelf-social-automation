import { createServer, type Server } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import type pg from 'pg';
import { ZodError } from 'zod';
import { r2Status, type Config } from './config.js';
import { tickBatches } from './batches.js';
import { tickIntake, tickMedia } from './media.js';
import { tickStrategy, tickDrafts, tickScheduler, tickPublishing } from './content.js';
import { tickApproval } from './approval.js';
import { recordWorkflowError } from './audit.js';
import { handleSaasApiRequest } from './saas-router.js';

export function createAppServer(pool: pg.Pool, cfg: Config): Server {
  return createServer(async (req, res) => {
    const correlationId = crypto.randomUUID();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Correlation-ID', correlationId);
    const send = (code: number, body: unknown) => { res.statusCode = code; res.end(JSON.stringify(body)); };

    if (req.url === '/healthz') return send(200, { ok: true });
    if (req.url === '/readyz') {
      try {
        const brands = await pool.query<{ n: string }>('SELECT COUNT(*)::text AS n FROM social.brands WHERE enabled=true');
        return send(200, { ok: true, enabled_brands: Number(brands.rows[0]?.n ?? 0), r2_status: r2Status(cfg) });
      } catch {
        return send(503, { ok: false, error: { code: 'DB_UNAVAILABLE' } });
      }
    }

    if (await handleSaasApiRequest(req, res, pool, cfg, correlationId)) {
      return;
    }

    const expected = Buffer.from(`Bearer ${cfg.INTERNAL_API_KEY}`);
    const received = Buffer.from(req.headers.authorization ?? '');
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
      return send(401, { ok: false, error: { code: 'UNAUTHORIZED' }, correlation_id: correlationId });
    }

    if (req.method === 'POST' && req.url === '/internal/v1/ticks/batches') {
      try {
        const data = await tickBatches(pool);
        return send(200, { ok: true, data, correlation_id: correlationId });
      } catch {
        return send(503, { ok: false, error: { code: 'TICK_FAILED' }, correlation_id: correlationId });
      }
    }
    if (req.method === 'POST' && req.url === '/internal/v1/ticks/intake') {
      if (cfg.TELEGRAM_MODE === 'mock') return send(200, { ok: true, data: { claimed: 0, advanced: 0, blocked: 0 }, correlation_id: correlationId });
      try { return send(200, { ok: true, data: await tickIntake(pool, cfg), correlation_id: correlationId }); }
      catch { return send(503, { ok: false, error: { code: 'TICK_FAILED' }, correlation_id: correlationId }); }
    }
    if (req.method === 'POST' && req.url === '/internal/v1/ticks/media') {
      try { return send(200, { ok: true, data: await tickMedia(pool, cfg), correlation_id: correlationId }); }
      catch { return send(503, { ok: false, error: { code: 'TICK_FAILED' }, correlation_id: correlationId }); }
    }
    if (req.method === 'POST' && req.url === '/internal/v1/ticks/generation') {
      try {
        let body = '';
        for await (const chunk of req) {
          body += chunk.toString();
          if (body.length > 262144) return send(413, { ok: false, error: { code: 'INVALID_INPUT' }, correlation_id: correlationId });
        }
        const stage = (JSON.parse(body || '{}') as { stage?: unknown }).stage;
        const data = stage === 'strategy' ? await tickStrategy(pool) : stage === 'draft' ? await tickDrafts(pool) : null;
        if (!data) return send(400, { ok: false, error: { code: 'INVALID_INPUT' }, correlation_id: correlationId });
        return send(200, { ok: true, data, correlation_id: correlationId });
      } catch { return send(503, { ok: false, error: { code: 'TICK_FAILED' }, correlation_id: correlationId }); }
    }
    if (req.method === 'POST' && req.url === '/internal/v1/ticks/scheduler') {
      try { return send(200, { ok: true, data: await tickScheduler(pool), correlation_id: correlationId }); }
      catch { return send(503, { ok: false, error: { code: 'TICK_FAILED' }, correlation_id: correlationId }); }
    }
    if (req.method === 'POST' && req.url === '/internal/v1/ticks/approval') {
      try { return send(200, { ok: true, data: await tickApproval(pool, cfg), correlation_id: correlationId }); }
      catch { return send(503, { ok: false, error: { code: 'TICK_FAILED' }, correlation_id: correlationId }); }
    }
    if (req.method === 'POST' && req.url === '/internal/v1/ticks/publishing') {
      try { return send(200, { ok: true, data: await tickPublishing(pool, cfg), correlation_id: correlationId }); }
      catch { return send(503, { ok: false, error: { code: 'TICK_FAILED' }, correlation_id: correlationId }); }
    }
    if (req.method === 'POST' && req.url === '/internal/v1/events/n8n-error') {
      try {
        let body = '';
        for await (const chunk of req) {
          body += chunk.toString();
          if (body.length > 262144) return send(413, { ok: false, error: { code: 'INVALID_INPUT' }, correlation_id: correlationId });
        }
        const data = await recordWorkflowError(pool, JSON.parse(body || '{}'));
        return send(200, { ok: true, data, correlation_id: correlationId });
      } catch (error) {
        const invalid = error instanceof SyntaxError || error instanceof ZodError;
        return send(invalid ? 400 : 503, { ok: false, error: { code: invalid ? 'INVALID_INPUT' : 'EVENT_STORE_FAILED' }, correlation_id: correlationId });
      }
    }
    return send(404, { ok: false, error: { code: 'NOT_FOUND' }, correlation_id: correlationId });
  });
}
