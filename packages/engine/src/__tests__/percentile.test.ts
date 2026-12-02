import { describe, expect, it } from "vitest";
import { COLD_START_MIN_PLAYERS, MAX_TOTAL_SCORE } from "@spirillion/shared";
import {
  buildScoreHistogram,
  computePercentile,
  generateSyntheticBaseline,
} from "../percentile.js";

describe("generateSyntheticBaseline", () => {
  const samplePriors = [
    [0.5, 0.25, 0.1, 0.04],
    [0.45, 0.2, 0.08, 0.02],
    [0.6, 0.3, 0.12, 0.03],
    [0.4, 0.18, 0.07, 0.02],
    [0.55, 0.22, 0.09, 0.03],
    [0.48, 0.24, 0.11, 0.04],
    [0.52, 0.21, 0.06, 0.02],
  ];

  it("is deterministic for identical seed and inputs", () => {
    const a = generateSyntheticBaseline(samplePriors, 50, 42);
    const b = generateSyntheticBaseline(samplePriors, 50, 42);
    expect(a).toEqual(b);
    expect(a).toHaveLength(50);
  });

  it("produces scores bounded in [0, 10500] with realistic mean and spread", () => {
    const scores = generateSyntheticBaseline(samplePriors, 200, 42);
    for (const s of scores) {
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(MAX_TOTAL_SCORE);
    }

    const mean = scores.reduce((acc, s) => acc + s, 0) / scores.length;
    const variance =
      scores.reduce((acc, s) => acc + (s - mean) ** 2, 0) / scores.length;
    const std = Math.sqrt(variance);

    expect(mean).toBeGreaterThan(2000);
    expect(mean).toBeLessThan(4800);
    expect(std).toBeGreaterThan(500);
    expect(std).toBeLessThan(2500);
  });
});

describe("computePercentile", () => {
  it("marks isEstimated=true and clamps percentile to [1, 99] when realScores < 10", () => {
    const baseline = [1000, 2000, 3000, 4000, 5000];
    const res = computePercentile({
      playerScore: 9000,
      realScores: [1500, 2500],
      baselineScores: baseline,
    });

    expect(res.isEstimated).toBe(true);
    expect(res.totalRealPlayers).toBe(2);
    expect(res.percentile).toBe(99);
    expect(res.topPercent).toBe(1);
  });

  it("allows percentile=100 only when realScores >= 10 and player beats everyone else", () => {
    const realScores = Array.from(
      { length: COLD_START_MIN_PLAYERS },
      (_, i) => (i + 1) * 800,
    );
    const topRes = computePercentile({
      playerScore: 8000, // included as top score: below=9, total=10
      realScores,
    });

    expect(topRes.isEstimated).toBe(false);
    expect(topRes.totalRealPlayers).toBe(10);
    expect(topRes.percentile).toBe(100);
    expect(topRes.topPercent).toBe(1);

    const midRes = computePercentile({
      playerScore: 4000, // below=4, tied=1, total=10 -> 45%
      realScores,
    });
    expect(midRes.isEstimated).toBe(false);
    expect(midRes.percentile).toBe(45);
    expect(midRes.topPercent).toBe(55);
  });
});

describe("buildScoreHistogram", () => {
  it("creates 10 fixed buckets of width 1050 across [0, 10500] and marks player bucket", () => {
    const buckets = buildScoreHistogram(10500, [0, 1049, 1050, 5200, 10500]);
    expect(buckets).toHaveLength(10);
    expect(buckets[0]).toEqual({ min: 0, max: 1050, count: 2, isPlayerBucket: false });
    expect(buckets[1]).toEqual({ min: 1050, max: 2100, count: 1, isPlayerBucket: false });
    expect(buckets[4]).toEqual({ min: 4200, max: 5250, count: 1, isPlayerBucket: false });
    expect(buckets[9]).toEqual({ min: 9450, max: 10500, count: 1, isPlayerBucket: true });
  });
});
