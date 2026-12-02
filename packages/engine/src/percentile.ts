import {
  COLD_START_MIN_PLAYERS,
  MAX_TOTAL_SCORE,
  ROUNDS_PER_RUN,
  type HistogramBucket,
} from "@spirillion/shared";
import { computePoints } from "./scoring.js";

const HISTOGRAM_BUCKET_COUNT = 10;
const HISTOGRAM_BUCKET_WIDTH = MAX_TOTAL_SCORE / HISTOGRAM_BUCKET_COUNT; // 1050

/**
 * Deterministic Mulberry32 PRNG returning floats in [0, 1).
 */
function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleStandardNormal(rand: () => number): number {
  const u1 = Math.max(1e-9, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function pickWeightedPrior(priors: number[], skillZ: number, rand: () => number): number {
  const exponent = clamp(1 - 0.35 * clamp(skillZ, -1.5, 1.5), 0.3, 1.8);
  let totalWeight = 0;
  const weights: number[] = [];

  for (const p of priors) {
    const safeP = clamp(p, 0.001, 1.0);
    const w = Math.pow(safeP, exponent);
    weights.push(w);
    totalWeight += w;
  }

  let threshold = rand() * totalWeight;
  for (let i = 0; i < priors.length; i++) {
    const w = weights[i] ?? 0;
    threshold -= w;
    if (threshold <= 0) {
      return clamp(priors[i] ?? 0.3, 0.001, 1.0);
    }
  }

  return clamp(priors[priors.length - 1] ?? 0.3, 0.001, 1.0);
}

/**
 * Generates deterministic synthetic 7-round scores in [0, 10500] centered around
 * a realistic mean (~3200) and spread (~1200-1400 std) using Mulberry32.
 */
export function generateSyntheticBaseline(
  roundPriors: number[][],
  count = 50,
  seed = 42,
): number[] {
  if (count <= 0) return [];
  const rand = createMulberry32(seed);
  const scores: number[] = [];

  for (let i = 0; i < count; i++) {
    const skillZ = clamp(sampleStandardNormal(rand), -2.5, 2.5);
    const hitProb = clamp(0.68 + 0.14 * skillZ, 0.2, 0.96);
    let totalScore = 0;

    for (let r = 0; r < ROUNDS_PER_RUN; r++) {
      if (rand() > hitProb) {
        continue;
      }

      const candidates =
        roundPriors.length > 0 ? (roundPriors[r % roundPriors.length] ?? []) : [];

      let rate: number;
      if (candidates.length > 0) {
        rate = pickWeightedPrior(candidates, skillZ, rand);
      } else {
        const jitter = (rand() - 0.5) * 0.24;
        rate = clamp(0.32 - 0.12 * skillZ + jitter, 0.02, 0.85);
      }

      totalScore += computePoints(rate);
    }

    scores.push(Math.round(clamp(totalScore, 0, MAX_TOTAL_SCORE)));
  }

  return scores;
}

export interface ComputePercentileInput {
  playerScore: number;
  realScores: number[];
  baselineScores?: number[];
}

export interface ComputePercentileResult {
  percentile: number;
  topPercent: number;
  isEstimated: boolean;
  totalRealPlayers: number;
}

/**
 * Computes mid-rank percentile and top-% standing, blending synthetic baseline
 * scores during cold start (< COLD_START_MIN_PLAYERS real players).
 */
export function computePercentile({
  playerScore,
  realScores,
  baselineScores,
}: ComputePercentileInput): ComputePercentileResult {
  const totalRealPlayers = realScores.length;
  const isEstimated = totalRealPlayers < COLD_START_MIN_PLAYERS;

  const pool = isEstimated
    ? [...realScores, ...(baselineScores ?? generateSyntheticBaseline([]))]
    : realScores;

  const total = pool.length;
  if (total === 0) {
    return {
      percentile: 50,
      topPercent: 50,
      isEstimated,
      totalRealPlayers,
    };
  }

  let below = 0;
  let tied = 0;
  for (const s of pool) {
    if (s < playerScore) {
      below++;
    } else if (s === playerScore) {
      tied++;
    }
  }

  const raw = ((below + 0.5 * tied) / total) * 100;
  let percentile: number;

  if (!isEstimated && (below === total - 1 || below === total)) {
    percentile = 100;
  } else {
    percentile = Math.round(clamp(raw, 1, 99));
  }

  const topPercent =
    percentile >= 99 ? 1 : Math.max(1, Math.min(99, 100 - percentile));

  return {
    percentile,
    topPercent,
    isEstimated,
    totalRealPlayers,
  };
}

/**
 * Bins scores into 10 fixed buckets of width 1050 across [0, 10500] and marks
 * the bucket containing playerScore.
 */
export function buildScoreHistogram(
  playerScore: number,
  scores: number[],
): HistogramBucket[] {
  const counts = new Int32Array(HISTOGRAM_BUCKET_COUNT);

  for (const score of scores) {
    const idx = Math.min(
      HISTOGRAM_BUCKET_COUNT - 1,
      Math.max(0, Math.floor(score / HISTOGRAM_BUCKET_WIDTH)),
    );
    counts[idx] = (counts[idx] ?? 0) + 1;
  }

  const playerIdx = Math.min(
    HISTOGRAM_BUCKET_COUNT - 1,
    Math.max(0, Math.floor(playerScore / HISTOGRAM_BUCKET_WIDTH)),
  );

  const buckets: HistogramBucket[] = [];
  for (let i = 0; i < HISTOGRAM_BUCKET_COUNT; i++) {
    buckets.push({
      min: i * HISTOGRAM_BUCKET_WIDTH,
      max: (i + 1) * HISTOGRAM_BUCKET_WIDTH,
      count: counts[i] ?? 0,
      isPlayerBucket: i === playerIdx,
    });
  }

  return buckets;
}
