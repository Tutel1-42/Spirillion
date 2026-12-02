import { drizzle } from "drizzle-orm/postgres-js";
import Redis from "ioredis";
import postgres from "postgres";
import * as schema from "./schema.js";
import type { StorageBundle } from "./ports.js";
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

export function createPostgresRedisStorage(
  config: PostgresRedisStorageConfig,
): StorageBundle {
  const sqlClient = postgres(config.databaseUrl);
  const db = drizzle(sqlClient, { schema });
  const redis = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 3,
  });

  return {
    catalogRepo: new PostgresCatalogRepository(db),
    sessionRepo: new PostgresSessionRepository(db),
    statsStore: new RedisRarityStatsStore(
      redis,
      config.enablePostgresStatsMirror ? { db } : undefined,
    ),
    feedbackRepo: new PostgresFeedbackRepository(db),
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
