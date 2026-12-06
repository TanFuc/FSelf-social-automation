import pg from 'pg';

const args = Object.fromEntries(
  process.argv.slice(2)
    .filter(a => a.startsWith('--') && a.includes('='))
    .map(a => {
      const idx = a.indexOf('=');
      return [a.slice(2, idx), a.slice(idx + 1)];
    })
);

const url = process.env.DATABASE_URL;
const slug = args.slug ?? process.env.BRAND_SLUG;
const name = args.name ?? process.env.BRAND_NAME;
if (!url || !slug || !name) {
  throw new Error('DATABASE_URL and --slug=<slug> --name=<name> (or BRAND_SLUG/BRAND_NAME) are required');
}

const pool = new pg.Pool({ connectionString: url });
try {
  await pool.query(
    `INSERT INTO social.brands(slug, name) VALUES($1, $2)
     ON CONFLICT(slug) DO NOTHING`,
    [slug, name]
  );
  process.stdout.write(`Brand '${slug}' exists or created\n`);
} finally {
  await pool.end();
}
