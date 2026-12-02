import { and, count, eq, max } from "drizzle-orm";
import { gameSessions, guessEvents } from "../schema.js";
import {
  DuplicateDailySessionError,
  SessionNotFoundError,
  type CreateSessionInput,
  type PlayerArchiveProgress,
  type SaveGuessEventParams,
  type SaveGuessEventResult,
  type SessionRepository,
  type StoredGuessIdempotencyRecord,
  type StoredSessionRecord,
  type UpdateSessionInput,
} from "../ports.js";
import type { PostgresDb } from "./postgres-catalog.js";

function toSessionRecord(
  row: typeof gameSessions.$inferSelect,
): StoredSessionRecord {
  return {
    id: row.id,
    playerTokenHash: row.playerTokenHash,
    puzzleId: row.puzzleId,
    mode: row.mode,
    status: row.status,
    currentRoundIndex: row.currentRoundIndex,
    currentRoundStatus: row.currentRoundStatus,
    currentRoundStartedAt: row.currentRoundStartedAt,
    currentRoundExpiresAt: row.currentRoundExpiresAt,
    totalScore: row.totalScore,
    roundsStateJson: row.roundsStateJson,
    startedAt: row.startedAt,
    completedAt: row.completedAt ?? null,
  };
}

function toGuessEventRecord(
  row: typeof guessEvents.$inferSelect,
): StoredGuessIdempotencyRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    roundIndex: row.roundIndex,
    idempotencyKey: row.idempotencyKey,
    rawInput: row.rawInput,
    matchedEntityId: row.matchedEntityId ?? null,
    outcome: row.outcome,
    pointsAwarded: row.pointsAwarded,
    effectiveRate: row.effectiveRate ?? null,
    rarityTier: row.rarityTier ?? null,
    responseJson: row.responseJson,
    createdAt: row.createdAt,
  };
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const err = error as { code?: string; cause?: { code?: string } };
  return err.code === "23505" || err.cause?.code === "23505";
}

export class PostgresSessionRepository implements SessionRepository {
  constructor(private readonly db: PostgresDb) {}

  async createSession(
    input: CreateSessionInput,
  ): Promise<StoredSessionRecord> {
    try {
      const [row] = await this.db
        .insert(gameSessions)
        .values({
          id: input.id,
          playerTokenHash: input.playerTokenHash,
          puzzleId: input.puzzleId,
          mode: input.mode,
          status: input.status,
          currentRoundIndex: input.currentRoundIndex,
          currentRoundStatus: input.currentRoundStatus,
          currentRoundStartedAt: input.currentRoundStartedAt,
          currentRoundExpiresAt: input.currentRoundExpiresAt,
          totalScore: input.totalScore,
          roundsStateJson: input.roundsStateJson,
          startedAt: input.startedAt ?? new Date(),
          completedAt: input.completedAt ?? null,
        })
        .returning();

      if (!row) {
        throw new Error(`Failed to create game session ${input.id}`);
      }
      return toSessionRecord(row);
    } catch (error) {
      if (input.mode === "daily" && isUniqueViolation(error)) {
        throw new DuplicateDailySessionError(
          input.playerTokenHash,
          input.puzzleId,
        );
      }
      throw error;
    }
  }

  async getSessionById(id: string): Promise<StoredSessionRecord | null> {
    const [row] = await this.db
      .select()
      .from(gameSessions)
      .where(eq(gameSessions.id, id))
      .limit(1);

    return row ? toSessionRecord(row) : null;
  }

  async findDailySession(
    playerTokenHash: string,
    puzzleId: string,
  ): Promise<StoredSessionRecord | null> {
    const [row] = await this.db
      .select()
      .from(gameSessions)
      .where(
        and(
          eq(gameSessions.playerTokenHash, playerTokenHash),
          eq(gameSessions.puzzleId, puzzleId),
          eq(gameSessions.mode, "daily"),
        ),
      )
      .limit(1);

    return row ? toSessionRecord(row) : null;
  }

  async listPlayerArchiveProgress(
    playerTokenHash: string,
  ): Promise<PlayerArchiveProgress[]> {
    const rows = await this.db
      .select({
        puzzleId: gameSessions.puzzleId,
        bestScore: max(gameSessions.totalScore),
        completedCount: count(gameSessions.id),
      })
      .from(gameSessions)
      .where(
        and(
          eq(gameSessions.playerTokenHash, playerTokenHash),
          eq(gameSessions.mode, "archive"),
          eq(gameSessions.status, "completed"),
        ),
      )
      .groupBy(gameSessions.puzzleId);

    return rows.map((row) => ({
      puzzleId: row.puzzleId,
      bestScore: row.bestScore === null ? null : Number(row.bestScore),
      completedCount: Number(row.completedCount),
    }));
  }

  async updateSession(
    input: UpdateSessionInput,
  ): Promise<StoredSessionRecord> {
    const [row] = await this.db
      .update(gameSessions)
      .set({
        status: input.status,
        currentRoundIndex: input.currentRoundIndex,
        currentRoundStatus: input.currentRoundStatus,
        currentRoundStartedAt: input.currentRoundStartedAt,
        currentRoundExpiresAt: input.currentRoundExpiresAt,
        totalScore: input.totalScore,
        roundsStateJson: input.roundsStateJson,
        completedAt: input.completedAt,
      })
      .where(eq(gameSessions.id, input.id))
      .returning();

    if (!row) {
      throw new SessionNotFoundError(input.id);
    }
    return toSessionRecord(row);
  }

  async getIdempotentResponse(
    idempotencyKey: string,
  ): Promise<StoredGuessIdempotencyRecord | null> {
    const [row] = await this.db
      .select()
      .from(guessEvents)
      .where(eq(guessEvents.idempotencyKey, idempotencyKey))
      .limit(1);

    return row ? toGuessEventRecord(row) : null;
  }

  async saveGuessEventAndUpdateSession(
    params: SaveGuessEventParams,
  ): Promise<SaveGuessEventResult> {
    return this.db.transaction(async (tx) => {
      const [lockedSession] = await tx
        .select()
        .from(gameSessions)
        .where(eq(gameSessions.id, params.guessEvent.sessionId))
        .for("update");

      if (!lockedSession) {
        throw new SessionNotFoundError(params.guessEvent.sessionId);
      }

      const [inserted] = await tx
        .insert(guessEvents)
        .values({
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
          responseJson: params.guessEvent.responseJson,
        })
        .onConflictDoNothing({ target: guessEvents.idempotencyKey })
        .returning();

      if (!inserted) {
        const [existingEvent] = await tx
          .select()
          .from(guessEvents)
          .where(
            eq(guessEvents.idempotencyKey, params.guessEvent.idempotencyKey),
          )
          .limit(1);

        if (!existingEvent) {
          throw new Error(
            `Idempotency conflict without existing record for key ${params.guessEvent.idempotencyKey}`,
          );
        }

        return {
          applied: false,
          guessEvent: toGuessEventRecord(existingEvent),
          session: toSessionRecord(lockedSession),
        };
      }

      let nextSession = lockedSession;
      if (params.sessionUpdate) {
        if (params.sessionUpdate.id !== lockedSession.id) {
          throw new SessionNotFoundError(params.sessionUpdate.id);
        }
        const [updated] = await tx
          .update(gameSessions)
          .set({
            status: params.sessionUpdate.status,
            currentRoundIndex: params.sessionUpdate.currentRoundIndex,
            currentRoundStatus: params.sessionUpdate.currentRoundStatus,
            currentRoundStartedAt: params.sessionUpdate.currentRoundStartedAt,
            currentRoundExpiresAt: params.sessionUpdate.currentRoundExpiresAt,
            totalScore: params.sessionUpdate.totalScore,
            roundsStateJson: params.sessionUpdate.roundsStateJson,
            completedAt: params.sessionUpdate.completedAt,
          })
          .where(eq(gameSessions.id, params.sessionUpdate.id))
          .returning();

        if (!updated) {
          throw new SessionNotFoundError(params.sessionUpdate.id);
        }
        nextSession = updated;
      }

      return {
        applied: true,
        guessEvent: toGuessEventRecord(inserted),
        session: toSessionRecord(nextSession),
      };
    });
  }
}
