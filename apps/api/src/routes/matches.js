import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  getBallsSince,
  getMatchDetail,
  listMatches,
  recordBall,
} from '../services/matchService.js';
import { handleRecordedBallOutcome } from '../services/matchBroadcast.js';
import { HttpError } from '../utils/httpError.js';

const simulateSchema = z
  .object({
    runsBatter: z.number().int().min(0).max(6).optional(),
    extras: z.number().int().min(0).max(6).optional(),
    extraType: z.enum(['none', 'wide', 'noball', 'bye', 'legbye']).optional(),
    isWicket: z.boolean().optional(),
    wicketType: z.string().trim().min(1).max(40).optional(),
    commentary: z.string().trim().min(1).max(240).optional(),
  })
  .optional()
  .default({});

export const matchesRouter = Router();

matchesRouter.get('/', async (_req, res, next) => {
  try {
    const matches = await listMatches();
    res.json({ matches });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:id', async (req, res, next) => {
  try {
    const detail = await getMatchDetail(req.params.id);
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:id/balls', async (req, res, next) => {
  try {
    const sinceRaw = req.query.since;
    const since =
      sinceRaw === undefined ? 0 : Number.parseInt(String(sinceRaw), 10);
    if (!Number.isFinite(since) || since < 0) {
      throw new HttpError(400, 'Query parameter "since" must be a non-negative integer');
    }
    const balls = await getBallsSince(req.params.id, since);
    res.json({ matchId: req.params.id, since, balls });
  } catch (err) {
    next(err);
  }
});

matchesRouter.post(
  '/:id/simulate',
  requireAuth,
  requireRole('admin'),
  async (req, res, next) => {
    try {
      const parsed = simulateSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        throw new HttpError(
          400,
          parsed.error.issues[0]?.message || 'Invalid simulation payload',
        );
      }
      const outcome = await recordBall(req.params.id, parsed.data);
      await handleRecordedBallOutcome(req.params.id, outcome);
      res.status(201).json({
        ball: outcome.ball,
        match: outcome.match,
      });
    } catch (err) {
      next(err);
    }
  },
);
