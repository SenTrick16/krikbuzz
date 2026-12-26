import { Router } from 'express';
import { z } from 'zod';
import { answerMatchQuestion } from '../services/aiMatchService.js';
import { HttpError } from '../utils/httpError.js';

const askSchema = z.object({
  question: z.string().trim().min(1, 'Question is required').max(300),
});

export const askRouter = Router();

askRouter.post('/:id/ask', async (req, res, next) => {
  try {
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid question payload',
      );
    }
    const result = await answerMatchQuestion(
      req.params.id,
      parsed.data.question,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});
