import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../../.env');
dotenv.config({ path: rootEnvPath });
dotenv.config();

function parsePositiveInt(value, fallback) {
  const num = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parsePositiveInt(process.env.PORT, 4000),
  instanceId: process.env.INSTANCE_ID || 'hud-api-1',
  serveStatic: process.env.SERVE_STATIC === 'true',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgres://krikbuzz:krikbuzz@localhost:5433/krikbuzz_hud',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6380',
  jwtSecret:
    process.env.JWT_SECRET || 'dev-hud-secret-change-me-in-production',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'AdminPassword123!',
  adminName: process.env.ADMIN_NAME || 'HUD Match Admin',
  enableSimulator: process.env.ENABLE_SIMULATOR !== 'false',
  demoOvers: parsePositiveInt(process.env.DEMO_OVERS, 5),
  demoBallIntervalMs: parsePositiveInt(process.env.DEMO_BALL_INTERVAL_MS, 2500),
  llmProvider: (process.env.LLM_PROVIDER || 'gemini').toLowerCase(),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-flash-lite-latest',
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
  llmTimeoutMs: parsePositiveInt(process.env.LLM_TIMEOUT_MS, 4500),
};
