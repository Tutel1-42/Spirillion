import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  classifyRarity,
  computeEffectiveRate,
  computePoints,
  scoreGuess,
} from "../scoring.js";

describe("scoring property tests", () => {
  it("keeps effectiveRate bounded in [0.001, 1.0] and zero NaNs even at N=0", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000 }),
        fc.integer({ min: 0, max: 100_000 }),
        fc.double({ min: 0.001, max: 1.0, noNaN: true }),
        fc.integer({ min: 0, max: 100 }),
        (guesses, players, prior, k) => {
          const rate = computeEffectiveRate(guesses, players, prior, k);
          expect(Number.isNaN(rate)).toBe(false);
          expect(rate).toBeGreaterThanOrEqual(0.001);
          expect(rate).toBeLessThanOrEqual(1.0);
        },
      ),
    );

    // Explicit N=0 checks
    const zeroRate = computeEffectiveRate(0, 0, 0.03);
    expect(Number.isNaN(zeroRate)).toBe(false);
    expect(zeroRate).toBeCloseTo(0.03, 6);
    expect(scoreGuess({ guessCount: 0, totalPlayers: 0, prior: 0.03 }).points).toBeGreaterThanOrEqual(100);
  });

  it("enforces [100, 1500] point bounds and non-increasing monotonicity in effectiveRate", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.001, max: 1.0, noNaN: true }),
        fc.double({ min: 0.001, max: 1.0, noNaN: true }),
        (r1, r2) => {
          const p1 = computePoints(r1);
          const p2 = computePoints(r2);

          expect(Number.isNaN(p1)).toBe(false);
          expect(Number.isInteger(p1)).toBe(true);
          expect(p1).toBeGreaterThanOrEqual(100);
          expect(p1).toBeLessThanOrEqual(1500);

          if (r1 < r2) {
            expect(p1).toBeGreaterThanOrEqual(p2);
          } else if (r1 > r2) {
            expect(p1).toBeLessThanOrEqual(p2);
          }
        },
      ),
    );
  });

  it("is strictly monotonic (higher guessCount => non-increasing points, never higher) when players > 0", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5000 }),
        fc.integer({ min: 0, max: 5000 }),
        fc.integer({ min: 1, max: 500 }),
        fc.double({ min: 0.01, max: 0.9, noNaN: true }),
        (totalPlayers, g1Raw, delta, prior) => {
          const g1 = Math.min(totalPlayers - 1, g1Raw % totalPlayers);
          const g2 = Math.min(totalPlayers, g1 + delta);
          if (g1 >= g2) return;

          const r1 = computeEffectiveRate(g1, totalPlayers, prior);
          const r2 = computeEffectiveRate(g2, totalPlayers, prior);
          expect(r2).toBeGreaterThanOrEqual(r1);
          expect(computePoints(r2)).toBeLessThanOrEqual(computePoints(r1));
        },
      ),
    );
  });

  it("converges toward the live guess rate as totalPlayers grows large", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.05, max: 0.9, noNaN: true }),
        fc.double({ min: 0.01, max: 0.99, noNaN: true }),
        (liveRate, prior) => {
          const totalPlayers = 100_000;
          const guessCount = Math.round(liveRate * totalPlayers);
          const effective = computeEffectiveRate(guessCount, totalPlayers, prior);
          expect(Math.abs(effective - liveRate)).toBeLessThan(0.001);
        },
      ),
    );
  });

  it("classifies rarity tiers consistently at boundary thresholds", () => {
    expect(classifyRarity(0.001)).toBe("ancient");
    expect(classifyRarity(0.0499)).toBe("ancient");
    expect(classifyRarity(0.05)).toBe("rare");
    expect(classifyRarity(0.1499)).toBe("rare");
    expect(classifyRarity(0.15)).toBe("uncommon");
    expect(classifyRarity(0.3499)).toBe("uncommon");
    expect(classifyRarity(0.35)).toBe("common");
    expect(classifyRarity(1.0)).toBe("common");
  });
});
