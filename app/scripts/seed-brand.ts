import pg from 'pg';
const url=process.env.DATABASE_URL;
const slug=process.env.BRAND_SLUG;
const name=process.env.BRAND_NAME;
if (!url || !slug || !name) throw new Error('DATABASE_URL, BRAND_SLUG and BRAND_NAME required');
const pool=new pg.Pool({connectionString:url});
try {
  await pool.query(`INSERT INTO social.brands(slug,name) VALUES($1,$2)
    ON CONFLICT(slug) DO NOTHING`,[slug,name]);
  process.stdout.write('Brand exists or created\n');
} finally { await pool.end(); }
