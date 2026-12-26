import http from 'node:http';
import { env } from './config/env.js';
import { migrateAndSeed } from './db/migrate.js';
import { pool } from './db/pool.js';
import { createApp } from './app.js';

async function start() {
  await migrateAndSeed();

  const app = createApp();
  const server = http.createServer(app);

  server.listen(env.port, () => {
    console.log(
      `[api:${env.instanceId}] Listening on http://localhost:${env.port}`,
    );
  });

  const shutdown = async () => {
    console.log(`[api:${env.instanceId}] Shutting down...`);
    server.close(async () => {
      await pool.end().catch(() => {});
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[api] Fatal startup error:', err);
  process.exit(1);
});
