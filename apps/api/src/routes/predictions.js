import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import {
  createPrediction,
  getLeaderboard,
  getUserPredictions,
} from '../services/predictionService.js';
import { HttpError } from '../utils/httpError.js';

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

export const predictionsRouter = Router();

predictionsRouter.post('/:id/predictions', requireAuth, async (req, res, next) => {
  try {
    const parsed = predictionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid prediction payload',
      );
    }

    const prediction = await createPrediction({
      matchId: req.params.id,
      userId: req.user.id,
      innings: parsed.data.innings,
      over: parsed.data.over,
      bucket: parsed.data.bucket,
    });

    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
});

predictionsRouter.get('/:id/predictions', requireAuth, async (req, res, next) => {
  try {
    const predictions = await getUserPredictions(req.params.id, req.user.id);
    res.json({ matchId: req.params.id, predictions });
  } catch (err) {
    next(err);
  }
});

predictionsRouter.get('/:id/leaderboard', async (req, res, next) => {
  try {
    const leaderboard = await getLeaderboard(req.params.id);
    res.json({ matchId: req.params.id, leaderboard });
  } catch (err) {
    next(err);
  }
});
