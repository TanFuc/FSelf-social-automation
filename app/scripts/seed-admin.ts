import pg from 'pg';
import { createSaasUser, type SaasRole } from '../src/saas-auth.js';

const args = Object.fromEntries(
  process.argv.slice(2)
    .filter(a => a.startsWith('--') && a.includes('='))
    .map(a => {
      const idx = a.indexOf('=');
      return [a.slice(2, idx), a.slice(idx + 1)];
    })
);

const url = process.env.DATABASE_URL;
const username = args.username ?? process.env.SAAS_INIT_ADMIN_USERNAME;
const password = args.password ?? process.env.SAAS_INIT_ADMIN_PASSWORD;
const role = (args.role ?? 'owner') as SaasRole;

if (!url || !username || !password) {
  throw new Error('DATABASE_URL and --username=<user> --password=<min-12-chars> (or SAAS_INIT_ADMIN_*) are required');
}
if (role !== 'owner' && role !== 'operator') {
  throw new Error('role must be owner or operator');
}

const pool = new pg.Pool({ connectionString: url });
try {
  const created = await createSaasUser(pool, username, password, role);
  process.stdout.write(`Created SaaS user '${created.username}' with role '${created.role}'\n`);
} catch (error) {
  if ((error as { code?: string }).code === '23505') {
    process.stdout.write(`SaaS user '${username.trim().toLowerCase()}' already exists\n`);
  } else {
    throw error;
  }
} finally {
  await pool.end();
}
