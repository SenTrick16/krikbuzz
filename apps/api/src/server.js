import http from 'node:http';
import { env } from './config/env.js';
import { migrateAndSeed } from './db/migrate.js';
import { pool } from './db/pool.js';
import { createApp } from './app.js';
import { closeEventBus, initEventBus } from './services/eventBus.js';
import { attachWebSocketHub } from './ws/hub.js';
import { startDemoSimulator, stopDemoSimulator } from './services/simulator.js';

async function start() {
  await migrateAndSeed();
  await initEventBus();

  const app = createApp();
  const server = http.createServer(app);
  const wss = attachWebSocketHub(server);

  server.listen(env.port, () => {
    console.log(
      `[api:${env.instanceId}] Listening on http://localhost:${env.port}`,
    );
    startDemoSimulator();
  });

  const shutdown = async () => {
    console.log(`[api:${env.instanceId}] Shutting down...`);
    stopDemoSimulator();
    wss.close();
    server.close(async () => {
      await closeEventBus().catch(() => {});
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
