import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import {
  getRecentChatMessages,
  postChatMessage,
} from '../services/chatService.js';
import { HttpError } from '../utils/httpError.js';

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Chat message cannot be empty').max(300),
});

export const chatRouter = Router();

chatRouter.get('/:id/chat', async (req, res, next) => {
  try {
    const messages = await getRecentChatMessages(req.params.id, 50);
    res.json({ matchId: req.params.id, messages });
  } catch (err) {
    next(err);
  }
});

chatRouter.post('/:id/chat', requireAuth, async (req, res, next) => {
  try {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || 'Invalid chat message payload',
      );
    }
    const message = await postChatMessage({
      matchId: req.params.id,
      user: req.user,
      text: parsed.data.text,
    });
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
});
