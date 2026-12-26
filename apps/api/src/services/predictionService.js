import crypto from 'node:crypto';
import { pool, withTransaction } from '../db/pool.js';
import { HttpError } from '../utils/httpError.js';

export const BUCKET_ORDER = ['0-5', '6-10', '11+'];

export function getBucketForRuns(runs) {
  const safeRuns = Number(runs) || 0;
  if (safeRuns <= 5) return '0-5';
  if (safeRuns <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(predictedBucket, actualRuns) {
  const predIdx = BUCKET_ORDER.indexOf(predictedBucket);
  const actualIdx = BUCKET_ORDER.indexOf(getBucketForRuns(actualRuns));
  if (predIdx === -1 || actualIdx === -1) return 0;
  const distance = Math.abs(predIdx - actualIdx);
  if (distance === 0) return 10;
  if (distance === 1) return 3;
  return 0;
}

function serializePrediction(row) {
  return {
    id: row.id,
    matchId: row.match_id,
    userId: row.user_id,
    cycle: Number(row.cycle),
    innings: Number(row.innings),
    over: Number(row.over_number),
    bucket: row.bucket,
    actualRuns: row.actual_runs != null ? Number(row.actual_runs) : null,
    pointsAwarded:
      row.points_awarded != null ? Number(row.points_awarded) : null,
    scoredAt:
      row.scored_at instanceof Date
        ? row.scored_at.toISOString()
        : row.scored_at || null,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : row.created_at,
  };
}

export async function createPrediction({
  matchId,
  userId,
  innings,
  over,
  bucket,
}) {
  if (!BUCKET_ORDER.includes(bucket)) {
    throw new HttpError(400, 'Bucket must be one of "0-5", "6-10", or "11+"');
  }

  return withTransaction(async (client) => {
    // FOR SHARE prevents an over from concurrently locking/completing mid-insert
    // while allowing multiple fans to submit predictions concurrently.
    const { rows: matchRows } = await client.query(
      `SELECT id, status, innings, overs_limit, cycle
       FROM matches
       WHERE id = $1
       FOR SHARE`,
      [matchId],
    );
    const match = matchRows[0];
    if (!match) {
      throw new HttpError(404, `Match "${matchId}" not found`);
    }

    if (over < 1 || over > Number(match.overs_limit)) {
      throw new HttpError(
        400,
        `Over must be between 1 and ${match.overs_limit}`,
      );
    }

    if (match.status === 'completed') {
      throw new HttpError(
        409,
        'Match cycle has completed; wait for the next match cycle',
      );
    }

    const currentInnings = Number(match.innings);
    if (
      innings < currentInnings ||
      (innings === currentInnings && match.status === 'innings_break')
    ) {
      throw new HttpError(409, 'Innings has already finished');
    }

    const { rows: startedRows } = await client.query(
      `SELECT 1
       FROM balls
       WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_number >= $4
       LIMIT 1`,
      [matchId, match.cycle, innings, over],
    );
    if (startedRows[0]) {
      throw new HttpError(
        409,
        `Prediction locked: over ${over} has already started`,
      );
    }

    try {
      const { rows } = await client.query(
        `INSERT INTO predictions (id, match_id, user_id, cycle, innings, over_number, bucket)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          crypto.randomUUID(),
          matchId,
          userId,
          match.cycle,
          innings,
          over,
          bucket,
        ],
      );
      return serializePrediction(rows[0]);
    } catch (err) {
      if (err?.code === '23505') {
        throw new HttpError(
          409,
          `You already submitted a prediction for innings ${innings}, over ${over}`,
        );
      }
      throw err;
    }
  });
}

export async function getUserPredictions(matchId, userId) {
  const { rows: matchRows } = await pool.query(
    `SELECT cycle FROM matches WHERE id = $1`,
    [matchId],
  );
  if (!matchRows[0]) {
    throw new HttpError(404, `Match "${matchId}" not found`);
  }

  const { rows } = await pool.query(
    `SELECT * FROM predictions
     WHERE match_id = $1 AND user_id = $2 AND cycle = $3
     ORDER BY innings ASC, over_number ASC`,
    [matchId, userId, matchRows[0].cycle],
  );
  return rows.map(serializePrediction);
}

export async function scoreCompletedOver({ matchId, cycle, innings, over }) {
  return withTransaction(async (client) => {
    const { rows: sumRows } = await client.query(
      `SELECT COALESCE(SUM(runs_batter + extras), 0)::int AS actual_runs
       FROM balls
       WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_number = $4`,
      [matchId, cycle, innings, over],
    );
    const actualRuns = Number(sumRows[0]?.actual_runs ?? 0);

    const { rows: pendingRows } = await client.query(
      `SELECT id, user_id, bucket
       FROM predictions
       WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_number = $4
         AND scored_at IS NULL
       FOR UPDATE`,
      [matchId, cycle, innings, over],
    );

    if (pendingRows.length === 0) {
      return { actualRuns, scoredCount: 0, results: [] };
    }

    const results = [];
    for (const pred of pendingRows) {
      const points = calculatePredictionPoints(pred.bucket, actualRuns);
      await client.query(
        `UPDATE predictions
         SET actual_runs = $2, points_awarded = $3, scored_at = NOW()
         WHERE id = $1`,
        [pred.id, actualRuns, points],
      );
      results.push({
        predictionId: pred.id,
        userId: pred.user_id,
        bucket: pred.bucket,
        actualRuns,
        pointsAwarded: points,
      });
    }

    return {
      actualRuns,
      actualBucket: getBucketForRuns(actualRuns),
      scoredCount: results.length,
      results,
    };
  });
}

export async function getLeaderboard(matchId) {
  const { rows: matchRows } = await pool.query(
    `SELECT id FROM matches WHERE id = $1`,
    [matchId],
  );
  if (!matchRows[0]) {
    throw new HttpError(404, `Match "${matchId}" not found`);
  }

  const { rows } = await pool.query(
    `SELECT u.id AS user_id,
            u.name,
            COALESCE(SUM(p.points_awarded), 0)::int AS total_points,
            COUNT(p.id)::int AS predictions_count,
            COUNT(*) FILTER (WHERE p.points_awarded = 10)::int AS exact_hits
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1 AND p.scored_at IS NOT NULL
     GROUP BY u.id, u.name
     ORDER BY total_points DESC, exact_hits DESC, u.name ASC
     LIMIT 50`,
    [matchId],
  );

  return rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row.user_id,
    name: row.name,
    totalPoints: Number(row.total_points),
    predictionsCount: Number(row.predictions_count),
    exactHits: Number(row.exact_hits),
  }));
}
