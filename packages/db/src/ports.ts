import type {
  CatalogBranch,
  FeedbackStatus,
  GameMode,
  GuessOutcome,
  LockedRoundResult,
  RarityTier,
  RoundStatus,
  SessionStatus,
} from "@spirillion/shared";

export class DuplicateDailySessionError extends Error {
  readonly code = "CONFLICT" as const;

  constructor(playerTokenHash: string, puzzleId: string) {
    super(
      `Daily session already exists for player ${playerTokenHash} and puzzle ${puzzleId}`,
    );
    this.name = "DuplicateDailySessionError";
  }
}

export class SessionNotFoundError extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor(sessionId: string) {
    super(`Game session not found: ${sessionId}`);
    this.name = "SessionNotFoundError";
  }
}

export interface StoredCatalogSnapshotRecord {
  version: string;
  branch: CatalogBranch;
  patchVersion: string;
  payloadHash: string;
  payloadJson: unknown;
  createdAt: Date;
}

export interface UpsertCatalogSnapshotInput {
  version: string;
  branch: CatalogBranch;
  patchVersion: string;
  payloadHash: string;
  payloadJson: unknown;
}

export interface StoredPuzzleRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  mode: GameMode;
  scheduledDate: string | null;
  branch: CatalogBranch;
  patchVersion: string;
  catalogVersion: string;
  roundsJson: unknown;
  createdAt: Date;
}

export interface UpsertPuzzleInput {
  id: string;
  slug: string;
  title: string;
  description: string;
  mode: GameMode;
  scheduledDate: string | null;
  branch: CatalogBranch;
  patchVersion: string;
  catalogVersion: string;
  roundsJson: unknown;
}

export interface StoredSessionRecord {
  id: string;
  playerTokenHash: string;
  puzzleId: string;
  mode: GameMode;
  status: SessionStatus;
  currentRoundIndex: number;
  currentRoundStatus: RoundStatus;
  currentRoundStartedAt: Date;
  currentRoundExpiresAt: Date;
  totalScore: number;
  roundsStateJson: LockedRoundResult[];
  startedAt: Date;
  completedAt: Date | null;
}

export interface CreateSessionInput {
  id: string;
  playerTokenHash: string;
  puzzleId: string;
  mode: GameMode;
  status: SessionStatus;
  currentRoundIndex: number;
  currentRoundStatus: RoundStatus;
  currentRoundStartedAt: Date;
  currentRoundExpiresAt: Date;
  totalScore: number;
  roundsStateJson: LockedRoundResult[];
  startedAt?: Date;
  completedAt?: Date | null;
}

export interface UpdateSessionInput {
  id: string;
  status: SessionStatus;
  currentRoundIndex: number;
  currentRoundStatus: RoundStatus;
  currentRoundStartedAt: Date;
  currentRoundExpiresAt: Date;
  totalScore: number;
  roundsStateJson: LockedRoundResult[];
  completedAt: Date | null;
}

export interface StoredGuessIdempotencyRecord {
  id: string;
  sessionId: string;
  roundIndex: number;
  idempotencyKey: string;
  rawInput: string;
  matchedEntityId: string | null;
  outcome: GuessOutcome;
  pointsAwarded: number;
  effectiveRate: number | null;
  rarityTier: RarityTier | null;
  responseJson: unknown;
  createdAt: Date;
}

export interface SaveGuessEventParams {
  guessEvent: {
    id: string;
    sessionId: string;
    roundIndex: number;
    idempotencyKey: string;
    rawInput: string;
    matchedEntityId: string | null;
    outcome: GuessOutcome;
    pointsAwarded: number;
    effectiveRate: number | null;
    rarityTier: RarityTier | null;
    responseJson: unknown;
  };
  sessionUpdate?: UpdateSessionInput;
}

export interface SaveGuessEventResult {
  applied: boolean;
  guessEvent: StoredGuessIdempotencyRecord;
  session: StoredSessionRecord;
}

export interface PlayerArchiveProgress {
  puzzleId: string;
  bestScore: number | null;
  completedCount: number;
}

export interface RoundEntityStats {
  totalPlayers: number;
  entityGuessCount: number;
}

export interface RoundAllGuessCounts {
  totalPlayers: number;
  guessCounts: Record<string, number>;
}

export interface CatalogRepository {
  upsertCatalogSnapshot(
    snapshot: UpsertCatalogSnapshotInput,
  ): Promise<StoredCatalogSnapshotRecord>;
  getLatestCatalogSnapshot(): Promise<StoredCatalogSnapshotRecord | null>;
  upsertPuzzles(puzzles: UpsertPuzzleInput[]): Promise<StoredPuzzleRecord[]>;
  createPuzzleIfAbsent(puzzle: UpsertPuzzleInput): Promise<StoredPuzzleRecord>;
  listPuzzles(mode?: GameMode): Promise<StoredPuzzleRecord[]>;
  getPuzzleById(id: string): Promise<StoredPuzzleRecord | null>;
  getPuzzleBySlug(slug: string): Promise<StoredPuzzleRecord | null>;
  getDailyPuzzleByDate(utcDate: string): Promise<StoredPuzzleRecord | null>;
}

export interface SessionRepository {
  createSession(session: CreateSessionInput): Promise<StoredSessionRecord>;
  getSessionById(id: string): Promise<StoredSessionRecord | null>;
  findDailySession(
    playerTokenHash: string,
    puzzleId: string,
  ): Promise<StoredSessionRecord | null>;
  listPlayerArchiveProgress(
    playerTokenHash: string,
  ): Promise<PlayerArchiveProgress[]>;
  updateSession(session: UpdateSessionInput): Promise<StoredSessionRecord>;
  getIdempotentResponse(
    idempotencyKey: string,
  ): Promise<StoredGuessIdempotencyRecord | null>;
  saveGuessEventAndUpdateSession(
    params: SaveGuessEventParams,
  ): Promise<SaveGuessEventResult>;
}

export interface RarityStatsStore {
  getRoundStats(
    puzzleId: string,
    roundIndex: number,
    entityId: string,
  ): Promise<RoundEntityStats>;
  getAllRoundGuessCounts(
    puzzleId: string,
    roundIndex: number,
  ): Promise<RoundAllGuessCounts>;
  recordRoundHit(
    puzzleId: string,
    roundIndex: number,
    entityId: string | null,
  ): Promise<RoundEntityStats>;
  recordCompletedScore(
    puzzleId: string,
    sessionId: string,
    totalScore: number,
  ): Promise<void>;
  getPuzzleScores(puzzleId: string): Promise<number[]>;
}

export interface StoredRunFeedbackRecord {
  id: string;
  sessionId: string;
  puzzleId: string;
  playerTokenHash: string;
  rating: number | null;
  suggestionText: string | null;
  status: FeedbackStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertRunFeedbackInput {
  id: string;
  sessionId: string;
  puzzleId: string;
  playerTokenHash: string;
  rating: number | null;
  suggestionText: string | null;
}

export interface StoredPuzzleRatingStats {
  averageRating: number | null;
  ratingCount: number;
}

export interface FeedbackRepository {
  upsertFeedback(
    input: UpsertRunFeedbackInput,
  ): Promise<StoredRunFeedbackRecord>;
  getFeedbackBySessionId(
    sessionId: string,
  ): Promise<StoredRunFeedbackRecord | null>;
  getPuzzleRatingStats(puzzleId: string): Promise<StoredPuzzleRatingStats>;
  listFeedback(options?: {
    limit?: number;
    status?: FeedbackStatus;
  }): Promise<StoredRunFeedbackRecord[]>;
  updateFeedbackStatus(
    id: string,
    status: FeedbackStatus,
  ): Promise<StoredRunFeedbackRecord | null>;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export interface RateLimiter {
  consume(
    key: string,
    limit: number,
    windowMs: number,
    nowMs?: number,
  ): Promise<RateLimitResult>;
}

export interface StorageHealthStatus {
  storage: "postgres-redis" | "memory";
  postgres: boolean;
  redis: boolean;
}

export interface StorageBundle {
  catalogRepo: CatalogRepository;
  sessionRepo: SessionRepository;
  statsStore: RarityStatsStore;
  feedbackRepo: FeedbackRepository;
  rateLimiter: RateLimiter;
  ping(): Promise<StorageHealthStatus>;
  close(): Promise<void>;
}
