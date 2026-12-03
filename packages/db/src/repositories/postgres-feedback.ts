import { and, avg, count, desc, eq, isNotNull } from "drizzle-orm";
import type { FeedbackStatus } from "@spirillion/shared";
import { runFeedback } from "../schema.js";
import type {
  FeedbackRepository,
  StoredPuzzleRatingStats,
  StoredRunFeedbackRecord,
  UpsertRunFeedbackInput,
} from "../ports.js";
import type { PostgresDb } from "./postgres-catalog.js";

function toFeedbackRecord(
  row: typeof runFeedback.$inferSelect,
): StoredRunFeedbackRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    puzzleId: row.puzzleId,
    playerTokenHash: row.playerTokenHash,
    rating: row.rating ?? null,
    suggestionText: row.suggestionText ?? null,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PostgresFeedbackRepository implements FeedbackRepository {
  constructor(private readonly db: PostgresDb) {}

  async upsertFeedback(
    input: UpsertRunFeedbackInput,
  ): Promise<StoredRunFeedbackRecord> {
    const now = new Date();
    const [row] = await this.db
      .insert(runFeedback)
      .values({
        id: input.id,
        sessionId: input.sessionId,
        puzzleId: input.puzzleId,
        playerTokenHash: input.playerTokenHash,
        rating: input.rating,
        suggestionText: input.suggestionText,
        status: "new",
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: runFeedback.sessionId,
        set: {
          rating: input.rating,
          suggestionText: input.suggestionText,
          updatedAt: now,
        },
      })
      .returning();

    if (!row) {
      throw new Error(
        `Failed to save run feedback for session ${input.sessionId}`,
      );
    }
    return toFeedbackRecord(row);
  }

  async getFeedbackBySessionId(
    sessionId: string,
  ): Promise<StoredRunFeedbackRecord | null> {
    const [row] = await this.db
      .select()
      .from(runFeedback)
      .where(eq(runFeedback.sessionId, sessionId))
      .limit(1);

    return row ? toFeedbackRecord(row) : null;
  }

  async getPuzzleRatingStats(
    puzzleId: string,
  ): Promise<StoredPuzzleRatingStats> {
    const [row] = await this.db
      .select({
        averageRating: avg(runFeedback.rating),
        ratingCount: count(runFeedback.rating),
      })
      .from(runFeedback)
      .where(
        and(eq(runFeedback.puzzleId, puzzleId), isNotNull(runFeedback.rating)),
      );

    const ratingCount = row ? Number(row.ratingCount) : 0;
    const rawAvg =
      row && row.averageRating !== null ? Number(row.averageRating) : null;
    const averageRating =
      ratingCount > 0 && rawAvg !== null && Number.isFinite(rawAvg)
        ? Math.round(rawAvg * 100) / 100
        : null;

    return { averageRating, ratingCount };
  }

  async listFeedback(options?: {
    limit?: number;
    status?: FeedbackStatus;
  }): Promise<StoredRunFeedbackRecord[]> {
    const limit = Math.min(500, Math.max(1, options?.limit ?? 100));
    const baseQuery = this.db.select().from(runFeedback);
    const rows = options?.status
      ? await baseQuery
          .where(eq(runFeedback.status, options.status))
          .orderBy(desc(runFeedback.updatedAt))
          .limit(limit)
      : await baseQuery.orderBy(desc(runFeedback.updatedAt)).limit(limit);

    return rows.map(toFeedbackRecord);
  }

  async updateFeedbackStatus(
    id: string,
    status: FeedbackStatus,
  ): Promise<StoredRunFeedbackRecord | null> {
    const [row] = await this.db
      .update(runFeedback)
      .set({
        status,
        updatedAt: new Date(),
      })
      .where(eq(runFeedback.id, id))
      .returning();

    return row ? toFeedbackRecord(row) : null;
  }
}
