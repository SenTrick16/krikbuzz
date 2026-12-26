import crypto from 'node:crypto';
import { pool } from '../db/pool.js';
import { HttpError } from '../utils/httpError.js';
import { moderateChatMessage } from './moderationService.js';
import { consumeChatRateLimit } from './rateLimitService.js';
import { publishMatchEvent } from './eventBus.js';

function serializeChatRow(row) {
  return {
    id: row.id,
    matchId: row.match_id,
    userId: row.user_id,
    userName: row.user_name,
    text: row.text,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : row.created_at,
  };
}

export async function getRecentChatMessages(matchId, limit = 50) {
  const { rows: exists } = await pool.query(
    `SELECT id FROM matches WHERE id = $1`,
    [matchId],
  );
  if (!exists[0]) {
    throw new HttpError(404, `Match "${matchId}" not found`);
  }

  const { rows } = await pool.query(
    `SELECT * FROM chat_messages
     WHERE match_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [matchId, limit],
  );
  return rows.reverse().map(serializeChatRow);
}

export async function postChatMessage({ matchId, user, text }) {
  const { rows: exists } = await pool.query(
    `SELECT id FROM matches WHERE id = $1`,
    [matchId],
  );
  if (!exists[0]) {
    throw new HttpError(404, `Match "${matchId}" not found`);
  }

  const cleanText = text.trim();

  // Moderate BEFORE consuming a rate-limit token so blocked abuse does not penalize normal messages
  const moderation = await moderateChatMessage(cleanText);
  if (!moderation.allowed) {
    throw new HttpError(422, moderation.reason || 'Message rejected by moderation');
  }

  const rate = await consumeChatRateLimit(matchId, user.id);
  if (!rate.allowed) {
    throw new HttpError(
      429,
      `Chat rate limit reached (max 5 messages per 10 seconds). Try again in ${rate.retryAfterSeconds}s.`,
      { retryAfterSeconds: rate.retryAfterSeconds },
    );
  }

  const { rows } = await pool.query(
    `INSERT INTO chat_messages (id, match_id, user_id, user_name, text)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [crypto.randomUUID(), matchId, user.id, user.name, cleanText],
  );

  const message = serializeChatRow(rows[0]);
  await publishMatchEvent(matchId, {
    type: 'chat_message',
    matchId,
    message,
  });

  return message;
}
