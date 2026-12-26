import { EventEmitter } from 'node:events';
import Redis from 'ioredis';
import { env } from '../config/env.js';

const localEmitter = new EventEmitter();
localEmitter.setMaxListeners(0);

const channelRefCounts = new Map();
const localViewerCounts = new Map();

let pubClient = null;
let subClient = null;
let cmdClient = null;
let redisReady = false;
let initialized = false;

function channelForMatch(matchId) {
  return `hud:match:${matchId}:events`;
}

function createRedisClient(role) {
  const client = new Redis(env.redisUrl, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: true,
    retryStrategy(times) {
      return Math.min(times * 500, 5000);
    },
  });

  client.on('error', (err) => {
    if (env.nodeEnv !== 'test') {
      console.warn(`[redis:${role}] ${err.message}`);
    }
  });

  return client;
}

export async function initEventBus() {
  if (initialized) return;
  initialized = true;

  pubClient = createRedisClient('pub');
  subClient = createRedisClient('sub');
  cmdClient = createRedisClient('cmd');

  subClient.on('message', (channel, raw) => {
    try {
      const parsed = JSON.parse(raw);
      localEmitter.emit(channel, parsed);
    } catch (err) {
      console.warn('[redis:sub] Failed to parse pub/sub payload:', err.message);
    }
  });

  try {
    await Promise.all([
      pubClient.connect(),
      subClient.connect(),
      cmdClient.connect(),
    ]);
    redisReady = true;
    console.log(`[redis] Connected pub/sub/cmd clients (${env.instanceId})`);
  } catch (err) {
    redisReady = false;
    console.warn(
      `[redis] Running with local in-memory event bus fallback (${err.message})`,
    );
  }
}

export function isRedisReady() {
  return redisReady && cmdClient?.status === 'ready';
}

export function getRedisCommandClient() {
  return isRedisReady() ? cmdClient : null;
}

export async function publishMatchEvent(matchId, payload) {
  const channel = channelForMatch(matchId);
  if (redisReady && pubClient?.status === 'ready') {
    await pubClient.publish(channel, JSON.stringify(payload));
    return;
  }
  localEmitter.emit(channel, payload);
}

export function subscribeMatchEvents(matchId, handler) {
  const channel = channelForMatch(matchId);
  localEmitter.on(channel, handler);

  const prevCount = channelRefCounts.get(channel) || 0;
  channelRefCounts.set(channel, prevCount + 1);

  if (prevCount === 0 && redisReady && subClient?.status === 'ready') {
    subClient.subscribe(channel).catch((err) => {
      console.warn(`[redis:sub] Failed to subscribe ${channel}:`, err.message);
    });
  }

  return () => {
    localEmitter.off(channel, handler);
    const current = channelRefCounts.get(channel) || 0;
    const next = Math.max(0, current - 1);
    if (next === 0) {
      channelRefCounts.delete(channel);
      if (redisReady && subClient?.status === 'ready') {
        subClient.unsubscribe(channel).catch(() => {});
      }
    } else {
      channelRefCounts.set(channel, next);
    }
  };
}

export function adjustLocalViewerCount(matchId, delta) {
  const prev = localViewerCounts.get(matchId) || 0;
  const next = Math.max(0, prev + delta);
  localViewerCounts.set(matchId, next);
  if (next > 0 && isRedisReady()) {
    cmdClient.set(`hud:match:${matchId}:active`, '1', 'EX', 25).catch(() => {});
  }
  return next;
}

export async function hasActiveViewers(matchId) {
  if ((localViewerCounts.get(matchId) || 0) > 0) return true;
  if (isRedisReady()) {
    try {
      const val = await cmdClient.get(`hud:match:${matchId}:active`);
      return val === '1';
    } catch {
      return false;
    }
  }
  return false;
}

export async function closeEventBus() {
  const clients = [pubClient, subClient, cmdClient].filter(Boolean);
  await Promise.all(clients.map((c) => c.quit().catch(() => c.disconnect())));
  pubClient = null;
  subClient = null;
  cmdClient = null;
  redisReady = false;
  initialized = false;
}
