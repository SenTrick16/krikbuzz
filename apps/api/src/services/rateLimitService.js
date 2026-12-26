import crypto from 'node:crypto';
import { getRedisCommandClient } from './eventBus.js';

const CHAT_LIMIT = 5;
const CHAT_WINDOW_MS = 10_000;

const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retryMs = window
  if oldest[2] then
    retryMs = math.max(1, (tonumber(oldest[2]) + window) - now)
  end
  return {0, count, retryMs}
end

redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window + 1000)
return {1, count + 1, 0}
`;

const memoryBuckets = new Map();

export function resetMemoryRateLimits() {
  memoryBuckets.clear();
}

export function consumeMemoryRateLimit(
  bucketKey,
  { limit = CHAT_LIMIT, windowMs = CHAT_WINDOW_MS, now = Date.now() } = {},
) {
  const existing = memoryBuckets.get(bucketKey) || [];
  const active = existing.filter((ts) => ts > now - windowMs);

  if (active.length >= limit) {
    const retryMs = Math.max(1, active[0] + windowMs - now);
    memoryBuckets.set(bucketKey, active);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryMs / 1000),
    };
  }

  active.push(now);
  memoryBuckets.set(bucketKey, active);
  return {
    allowed: true,
    remaining: Math.max(0, limit - active.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Enforce 5 messages per 10 seconds per fan per match atomically in Redis,
 * falling back cleanly to an in-memory sliding window when Redis is offline.
 */
export async function consumeChatRateLimit(matchId, userId) {
  const key = `hud:ratelimit:chat:${matchId}:${userId}`;
  const redis = getRedisCommandClient();

  if (redis) {
    try {
      const now = Date.now();
      const member = `${now}-${crypto.randomUUID()}`;
      const [allowedFlag, count, retryMs] = await redis.eval(
        SLIDING_WINDOW_LUA,
        1,
        key,
        String(now),
        String(CHAT_WINDOW_MS),
        String(CHAT_LIMIT),
        member,
      );

      if (Number(allowedFlag) === 1) {
        return {
          allowed: true,
          remaining: Math.max(0, CHAT_LIMIT - Number(count)),
          retryAfterSeconds: 0,
        };
      }

      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(Number(retryMs) / 1000)),
      };
    } catch (err) {
      console.warn('[ratelimit] Redis fallback:', err.message);
    }
  }

  return consumeMemoryRateLimit(key);
}
