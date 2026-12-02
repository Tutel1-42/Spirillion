import { randomUUID } from "node:crypto";
import Redis from "ioredis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DuplicateDailySessionError,
  createPostgresRedisStorage,
  runMigrations,
  seedDatabase,
  type StorageBundle,
} from "../index.js";

const runIntegration = process.env.RUN_INTEGRATION === "1";

describe.skipIf(!runIntegration)("Postgres + Redis integration", () => {
  const databaseUrl =
    process.env.DATABASE_URL ??
    "postgresql://postgres:postgres@localhost:5432/spirillion";
  const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";

  let storage: StorageBundle;
  const testRunId = randomUUID().slice(0, 8);
  const testPuzzleId = `integration-puzzle-${testRunId}`;

  beforeAll(async () => {
    await runMigrations(databaseUrl);
    storage = createPostgresRedisStorage({ databaseUrl, redisUrl });
  });

  afterAll(async () => {
    if (storage) {
      await storage.close();
    }
    const cleanupRedis = new Redis(redisUrl);
    try {
      await cleanupRedis.del(
        `spirillion:puzzle:${testPuzzleId}:r:0:players`,
        `spirillion:puzzle:${testPuzzleId}:r:0:guesses`,
        `spirillion:puzzle:${testPuzzleId}:scores`,
      );
    } finally {
      await cleanupRedis.quit();
    }
  });

  it("runs idempotent seed and enforces Postgres daily uniqueness + guess idempotency", async () => {
    const todayUtc = new Date().toISOString().slice(0, 10);
    const seed1 = await seedDatabase(storage, undefined, {
      dailyDate: todayUtc,
    });
    const seed2 = await seedDatabase(storage, undefined, {
      dailyDate: todayUtc,
    });

    expect(seed1.puzzlesUpserted).toBeGreaterThan(0);
    expect(seed2).toEqual(seed1);

    const dailyPuzzle = await storage.catalogRepo.getDailyPuzzleByDate(todayUtc);
    expect(dailyPuzzle).not.toBeNull();
    const puzzleId = dailyPuzzle!.id;

    const playerHash = `player-integ-${testRunId}`;
    const now = new Date();
    const expires = new Date(now.getTime() + 30_000);
    const sessionId = `sess-integ-${testRunId}`;

    await storage.sessionRepo.createSession({
      id: sessionId,
      playerTokenHash: playerHash,
      puzzleId,
      mode: "daily",
      status: "active",
      currentRoundIndex: 0,
      currentRoundStatus: "active",
      currentRoundStartedAt: now,
      currentRoundExpiresAt: expires,
      totalScore: 0,
      roundsStateJson: [],
    });

    await expect(
      storage.sessionRepo.createSession({
        id: `${sessionId}-dup`,
        playerTokenHash: playerHash,
        puzzleId,
        mode: "daily",
        status: "active",
        currentRoundIndex: 0,
        currentRoundStatus: "active",
        currentRoundStartedAt: now,
        currentRoundExpiresAt: expires,
        totalScore: 0,
        roundsStateJson: [],
      }),
    ).rejects.toBeInstanceOf(DuplicateDailySessionError);

    const idemKey = `idem-integ-${testRunId}`;
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        storage.sessionRepo.saveGuessEventAndUpdateSession({
          guessEvent: {
            id: `evt-integ-${testRunId}-${idx}`,
            sessionId,
            roundIndex: 0,
            idempotencyKey: idemKey,
            rawInput: "Bash",
            matchedEntityId: "card-bash",
            outcome: "valid",
            pointsAwarded: 900,
            effectiveRate: 0.12,
            rarityTier: "rare",
            responseJson: { outcome: "valid", pointsAwarded: 900 },
          },
          sessionUpdate: {
            id: sessionId,
            status: "active",
            currentRoundIndex: 0,
            currentRoundStatus: "revealed",
            currentRoundStartedAt: now,
            currentRoundExpiresAt: expires,
            totalScore: 900,
            roundsStateJson: [],
            completedAt: null,
          },
        }),
      ),
    );

    expect(results.filter((r) => r.applied)).toHaveLength(1);
    expect(results.filter((r) => !r.applied)).toHaveLength(9);
  });

  it("handles 50 concurrent Redis HINCRBY / INCR / ZADD operations", async () => {
    const hitPromises = Array.from({ length: 50 }, (_, idx) =>
      storage.statsStore.recordRoundHit(
        testPuzzleId,
        0,
        idx % 2 === 0 ? "entity-even" : "entity-odd",
      ),
    );
    const scorePromises = Array.from({ length: 50 }, (_, idx) =>
      storage.statsStore.recordCompletedScore(
        testPuzzleId,
        `sess-${idx}`,
        1000 + idx * 50,
      ),
    );

    await Promise.all([...hitPromises, ...scorePromises]);

    const evenStats = await storage.statsStore.getRoundStats(
      testPuzzleId,
      0,
      "entity-even",
    );
    const oddStats = await storage.statsStore.getRoundStats(
      testPuzzleId,
      0,
      "entity-odd",
    );
    expect(evenStats).toEqual({ totalPlayers: 50, entityGuessCount: 25 });
    expect(oddStats).toEqual({ totalPlayers: 50, entityGuessCount: 25 });

    const scores = await storage.statsStore.getPuzzleScores(testPuzzleId);
    expect(scores).toHaveLength(50);
    expect(scores[0]).toBe(1000);
    expect(scores[49]).toBe(3450);
  });
});
