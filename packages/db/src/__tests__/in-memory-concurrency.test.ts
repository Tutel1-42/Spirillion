import { describe, expect, it } from "vitest";
import type { CatalogSnapshot } from "@spirillion/catalog";
import {
  DuplicateDailySessionError,
  createInMemoryStorage,
  createStorageFromEnv,
  seedDatabase,
} from "../index.js";

function makeTestCatalogSnapshot(): CatalogSnapshot {
  const entities = [
    {
      id: "card-bash",
      name: "Bash",
      category: "card" as const,
      character: "ironclad" as const,
      rarity: "basic",
      tags: ["attack"],
      aliases: ["bash"],
      prior: 0.7,
      branch: "beta" as const,
    },
    {
      id: "card-pommel-strike",
      name: "Pommel Strike",
      category: "card" as const,
      character: "ironclad" as const,
      rarity: "common",
      tags: ["attack", "draw"],
      aliases: [],
      prior: 0.5,
      branch: "beta" as const,
    },
    {
      id: "relic-burning-blood",
      name: "Burning Blood",
      category: "relic" as const,
      character: "ironclad" as const,
      rarity: "starter",
      tags: ["heal"],
      aliases: [],
      prior: 0.8,
      branch: "beta" as const,
    },
  ];

  const prompts = Array.from({ length: 7 }, (_, i) => ({
    id: `prompt-${i}`,
    title: `Prompt ${i}`,
    subtitle: `Subtitle ${i}`,
    categoryHint: "mixed" as const,
    filter: {},
  }));

  return {
    version: "beta-test-v1",
    branch: "beta",
    patchVersion: "v0.114.0",
    entities,
    prompts,
    puzzles: [
      {
        id: "puzzle-daily-1",
        slug: "daily-beta-1",
        title: "Daily Spire Trial",
        description: "Test daily puzzle",
        mode: "daily",
        branch: "beta",
        patchVersion: "v0.114.0",
        roundPromptIds: prompts.map((p) => p.id),
      },
      {
        id: "puzzle-archive-1",
        slug: "archive-ironclad-1",
        title: "Ironclad Archive",
        description: "Test archive puzzle",
        mode: "archive",
        branch: "beta",
        patchVersion: "v0.114.0",
        roundPromptIds: prompts.map((p) => p.id),
      },
    ],
  };
}

describe("In-memory storage concurrency & parity", () => {
  it("handles 50 concurrent recordRoundHit calls accurately", async () => {
    const storage = createInMemoryStorage();
    const puzzleId = "puzzle-daily-1";
    const roundIndex = 2;

    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) => {
        const entityId = i < 35 ? "card-bash" : "card-pommel-strike";
        return storage.statsStore.recordRoundHit(
          puzzleId,
          roundIndex,
          entityId,
        );
      }),
    );

    expect(results).toHaveLength(50);
    const maxPlayers = Math.max(...results.map((r) => r.totalPlayers));
    expect(maxPlayers).toBe(50);

    const bashStats = await storage.statsStore.getRoundStats(
      puzzleId,
      roundIndex,
      "card-bash",
    );
    const pommelStats = await storage.statsStore.getRoundStats(
      puzzleId,
      roundIndex,
      "card-pommel-strike",
    );
    expect(bashStats).toEqual({ totalPlayers: 50, entityGuessCount: 35 });
    expect(pommelStats).toEqual({ totalPlayers: 50, entityGuessCount: 15 });

    const allCounts = await storage.statsStore.getAllRoundGuessCounts(
      puzzleId,
      roundIndex,
    );
    expect(allCounts).toEqual({
      totalPlayers: 50,
      guessCounts: {
        "card-bash": 35,
        "card-pommel-strike": 15,
      },
    });

    await storage.close();
  });

  it("deduplicates 50 concurrent saveGuessEventAndUpdateSession calls sharing an idempotencyKey", async () => {
    const storage = createInMemoryStorage();
    const now = new Date();
    const expires = new Date(now.getTime() + 30_000);

    await storage.sessionRepo.createSession({
      id: "sess-1",
      playerTokenHash: "player-hash-1",
      puzzleId: "puzzle-daily-1",
      mode: "daily",
      status: "active",
      currentRoundIndex: 0,
      currentRoundStatus: "active",
      currentRoundStartedAt: now,
      currentRoundExpiresAt: expires,
      totalScore: 0,
      roundsStateJson: [],
    });

    const roundResult = {
      roundIndex: 0,
      promptId: "prompt-0",
      promptTitle: "Prompt 0",
      status: "locked" as const,
      entityId: "card-bash",
      entityName: "Bash",
      rarityTier: "rare" as const,
      pointsAwarded: 1125,
      effectiveRate: 0.1,
      matchType: "exact" as const,
      lockedAt: now.toISOString(),
    };

    const responses = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        storage.sessionRepo.saveGuessEventAndUpdateSession({
          guessEvent: {
            id: `evt-${i}`,
            sessionId: "sess-1",
            roundIndex: 0,
            idempotencyKey: "idem-key-shared",
            rawInput: "Bash",
            matchedEntityId: "card-bash",
            outcome: "valid",
            pointsAwarded: 1125,
            effectiveRate: 0.1,
            rarityTier: "rare",
            responseJson: { outcome: "valid", pointsAwarded: 1125 },
          },
          sessionUpdate: {
            id: "sess-1",
            status: "active",
            currentRoundIndex: 0,
            currentRoundStatus: "revealed",
            currentRoundStartedAt: now,
            currentRoundExpiresAt: expires,
            totalScore: 1125,
            roundsStateJson: [roundResult],
            completedAt: null,
          },
        }),
      ),
    );

    const appliedCount = responses.filter((r) => r.applied).length;
    const replayedCount = responses.filter((r) => !r.applied).length;
    expect(appliedCount).toBe(1);
    expect(replayedCount).toBe(49);

    const replayed =
      await storage.sessionRepo.getIdempotentResponse("idem-key-shared");
    expect(replayed).not.toBeNull();
    expect(replayed?.responseJson).toEqual({
      outcome: "valid",
      pointsAwarded: 1125,
    });

    const session = await storage.sessionRepo.getSessionById("sess-1");
    expect(session?.totalScore).toBe(1125);
    expect(session?.roundsStateJson).toHaveLength(1);
    expect(session?.currentRoundStatus).toBe("revealed");

    await storage.close();
  });

  it("enforces daily uniqueness while allowing archive replayability and tracking progress", async () => {
    const storage = createInMemoryStorage();
    const now = new Date();
    const expires = new Date(now.getTime() + 30_000);

    await storage.sessionRepo.createSession({
      id: "daily-1",
      playerTokenHash: "player-a",
      puzzleId: "puzzle-daily-1",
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
        id: "daily-2",
        playerTokenHash: "player-a",
        puzzleId: "puzzle-daily-1",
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

    const foundDaily = await storage.sessionRepo.findDailySession(
      "player-a",
      "puzzle-daily-1",
    );
    expect(foundDaily?.id).toBe("daily-1");

    // Archive sessions allow multiple runs for the same player + puzzle.
    await storage.sessionRepo.createSession({
      id: "arch-1",
      playerTokenHash: "player-a",
      puzzleId: "puzzle-archive-1",
      mode: "archive",
      status: "completed",
      currentRoundIndex: 6,
      currentRoundStatus: "revealed",
      currentRoundStartedAt: now,
      currentRoundExpiresAt: expires,
      totalScore: 4200,
      roundsStateJson: [],
      completedAt: now,
    });

    await storage.sessionRepo.createSession({
      id: "arch-2",
      playerTokenHash: "player-a",
      puzzleId: "puzzle-archive-1",
      mode: "archive",
      status: "completed",
      currentRoundIndex: 6,
      currentRoundStatus: "revealed",
      currentRoundStartedAt: now,
      currentRoundExpiresAt: expires,
      totalScore: 7100,
      roundsStateJson: [],
      completedAt: now,
    });

    await storage.sessionRepo.createSession({
      id: "arch-3-incomplete",
      playerTokenHash: "player-a",
      puzzleId: "puzzle-archive-1",
      mode: "archive",
      status: "active",
      currentRoundIndex: 1,
      currentRoundStatus: "active",
      currentRoundStartedAt: now,
      currentRoundExpiresAt: expires,
      totalScore: 9999,
      roundsStateJson: [],
    });

    const progress =
      await storage.sessionRepo.listPlayerArchiveProgress("player-a");
    expect(progress).toEqual([
      {
        puzzleId: "puzzle-archive-1",
        bestScore: 7100,
        completedCount: 2,
      },
    ]);

    await storage.close();
  });

  it("collects and deduplicates scores and queries daily/archive puzzles via seedDatabase", async () => {
    const previousStorage = process.env.SPIRILLION_STORAGE;
    process.env.SPIRILLION_STORAGE = "memory";
    const storage = createStorageFromEnv();

    try {
      const snapshot = makeTestCatalogSnapshot();
      const firstSeed = await seedDatabase(storage, snapshot, {
        dailyDate: "2026-12-02",
      });
      const secondSeed = await seedDatabase(storage, snapshot, {
        dailyDate: "2026-12-02",
      });

      expect(firstSeed).toEqual({
        snapshotVersion: "beta-test-v1",
        puzzlesUpserted: 2,
      });
      expect(secondSeed).toEqual(firstSeed);

      const latestSnapshot =
        await storage.catalogRepo.getLatestCatalogSnapshot();
      expect(latestSnapshot?.version).toBe("beta-test-v1");

      const daily = await storage.catalogRepo.getDailyPuzzleByDate("2026-12-02");
      expect(daily?.id).toBe("puzzle-daily-1");
      expect(await storage.catalogRepo.getDailyPuzzleByDate("2026-12-03")).toBeNull();

      const bySlug = await storage.catalogRepo.getPuzzleBySlug(
        "archive-ironclad-1",
      );
      expect(bySlug?.id).toBe("puzzle-archive-1");

      const archives = await storage.catalogRepo.listPuzzles("archive");
      expect(archives).toHaveLength(1);

      await Promise.all([
        storage.statsStore.recordCompletedScore("puzzle-daily-1", "s1", 5000),
        storage.statsStore.recordCompletedScore("puzzle-daily-1", "s2", 7500),
        storage.statsStore.recordCompletedScore("puzzle-daily-1", "s3", 3200),
        storage.statsStore.recordCompletedScore("puzzle-daily-1", "s1", 5400),
      ]);

      const scores = await storage.statsStore.getPuzzleScores("puzzle-daily-1");
      expect(scores).toEqual([3200, 5400, 7500]);
    } finally {
      if (previousStorage === undefined) {
        delete process.env.SPIRILLION_STORAGE;
      } else {
        process.env.SPIRILLION_STORAGE = previousStorage;
      }
      await storage.close();
    }
  });

  it("upserts run feedback per session, computes puzzle average ratings, and lists feedback", async () => {
    const storage = createInMemoryStorage();

    const initialStats = await storage.feedbackRepo.getPuzzleRatingStats("puz-1");
    expect(initialStats).toEqual({ averageRating: null, ratingCount: 0 });

    const first = await storage.feedbackRepo.upsertFeedback({
      id: "fb-1",
      sessionId: "sess-1",
      puzzleId: "puz-1",
      playerTokenHash: "player-a",
      rating: 5,
      suggestionText: "Name a 0-cost card",
    });
    expect(first.rating).toBe(5);
    expect(first.status).toBe("new");

    // Updating the same session overwrites rating/suggestion without duplicating
    const updated = await storage.feedbackRepo.upsertFeedback({
      id: "fb-ignored",
      sessionId: "sess-1",
      puzzleId: "puz-1",
      playerTokenHash: "player-a",
      rating: 4,
      suggestionText: "Name a 0-cost Attack card",
    });
    expect(updated.id).toBe("fb-1");
    expect(updated.rating).toBe(4);
    expect(updated.suggestionText).toBe("Name a 0-cost Attack card");

    await storage.feedbackRepo.upsertFeedback({
      id: "fb-2",
      sessionId: "sess-2",
      puzzleId: "puz-1",
      playerTokenHash: "player-b",
      rating: 5,
      suggestionText: null,
    });

    const stats = await storage.feedbackRepo.getPuzzleRatingStats("puz-1");
    expect(stats).toEqual({ averageRating: 4.5, ratingCount: 2 });

    const all = await storage.feedbackRepo.listFeedback({ limit: 10 });
    expect(all).toHaveLength(2);
    expect(await storage.feedbackRepo.getFeedbackBySessionId("sess-1")).toMatchObject({
      rating: 4,
      suggestionText: "Name a 0-cost Attack card",
    });

    await storage.close();
  });
});
