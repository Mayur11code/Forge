import "server-only";
import { Redis } from "@upstash/redis";
import { getRedisEnv } from "@/lib/env/server";

declare global {
  // eslint-disable-next-line no-var
  var redisGlobal: undefined | Redis;
}

/**
 * Lazy initialization singleton for Upstash Redis.
 * Ensures environment variables are validated and the client is instantiated
 * ONLY when an operation is performed, never on top-level module evaluation.
 */
function getRedisClient(): Redis {
  if (!globalThis.redisGlobal) {
    const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } = getRedisEnv();
    globalThis.redisGlobal = new Redis({
      url: UPSTASH_REDIS_REST_URL,
      token: UPSTASH_REDIS_REST_TOKEN,
    });
  }
  return globalThis.redisGlobal;
}

/**
 * Production-grade lazy Redis client proxy.
 * Defers environment validation and connection establishment to first runtime call.
 * This guarantees that static analysis and build-time route collection (next build)
 * will not throw EnvValidationError when runtime secrets are intentionally omitted during build.
 */
export const redis: Redis = new Proxy({} as Redis, {
  get(_target, prop, receiver) {
    const client = getRedisClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
