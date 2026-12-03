import { drizzle } from "drizzle-orm/postgres-js";
import Redis from "ioredis";
import postgres from "postgres";
import * as schema from "./schema.js";
import type { RateLimiter, StorageBundle } from "./ports.js";
import { createInMemoryStorage } from "./repositories/in-memory.js";
import { PostgresCatalogRepository } from "./repositories/postgres-catalog.js";
import { PostgresFeedbackRepository } from "./repositories/postgres-feedback.js";
import { PostgresSessionRepository } from "./repositories/postgres-session.js";
import { RedisRarityStatsStore } from "./repositories/redis-stats.js";

export interface PostgresRedisStorageConfig {
  databaseUrl: string;
  redisUrl: string;
  enablePostgresStatsMirror?: boolean;
}

class RedisRateLimiter implements RateLimiter {
  constructor(private readonly redis: Redis) {}

  async consume(
    key: string,
    limit: number,
    windowMs: number,
    nowMs = Date.now(),
  ) {
    const windowId = Math.floor(nowMs / windowMs);
    const redisKey = `spirillion:rl:${key}:${windowId}`;
    const tx = this.redis.multi();
    tx.incr(redisKey);
    tx.pexpire(redisKey, windowMs + 5_000, "NX");
    const res = await tx.exec();
    const count = Number(res?.[0]?.[1] ?? 1);
    const allowed = count <= limit;
    const retryAfterSec = allowed
      ? 0
      : Math.max(1, Math.ceil(((windowId + 1) * windowMs - nowMs) / 1000));
    return {
      allowed,
      remaining: Math.max(0, limit - count),
      retryAfterSec,
    };
  }
}

export function createPostgresRedisStorage(
  config: PostgresRedisStorageConfig,
): StorageBundle {
  const sqlClient = postgres(config.databaseUrl, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  const db = drizzle(sqlClient, { schema });
  const isTlsRedis = config.redisUrl.trim().toLowerCase().startsWith("rediss://");
  const redis = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    ...(isTlsRedis ? { tls: {} } : {}),
  });

  return {
    catalogRepo: new PostgresCatalogRepository(db),
    sessionRepo: new PostgresSessionRepository(db),
    statsStore: new RedisRarityStatsStore(
      redis,
      config.enablePostgresStatsMirror ? { db } : undefined,
    ),
    feedbackRepo: new PostgresFeedbackRepository(db),
    rateLimiter: new RedisRateLimiter(redis),
    async ping() {
      const [pgOk, redisOk] = await Promise.all([
        sqlClient`SELECT 1`.then(() => true).catch(() => false),
        redis
          .ping()
          .then((reply) => reply === "PONG")
          .catch(() => false),
      ]);
      return {
        storage: "postgres-redis",
        postgres: pgOk,
        redis: redisOk,
      };
    },
    async close() {
      await Promise.all([
        sqlClient.end({ timeout: 5 }),
        redis.quit().catch(() => {
          redis.disconnect();
        }),
      ]);
    },
  };
}

export function createStorageFromEnv(): StorageBundle {
  const storageMode = process.env.SPIRILLION_STORAGE?.trim().toLowerCase();
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const redisUrl = process.env.REDIS_URL?.trim();

  if (storageMode === "memory" || !databaseUrl || !redisUrl) {
    return createInMemoryStorage();
  }

  return createPostgresRedisStorage({
    databaseUrl,
    redisUrl,
    enablePostgresStatsMirror:
      process.env.SPIRILLION_MIRROR_STATS_TO_POSTGRES === "1",
  });
}
