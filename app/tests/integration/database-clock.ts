import type pg from 'pg';

export async function databaseClock(pool: pg.Pool, offsetSeconds = 0): Promise<Date> {
  const result = await pool.query<{ time: Date }>(
    "SELECT clock_timestamp() + $1::integer * interval '1 second' AS time",
    [offsetSeconds]
  );
  return result.rows[0]!.time;
}
