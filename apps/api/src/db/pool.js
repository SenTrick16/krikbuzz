import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

function shouldUseSsl(connectionString) {
  if (/sslmode=disable/i.test(connectionString)) return false;
  if (/sslmode=require/i.test(connectionString)) return true;
  const isLocalOrInternal =
    /localhost|127\.0\.0\.1|@postgres:|@dpg-[a-z0-9-]+-a(?::\d+)?\//i.test(
      connectionString,
    );
  return env.nodeEnv === 'production' && !isLocalOrInternal;
}

export const pool = new Pool({
  connectionString: env.databaseUrl,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  ssl: shouldUseSsl(env.databaseUrl) ? { rejectUnauthorized: false } : false,
});

/**
 * Execute a callback inside a PostgreSQL transaction.
 * Automatically commits on success and rolls back on error.
 */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
