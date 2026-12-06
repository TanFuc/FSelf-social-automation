import { timingSafeEqual } from 'node:crypto';
import type pg from 'pg';
import { hashPassword, randomToken, sha256Hex, verifyPassword } from './crypto.js';

export type SaasRole = 'owner' | 'operator';

export interface SaasSessionContext {
  sessionId: string;
  userId: string;
  username: string;
  role: SaasRole;
  csrfTokenHash: string;
}

export interface LoginResult {
  sessionToken: string;
  csrfToken: string;
  expiresAt: Date;
  user: {
    id: string;
    username: string;
    role: SaasRole;
  };
}

export const SESSION_COOKIE_NAME = 'fself_saas_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export async function createSaasUser(
  pool: pg.Pool,
  username: string,
  password: string,
  role: SaasRole = 'owner'
): Promise<{ id: string; username: string; role: SaasRole }> {
  const cleanUsername = username.trim().toLowerCase();
  if (cleanUsername.length < 3 || cleanUsername.length > 64) {
    throw new Error('INVALID_USERNAME');
  }
  const passwordHash = hashPassword(password);
  const q = await pool.query<{ id: string; username: string; role: SaasRole }>(
    `INSERT INTO social.saas_users(username, password_hash, role, enabled)
     VALUES($1, $2, $3, true)
     RETURNING id, username, role`,
    [cleanUsername, passwordHash, role]
  );
  return q.rows[0]!;
}

export async function loginSaasUser(
  pool: pg.Pool,
  username: string,
  password: string
): Promise<LoginResult | null> {
  const cleanUsername = username.trim().toLowerCase();
  const q = await pool.query<{
    id: string;
    username: string;
    password_hash: string;
    role: SaasRole;
    enabled: boolean;
  }>(
    `SELECT id, username, password_hash, role, enabled
     FROM social.saas_users
     WHERE username = $1`,
    [cleanUsername]
  );
  const user = q.rows[0];
  if (!user || !user.enabled || !verifyPassword(password, user.password_hash)) {
    return null;
  }

  const sessionToken = randomToken(32);
  const csrfToken = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO social.saas_sessions(user_id, token_hash, csrf_token_hash, expires_at)
       VALUES($1, $2, $3, $4)`,
      [user.id, sha256Hex(sessionToken), sha256Hex(csrfToken), expiresAt]
    );
    await client.query(
      'UPDATE social.saas_users SET last_login_at = now(), updated_at = now() WHERE id = $1',
      [user.id]
    );
    await client.query(
      `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
       VALUES($1, 'saas_login', $2, 'OK')`,
      [`saas:${user.id}`, user.id]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  return {
    sessionToken,
    csrfToken,
    expiresAt,
    user: { id: user.id, username: user.username, role: user.role }
  };
}

export async function authenticateSession(
  pool: pg.Pool,
  rawSessionToken: string | undefined
): Promise<SaasSessionContext | null> {
  if (!rawSessionToken || rawSessionToken.length < 32) return null;
  const tokenHash = sha256Hex(rawSessionToken);
  const q = await pool.query<{
    session_id: string;
    user_id: string;
    username: string;
    role: SaasRole;
    csrf_token_hash: string;
  }>(
    `SELECT s.id AS session_id, u.id AS user_id, u.username, u.role, s.csrf_token_hash
     FROM social.saas_sessions s
     JOIN social.saas_users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > now()
       AND u.enabled = true
     LIMIT 1`,
    [tokenHash]
  );
  const row = q.rows[0];
  if (!row) return null;
  return {
    sessionId: row.session_id,
    userId: row.user_id,
    username: row.username,
    role: row.role,
    csrfTokenHash: row.csrf_token_hash
  };
}

export function verifyCsrfToken(session: SaasSessionContext, rawCsrfToken: string | undefined): boolean {
  if (!rawCsrfToken || rawCsrfToken.length < 32) return false;
  const actual = Buffer.from(sha256Hex(rawCsrfToken), 'utf8');
  const expected = Buffer.from(session.csrfTokenHash, 'utf8');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function logoutSaasSession(pool: pg.Pool, sessionId: string, userId: string): Promise<void> {
  await pool.query('UPDATE social.saas_sessions SET revoked_at = now() WHERE id = $1', [sessionId]);
  await pool.query(
    `INSERT INTO social.audit_log(actor, action, entity_id, reason_code)
     VALUES($1, 'saas_logout', $2, 'OK')`,
    [`saas:${userId}`, userId]
  );
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

export function buildSessionCookie(token: string, isProduction: boolean): string {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (isProduction) attrs.push('Secure');
  return attrs.join('; ');
}

export function clearSessionCookie(isProduction: boolean): string {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0'
  ];
  if (isProduction) attrs.push('Secure');
  return attrs.join('; ');
}
