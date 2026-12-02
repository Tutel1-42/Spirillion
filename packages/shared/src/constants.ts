export const ROUNDS_PER_RUN = 7 as const;
export const ROUND_DURATION_MS = 30_000 as const;
export const TIMER_GRACE_MS = 1_500 as const;

export const CATALOG_PATCH_VERSION = "v0.114.0" as const;
export const CATALOG_BRANCH = "beta" as const;

export const BAYESIAN_SMOOTHING_K = 20 as const;
export const COLD_START_MIN_PLAYERS = 10 as const;
export const MAX_POINTS_PER_ROUND = 1_500 as const;
export const MAX_TOTAL_SCORE = ROUNDS_PER_RUN * MAX_POINTS_PER_ROUND;

export const RARITY_TIERS = ["ancient", "rare", "uncommon", "common", "missed"] as const;
export type RarityTier = (typeof RARITY_TIERS)[number];

export const RARITY_META: Record<
  RarityTier,
  {
    label: string;
    color: string;
    emoji: string;
    description: string;
  }
> = {
  ancient: {
    label: "Ancient",
    color: "#a855f7",
    emoji: "🟪",
    description: "Deep cut (< 5% guess rate)",
  },
  rare: {
    label: "Rare",
    color: "#eab308",
    emoji: "🟨",
    description: "Sharp recall (5% - 15% guess rate)",
  },
  uncommon: {
    label: "Uncommon",
    color: "#3b82f6",
    emoji: "🟦",
    description: "Solid pick (15% - 35% guess rate)",
  },
  common: {
    label: "Common",
    color: "#94a3b8",
    emoji: "⬜",
    description: "Popular staple (>= 35% guess rate)",
  },
  missed: {
    label: "Missed",
    color: "#ef4444",
    emoji: "⬛",
    description: "Time expired or skipped (0 pts)",
  },
};

export const ENTITY_CATEGORIES = [
  "card",
  "relic",
  "potion",
  "enemy",
  "elite",
  "boss",
  "event",
] as const;
export type EntityCategory = (typeof ENTITY_CATEGORIES)[number];

export const CHARACTERS = [
  "ironclad",
  "silent",
  "defect",
  "necrobinder",
  "regent",
  "fool",
  "colorless",
  "none",
] as const;
export type CharacterId = (typeof CHARACTERS)[number];

export const GUESS_OUTCOMES = [
  "valid",
  "invalid",
  "duplicate",
  "ambiguous",
  "suggestion",
  "timeout",
] as const;
export type GuessOutcome = (typeof GUESS_OUTCOMES)[number];

export const FEEDBACK_STATUSES = [
  "new",
  "reviewed",
  "accepted",
  "dismissed",
] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const API_ERROR_CODES = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  SESSION_COMPLETED: "SESSION_COMPLETED",
  ROUND_NOT_ACTIVE: "ROUND_NOT_ACTIVE",
  ROUND_NOT_REVEALED: "ROUND_NOT_REVEALED",
  TIMER_NOT_EXPIRED: "TIMER_NOT_EXPIRED",
  RATE_LIMITED: "RATE_LIMITED",
  FORBIDDEN: "FORBIDDEN",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];
