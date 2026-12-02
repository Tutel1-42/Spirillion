import { sql } from "drizzle-orm";
import type Redis from "ioredis";
import { puzzleEntityStats, puzzlePlayerCounts } from "../schema.js";
import type {
  RarityStatsStore,
  RoundAllGuessCounts,
  RoundEntityStats,
} from "../ports.js";
import type { PostgresDb } from "./postgres-catalog.js";

export interface RedisRarityStatsStoreOptions {
  db?: PostgresDb;
}

export class RedisRarityStatsStore implements RarityStatsStore {
  private readonly db?: PostgresDb;

  constructor(
    private readonly redis: Redis,
    options?: RedisRarityStatsStoreOptions,
  ) {
    this.db = options?.db;
  }

  static playersKey(puzzleId: string, roundIndex: number): string {
    return `spirillion:puzzle:${puzzleId}:r:${roundIndex}:players`;
  }

  static guessesKey(puzzleId: string, roundIndex: number): string {
    return `spirillion:puzzle:${puzzleId}:r:${roundIndex}:guesses`;
  }

  static scoresKey(puzzleId: string): string {
    return `spirillion:puzzle:${puzzleId}:scores`;
  }

  async getRoundStats(
    puzzleId: string,
    roundIndex: number,
    entityId: string,
  ): Promise<RoundEntityStats> {
    const [playersRaw, countRaw] = await Promise.all([
      this.redis.get(RedisRarityStatsStore.playersKey(puzzleId, roundIndex)),
      this.redis.hget(
        RedisRarityStatsStore.guessesKey(puzzleId, roundIndex),
        entityId,
      ),
    ]);

    return {
      totalPlayers: playersRaw ? Number.parseInt(playersRaw, 10) || 0 : 0,
      entityGuessCount: countRaw ? Number.parseInt(countRaw, 10) || 0 : 0,
    };
  }

  async getAllRoundGuessCounts(
    puzzleId: string,
    roundIndex: number,
  ): Promise<RoundAllGuessCounts> {
    const [playersRaw, hash] = await Promise.all([
      this.redis.get(RedisRarityStatsStore.playersKey(puzzleId, roundIndex)),
      this.redis.hgetall(
        RedisRarityStatsStore.guessesKey(puzzleId, roundIndex),
      ),
    ]);

    const guessCounts: Record<string, number> = {};
    for (const [entityId, rawCount] of Object.entries(hash)) {
      guessCounts[entityId] = Number.parseInt(rawCount, 10) || 0;
    }

    return {
      totalPlayers: playersRaw ? Number.parseInt(playersRaw, 10) || 0 : 0,
      guessCounts,
    };
  }

  async recordRoundHit(
    puzzleId: string,
    roundIndex: number,
    entityId: string | null,
  ): Promise<RoundEntityStats> {
    const pKey = RedisRarityStatsStore.playersKey(puzzleId, roundIndex);
    const gKey = RedisRarityStatsStore.guessesKey(puzzleId, roundIndex);

    const tx = this.redis.multi();
    tx.incr(pKey);
    if (entityId !== null) {
      tx.hincrby(gKey, entityId, 1);
    }

    const execResult = await tx.exec();
    if (!execResult) {
      throw new Error("Redis transaction failed in recordRoundHit");
    }

    const [playersErr, playersVal] = execResult[0] ?? [null, 0];
    if (playersErr) {
      throw playersErr;
    }

    let entityGuessCount = 0;
    if (entityId !== null) {
      const [guessErr, guessVal] = execResult[1] ?? [null, 0];
      if (guessErr) {
        throw guessErr;
      }
      entityGuessCount = Number(guessVal) || 0;
    }

    const totalPlayers = Number(playersVal) || 0;

    if (this.db) {
      await this.mirrorRoundHitToPostgres(puzzleId, roundIndex, entityId);
    }

    return { totalPlayers, entityGuessCount };
  }

  async recordCompletedScore(
    puzzleId: string,
    sessionId: string,
    totalScore: number,
  ): Promise<void> {
    await this.redis.zadd(
      RedisRarityStatsStore.scoresKey(puzzleId),
      totalScore,
      sessionId,
    );
  }

  async getPuzzleScores(puzzleId: string): Promise<number[]> {
    const raw = await this.redis.zrange(
      RedisRarityStatsStore.scoresKey(puzzleId),
      0,
      -1,
      "WITHSCORES",
    );

    const scores: number[] = [];
    for (let i = 1; i < raw.length; i += 2) {
      const parsed = Number(raw[i]);
      if (Number.isFinite(parsed)) {
        scores.push(parsed);
      }
    }
    return scores;
  }

  private async mirrorRoundHitToPostgres(
    puzzleId: string,
    roundIndex: number,
    entityId: string | null,
  ): Promise<void> {
    if (!this.db) {
      return;
    }

    await this.db
      .insert(puzzlePlayerCounts)
      .values({
        puzzleId,
        roundIndex,
        totalPlayers: 1,
      })
      .onConflictDoUpdate({
        target: [puzzlePlayerCounts.puzzleId, puzzlePlayerCounts.roundIndex],
        set: {
          totalPlayers: sql`${puzzlePlayerCounts.totalPlayers} + 1`,
        },
      });

    if (entityId !== null) {
      await this.db
        .insert(puzzleEntityStats)
        .values({
          puzzleId,
          roundIndex,
          entityId,
          guessCount: 1,
        })
        .onConflictDoUpdate({
          target: [
            puzzleEntityStats.puzzleId,
            puzzleEntityStats.roundIndex,
            puzzleEntityStats.entityId,
          ],
          set: {
            guessCount: sql`${puzzleEntityStats.guessCount} + 1`,
            updatedAt: new Date(),
          },
        });
    }
  }
}
