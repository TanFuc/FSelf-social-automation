import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL required');
const pool = new pg.Pool({ connectionString: url });
const client = await pool.connect();
try {
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(745021)');
  await client.query('CREATE SCHEMA IF NOT EXISTS social');
  await client.query('CREATE TABLE IF NOT EXISTS social.schema_migrations(version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const dir = join(process.cwd(), 'database', 'migrations');
  for (const name of readdirSync(dir).filter(n => /^\d+_.*\.sql$/.test(n)).sort()) {
    const version = Number(name.split('_')[0]);
    const found = await client.query('SELECT 1 FROM social.schema_migrations WHERE version=$1', [version]);
    if (found.rowCount) continue;
    await client.query(readFileSync(join(dir, name), 'utf8'));
    await client.query('INSERT INTO social.schema_migrations(version) VALUES ($1)', [version]);
    process.stdout.write(`Applied migration ${version}\n`);
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
