import express from 'express';
import cors from 'cors';
import { authRouter } from './routes/auth.js';
import { matchesRouter } from './routes/matches.js';
import { predictionsRouter } from './routes/predictions.js';
import { HttpError } from './utils/httpError.js';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/matches', predictionsRouter);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({
        error: err.message,
        ...(err.details ? { details: err.details } : {}),
      });
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON request body' });
    }
    console.error('[api:error]', err);
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
