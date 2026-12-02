import { z } from "zod";
import {
  CHARACTERS,
  ENTITY_CATEGORIES,
  GUESS_OUTCOMES,
  RARITY_TIERS,
} from "./constants.js";

export const RarityTierSchema = z.enum(RARITY_TIERS);
export const EntityCategorySchema = z.enum(ENTITY_CATEGORIES);
export const CharacterSchema = z.enum(CHARACTERS);
export const GuessOutcomeSchema = z.enum(GUESS_OUTCOMES);

export const CatalogBranchSchema = z.enum(["main", "beta"]);
export type CatalogBranch = z.infer<typeof CatalogBranchSchema>;

export const GameModeSchema = z.enum(["daily", "archive"]);
export type GameMode = z.infer<typeof GameModeSchema>;

export const SessionStatusSchema = z.enum(["active", "completed"]);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export const RoundStatusSchema = z.enum(["active", "revealed"]);
export type RoundStatus = z.infer<typeof RoundStatusSchema>;

export const PromptSummarySchema = z.object({
  roundIndex: z.number().int().min(0).max(6),
  promptId: z.string(),
  title: z.string(),
  subtitle: z.string(),
  categoryHint: EntityCategorySchema.or(z.literal("mixed")),
});
export type PromptSummary = z.infer<typeof PromptSummarySchema>;

export const LockedRoundResultSchema = z.object({
  roundIndex: z.number().int().min(0).max(6),
  promptId: z.string(),
  promptTitle: z.string(),
  status: z.enum(["locked", "missed"]),
  entityId: z.string().nullable(),
  entityName: z.string().nullable(),
  rarityTier: RarityTierSchema,
  pointsAwarded: z.number().int().min(0),
  effectiveRate: z.number().min(0).max(1).nullable(),
  matchType: z.enum(["exact", "fuzzy"]).nullable(),
  lockedAt: z.string().nullable(),
});
export type LockedRoundResult = z.infer<typeof LockedRoundResultSchema>;

export const PuzzleSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  mode: GameModeSchema,
  scheduledDate: z.string().nullable(),
  branch: CatalogBranchSchema,
  patchVersion: z.string(),
  prompts: z.array(PromptSummarySchema).length(7),
});
export type PuzzleSummary = z.infer<typeof PuzzleSummarySchema>;

/**
 * Active/Completed session state returned to clients.
 * Strictly NEVER includes unguessed candidate answers or hidden answer banks.
 */
export const SessionStateSchema = z.object({
  sessionId: z.string(),
  puzzleId: z.string(),
  puzzleSlug: z.string(),
  puzzleTitle: z.string(),
  mode: GameModeSchema,
  branch: CatalogBranchSchema,
  patchVersion: z.string(),
  status: SessionStatusSchema,
  currentRoundIndex: z.number().int().min(0).max(6),
  currentRoundStatus: RoundStatusSchema,
  currentRoundPrompt: PromptSummarySchema,
  currentRoundStartedAt: z.string(),
  currentRoundExpiresAt: z.string(),
  serverNow: z.string(),
  totalScore: z.number().int().min(0),
  rounds: z.array(LockedRoundResultSchema),
  prompts: z.array(PromptSummarySchema).length(7),
});
export type SessionState = z.infer<typeof SessionStateSchema>;

export const DailyPuzzleResponseSchema = z.object({
  puzzle: PuzzleSummarySchema,
  existingSession: SessionStateSchema.nullable(),
  serverNow: z.string(),
});
export type DailyPuzzleResponse = z.infer<typeof DailyPuzzleResponseSchema>;

export const ArchivePuzzleItemSchema = z.object({
  puzzle: PuzzleSummarySchema,
  bestScore: z.number().int().min(0).nullable(),
  completedCount: z.number().int().min(0),
});
export type ArchivePuzzleItem = z.infer<typeof ArchivePuzzleItemSchema>;

export const ArchiveListResponseSchema = z.object({
  puzzles: z.array(ArchivePuzzleItemSchema),
  serverNow: z.string(),
});
export type ArchiveListResponse = z.infer<typeof ArchiveListResponseSchema>;

export const StartSessionRequestSchema = z.object({
  puzzleId: z.string().min(1),
  mode: GameModeSchema,
});
export type StartSessionRequest = z.infer<typeof StartSessionRequestSchema>;

export const GuessRequestSchema = z.object({
  input: z.string().trim().min(1).max(120),
  idempotencyKey: z.string().min(1).max(128),
});
export type GuessRequest = z.infer<typeof GuessRequestSchema>;

export const GuessResponseSchema = z.object({
  outcome: GuessOutcomeSchema,
  message: z.string(),
  roundResult: LockedRoundResultSchema.nullable(),
  session: SessionStateSchema,
});
export type GuessResponse = z.infer<typeof GuessResponseSchema>;

export const TimeoutRequestSchema = z.object({
  skip: z.boolean().optional().default(false),
  idempotencyKey: z.string().min(1).max(128),
});
export type TimeoutRequest = z.infer<typeof TimeoutRequestSchema>;

export const NextRoundResponseSchema = z.object({
  session: SessionStateSchema,
});
export type NextRoundResponse = z.infer<typeof NextRoundResponseSchema>;

export const HistogramBucketSchema = z.object({
  min: z.number().int().min(0),
  max: z.number().int().min(0),
  count: z.number().int().min(0),
  isPlayerBucket: z.boolean(),
});
export type HistogramBucket = z.infer<typeof HistogramBucketSchema>;

export const RevealExampleEntitySchema = z.object({
  entityId: z.string(),
  name: z.string(),
  rarityTier: RarityTierSchema,
  effectiveRate: z.number().min(0).max(1),
  points: z.number().int().min(0),
});
export type RevealExampleEntity = z.infer<typeof RevealExampleEntitySchema>;

export const RevealRoundBreakdownSchema = z.object({
  roundIndex: z.number().int().min(0).max(6),
  promptId: z.string(),
  promptTitle: z.string(),
  promptSubtitle: z.string(),
  playerResult: LockedRoundResultSchema,
  totalValidCount: z.number().int().min(1),
  topCommon: z.array(RevealExampleEntitySchema),
  missedAncient: z.array(RevealExampleEntitySchema),
});
export type RevealRoundBreakdown = z.infer<typeof RevealRoundBreakdownSchema>;

export const RevealResponseSchema = z.object({
  sessionId: z.string(),
  puzzleId: z.string(),
  puzzleSlug: z.string(),
  puzzleTitle: z.string(),
  mode: GameModeSchema,
  branch: CatalogBranchSchema,
  patchVersion: z.string(),
  scheduledDate: z.string().nullable(),
  totalScore: z.number().int().min(0),
  maxPossibleScore: z.number().int().min(0),
  percentile: z.number().int().min(1).max(100),
  topPercent: z.number().int().min(1).max(100),
  isEstimated: z.boolean(),
  totalPlayers: z.number().int().min(0),
  histogram: z.array(HistogramBucketSchema),
  rounds: z.array(RevealRoundBreakdownSchema).length(7),
  shareText: z.string(),
  completedAt: z.string(),
});
export type RevealResponse = z.infer<typeof RevealResponseSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
