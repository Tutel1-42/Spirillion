import { describe, expect, it } from "vitest";
import {
  CATALOG_BRANCH,
  CATALOG_PATCH_VERSION,
  GuessRequestSchema,
  GuessResponseSchema,
  RARITY_META,
  RARITY_TIERS,
  ROUND_DURATION_MS,
  ROUNDS_PER_RUN,
  SessionStateSchema,
  TIMER_GRACE_MS,
} from "../index.js";

describe("@spirillion/shared constants & schemas", () => {
  it("exposes locked game loop and Beta v0.114.0 constants", () => {
    expect(ROUNDS_PER_RUN).toBe(7);
    expect(ROUND_DURATION_MS).toBe(30_000);
    expect(TIMER_GRACE_MS).toBe(1_500);
    expect(CATALOG_BRANCH).toBe("beta");
    expect(CATALOG_PATCH_VERSION).toBe("v0.114.0");
    expect(RARITY_TIERS).toEqual(["ancient", "rare", "uncommon", "common", "missed"]);
    expect(RARITY_META.missed.emoji).toBe("⬛");
  });

  it("validates GuessRequestSchema and rejects blank inputs", () => {
    expect(
      GuessRequestSchema.safeParse({ input: "Optimism", idempotencyKey: "k-1" }).success,
    ).toBe(true);
    expect(
      GuessRequestSchema.safeParse({ input: "   ", idempotencyKey: "k-1" }).success,
    ).toBe(false);
  });

  it("validates SessionStateSchema with 7 prompt summaries", () => {
    const prompts = Array.from({ length: 7 }, (_, i) => ({
      roundIndex: i,
      promptId: `p-${i}`,
      title: `Prompt ${i + 1}`,
      subtitle: "Sub",
      categoryHint: "card" as const,
    }));

    const parsed = SessionStateSchema.safeParse({
      sessionId: "sess-1",
      puzzleId: "puz-1",
      puzzleSlug: "daily-1",
      puzzleTitle: "Daily Run",
      mode: "daily",
      branch: "beta",
      patchVersion: "v0.114.0",
      status: "active",
      currentRoundIndex: 0,
      currentRoundStatus: "active",
      currentRoundPrompt: prompts[0],
      currentRoundStartedAt: "2026-12-02T00:00:00.000Z",
      currentRoundExpiresAt: "2026-12-02T00:00:30.000Z",
      serverNow: "2026-12-02T00:00:00.000Z",
      totalScore: 0,
      rounds: [],
      prompts,
    });
    expect(parsed.success).toBe(true);
  });

  it("validates GuessResponseSchema with suggestion outcome and suggestedAnswer", () => {
    const prompts = Array.from({ length: 7 }, (_, i) => ({
      roundIndex: i,
      promptId: `p-${i}`,
      title: `Prompt ${i + 1}`,
      subtitle: "Sub",
      categoryHint: "relic" as const,
    }));

    const parsed = GuessResponseSchema.safeParse({
      outcome: "suggestion",
      message: 'Did you mean "Pael\'s Flesh"?',
      suggestedAnswer: "Pael's Flesh",
      roundResult: null,
      session: {
        sessionId: "sess-1",
        puzzleId: "puz-1",
        puzzleSlug: "daily-1",
        puzzleTitle: "Daily Run",
        mode: "daily",
        branch: "beta",
        patchVersion: "v0.114.0",
        status: "active",
        currentRoundIndex: 0,
        currentRoundStatus: "active",
        currentRoundPrompt: prompts[0],
        currentRoundStartedAt: "2026-12-02T00:00:00.000Z",
        currentRoundExpiresAt: "2026-12-02T00:00:30.000Z",
        serverNow: "2026-12-02T00:00:05.000Z",
        totalScore: 0,
        rounds: [],
        prompts,
      },
    });
    expect(parsed.success).toBe(true);
  });
});
