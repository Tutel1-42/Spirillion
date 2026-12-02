import { describe, expect, it } from "vitest";
import {
  API_ERROR_CODES,
  ROUND_DURATION_MS,
  ROUNDS_PER_RUN,
  TIMER_GRACE_MS,
  type PromptSummary,
} from "@spirillion/shared";
import { compileRoundDictionary } from "../matcher.js";
import {
  advanceRound,
  createInitialRunState,
  evaluateRoundGuess,
  isRoundTimerExpired,
  lockRoundAsMissed,
} from "../state-machine.js";

function makePrompts(): PromptSummary[] {
  return Array.from({ length: ROUNDS_PER_RUN }, (_, i) => ({
    roundIndex: i,
    promptId: `prompt_${i}`,
    title: `Prompt ${i + 1}`,
    subtitle: `Subtitle ${i + 1}`,
    categoryHint: "card" as const,
  }));
}

describe("isRoundTimerExpired", () => {
  it("respects the default 1500ms grace window", () => {
    const expiresAt = "2026-12-02T00:00:30.000Z";
    const expiresMs = Date.parse(expiresAt);

    expect(isRoundTimerExpired(expiresAt, expiresMs)).toBe(false);
    expect(isRoundTimerExpired(expiresAt, expiresMs + TIMER_GRACE_MS)).toBe(false);
    expect(isRoundTimerExpired(expiresAt, expiresMs + TIMER_GRACE_MS + 1)).toBe(true);
  });

  it("treats invalid ISO timestamps as expired", () => {
    expect(isRoundTimerExpired("not-a-date", Date.now())).toBe(true);
  });
});

describe("state-machine transitions", () => {
  const dict = compileRoundDictionary([
    { entityId: "card_bash", canonicalName: "Bash", aliases: [] },
    { entityId: "card_cleave", canonicalName: "Cleave", aliases: [] },
    { entityId: "card_immolate", canonicalName: "Immolate", aliases: [] },
    { entityId: "card_echo", canonicalName: "The Echo", aliases: [] },
    { entityId: "card_echo_2", canonicalName: "Echo", aliases: [] },
  ]);

  const statsLookup = (entityId: string) => {
    const map: Record<string, { canonicalName: string; guessCount: number; totalPlayers: number; prior: number }> = {
      card_bash: { canonicalName: "Bash", guessCount: 40, totalPlayers: 50, prior: 0.5 },
      card_cleave: { canonicalName: "Cleave", guessCount: 10, totalPlayers: 50, prior: 0.2 },
      card_immolate: { canonicalName: "Immolate", guessCount: 1, totalPlayers: 50, prior: 0.03 },
    };
    return map[entityId];
  };

  it("runs through full 7-round lifecycle: valid guess, duplicate check, invalid, ambiguous, skip, timeout, completion", () => {
    const t0 = Date.parse("2026-12-02T00:00:00.000Z");
    const initial = createInitialRunState({
      sessionId: "sess_1",
      puzzleId: "puz_1",
      puzzleSlug: "daily-1",
      puzzleTitle: "Ironclad Foundations",
      mode: "daily",
      branch: "beta",
      patchVersion: "v0.114.0",
      prompts: makePrompts(),
      startedAtMs: t0,
    });

    expect(initial.status).toBe("active");
    expect(initial.currentRoundIndex).toBe(0);
    expect(initial.currentRoundStatus).toBe("active");
    expect(initial.rounds).toHaveLength(0);

    // Invalid guess keeps round active with 0 penalty
    const invalidRes = evaluateRoundGuess({
      state: initial,
      rawInput: "xyznonexistent",
      dictionary: dict,
      nowMs: t0 + 2_000,
      getCandidateInfo: statsLookup,
    });
    expect(invalidRes.ok).toBe(true);
    if (!invalidRes.ok) throw new Error("Expected ok");
    expect(invalidRes.outcome).toBe("invalid");
    expect(invalidRes.roundResult).toBeNull();
    expect(invalidRes.state.currentRoundStatus).toBe("active");

    // Ambiguous guess keeps round active with 0 penalty
    const ambigRes = evaluateRoundGuess({
      state: invalidRes.state,
      rawInput: "Echo",
      dictionary: dict,
      nowMs: t0 + 3_000,
      getCandidateInfo: statsLookup,
    });
    expect(ambigRes.ok).toBe(true);
    if (!ambigRes.ok) throw new Error("Expected ok");
    expect(ambigRes.outcome).toBe("ambiguous");
    expect(ambigRes.state.currentRoundStatus).toBe("active");

    // Valid guess within grace period locks round 0 and transitions to revealed
    const valid0 = evaluateRoundGuess({
      state: ambigRes.state,
      rawInput: "Bash",
      dictionary: dict,
      nowMs: t0 + ROUND_DURATION_MS + 1_000, // within 1500ms grace
      getCandidateInfo: statsLookup,
    });
    expect(valid0.ok).toBe(true);
    if (!valid0.ok) throw new Error("Expected ok");
    expect(valid0.outcome).toBe("valid");
    expect(valid0.roundResult?.entityId).toBe("card_bash");
    expect(valid0.state.currentRoundStatus).toBe("revealed");
    expect(valid0.state.totalScore).toBe(valid0.roundResult?.pointsAwarded);

    // Cannot guess again while round is revealed
    const whileRevealed = evaluateRoundGuess({
      state: valid0.state,
      rawInput: "Cleave",
      dictionary: dict,
      nowMs: t0 + ROUND_DURATION_MS + 1_200,
      getCandidateInfo: statsLookup,
    });
    expect(whileRevealed.ok).toBe(false);
    if (!whileRevealed.ok) {
      expect(whileRevealed.errorCode).toBe(API_ERROR_CODES.ROUND_NOT_ACTIVE);
    }

    // Advance to round 1
    const t1 = t0 + 35_000;
    const adv1 = advanceRound({ state: valid0.state, nowMs: t1 });
    expect(adv1.ok).toBe(true);
    if (!adv1.ok) throw new Error("Expected ok");
    expect(adv1.state.currentRoundIndex).toBe(1);
    expect(adv1.state.currentRoundStatus).toBe("active");

    // Cross-round duplicate entityId ("Bash") returns duplicate with 0 penalty and keeps round active
    const dupRes = evaluateRoundGuess({
      state: adv1.state,
      rawInput: "Bash",
      dictionary: dict,
      nowMs: t1 + 2_000,
      getCandidateInfo: statsLookup,
    });
    expect(dupRes.ok).toBe(true);
    if (!dupRes.ok) throw new Error("Expected ok");
    expect(dupRes.outcome).toBe("duplicate");
    expect(dupRes.roundResult).toBeNull();
    expect(dupRes.state.currentRoundStatus).toBe("active");

    // Lock round 1 with Immolate
    const valid1 = evaluateRoundGuess({
      state: dupRes.state,
      rawInput: "Immolate+",
      dictionary: dict,
      nowMs: t1 + 5_000,
      getCandidateInfo: statsLookup,
    });
    expect(valid1.ok).toBe(true);
    if (!valid1.ok) throw new Error("Expected ok");
    expect(valid1.outcome).toBe("valid");
    expect(valid1.roundResult?.rarityTier).toBe("ancient");

    // Advance to round 2 and test late guess past grace -> outcome: "timeout", missed 0 pts
    const t2 = t1 + 10_000;
    const adv2 = advanceRound({ state: valid1.state, nowMs: t2 });
    if (!adv2.ok) throw new Error("Expected ok");
    const lateGuess = evaluateRoundGuess({
      state: adv2.state,
      rawInput: "Cleave",
      dictionary: dict,
      nowMs: t2 + ROUND_DURATION_MS + TIMER_GRACE_MS + 50,
      getCandidateInfo: statsLookup,
    });
    expect(lateGuess.ok).toBe(true);
    if (!lateGuess.ok) throw new Error("Expected ok");
    expect(lateGuess.outcome).toBe("timeout");
    expect(lateGuess.roundResult?.status).toBe("missed");
    expect(lateGuess.roundResult?.pointsAwarded).toBe(0);

    // Advance through rounds 3..6 using skip and complete run on round 6
    let current = lateGuess.state;
    for (let r = 3; r < ROUNDS_PER_RUN; r++) {
      const adv = advanceRound({ state: current, nowMs: t2 + r * 5_000 });
      expect(adv.ok).toBe(true);
      if (!adv.ok) throw new Error("Expected ok");

      // Non-skip before expiry fails with TIMER_NOT_EXPIRED
      const earlyLock = lockRoundAsMissed({
        state: adv.state,
        nowMs: t2 + r * 5_000 + 1_000,
        skip: false,
      });
      expect(earlyLock.ok).toBe(false);
      if (!earlyLock.ok) {
        expect(earlyLock.errorCode).toBe(API_ERROR_CODES.TIMER_NOT_EXPIRED);
      }

      // Skip succeeds immediately
      const skipped = lockRoundAsMissed({
        state: adv.state,
        nowMs: t2 + r * 5_000 + 1_000,
        skip: true,
      });
      expect(skipped.ok).toBe(true);
      if (!skipped.ok) throw new Error("Expected ok");
      current = skipped.state;
    }

    expect(current.status).toBe("completed");
    expect(current.rounds).toHaveLength(ROUNDS_PER_RUN);
    expect(current.currentRoundIndex).toBe(6);

    // Cannot advance after completion
    const advAfter = advanceRound({ state: current, nowMs: t2 + 100_000 });
    expect(advAfter.ok).toBe(false);
    if (!advAfter.ok) {
      expect(advAfter.errorCode).toBe(API_ERROR_CODES.SESSION_COMPLETED);
    }
  });

  it("returns suggestion on fuzzy match without locking, locks on exact follow-up, and flags duplicate on fuzzy reuse", () => {
    const fuzzyDict = compileRoundDictionary([
      { entityId: "relic_paels_flesh", canonicalName: "Pael's Flesh", aliases: [] },
      { entityId: "card_bash", canonicalName: "Bash", aliases: [] },
    ]);

    const lookup = (entityId: string) => {
      if (entityId === "relic_paels_flesh") {
        return { canonicalName: "Pael's Flesh", guessCount: 2, totalPlayers: 50, prior: 0.04 };
      }
      return undefined;
    };

    const t0 = Date.parse("2026-12-02T00:00:00.000Z");
    const initial = createInitialRunState({
      sessionId: "sess_fuzzy",
      puzzleId: "puz_1",
      puzzleSlug: "daily-1",
      puzzleTitle: "Relic Recall",
      mode: "daily",
      branch: "beta",
      patchVersion: "v0.114.0",
      prompts: makePrompts(),
      startedAtMs: t0,
    });

    // Fuzzy input "pael flesh" should suggest "Pael's Flesh" and keep round active
    const sugRes = evaluateRoundGuess({
      state: initial,
      rawInput: "pael flesh",
      dictionary: fuzzyDict,
      nowMs: t0 + 2_000,
      getCandidateInfo: lookup,
    });
    expect(sugRes.ok).toBe(true);
    if (!sugRes.ok) throw new Error("Expected ok");
    expect(sugRes.outcome).toBe("suggestion");
    expect(sugRes.suggestedAnswer).toBe("Pael's Flesh");
    expect(sugRes.message).toContain("Pael's Flesh");
    expect(sugRes.roundResult).toBeNull();
    expect(sugRes.state.currentRoundStatus).toBe("active");
    expect(sugRes.state.totalScore).toBe(0);

    // Submitting the exact suggested answer locks the round and awards points
    const lockedRes = evaluateRoundGuess({
      state: sugRes.state,
      rawInput: "Pael's Flesh",
      dictionary: fuzzyDict,
      nowMs: t0 + 3_000,
      getCandidateInfo: lookup,
    });
    expect(lockedRes.ok).toBe(true);
    if (!lockedRes.ok) throw new Error("Expected ok");
    expect(lockedRes.outcome).toBe("valid");
    expect(lockedRes.roundResult?.entityId).toBe("relic_paels_flesh");
    expect(lockedRes.roundResult?.entityName).toBe("Pael's Flesh");
    expect(lockedRes.state.currentRoundStatus).toBe("revealed");
    expect(lockedRes.state.totalScore).toBeGreaterThan(0);

    // Advancing to round 1 and typing the fuzzy version "pael flesh" again returns duplicate (not suggestion)
    const adv = advanceRound({ state: lockedRes.state, nowMs: t0 + 5_000 });
    expect(adv.ok).toBe(true);
    if (!adv.ok) throw new Error("Expected ok");

    const dupFuzzy = evaluateRoundGuess({
      state: adv.state,
      rawInput: "pael flesh",
      dictionary: fuzzyDict,
      nowMs: t0 + 6_000,
      getCandidateInfo: lookup,
    });
    expect(dupFuzzy.ok).toBe(true);
    if (!dupFuzzy.ok) throw new Error("Expected ok");
    expect(dupFuzzy.outcome).toBe("duplicate");
    expect(dupFuzzy.roundResult).toBeNull();
    expect(dupFuzzy.state.currentRoundStatus).toBe("active");
  });
});
