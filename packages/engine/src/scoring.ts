import {
  BAYESIAN_SMOOTHING_K,
  MAX_POINTS_PER_ROUND,
  type RarityTier,
} from "@spirillion/shared";

export type ScoredRarityTier = Exclude<RarityTier, "missed">;

export interface ScoreGuessInput {
  guessCount: number;
  totalPlayers: number;
  prior: number;
  smoothingK?: number;
}

export interface ScoreGuessResult {
  effectiveRate: number;
  rarityTier: ScoredRarityTier;
  points: number;
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes Bayesian-smoothed effective guess rate bounded in [0.001, 1.0].
 */
export function computeEffectiveRate(
  guessCount: number,
  totalPlayers: number,
  prior: number,
  smoothingK: number = BAYESIAN_SMOOTHING_K,
): number {
  const safeGuesses = Math.max(0, Number.isFinite(guessCount) ? guessCount : 0);
  const safePlayers = Math.max(0, Number.isFinite(totalPlayers) ? totalPlayers : 0);
  const safePrior = clamp(Number.isFinite(prior) ? prior : 0.001, 0.001, 1.0);
  const safeK = Math.max(0, Number.isFinite(smoothingK) ? smoothingK : BAYESIAN_SMOOTHING_K);

  const denominator = safePlayers + safeK;
  if (denominator <= 0) {
    return safePrior;
  }

  const raw = (safeGuesses + safeK * safePrior) / denominator;
  return clamp(raw, 0.001, 1.0);
}

/**
 * Maps an effective guess rate to its rarity tier.
 */
export function classifyRarity(effectiveRate: number): ScoredRarityTier {
  if (effectiveRate < 0.05) return "ancient";
  if (effectiveRate < 0.15) return "rare";
  if (effectiveRate < 0.35) return "uncommon";
  return "common";
}

/**
 * Computes round points in [100, 1500] using convex decay over effectiveRate.
 */
export function computePoints(effectiveRate: number): number {
  const clampedRate = clamp(Number.isFinite(effectiveRate) ? effectiveRate : 1.0, 0, 1);
  const raw = Math.round(100 + 1400 * Math.pow(1 - clampedRate, 2.2));
  return Math.max(100, Math.min(MAX_POINTS_PER_ROUND, raw));
}

/**
 * Scores a valid entity guess end-to-end.
 */
export function scoreGuess({
  guessCount,
  totalPlayers,
  prior,
  smoothingK = BAYESIAN_SMOOTHING_K,
}: ScoreGuessInput): ScoreGuessResult {
  const effectiveRate = computeEffectiveRate(guessCount, totalPlayers, prior, smoothingK);
  const rarityTier = classifyRarity(effectiveRate);
  const points = computePoints(effectiveRate);
  return { effectiveRate, rarityTier, points };
}
