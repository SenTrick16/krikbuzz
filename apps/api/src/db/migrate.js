import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { pool } from './pool.js';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Idempotently apply SQL schema, seed the default demo match,
 * and ensure the configured admin account exists.
 */
export async function migrateAndSeed() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');
  await pool.query(sql);

  await pool.query(
    `INSERT INTO matches (id, title, venue, team_a, team_b, team_a_code, team_b_code, status, innings, overs_limit)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'live', 1, $8)
     ON CONFLICT (id) DO NOTHING`,
    [
      'demo',
      'India vs New Zealand — T20 Night Telemetry',
      'M. Chinnaswamy Stadium, Bengaluru',
      'India',
      'New Zealand',
      'IND',
      'NZ',
      env.demoOvers,
    ],
  );

  const passwordHash = await bcrypt.hash(env.adminPassword, 10);
  await pool.query(
    `INSERT INTO users (id, email, password_hash, name, role)
     VALUES ($1, $2, $3, $4, 'admin')
     ON CONFLICT (email) DO UPDATE
     SET password_hash = EXCLUDED.password_hash,
         name = EXCLUDED.name,
         role = 'admin'`,
    [crypto.randomUUID(), env.adminEmail, passwordHash, env.adminName],
  );
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  migrateAndSeed()
    .then(() => {
      console.log('[migrate] Schema applied and demo seed verified.');
      return pool.end();
    })
    .catch((err) => {
      console.error('[migrate] Failed:', err);
      process.exit(1);
    });
}
