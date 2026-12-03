import type {
  FeedbackStatus,
  GameMode,
  LockedRoundResult,
} from "@spirillion/shared";
import {
  DuplicateDailySessionError,
  SessionNotFoundError,
  type CatalogRepository,
  type CreateSessionInput,
  type FeedbackRepository,
  type PlayerArchiveProgress,
  type RateLimitResult,
  type RateLimiter,
  type RarityStatsStore,
  type RoundAllGuessCounts,
  type RoundEntityStats,
  type SaveGuessEventParams,
  type SaveGuessEventResult,
  type SessionRepository,
  type StorageBundle,
  type StoredCatalogSnapshotRecord,
  type StoredGuessIdempotencyRecord,
  type StoredPuzzleRatingStats,
  type StoredPuzzleRecord,
  type StoredRunFeedbackRecord,
  type StoredSessionRecord,
  type UpdateSessionInput,
  type UpsertCatalogSnapshotInput,
  type UpsertPuzzleInput,
  type UpsertRunFeedbackInput,
} from "../ports.js";

function cloneRoundResults(rounds: LockedRoundResult[]): LockedRoundResult[] {
  return rounds.map((round) => ({ ...round }));
}

function cloneSession(session: StoredSessionRecord): StoredSessionRecord {
  return {
    ...session,
    currentRoundStartedAt: new Date(session.currentRoundStartedAt.getTime()),
    currentRoundExpiresAt: new Date(session.currentRoundExpiresAt.getTime()),
    startedAt: new Date(session.startedAt.getTime()),
    completedAt: session.completedAt
      ? new Date(session.completedAt.getTime())
      : null,
    roundsStateJson: cloneRoundResults(session.roundsStateJson),
  };
}

function clonePuzzle(puzzle: StoredPuzzleRecord): StoredPuzzleRecord {
  return {
    ...puzzle,
    roundsJson: structuredClone(puzzle.roundsJson),
    createdAt: new Date(puzzle.createdAt.getTime()),
  };
}

function cloneSnapshot(
  snapshot: StoredCatalogSnapshotRecord,
): StoredCatalogSnapshotRecord {
  return {
    ...snapshot,
    payloadJson: structuredClone(snapshot.payloadJson),
    createdAt: new Date(snapshot.createdAt.getTime()),
  };
}

function cloneGuessEvent(
  event: StoredGuessIdempotencyRecord,
): StoredGuessIdempotencyRecord {
  return {
    ...event,
    responseJson: structuredClone(event.responseJson),
    createdAt: new Date(event.createdAt.getTime()),
  };
}

export class InMemoryCatalogRepository implements CatalogRepository {
  private readonly snapshots = new Map<string, StoredCatalogSnapshotRecord>();
  private latestSnapshotVersion: string | null = null;
  private readonly puzzles = new Map<string, StoredPuzzleRecord>();

  async upsertCatalogSnapshot(
    snapshot: UpsertCatalogSnapshotInput,
  ): Promise<StoredCatalogSnapshotRecord> {
    const existing = this.snapshots.get(snapshot.version);
    const record: StoredCatalogSnapshotRecord = {
      version: snapshot.version,
      branch: snapshot.branch,
      patchVersion: snapshot.patchVersion,
      payloadHash: snapshot.payloadHash,
      payloadJson: structuredClone(snapshot.payloadJson),
      createdAt: existing ? new Date(existing.createdAt.getTime()) : new Date(),
    };
    this.snapshots.set(record.version, record);
    this.latestSnapshotVersion = record.version;
    return cloneSnapshot(record);
  }

  async getLatestCatalogSnapshot(): Promise<StoredCatalogSnapshotRecord | null> {
    if (this.snapshots.size === 0) {
      return null;
    }

    let latest: StoredCatalogSnapshotRecord | null = null;
    for (const candidate of this.snapshots.values()) {
      if (
        !latest ||
        candidate.createdAt.getTime() > latest.createdAt.getTime() ||
        (candidate.createdAt.getTime() === latest.createdAt.getTime() &&
          candidate.version === this.latestSnapshotVersion)
      ) {
        latest = candidate;
      }
    }
    return latest ? cloneSnapshot(latest) : null;
  }

  async upsertPuzzles(
    inputs: UpsertPuzzleInput[],
  ): Promise<StoredPuzzleRecord[]> {
    const results: StoredPuzzleRecord[] = [];
    for (const input of inputs) {
      const existing = this.puzzles.get(input.id);
      const record: StoredPuzzleRecord = {
        id: input.id,
        slug: input.slug,
        title: input.title,
        description: input.description,
        mode: input.mode,
        scheduledDate: input.scheduledDate,
        branch: input.branch,
        patchVersion: input.patchVersion,
        catalogVersion: input.catalogVersion,
        roundsJson: structuredClone(input.roundsJson),
        createdAt: existing ? new Date(existing.createdAt.getTime()) : new Date(),
      };
      this.puzzles.set(record.id, record);
      results.push(clonePuzzle(record));
    }
    return results;
  }

  async createPuzzleIfAbsent(
    input: UpsertPuzzleInput,
  ): Promise<StoredPuzzleRecord> {
    const existing = this.puzzles.get(input.id);
    if (existing) {
      return clonePuzzle(existing);
    }
    const [created] = await this.upsertPuzzles([input]);
    return created!;
  }

  async listPuzzles(mode?: GameMode): Promise<StoredPuzzleRecord[]> {
    const all = Array.from(this.puzzles.values()).filter((p) =>
      mode ? p.mode === mode : true,
    );
    all.sort((a, b) => {
      const dateA = a.scheduledDate ?? "";
      const dateB = b.scheduledDate ?? "";
      if (dateA !== dateB) {
        return dateB.localeCompare(dateA);
      }
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
    return all.map(clonePuzzle);
  }

  async getPuzzleById(id: string): Promise<StoredPuzzleRecord | null> {
    const found = this.puzzles.get(id);
    return found ? clonePuzzle(found) : null;
  }

  async getPuzzleBySlug(slug: string): Promise<StoredPuzzleRecord | null> {
    for (const puzzle of this.puzzles.values()) {
      if (puzzle.slug === slug) {
        return clonePuzzle(puzzle);
      }
    }
    return null;
  }

  async getDailyPuzzleByDate(
    utcDate: string,
  ): Promise<StoredPuzzleRecord | null> {
    for (const puzzle of this.puzzles.values()) {
      if (puzzle.mode === "daily" && puzzle.scheduledDate === utcDate) {
        return clonePuzzle(puzzle);
      }
    }
    return null;
  }
}

export class InMemorySessionRepository implements SessionRepository {
  private readonly sessions = new Map<string, StoredSessionRecord>();
  private readonly dailyIndex = new Map<string, string>();
  private readonly guessEventsByKey = new Map<
    string,
    StoredGuessIdempotencyRecord
  >();

  private static dailyKey(playerTokenHash: string, puzzleId: string): string {
    return `${playerTokenHash}::${puzzleId}`;
  }

  async createSession(
    input: CreateSessionInput,
  ): Promise<StoredSessionRecord> {
    if (input.mode === "daily") {
      const key = InMemorySessionRepository.dailyKey(
        input.playerTokenHash,
        input.puzzleId,
      );
      if (this.dailyIndex.has(key)) {
        throw new DuplicateDailySessionError(
          input.playerTokenHash,
          input.puzzleId,
        );
      }
      this.dailyIndex.set(key, input.id);
    }

    const record: StoredSessionRecord = {
      id: input.id,
      playerTokenHash: input.playerTokenHash,
      puzzleId: input.puzzleId,
      mode: input.mode,
      status: input.status,
      currentRoundIndex: input.currentRoundIndex,
      currentRoundStatus: input.currentRoundStatus,
      currentRoundStartedAt: new Date(input.currentRoundStartedAt.getTime()),
      currentRoundExpiresAt: new Date(input.currentRoundExpiresAt.getTime()),
      totalScore: input.totalScore,
      roundsStateJson: cloneRoundResults(input.roundsStateJson),
      startedAt: input.startedAt
        ? new Date(input.startedAt.getTime())
        : new Date(),
      completedAt: input.completedAt
        ? new Date(input.completedAt.getTime())
        : null,
    };

    this.sessions.set(record.id, record);
    return cloneSession(record);
  }

  async getSessionById(id: string): Promise<StoredSessionRecord | null> {
    const found = this.sessions.get(id);
    return found ? cloneSession(found) : null;
  }

  async findDailySession(
    playerTokenHash: string,
    puzzleId: string,
  ): Promise<StoredSessionRecord | null> {
    const sessionId = this.dailyIndex.get(
      InMemorySessionRepository.dailyKey(playerTokenHash, puzzleId),
    );
    if (!sessionId) {
      return null;
    }
    const found = this.sessions.get(sessionId);
    return found ? cloneSession(found) : null;
  }

  async listPlayerArchiveProgress(
    playerTokenHash: string,
  ): Promise<PlayerArchiveProgress[]> {
    const byPuzzle = new Map<
      string,
      { bestScore: number | null; completedCount: number }
    >();

    for (const session of this.sessions.values()) {
      if (
        session.playerTokenHash !== playerTokenHash ||
        session.mode !== "archive" ||
        session.status !== "completed"
      ) {
        continue;
      }

      const existing = byPuzzle.get(session.puzzleId);
      if (!existing) {
        byPuzzle.set(session.puzzleId, {
          bestScore: session.totalScore,
          completedCount: 1,
        });
      } else {
        existing.completedCount += 1;
        existing.bestScore =
          existing.bestScore === null
            ? session.totalScore
            : Math.max(existing.bestScore, session.totalScore);
      }
    }

    return Array.from(byPuzzle.entries()).map(([puzzleId, stats]) => ({
      puzzleId,
      bestScore: stats.bestScore,
      completedCount: stats.completedCount,
    }));
  }

  async updateSession(
    input: UpdateSessionInput,
  ): Promise<StoredSessionRecord> {
    const existing = this.sessions.get(input.id);
    if (!existing) {
      throw new SessionNotFoundError(input.id);
    }

    const updated: StoredSessionRecord = {
      ...existing,
      status: input.status,
      currentRoundIndex: input.currentRoundIndex,
      currentRoundStatus: input.currentRoundStatus,
      currentRoundStartedAt: new Date(input.currentRoundStartedAt.getTime()),
      currentRoundExpiresAt: new Date(input.currentRoundExpiresAt.getTime()),
      totalScore: input.totalScore,
      roundsStateJson: cloneRoundResults(input.roundsStateJson),
      completedAt: input.completedAt
        ? new Date(input.completedAt.getTime())
        : null,
    };

    this.sessions.set(updated.id, updated);
    return cloneSession(updated);
  }

  async getIdempotentResponse(
    idempotencyKey: string,
  ): Promise<StoredGuessIdempotencyRecord | null> {
    const found = this.guessEventsByKey.get(idempotencyKey);
    return found ? cloneGuessEvent(found) : null;
  }

  async saveGuessEventAndUpdateSession(
    params: SaveGuessEventParams,
  ): Promise<SaveGuessEventResult> {
    const currentSession = this.sessions.get(params.guessEvent.sessionId);
    if (!currentSession) {
      throw new SessionNotFoundError(params.guessEvent.sessionId);
    }

    const existingEvent = this.guessEventsByKey.get(
      params.guessEvent.idempotencyKey,
    );
    if (existingEvent) {
      return {
        applied: false,
        guessEvent: cloneGuessEvent(existingEvent),
        session: cloneSession(currentSession),
      };
    }

    const savedEvent: StoredGuessIdempotencyRecord = {
      id: params.guessEvent.id,
      sessionId: params.guessEvent.sessionId,
      roundIndex: params.guessEvent.roundIndex,
      idempotencyKey: params.guessEvent.idempotencyKey,
      rawInput: params.guessEvent.rawInput,
      matchedEntityId: params.guessEvent.matchedEntityId,
      outcome: params.guessEvent.outcome,
      pointsAwarded: params.guessEvent.pointsAwarded,
      effectiveRate: params.guessEvent.effectiveRate,
      rarityTier: params.guessEvent.rarityTier,
      responseJson: structuredClone(params.guessEvent.responseJson),
      createdAt: new Date(),
    };
    this.guessEventsByKey.set(savedEvent.idempotencyKey, savedEvent);

    let nextSession = currentSession;
    if (params.sessionUpdate) {
      if (params.sessionUpdate.id !== currentSession.id) {
        throw new SessionNotFoundError(params.sessionUpdate.id);
      }
      nextSession = {
        ...currentSession,
        status: params.sessionUpdate.status,
        currentRoundIndex: params.sessionUpdate.currentRoundIndex,
        currentRoundStatus: params.sessionUpdate.currentRoundStatus,
        currentRoundStartedAt: new Date(
          params.sessionUpdate.currentRoundStartedAt.getTime(),
        ),
        currentRoundExpiresAt: new Date(
          params.sessionUpdate.currentRoundExpiresAt.getTime(),
        ),
        totalScore: params.sessionUpdate.totalScore,
        roundsStateJson: cloneRoundResults(
          params.sessionUpdate.roundsStateJson,
        ),
        completedAt: params.sessionUpdate.completedAt
          ? new Date(params.sessionUpdate.completedAt.getTime())
          : null,
      };
      this.sessions.set(nextSession.id, nextSession);
    }

    return {
      applied: true,
      guessEvent: cloneGuessEvent(savedEvent),
      session: cloneSession(nextSession),
    };
  }
}

export class InMemoryRarityStatsStore implements RarityStatsStore {
  private readonly roundPlayers = new Map<string, number>();
  private readonly roundGuessCounts = new Map<string, Map<string, number>>();
  private readonly puzzleScores = new Map<string, Map<string, number>>();

  private static roundKey(puzzleId: string, roundIndex: number): string {
    return `${puzzleId}::${roundIndex}`;
  }

  async getRoundStats(
    puzzleId: string,
    roundIndex: number,
    entityId: string,
  ): Promise<RoundEntityStats> {
    const key = InMemoryRarityStatsStore.roundKey(puzzleId, roundIndex);
    const totalPlayers = this.roundPlayers.get(key) ?? 0;
    const entityGuessCount = this.roundGuessCounts.get(key)?.get(entityId) ?? 0;
    return { totalPlayers, entityGuessCount };
  }

  async getAllRoundGuessCounts(
    puzzleId: string,
    roundIndex: number,
  ): Promise<RoundAllGuessCounts> {
    const key = InMemoryRarityStatsStore.roundKey(puzzleId, roundIndex);
    const totalPlayers = this.roundPlayers.get(key) ?? 0;
    const countsMap = this.roundGuessCounts.get(key);
    const guessCounts: Record<string, number> = {};
    if (countsMap) {
      for (const [entityId, count] of countsMap.entries()) {
        guessCounts[entityId] = count;
      }
    }
    return { totalPlayers, guessCounts };
  }

  async recordRoundHit(
    puzzleId: string,
    roundIndex: number,
    entityId: string | null,
  ): Promise<RoundEntityStats> {
    const key = InMemoryRarityStatsStore.roundKey(puzzleId, roundIndex);
    const totalPlayers = (this.roundPlayers.get(key) ?? 0) + 1;
    this.roundPlayers.set(key, totalPlayers);

    if (entityId === null) {
      return { totalPlayers, entityGuessCount: 0 };
    }

    let counts = this.roundGuessCounts.get(key);
    if (!counts) {
      counts = new Map<string, number>();
      this.roundGuessCounts.set(key, counts);
    }
    const entityGuessCount = (counts.get(entityId) ?? 0) + 1;
    counts.set(entityId, entityGuessCount);

    return { totalPlayers, entityGuessCount };
  }

  async recordCompletedScore(
    puzzleId: string,
    sessionId: string,
    totalScore: number,
  ): Promise<void> {
    let scores = this.puzzleScores.get(puzzleId);
    if (!scores) {
      scores = new Map<string, number>();
      this.puzzleScores.set(puzzleId, scores);
    }
    scores.set(sessionId, totalScore);
  }

  async getPuzzleScores(puzzleId: string): Promise<number[]> {
    const scores = this.puzzleScores.get(puzzleId);
    if (!scores) {
      return [];
    }
    return Array.from(scores.values()).sort((a, b) => a - b);
  }
}

function cloneFeedback(
  record: StoredRunFeedbackRecord,
): StoredRunFeedbackRecord {
  return {
    ...record,
    createdAt: new Date(record.createdAt.getTime()),
    updatedAt: new Date(record.updatedAt.getTime()),
  };
}

export class InMemoryFeedbackRepository implements FeedbackRepository {
  private readonly bySessionId = new Map<string, StoredRunFeedbackRecord>();

  async upsertFeedback(
    input: UpsertRunFeedbackInput,
  ): Promise<StoredRunFeedbackRecord> {
    const now = new Date();
    const existing = this.bySessionId.get(input.sessionId);
    const record: StoredRunFeedbackRecord = existing
      ? {
          ...existing,
          rating: input.rating,
          suggestionText: input.suggestionText,
          updatedAt: now,
        }
      : {
          id: input.id,
          sessionId: input.sessionId,
          puzzleId: input.puzzleId,
          playerTokenHash: input.playerTokenHash,
          rating: input.rating,
          suggestionText: input.suggestionText,
          status: "new",
          createdAt: now,
          updatedAt: now,
        };

    this.bySessionId.set(input.sessionId, record);
    return cloneFeedback(record);
  }

  async getFeedbackBySessionId(
    sessionId: string,
  ): Promise<StoredRunFeedbackRecord | null> {
    const found = this.bySessionId.get(sessionId);
    return found ? cloneFeedback(found) : null;
  }

  async getPuzzleRatingStats(
    puzzleId: string,
  ): Promise<StoredPuzzleRatingStats> {
    let sum = 0;
    let ratingCount = 0;
    for (const record of this.bySessionId.values()) {
      if (record.puzzleId === puzzleId && record.rating !== null) {
        sum += record.rating;
        ratingCount += 1;
      }
    }
    const averageRating =
      ratingCount > 0 ? Math.round((sum / ratingCount) * 100) / 100 : null;
    return { averageRating, ratingCount };
  }

  async listFeedback(options?: {
    limit?: number;
    status?: FeedbackStatus;
  }): Promise<StoredRunFeedbackRecord[]> {
    const limit = Math.min(500, Math.max(1, options?.limit ?? 100));
    const items = Array.from(this.bySessionId.values()).filter((record) =>
      options?.status ? record.status === options.status : true,
    );
    items.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    return items.slice(0, limit).map(cloneFeedback);
  }

  async updateFeedbackStatus(
    id: string,
    status: FeedbackStatus,
  ): Promise<StoredRunFeedbackRecord | null> {
    for (const [sessionId, record] of this.bySessionId.entries()) {
      if (record.id === id) {
        const updated: StoredRunFeedbackRecord = {
          ...record,
          status,
          updatedAt: new Date(),
        };
        this.bySessionId.set(sessionId, updated);
        return cloneFeedback(updated);
      }
    }
    return null;
  }
}

class InMemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxKeys = 5_000;

  async consume(
    key: string,
    limit: number,
    windowMs: number,
    nowMs = Date.now(),
  ): Promise<RateLimitResult> {
    const cutoff = nowMs - windowMs;
    const existing = this.buckets.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= limit) {
      this.buckets.set(key, recent);
      const oldest = recent[0] ?? nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    recent.push(nowMs);
    this.buckets.set(key, recent);

    if (this.buckets.size > this.maxKeys) {
      for (const [k, timestamps] of this.buckets.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          this.buckets.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - recent.length),
      retryAfterSec: 0,
    };
  }
}

export function createInMemoryStorage(): StorageBundle {
  return {
    catalogRepo: new InMemoryCatalogRepository(),
    sessionRepo: new InMemorySessionRepository(),
    statsStore: new InMemoryRarityStatsStore(),
    feedbackRepo: new InMemoryFeedbackRepository(),
    rateLimiter: new InMemoryRateLimiter(),
    async ping() {
      return {
        storage: "memory",
        postgres: true,
        redis: true,
      };
    },
    async close() {
      // No external resources to close for in-memory storage.
    },
  };
}
