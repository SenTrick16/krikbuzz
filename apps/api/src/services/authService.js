import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: '7d' },
  );
}

export function verifyAuthToken(token) {
  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    return {
      id: decoded.sub,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
    };
  } catch {
    throw new HttpError(401, 'Invalid or expired authentication token');
  }
}

function sanitizeUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
  };
}

/**
 * Register a new fan account. Role is always forced to 'fan' server-side,
 * ignoring any privilege escalation fields from the request body.
 */
export async function signupUser({ email, password, name }) {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const passwordHash = await bcrypt.hash(password, 10);
  const userId = crypto.randomUUID();

  try {
    const { rows } = await pool.query(
      `INSERT INTO users (id, email, password_hash, name, role)
       VALUES ($1, $2, $3, $4, 'fan')
       RETURNING id, email, name, role`,
      [userId, normalizedEmail, passwordHash, cleanName],
    );
    const user = sanitizeUser(rows[0]);
    const token = signAuthToken(user);
    return { token, user };
  } catch (err) {
    if (err?.code === '23505') {
      throw new HttpError(409, 'An account with this email already exists');
    }
    throw err;
  }
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const { rows } = await pool.query(
    `SELECT id, email, password_hash, name, role
     FROM users
     WHERE email = $1`,
    [normalizedEmail],
  );

  const row = rows[0];
  if (!row) {
    throw new HttpError(401, 'Invalid email or password');
  }

  const valid = await bcrypt.compare(password, row.password_hash);
  if (!valid) {
    throw new HttpError(401, 'Invalid email or password');
  }

  const user = sanitizeUser(row);
  const token = signAuthToken(user);
  return { token, user };
}
