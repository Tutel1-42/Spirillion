import {
  compilePuzzlePack,
  generateDailyPuzzlePack,
  loadDefaultCatalog,
} from "@spirillion/catalog";
import { createInMemoryStorage, seedDatabase } from "@spirillion/db";
import {
  API_ERROR_CODES,
  MAX_TOTAL_SCORE,
  ROUND_DURATION_MS,
  ROUNDS_PER_RUN,
  TIMER_GRACE_MS,
  AdminFeedbackListResponseSchema,
  ApiErrorSchema,
  ArchiveListResponseSchema,
  DailyPuzzleResponseSchema,
  GuessResponseSchema,
  NextRoundResponseSchema,
  RevealResponseSchema,
  SessionStateSchema,
  SubmitFeedbackResponseSchema,
} from "@spirillion/shared";
import { describe, expect, it } from "vitest";
import { createSpirillionApp } from "../app.js";
import {
  getOrIssuePlayerCookie,
  validateProductionSessionSecret,
} from "../auth.js";

function extractCookieHeader(setCookieHeader: string | null): string {
  if (!setCookieHeader) {
    throw new Error("Expected Set-Cookie header to be present.");
  }
  const firstSegment = setCookieHeader.split(";")[0];
  if (!firstSegment) {
    throw new Error("Malformed Set-Cookie header.");
  }
  return firstSegment;
}

function collectJsonLeavesAndKeys(
  value: unknown,
  keys: Set<string>,
  strings: Set<string>,
): void {
  if (typeof value === "string") {
    strings.add(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectJsonLeavesAndKeys(item, keys, strings);
    }
    return;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      keys.add(k);
      collectJsonLeavesAndKeys(v, keys, strings);
    }
  }
}

function assertNoAnswerLeakage(
  payload: unknown,
  allCandidateIds: Set<string>,
  allCandidateNames: Set<string>,
  allowedLockedIds: Set<string>,
  allowedLockedNames: Set<string>,
): void {
  const keys = new Set<string>();
  const strings = new Set<string>();
  collectJsonLeavesAndKeys(payload, keys, strings);

  expect(keys.has("answers")).toBe(false);
  expect(keys.has("answerBank")).toBe(false);
  expect(keys.has("roundsJson")).toBe(false);
  expect(keys.has("filter")).toBe(false);

  for (const id of allCandidateIds) {
    if (!allowedLockedIds.has(id)) {
      expect(strings.has(id)).toBe(false);
    }
  }

  for (const name of allCandidateNames) {
    if (!allowedLockedNames.has(name)) {
      expect(strings.has(name)).toBe(false);
    }
  }
}

async function setupTestHarness(
  initialNowMs = Date.parse("2026-12-02T12:00:00.000Z"),
  options?: { rateLimitMax?: number; adminKey?: string },
) {
  let nowMs = initialNowMs;
  const catalog = loadDefaultCatalog();
  const storage = createInMemoryStorage();
  await seedDatabase(storage, catalog, {
    dailyDate: new Date(initialNowMs).toISOString().slice(0, 10),
  });

  const app = createSpirillionApp({
    storage,
    catalog,
    now: () => nowMs,
    rateLimitMax: options?.rateLimitMax,
    adminKey: options?.adminKey,
  });

  return {
    app,
    storage,
    catalog,
    getNow: () => nowMs,
    setNow: (nextMs: number) => {
      nowMs = nextMs;
    },
    advanceTime: (deltaMs: number) => {
      nowMs += deltaMs;
    },
  };
}

describe("auth cookie signing", () => {
  it("issues signed cookie on http://localhost without Secure and verifies it via timingSafeEqual", () => {
    const first = getOrIssuePlayerCookie(undefined, { isHttps: false });
    expect(first.playerTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(first.setCookieHeader).toBeDefined();
    expect(first.setCookieHeader).toContain("spirillion_player=");
    expect(first.setCookieHeader).toContain("HttpOnly");
    expect(first.setCookieHeader).toContain("SameSite=Lax");
    expect(first.setCookieHeader).toContain("Max-Age=31536000");
    expect(first.setCookieHeader).not.toContain("Secure");

    const cookiePair = extractCookieHeader(first.setCookieHeader ?? null);
    const second = getOrIssuePlayerCookie(cookiePair, { isHttps: false });
    expect(second.setCookieHeader).toBeUndefined();
    expect(second.playerTokenHash).toBe(first.playerTokenHash);

    const tampered = getOrIssuePlayerCookie(`${cookiePair.slice(0, -4)}dead`, {
      isHttps: false,
    });
    expect(tampered.setCookieHeader).toBeDefined();
    expect(tampered.playerTokenHash).not.toBe(first.playerTokenHash);
  });
});

describe("Spirillion API v1", () => {
  it("runs a complete 7-round daily session with zero answer leakage and valid reveal", async () => {
    const ctx = await setupTestHarness();

    const healthRes = await ctx.app.request("http://localhost:3000/api/v1/health");
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { ok: boolean; branch: string };
    expect(healthJson.ok).toBe(true);
    expect(healthJson.branch).toBe("beta");

    const cookie = extractCookieHeader(healthRes.headers.get("set-cookie"));

    const dailyRes = await ctx.app.request("http://localhost:3000/api/v1/puzzles/daily", {
      headers: { cookie },
    });
    expect(dailyRes.status).toBe(200);
    const dailyData = DailyPuzzleResponseSchema.parse(await dailyRes.json());
    expect(dailyData.existingSession).toBeNull();
    expect(dailyData.puzzle.scheduledDate).toBe("2026-12-02");

    const pack =
      ctx.catalog.puzzles.find((p) => p.id === dailyData.puzzle.id) ??
      generateDailyPuzzlePack(dailyData.puzzle.scheduledDate!, ctx.catalog);
    const compiled = compilePuzzlePack(pack, ctx.catalog);

    const allCandidateIds = new Set<string>();
    const allCandidateNames = new Set<string>();
    for (const round of compiled.rounds) {
      for (const ans of round.answers) {
        allCandidateIds.add(ans.id);
        allCandidateNames.add(ans.name);
      }
    }

    const allowedLockedIds = new Set<string>();
    const allowedLockedNames = new Set<string>();

    assertNoAnswerLeakage(
      dailyData,
      allCandidateIds,
      allCandidateNames,
      allowedLockedIds,
      allowedLockedNames,
    );

    const startRes = await ctx.app.request("http://localhost:3000/api/v1/sessions", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ puzzleId: dailyData.puzzle.id, mode: "daily" }),
    });
    expect(startRes.status).toBe(201);
    const startedSession = SessionStateSchema.parse(await startRes.json());
    assertNoAnswerLeakage(
      startedSession,
      allCandidateIds,
      allCandidateNames,
      allowedLockedIds,
      allowedLockedNames,
    );

    // Repeating POST /sessions in daily mode resumes the existing session (200)
    const resumeRes = await ctx.app.request("http://localhost:3000/api/v1/sessions", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ puzzleId: dailyData.puzzle.id, mode: "daily" }),
    });
    expect(resumeRes.status).toBe(200);
    const resumedSession = SessionStateSchema.parse(await resumeRes.json());
    expect(resumedSession.sessionId).toBe(startedSession.sessionId);

    // Premature GET /reveal must fail with 409 and leak nothing
    const prematureReveal = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${startedSession.sessionId}/reveal`,
      { headers: { cookie } },
    );
    expect(prematureReveal.status).toBe(409);
    const prematureError = ApiErrorSchema.parse(await prematureReveal.json());
    expect(prematureError.error.code).toBe(API_ERROR_CODES.CONFLICT);
    assertNoAnswerLeakage(
      prematureError,
      allCandidateIds,
      allCandidateNames,
      allowedLockedIds,
      allowedLockedNames,
    );

    // Play through all 7 rounds
    const pickedIds = new Set<string>();
    for (let roundIndex = 0; roundIndex < ROUNDS_PER_RUN; roundIndex++) {
      const roundAnswers = compiled.rounds[roundIndex]!.answers;

      if (roundIndex === 0) {
        // Test invalid guess first
        const invalidRes = await ctx.app.request(
          `http://localhost:3000/api/v1/sessions/${startedSession.sessionId}/guess`,
          {
            method: "POST",
            headers: { cookie, "content-type": "application/json" },
            body: JSON.stringify({
              input: "Definitely Not A Real Card Name",
              idempotencyKey: `invalid-${roundIndex}`,
            }),
          },
        );
        expect(invalidRes.status).toBe(200);
        const invalidParsed = GuessResponseSchema.parse(await invalidRes.json());
        expect(invalidParsed.outcome).toBe("invalid");
        expect(invalidParsed.roundResult).toBeNull();
        assertNoAnswerLeakage(
          invalidParsed,
          allCandidateIds,
          allCandidateNames,
          allowedLockedIds,
          allowedLockedNames,
        );
      }

      if (roundIndex === 6) {
        // Skip final round via /timeout with skip: true
        const skipRes = await ctx.app.request(
          `http://localhost:3000/api/v1/sessions/${startedSession.sessionId}/timeout`,
          {
            method: "POST",
            headers: { cookie, "content-type": "application/json" },
            body: JSON.stringify({
              skip: true,
              idempotencyKey: "skip-final-round",
            }),
          },
        );
        expect(skipRes.status).toBe(200);
        const skipParsed = GuessResponseSchema.parse(await skipRes.json());
        expect(skipParsed.outcome).toBe("timeout");
        expect(skipParsed.roundResult?.status).toBe("missed");
        expect(skipParsed.roundResult?.pointsAwarded).toBe(0);
        expect(skipParsed.session.status).toBe("completed");
      } else {
        const chosen = roundAnswers.find((a) => !pickedIds.has(a.id))!;
        pickedIds.add(chosen.id);

        const guessRes = await ctx.app.request(
          `http://localhost:3000/api/v1/sessions/${startedSession.sessionId}/guess`,
          {
            method: "POST",
            headers: { cookie, "content-type": "application/json" },
            body: JSON.stringify({
              input: chosen.name,
              idempotencyKey: `guess-round-${roundIndex}`,
            }),
          },
        );
        expect(guessRes.status).toBe(200);
        const guessParsed = GuessResponseSchema.parse(await guessRes.json());
        expect(guessParsed.outcome).toBe("valid");
        expect(guessParsed.roundResult?.entityId).toBe(chosen.id);

        allowedLockedIds.add(chosen.id);
        allowedLockedNames.add(chosen.name);

        assertNoAnswerLeakage(
          guessParsed,
          allCandidateIds,
          allCandidateNames,
          allowedLockedIds,
          allowedLockedNames,
        );

        const nextRes = await ctx.app.request(
          `http://localhost:3000/api/v1/sessions/${startedSession.sessionId}/next-round`,
          {
            method: "POST",
            headers: { cookie },
          },
        );
        expect(nextRes.status).toBe(200);
        const nextParsed = NextRoundResponseSchema.parse(await nextRes.json());
        expect(nextParsed.session.currentRoundIndex).toBe(roundIndex + 1);
        expect(nextParsed.session.currentRoundStatus).toBe("active");

        assertNoAnswerLeakage(
          nextParsed,
          allCandidateIds,
          allCandidateNames,
          allowedLockedIds,
          allowedLockedNames,
        );
      }
    }

    // Fetch reveal after completion
    const revealRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${startedSession.sessionId}/reveal`,
      { headers: { cookie } },
    );
    expect(revealRes.status).toBe(200);
    const reveal = RevealResponseSchema.parse(await revealRes.json());

    expect(reveal.sessionId).toBe(startedSession.sessionId);
    expect(reveal.maxPossibleScore).toBe(MAX_TOTAL_SCORE);
    expect(reveal.isEstimated).toBe(true);
    expect(reveal.totalPlayers).toBe(1);
    expect(reveal.percentile).toBeGreaterThanOrEqual(1);
    expect(reveal.percentile).toBeLessThanOrEqual(100);
    expect(reveal.histogram).toHaveLength(10);
    expect(reveal.histogram.filter((b) => b.isPlayerBucket)).toHaveLength(1);
    expect(reveal.rounds).toHaveLength(7);
    expect(reveal.shareText).toContain(dailyData.puzzle.title);
    expect(reveal.shareText).toContain(dailyData.puzzle.patchVersion);

    for (const roundBreakdown of reveal.rounds) {
      expect(roundBreakdown.topCommon.length).toBeGreaterThan(0);
      expect(roundBreakdown.topCommon.length).toBeLessThanOrEqual(3);
      expect(roundBreakdown.missedAncient.length).toBeLessThanOrEqual(4);
      for (const missed of roundBreakdown.missedAncient) {
        expect(missed.entityId).not.toBe(roundBreakdown.playerResult.entityId);
      }

      expect(roundBreakdown.allAnswers.length).toBe(
        roundBreakdown.totalValidCount,
      );
      expect(roundBreakdown.rarityBreakdown.map((b) => b.tier)).toEqual([
        "common",
        "uncommon",
        "rare",
        "ancient",
      ]);
      const tierCountSum = roundBreakdown.rarityBreakdown.reduce(
        (sum, bucket) => sum + bucket.totalCount,
        0,
      );
      expect(tierCountSum).toBe(roundBreakdown.allAnswers.length);
      for (const bucket of roundBreakdown.rarityBreakdown) {
        expect(bucket.examples.length).toBeLessThanOrEqual(4);
        expect(bucket.totalCount).toBeGreaterThanOrEqual(bucket.examples.length);
        for (const example of bucket.examples) {
          expect(example.rarityTier).toBe(bucket.tier);
        }
      }
    }
  });

  it("enforces idempotency without double-incrementing statsStore", async () => {
    const ctx = await setupTestHarness();

    const dailyRes = await ctx.app.request("http://localhost:3000/api/v1/puzzles/daily");
    const cookie = extractCookieHeader(dailyRes.headers.get("set-cookie"));
    const daily = DailyPuzzleResponseSchema.parse(await dailyRes.json());

    const startRes = await ctx.app.request("http://localhost:3000/api/v1/sessions", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ puzzleId: daily.puzzle.id, mode: "daily" }),
    });
    const session = SessionStateSchema.parse(await startRes.json());

    const pack =
      ctx.catalog.puzzles.find((p) => p.id === daily.puzzle.id) ??
      generateDailyPuzzlePack(daily.puzzle.scheduledDate!, ctx.catalog);
    const compiled = compilePuzzlePack(pack, ctx.catalog);
    const answer = compiled.rounds[0]!.answers[0]!;

    const firstGuessRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/guess`,
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          input: answer.name,
          idempotencyKey: "same-key-123",
        }),
      },
    );
    expect(firstGuessRes.status).toBe(200);
    const firstGuess = GuessResponseSchema.parse(await firstGuessRes.json());

    // Advance time slightly and replay exact same idempotencyKey
    ctx.advanceTime(1_000);
    const replayGuessRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/guess`,
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          input: answer.name,
          idempotencyKey: "same-key-123",
        }),
      },
    );
    expect(replayGuessRes.status).toBe(200);
    const replayGuess = GuessResponseSchema.parse(await replayGuessRes.json());

    expect(replayGuess).toEqual(firstGuess);

    const roundStats = await ctx.storage.statsStore.getRoundStats(
      daily.puzzle.id,
      0,
      answer.id,
    );
    expect(roundStats.totalPlayers).toBe(1);
    expect(roundStats.entityGuessCount).toBe(1);
  });

  it("enforces server timer + 1500ms grace and turns late valid guess into timeout", async () => {
    const ctx = await setupTestHarness();

    const dailyRes = await ctx.app.request("http://localhost:3000/api/v1/puzzles/daily");
    const cookie = extractCookieHeader(dailyRes.headers.get("set-cookie"));
    const daily = DailyPuzzleResponseSchema.parse(await dailyRes.json());

    const startRes = await ctx.app.request("http://localhost:3000/api/v1/sessions", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ puzzleId: daily.puzzle.id, mode: "daily" }),
    });
    const session = SessionStateSchema.parse(await startRes.json());

    const pack =
      ctx.catalog.puzzles.find((p) => p.id === daily.puzzle.id) ??
      generateDailyPuzzlePack(daily.puzzle.scheduledDate!, ctx.catalog);
    const compiled = compilePuzzlePack(pack, ctx.catalog);
    const round0Answer = compiled.rounds[0]!.answers[0]!;
    const round1Answer = compiled.rounds[1]!.answers[0]!;

    // Premature /timeout (skip: false) before timer expires -> 409 TIMER_NOT_EXPIRED
    ctx.advanceTime(10_000);
    const earlyTimeoutRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/timeout`,
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          skip: false,
          idempotencyKey: "early-timeout",
        }),
      },
    );
    expect(earlyTimeoutRes.status).toBe(409);
    const earlyErr = ApiErrorSchema.parse(await earlyTimeoutRes.json());
    expect(earlyErr.error.code).toBe(API_ERROR_CODES.TIMER_NOT_EXPIRED);

    // At 31_500ms (exactly at ROUND_DURATION_MS + TIMER_GRACE_MS), guess still succeeds
    ctx.advanceTime(ROUND_DURATION_MS + TIMER_GRACE_MS - 10_000);
    const graceGuessRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/guess`,
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          input: round0Answer.name,
          idempotencyKey: "grace-edge-guess",
        }),
      },
    );
    expect(graceGuessRes.status).toBe(200);
    const graceGuess = GuessResponseSchema.parse(await graceGuessRes.json());
    expect(graceGuess.outcome).toBe("valid");

    // Advance to round 1
    await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/next-round`,
      { method: "POST", headers: { cookie } },
    );

    // Advance clock by 31_600ms -> beyond grace window -> valid guess becomes timeout
    ctx.advanceTime(31_600);
    const expiredGuessRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/guess`,
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          input: round1Answer.name,
          idempotencyKey: "expired-guess",
        }),
      },
    );
    expect(expiredGuessRes.status).toBe(200);
    const expiredGuess = GuessResponseSchema.parse(await expiredGuessRes.json());
    expect(expiredGuess.outcome).toBe("timeout");
    expect(expiredGuess.roundResult?.status).toBe("missed");
    expect(expiredGuess.roundResult?.rarityTier).toBe("missed");
    expect(expiredGuess.roundResult?.pointsAwarded).toBe(0);
    expect(expiredGuess.roundResult?.entityId).toBeNull();
  });

  it("rotates daily puzzle across UTC midnight and via deterministic fallback", async () => {
    const beforeMidnight = Date.parse("2026-12-02T23:59:50.000Z");
    const ctx = await setupTestHarness(beforeMidnight);

    const day1Res = await ctx.app.request("http://localhost:3000/api/v1/puzzles/daily");
    const cookie = extractCookieHeader(day1Res.headers.get("set-cookie"));
    const day1 = DailyPuzzleResponseSchema.parse(await day1Res.json());
    expect(day1.puzzle.scheduledDate).toBe("2026-12-02");

    // Advance 20 seconds across UTC midnight
    ctx.advanceTime(20_000);
    const day2Res = await ctx.app.request("http://localhost:3000/api/v1/puzzles/daily", {
      headers: { cookie },
    });
    const day2 = DailyPuzzleResponseSchema.parse(await day2Res.json());
    expect(day2.puzzle.scheduledDate).toBe("2026-12-03");
    expect(day2.puzzle.id).not.toBe(day1.puzzle.id);

    // Jump to an unscheduled future date to verify deterministic modulo fallback
    ctx.setNow(Date.parse("2027-05-01T10:00:00.000Z"));
    const futureDay1Res = await ctx.app.request(
      "http://localhost:3000/api/v1/puzzles/daily",
      { headers: { cookie } },
    );
    const futureDay1 = DailyPuzzleResponseSchema.parse(await futureDay1Res.json());
    expect(futureDay1.puzzle.scheduledDate).toBe("2027-05-01");

    ctx.setNow(Date.parse("2027-05-02T10:00:00.000Z"));
    const futureDay2Res = await ctx.app.request(
      "http://localhost:3000/api/v1/puzzles/daily",
      { headers: { cookie } },
    );
    const futureDay2 = DailyPuzzleResponseSchema.parse(await futureDay2Res.json());
    expect(futureDay2.puzzle.scheduledDate).toBe("2027-05-02");
    expect(futureDay2.puzzle.id).not.toBe(futureDay1.puzzle.id);
  });

  it("tracks archive completions, enforces session ownership, and applies rate limits", async () => {
    const ctx = await setupTestHarness(undefined, { rateLimitMax: 25 });

    const archiveRes = await ctx.app.request(
      "http://localhost:3000/api/v1/puzzles/archive",
    );
    expect(archiveRes.status).toBe(200);
    const playerCookie = extractCookieHeader(archiveRes.headers.get("set-cookie"));
    const archiveData = ArchiveListResponseSchema.parse(await archiveRes.json());
    expect(archiveData.puzzles.length).toBe(ctx.catalog.puzzles.length);

    const archivePack = archiveData.puzzles.find(
      (item) => item.puzzle.mode === "archive",
    )!;
    const startRes = await ctx.app.request("http://localhost:3000/api/v1/sessions", {
      method: "POST",
      headers: { cookie: playerCookie, "content-type": "application/json" },
      body: JSON.stringify({ puzzleId: archivePack.puzzle.id, mode: "archive" }),
    });
    expect(startRes.status).toBe(201);
    const session = SessionStateSchema.parse(await startRes.json());

    // A second player cannot access the first player's session
    const otherHealthRes = await ctx.app.request(
      "http://localhost:3000/api/v1/health",
    );
    const otherCookie = extractCookieHeader(
      otherHealthRes.headers.get("set-cookie"),
    );

    const forbiddenRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/next-round`,
      {
        method: "POST",
        headers: { cookie: otherCookie },
      },
    );
    expect(forbiddenRes.status).toBe(403);
    const forbiddenErr = ApiErrorSchema.parse(await forbiddenRes.json());
    expect(forbiddenErr.error.code).toBe(API_ERROR_CODES.FORBIDDEN);

    // Complete all 7 rounds via skip to verify archive bestScore/completedCount update
    for (let r = 0; r < ROUNDS_PER_RUN; r++) {
      const skipRes = await ctx.app.request(
        `http://localhost:3000/api/v1/sessions/${session.sessionId}/timeout`,
        {
          method: "POST",
          headers: { cookie: playerCookie, "content-type": "application/json" },
          body: JSON.stringify({ skip: true, idempotencyKey: `arch-skip-${r}` }),
        },
      );
      expect(skipRes.status).toBe(200);
      if (r < ROUNDS_PER_RUN - 1) {
        await ctx.app.request(
          `http://localhost:3000/api/v1/sessions/${session.sessionId}/next-round`,
          { method: "POST", headers: { cookie: playerCookie } },
        );
      }
    }

    const updatedArchiveRes = await ctx.app.request(
      "http://localhost:3000/api/v1/puzzles/archive",
      { headers: { cookie: playerCookie } },
    );
    const updatedArchive = ArchiveListResponseSchema.parse(
      await updatedArchiveRes.json(),
    );
    const updatedItem = updatedArchive.puzzles.find(
      (item) => item.puzzle.id === archivePack.puzzle.id,
    )!;
    expect(updatedItem.completedCount).toBe(1);
    expect(updatedItem.bestScore).toBe(0);

    // Rate limit check on otherCookie (already made 2 requests: health + forbidden next-round)
    let hit429 = false;
    for (let i = 0; i < 30; i++) {
      const res = await ctx.app.request("http://localhost:3000/api/v1/health", {
        headers: { cookie: otherCookie },
      });
      if (res.status === 429) {
        hit429 = true;
        const rateErr = ApiErrorSchema.parse(await res.json());
        expect(rateErr.error.code).toBe(API_ERROR_CODES.RATE_LIMITED);
        break;
      }
    }
    expect(hit429).toBe(true);
  });

  it("returns autocorrect suggestion on fuzzy match without locking or recording stats, then locks on exact confirmation", async () => {
    const ctx = await setupTestHarness();

    const dailyRes = await ctx.app.request("http://localhost:3000/api/v1/puzzles/daily");
    const cookie = extractCookieHeader(dailyRes.headers.get("set-cookie"));
    const daily = DailyPuzzleResponseSchema.parse(await dailyRes.json());

    const startRes = await ctx.app.request("http://localhost:3000/api/v1/sessions", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ puzzleId: daily.puzzle.id, mode: "daily" }),
    });
    const session = SessionStateSchema.parse(await startRes.json());

    const pack =
      ctx.catalog.puzzles.find((p) => p.id === daily.puzzle.id) ??
      generateDailyPuzzlePack(daily.puzzle.scheduledDate!, ctx.catalog);
    const compiled = compilePuzzlePack(pack, ctx.catalog);

    // Find a round-0 answer long enough for a clean 1-char interior transposition fuzzy match
    const target = compiled.rounds[0]!.answers.find((a) => {
      const clean = a.name.replace(/[^a-zA-Z0-9 ]/g, "");
      return clean.length >= 8 && clean[2] !== clean[3] && clean[2] !== " " && clean[3] !== " ";
    })!;
    expect(target).toBeDefined();

    const typoInput =
      target.name.slice(0, 2) + target.name[3] + target.name[2] + target.name.slice(4);

    const suggestionRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/guess`,
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          input: typoInput,
          idempotencyKey: "fuzzy-suggestion-1",
        }),
      },
    );
    expect(suggestionRes.status).toBe(200);
    const suggestionParsed = GuessResponseSchema.parse(await suggestionRes.json());
    expect(suggestionParsed.outcome).toBe("suggestion");
    expect(suggestionParsed.suggestedAnswer).toBe(target.name);
    expect(suggestionParsed.roundResult).toBeNull();
    expect(suggestionParsed.session.currentRoundStatus).toBe("active");

    // Stats must NOT be incremented on suggestion
    const statsBefore = await ctx.storage.statsStore.getRoundStats(
      daily.puzzle.id,
      0,
      target.id,
    );
    expect(statsBefore.totalPlayers).toBe(0);
    expect(statsBefore.entityGuessCount).toBe(0);

    // Submitting the confirmed suggestion locks the round and increments stats
    const confirmRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/guess`,
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          input: suggestionParsed.suggestedAnswer!,
          idempotencyKey: "fuzzy-confirm-1",
        }),
      },
    );
    expect(confirmRes.status).toBe(200);
    const confirmParsed = GuessResponseSchema.parse(await confirmRes.json());
    expect(confirmParsed.outcome).toBe("valid");
    expect(confirmParsed.roundResult?.entityId).toBe(target.id);
    expect(confirmParsed.session.currentRoundStatus).toBe("revealed");

    const statsAfter = await ctx.storage.statsStore.getRoundStats(
      daily.puzzle.id,
      0,
      target.id,
    );
    expect(statsAfter.totalPlayers).toBe(1);
    expect(statsAfter.entityGuessCount).toBe(1);
  });

  it("stores and updates run ratings and prompt suggestions on completed sessions and exposes admin export", async () => {
    const ctx = await setupTestHarness(undefined, {
      adminKey: "super-secret-admin-key",
    });

    const dailyRes = await ctx.app.request(
      "http://localhost:3000/api/v1/puzzles/daily",
    );
    const cookie = extractCookieHeader(dailyRes.headers.get("set-cookie"));
    const daily = DailyPuzzleResponseSchema.parse(await dailyRes.json());

    const startRes = await ctx.app.request(
      "http://localhost:3000/api/v1/sessions",
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ puzzleId: daily.puzzle.id, mode: "daily" }),
      },
    );
    const session = SessionStateSchema.parse(await startRes.json());

    // Submitting feedback before completion fails with 409 CONFLICT
    const prematureRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/feedback`,
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ rating: 5, suggestionText: "Name a 0-cost card" }),
      },
    );
    expect(prematureRes.status).toBe(409);

    // Complete all 7 rounds via skip
    for (let r = 0; r < ROUNDS_PER_RUN; r++) {
      await ctx.app.request(
        `http://localhost:3000/api/v1/sessions/${session.sessionId}/timeout`,
        {
          method: "POST",
          headers: { cookie, "content-type": "application/json" },
          body: JSON.stringify({ skip: true, idempotencyKey: `fb-skip-${r}` }),
        },
      );
      if (r < ROUNDS_PER_RUN - 1) {
        await ctx.app.request(
          `http://localhost:3000/api/v1/sessions/${session.sessionId}/next-round`,
          { method: "POST", headers: { cookie } },
        );
      }
    }

    // Empty body fails validation with 400
    const emptyRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/feedback`,
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ rating: null, suggestionText: "   " }),
      },
    );
    expect(emptyRes.status).toBe(400);

    // Another player cannot submit feedback on someone else's session
    const otherHealth = await ctx.app.request(
      "http://localhost:3000/api/v1/health",
    );
    const otherCookie = extractCookieHeader(otherHealth.headers.get("set-cookie"));
    const forbiddenRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/feedback`,
      {
        method: "POST",
        headers: { cookie: otherCookie, "content-type": "application/json" },
        body: JSON.stringify({ rating: 3 }),
      },
    );
    expect(forbiddenRes.status).toBe(403);

    // Valid feedback submission succeeds
    const saveRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/feedback`,
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          rating: 5,
          suggestionText: "Name a 0-cost card",
        }),
      },
    );
    expect(saveRes.status).toBe(200);
    const saved = SubmitFeedbackResponseSchema.parse(await saveRes.json());
    expect(saved.feedback.rating).toBe(5);
    expect(saved.feedback.suggestionText).toBe("Name a 0-cost card");
    expect(saved.puzzleRating).toEqual({ averageRating: 5, ratingCount: 1 });

    // Updating the same session updates rating without double-counting
    const updateRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/feedback`,
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          rating: 4,
          suggestionText: "Name a 0-cost Attack card",
        }),
      },
    );
    expect(updateRes.status).toBe(200);
    const updated = SubmitFeedbackResponseSchema.parse(await updateRes.json());
    expect(updated.feedback.rating).toBe(4);
    expect(updated.puzzleRating).toEqual({ averageRating: 4, ratingCount: 1 });

    // GET /reveal includes persisted feedback and puzzleRating
    const revealRes = await ctx.app.request(
      `http://localhost:3000/api/v1/sessions/${session.sessionId}/reveal`,
      { headers: { cookie } },
    );
    expect(revealRes.status).toBe(200);
    const reveal = RevealResponseSchema.parse(await revealRes.json());
    expect(reveal.existingFeedback?.rating).toBe(4);
    expect(reveal.existingFeedback?.suggestionText).toBe(
      "Name a 0-cost Attack card",
    );
    expect(reveal.puzzleRating).toEqual({ averageRating: 4, ratingCount: 1 });

    // Admin export rejects missing/wrong key and returns items with valid bearer key
    const unauthAdmin = await ctx.app.request(
      "http://localhost:3000/api/v1/admin/feedback",
    );
    expect(unauthAdmin.status).toBe(403);

    const adminRes = await ctx.app.request(
      "http://localhost:3000/api/v1/admin/feedback?status=new",
      {
        headers: { authorization: "Bearer super-secret-admin-key" },
      },
    );
    expect(adminRes.status).toBe(200);
    const adminData = AdminFeedbackListResponseSchema.parse(
      await adminRes.json(),
    );
    expect(adminData.total).toBe(1);
    expect(adminData.items[0]?.suggestionText).toBe(
      "Name a 0-cost Attack card",
    );

    // Admin PATCH updates feedback status
    const feedbackId = adminData.items[0]!.id;
    const patchRes = await ctx.app.request(
      `http://localhost:3000/api/v1/admin/feedback/${feedbackId}`,
      {
        method: "PATCH",
        headers: {
          authorization: "Bearer super-secret-admin-key",
          "content-type": "application/json",
        },
        body: JSON.stringify({ status: "accepted" }),
      },
    );
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as {
      feedback: { status: string };
    };
    expect(patchBody.feedback.status).toBe("accepted");
  });

  it("generates unique daily puzzles across 5 consecutive UTC days without Day-4 lockout and exposes only past dailies in archive", async () => {
    const ctx = await setupTestHarness(Date.parse("2026-12-01T12:00:00.000Z"));
    let cookie = "";
    const seenPuzzleIds = new Set<string>();

    for (let dayOffset = 0; dayOffset < 5; dayOffset++) {
      ctx.setNow(
        Date.parse(`2026-12-0${dayOffset + 1}T12:00:00.000Z`),
      );
      const dailyRes = await ctx.app.request(
        "http://localhost:3000/api/v1/puzzles/daily",
        cookie ? { headers: { cookie } } : undefined,
      );
      expect(dailyRes.status).toBe(200);
      if (!cookie) {
        cookie = extractCookieHeader(dailyRes.headers.get("set-cookie"));
      }
      const daily = DailyPuzzleResponseSchema.parse(await dailyRes.json());
      expect(daily.puzzle.id).toBe(`daily-2026-12-0${dayOffset + 1}`);
      expect(daily.existingSession).toBeNull();
      expect(seenPuzzleIds.has(daily.puzzle.id)).toBe(false);
      seenPuzzleIds.add(daily.puzzle.id);

      // Player can start a fresh daily session on every single day (including Day 4 & 5)
      const startRes = await ctx.app.request(
        "http://localhost:3000/api/v1/sessions",
        {
          method: "POST",
          headers: { cookie, "content-type": "application/json" },
          body: JSON.stringify({ puzzleId: daily.puzzle.id, mode: "daily" }),
        },
      );
      expect(startRes.status).toBe(201);
    }

    // On Day 5 (2026-12-05), /archive includes past dailies (01..04) but excludes today's active daily (05)
    const archiveRes = await ctx.app.request(
      "http://localhost:3000/api/v1/puzzles/archive",
      { headers: { cookie } },
    );
    expect(archiveRes.status).toBe(200);
    const archive = ArchiveListResponseSchema.parse(await archiveRes.json());
    const archiveIds = archive.puzzles.map((p) => p.puzzle.id);
    expect(archiveIds).toContain("daily-2026-12-04");
    expect(archiveIds).toContain("daily-2026-12-01");
    expect(archiveIds).not.toContain("daily-2026-12-05");
  });

  it("reports readiness on /api/v1/ready and enforces strong SESSION_SECRET in production", async () => {
    const ctx = await setupTestHarness();
    const readyRes = await ctx.app.request(
      "http://localhost:3000/api/v1/ready",
    );
    expect(readyRes.status).toBe(200);
    const ready = (await readyRes.json()) as {
      ok: boolean;
      postgres: boolean;
      redis: boolean;
    };
    expect(ready.ok).toBe(true);
    expect(ready.postgres).toBe(true);
    expect(ready.redis).toBe(true);

    expect(() =>
      validateProductionSessionSecret({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://user:pass@host/db",
        SESSION_SECRET: "short",
      }),
    ).toThrow(/SESSION_SECRET/);

    expect(() =>
      validateProductionSessionSecret({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://user:pass@host/db",
        SESSION_SECRET: "a".repeat(64),
      }),
    ).not.toThrow();
  });
});
