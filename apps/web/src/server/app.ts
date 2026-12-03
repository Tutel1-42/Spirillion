import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import type { CatalogSnapshot } from "@spirillion/catalog";
import {
  DuplicateDailySessionError,
  type StorageBundle,
  type StoredPuzzleRecord,
  type StoredRunFeedbackRecord,
  type StoredSessionRecord,
} from "@spirillion/db";
import {
  advanceRound,
  buildScoreHistogram,
  computePercentile,
  createInitialRunState,
  evaluateRoundGuess,
  formatShareText,
  generateSyntheticBaseline,
  lockRoundAsMissed,
  scoreGuess,
} from "@spirillion/engine";
import {
  API_ERROR_CODES,
  CATALOG_BRANCH,
  CATALOG_PATCH_VERSION,
  FeedbackStatusSchema,
  MAX_TOTAL_SCORE,
  ROUNDS_PER_RUN,
  StartSessionRequestSchema,
  SubmitFeedbackRequestSchema,
  GuessRequestSchema,
  TimeoutRequestSchema,
  UpdateFeedbackStatusRequestSchema,
  type AdminFeedbackListResponse,
  type ApiError,
  type ApiErrorCode,
  type ArchiveListResponse,
  type ArchivePuzzleItem,
  type DailyPuzzleResponse,
  type GuessResponse,
  type NextRoundResponse,
  type PromptSummary,
  type PuzzleSummary,
  type RevealExampleEntity,
  type RevealRarityTier,
  type RevealResponse,
  type RevealRoundBreakdown,
  type RevealTierBucket,
  type RunFeedbackSummary,
  type SessionState,
  type SubmitFeedbackResponse,
} from "@spirillion/shared";
import { Hono, type Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";
import { getOrIssuePlayerCookie, isHttpsRequest } from "./auth.js";
import {
  extractPuzzlePrompts,
  getAppRuntime,
  getCompiledRoundData,
  type AppRuntime,
  type CompiledRoundData,
} from "./container.js";
import { getUtcDateString, resolveDailyPuzzle } from "./daily-scheduler.js";

const DEFAULT_RATE_LIMIT_MAX = 120;
const RATE_LIMIT_WINDOW_MS = 60_000;

export interface CreateSpirillionAppDeps {
  storage?: StorageBundle;
  catalog?: CatalogSnapshot;
  compiledRoundsCache?: Map<string, CompiledRoundData>;
  now?: () => number;
  rateLimitMax?: number;
  adminKey?: string;
}

type AppVariables = {
  playerTokenHash: string;
  runtime: AppRuntime;
};

type AppEnv = {
  Variables: AppVariables;
};

class HttpApiError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "HttpApiError";
  }
}

function buildErrorPayload(
  code: string,
  message: string,
  details?: unknown,
): ApiError {
  return {
    error: details !== undefined ? { code, message, details } : { code, message },
  };
}

function toRunFeedbackSummary(
  record: StoredRunFeedbackRecord,
): RunFeedbackSummary {
  return {
    id: record.id,
    sessionId: record.sessionId,
    puzzleId: record.puzzleId,
    rating: record.rating,
    suggestionText: record.suggestionText,
    status: record.status,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function constantTimeSecretEqual(expected: string, provided: string): boolean {
  const expectedDigest = createHash("sha256").update(expected).digest();
  const providedDigest = createHash("sha256").update(provided).digest();
  return timingSafeEqual(expectedDigest, providedDigest);
}

function hashStringSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function toPuzzleSummary(
  puzzle: StoredPuzzleRecord,
  prompts: PromptSummary[],
  scheduledDateOverride?: string | null,
): PuzzleSummary {
  return {
    id: puzzle.id,
    slug: puzzle.slug,
    title: puzzle.title,
    description: puzzle.description,
    mode: puzzle.mode,
    scheduledDate:
      scheduledDateOverride !== undefined
        ? scheduledDateOverride
        : puzzle.scheduledDate,
    branch: puzzle.branch,
    patchVersion: puzzle.patchVersion,
    prompts,
  };
}

function toSessionState(
  session: StoredSessionRecord,
  puzzle: StoredPuzzleRecord,
  prompts: PromptSummary[],
  nowMs: number,
): SessionState {
  const currentPrompt = prompts[session.currentRoundIndex];
  if (!currentPrompt) {
    throw new HttpApiError(
      500,
      API_ERROR_CODES.INTERNAL_ERROR,
      `Missing prompt for round ${session.currentRoundIndex}.`,
    );
  }

  return {
    sessionId: session.id,
    puzzleId: puzzle.id,
    puzzleSlug: puzzle.slug,
    puzzleTitle: puzzle.title,
    mode: session.mode,
    branch: puzzle.branch,
    patchVersion: puzzle.patchVersion,
    status: session.status,
    currentRoundIndex: session.currentRoundIndex,
    currentRoundStatus: session.currentRoundStatus,
    currentRoundPrompt: currentPrompt,
    currentRoundStartedAt: session.currentRoundStartedAt.toISOString(),
    currentRoundExpiresAt: session.currentRoundExpiresAt.toISOString(),
    serverNow: new Date(nowMs).toISOString(),
    totalScore: session.totalScore,
    rounds: session.roundsStateJson,
    prompts,
  };
}

async function parseJsonBody<TSchema extends z.ZodTypeAny>(
  c: Context<AppEnv>,
  schema: TSchema,
): Promise<z.infer<TSchema>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HttpApiError(
      400,
      API_ERROR_CODES.VALIDATION_ERROR,
      "Request body must be valid JSON.",
    );
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new HttpApiError(
      400,
      API_ERROR_CODES.VALIDATION_ERROR,
      "Request validation failed.",
      parsed.error.flatten(),
    );
  }
  return parsed.data;
}

async function loadOwnedSessionOrThrow(
  runtime: AppRuntime,
  sessionId: string,
  playerTokenHash: string,
): Promise<{ session: StoredSessionRecord; puzzle: StoredPuzzleRecord }> {
  const session = await runtime.storage.sessionRepo.getSessionById(sessionId);
  if (!session) {
    throw new HttpApiError(
      404,
      API_ERROR_CODES.NOT_FOUND,
      `Session "${sessionId}" was not found.`,
    );
  }
  if (session.playerTokenHash !== playerTokenHash) {
    throw new HttpApiError(
      403,
      API_ERROR_CODES.FORBIDDEN,
      "You do not have access to this game session.",
    );
  }

  const puzzle = await runtime.storage.catalogRepo.getPuzzleById(session.puzzleId);
  if (!puzzle) {
    throw new HttpApiError(
      404,
      API_ERROR_CODES.NOT_FOUND,
      `Puzzle "${session.puzzleId}" was not found.`,
    );
  }

  return { session, puzzle };
}

/**
 * Creates the Hono API application mounted under `/api/v1`.
 */
export function createSpirillionApp(
  deps?: CreateSpirillionAppDeps,
): Hono<AppEnv> {
  const now = deps?.now ?? (() => Date.now());
  const rateLimitMax = deps?.rateLimitMax ?? DEFAULT_RATE_LIMIT_MAX;
  const injectedCache = deps?.compiledRoundsCache ?? new Map<string, CompiledRoundData>();

  let injectedRuntime: AppRuntime | null = null;
  if (deps?.storage) {
    injectedRuntime = {
      storage: deps.storage,
      catalog: deps.catalog ?? (null as unknown as CatalogSnapshot),
      compiledRoundsCache: injectedCache,
    };
  }

  const resolveRuntime = async (): Promise<AppRuntime> => {
    if (injectedRuntime) {
      if (!injectedRuntime.catalog) {
        const { loadDefaultCatalog } = await import("@spirillion/catalog");
        injectedRuntime.catalog = loadDefaultCatalog();
      }
      return injectedRuntime;
    }
    return getAppRuntime();
  };

  const root = new Hono<AppEnv>();

  root.onError((err, c) => {
    if (err instanceof HttpApiError) {
      return c.json(
        buildErrorPayload(err.code, err.message, err.details),
        err.status,
      );
    }

    console.error("Unhandled Spirillion API error:", err);
    return c.json(
      buildErrorPayload(
        API_ERROR_CODES.INTERNAL_ERROR,
        "An unexpected server error occurred.",
      ),
      500,
    );
  });

  root.notFound((c) => {
    return c.json(
      buildErrorPayload(API_ERROR_CODES.NOT_FOUND, "API route not found."),
      404,
    );
  });

  const api = root.basePath("/api/v1");

  api.use("*", async (c, next) => {
    const isHttps = isHttpsRequest(c.req.url, c.req.raw.headers);
    const { playerTokenHash, setCookieHeader } = getOrIssuePlayerCookie(
      c.req.header("cookie"),
      { isHttps },
    );

    c.set("playerTokenHash", playerTokenHash);
    if (setCookieHeader) {
      c.header("Set-Cookie", setCookieHeader);
    }

    const runtime = await resolveRuntime();
    c.set("runtime", runtime);

    const nowMs = now();
    const rateLimit = await runtime.storage.rateLimiter.consume(
      playerTokenHash,
      rateLimitMax,
      RATE_LIMIT_WINDOW_MS,
      nowMs,
    );

    if (!rateLimit.allowed) {
      c.header("Retry-After", String(rateLimit.retryAfterSec));
      return c.json(
        buildErrorPayload(
          API_ERROR_CODES.RATE_LIMITED,
          "Rate limit exceeded. Please slow down and try again shortly.",
        ),
        429,
      );
    }

    await next();
  });

  api.get("/health", (c) => {
    const nowMs = now();
    return c.json({
      ok: true,
      branch: CATALOG_BRANCH,
      patchVersion: CATALOG_PATCH_VERSION,
      serverNow: new Date(nowMs).toISOString(),
    });
  });

  api.get("/ready", async (c) => {
    const nowMs = now();
    const runtime = c.get("runtime");
    const status = await runtime.storage.ping();
    const ok = status.postgres && status.redis;
    return c.json(
      {
        ok,
        storage: status.storage,
        postgres: status.postgres,
        redis: status.redis,
        branch: CATALOG_BRANCH,
        patchVersion: CATALOG_PATCH_VERSION,
        serverNow: new Date(nowMs).toISOString(),
      },
      ok ? 200 : 503,
    );
  });

  api.get("/puzzles/daily", async (c) => {
    const nowMs = now();
    const utcDate = getUtcDateString(nowMs);
    const runtime = c.get("runtime");
    const playerTokenHash = c.get("playerTokenHash");

    const { puzzle, scheduledDate } = await resolveDailyPuzzle(
      runtime.storage.catalogRepo,
      runtime.catalog,
      utcDate,
    );
    const prompts = extractPuzzlePrompts(puzzle, runtime.catalog);
    const existing = await runtime.storage.sessionRepo.findDailySession(
      playerTokenHash,
      puzzle.id,
    );

    const payload: DailyPuzzleResponse = {
      puzzle: toPuzzleSummary(puzzle, prompts, scheduledDate),
      existingSession: existing
        ? toSessionState(existing, puzzle, prompts, nowMs)
        : null,
      serverNow: new Date(nowMs).toISOString(),
    };

    return c.json(payload, 200);
  });

  api.get("/puzzles/archive", async (c) => {
    const nowMs = now();
    const todayUtc = getUtcDateString(nowMs);
    const runtime = c.get("runtime");
    const playerTokenHash = c.get("playerTokenHash");

    const [allPuzzles, progressList] = await Promise.all([
      runtime.storage.catalogRepo.listPuzzles(),
      runtime.storage.sessionRepo.listPlayerArchiveProgress(playerTokenHash),
    ]);

    const archivePacks = allPuzzles.filter((p) => p.mode === "archive");
    const pastDailies = allPuzzles
      .filter(
        (p) =>
          p.mode === "daily" &&
          p.scheduledDate !== null &&
          p.scheduledDate < todayUtc,
      )
      .sort((a, b) =>
        (b.scheduledDate ?? "").localeCompare(a.scheduledDate ?? ""),
      )
      .slice(0, 30);

    const visiblePuzzles = [...archivePacks, ...pastDailies];

    const progressByPuzzleId = new Map(
      progressList.map((entry) => [entry.puzzleId, entry]),
    );

    const items: ArchivePuzzleItem[] = visiblePuzzles.map((puzzle) => {
      const prompts = extractPuzzlePrompts(puzzle, runtime.catalog);
      const progress = progressByPuzzleId.get(puzzle.id);
      return {
        puzzle: toPuzzleSummary(puzzle, prompts),
        bestScore: progress?.bestScore ?? null,
        completedCount: progress?.completedCount ?? 0,
      };
    });

    const payload: ArchiveListResponse = {
      puzzles: items,
      serverNow: new Date(nowMs).toISOString(),
    };

    return c.json(payload, 200);
  });

  api.post("/sessions", async (c) => {
    const nowMs = now();
    const runtime = c.get("runtime");
    const playerTokenHash = c.get("playerTokenHash");
    const body = await parseJsonBody(c, StartSessionRequestSchema);

    const puzzle = await runtime.storage.catalogRepo.getPuzzleById(body.puzzleId);
    if (!puzzle) {
      throw new HttpApiError(
        404,
        API_ERROR_CODES.NOT_FOUND,
        `Puzzle "${body.puzzleId}" was not found.`,
      );
    }

    if (body.mode === "daily" && puzzle.mode !== "daily") {
      throw new HttpApiError(
        400,
        API_ERROR_CODES.VALIDATION_ERROR,
        `Puzzle "${body.puzzleId}" is not a daily puzzle.`,
      );
    }

    const prompts = extractPuzzlePrompts(puzzle, runtime.catalog);

    if (body.mode === "daily") {
      const existing = await runtime.storage.sessionRepo.findDailySession(
        playerTokenHash,
        puzzle.id,
      );
      if (existing) {
        return c.json(toSessionState(existing, puzzle, prompts, nowMs), 200);
      }
    }

    const sessionId = randomUUID();
    const initialState = createInitialRunState({
      sessionId,
      puzzleId: puzzle.id,
      puzzleSlug: puzzle.slug,
      puzzleTitle: puzzle.title,
      mode: body.mode,
      branch: puzzle.branch,
      patchVersion: puzzle.patchVersion,
      prompts,
      startedAtMs: nowMs,
    });

    try {
      const created = await runtime.storage.sessionRepo.createSession({
        id: sessionId,
        playerTokenHash,
        puzzleId: puzzle.id,
        mode: body.mode,
        status: initialState.status,
        currentRoundIndex: initialState.currentRoundIndex,
        currentRoundStatus: initialState.currentRoundStatus,
        currentRoundStartedAt: new Date(initialState.currentRoundStartedAt),
        currentRoundExpiresAt: new Date(initialState.currentRoundExpiresAt),
        totalScore: initialState.totalScore,
        roundsStateJson: initialState.rounds,
        startedAt: new Date(nowMs),
        completedAt: null,
      });

      return c.json(toSessionState(created, puzzle, prompts, nowMs), 201);
    } catch (error) {
      if (error instanceof DuplicateDailySessionError && body.mode === "daily") {
        const existing = await runtime.storage.sessionRepo.findDailySession(
          playerTokenHash,
          puzzle.id,
        );
        if (existing) {
          return c.json(toSessionState(existing, puzzle, prompts, nowMs), 200);
        }
      }
      throw error;
    }
  });

  api.post("/sessions/:id/guess", async (c) => {
    const nowMs = now();
    const runtime = c.get("runtime");
    const playerTokenHash = c.get("playerTokenHash");
    const sessionId = c.req.param("id");
    const body = await parseJsonBody(c, GuessRequestSchema);

    const { session, puzzle } = await loadOwnedSessionOrThrow(
      runtime,
      sessionId,
      playerTokenHash,
    );

    const existingIdempotent =
      await runtime.storage.sessionRepo.getIdempotentResponse(
        body.idempotencyKey,
      );
    if (existingIdempotent) {
      if (existingIdempotent.sessionId !== session.id) {
        throw new HttpApiError(
          409,
          API_ERROR_CODES.CONFLICT,
          "Idempotency key was already used for a different session.",
        );
      }
      return c.json(existingIdempotent.responseJson as GuessResponse, 200);
    }

    const prompts = extractPuzzlePrompts(puzzle, runtime.catalog);
    const currentState = toSessionState(session, puzzle, prompts, nowMs);
    const compiledRound = getCompiledRoundData(
      puzzle,
      session.currentRoundIndex,
      runtime.catalog,
      runtime.compiledRoundsCache,
    );

    const roundCounts = await runtime.storage.statsStore.getAllRoundGuessCounts(
      puzzle.id,
      session.currentRoundIndex,
    );

    const evalResult = evaluateRoundGuess({
      state: currentState,
      rawInput: body.input,
      dictionary: compiledRound.dictionary,
      nowMs,
      getCandidateInfo: (entityId) => {
        const meta = compiledRound.entitiesById.get(entityId);
        if (!meta) {
          return undefined;
        }
        return {
          canonicalName: meta.canonicalName,
          guessCount: roundCounts.guessCounts[entityId] ?? 0,
          totalPlayers: roundCounts.totalPlayers,
          prior: meta.prior,
        };
      },
    });

    if (!evalResult.ok) {
      throw new HttpApiError(409, evalResult.errorCode, evalResult.message);
    }

    const responsePayload: GuessResponse = {
      outcome: evalResult.outcome,
      message: evalResult.message,
      suggestedAnswer: evalResult.suggestedAnswer ?? null,
      roundResult: evalResult.roundResult,
      session: evalResult.state,
    };

    const isLockingOutcome =
      evalResult.outcome === "valid" || evalResult.outcome === "timeout";

    const saveResult =
      await runtime.storage.sessionRepo.saveGuessEventAndUpdateSession({
        guessEvent: {
          id: randomUUID(),
          sessionId: session.id,
          roundIndex: currentState.currentRoundIndex,
          idempotencyKey: body.idempotencyKey,
          rawInput: body.input,
          matchedEntityId: evalResult.roundResult?.entityId ?? null,
          outcome: evalResult.outcome,
          pointsAwarded: evalResult.roundResult?.pointsAwarded ?? 0,
          effectiveRate: evalResult.roundResult?.effectiveRate ?? null,
          rarityTier: evalResult.roundResult?.rarityTier ?? null,
          responseJson: responsePayload,
        },
        sessionUpdate: isLockingOutcome
          ? {
              id: session.id,
              status: evalResult.state.status,
              currentRoundIndex: evalResult.state.currentRoundIndex,
              currentRoundStatus: evalResult.state.currentRoundStatus,
              currentRoundStartedAt: new Date(
                evalResult.state.currentRoundStartedAt,
              ),
              currentRoundExpiresAt: new Date(
                evalResult.state.currentRoundExpiresAt,
              ),
              totalScore: evalResult.state.totalScore,
              roundsStateJson: evalResult.state.rounds,
              completedAt:
                evalResult.state.status === "completed" ? new Date(nowMs) : null,
            }
          : undefined,
      });

    if (!saveResult.applied) {
      return c.json(saveResult.guessEvent.responseJson as GuessResponse, 200);
    }

    if (isLockingOutcome) {
      await runtime.storage.statsStore.recordRoundHit(
        puzzle.id,
        currentState.currentRoundIndex,
        evalResult.outcome === "valid"
          ? (evalResult.roundResult?.entityId ?? null)
          : null,
      );

      if (evalResult.state.status === "completed") {
        await runtime.storage.statsStore.recordCompletedScore(
          puzzle.id,
          session.id,
          evalResult.state.totalScore,
        );
      }
    }

    return c.json(responsePayload, 200);
  });

  api.post("/sessions/:id/timeout", async (c) => {
    const nowMs = now();
    const runtime = c.get("runtime");
    const playerTokenHash = c.get("playerTokenHash");
    const sessionId = c.req.param("id");
    const body = await parseJsonBody(c, TimeoutRequestSchema);

    const { session, puzzle } = await loadOwnedSessionOrThrow(
      runtime,
      sessionId,
      playerTokenHash,
    );

    const existingIdempotent =
      await runtime.storage.sessionRepo.getIdempotentResponse(
        body.idempotencyKey,
      );
    if (existingIdempotent) {
      if (existingIdempotent.sessionId !== session.id) {
        throw new HttpApiError(
          409,
          API_ERROR_CODES.CONFLICT,
          "Idempotency key was already used for a different session.",
        );
      }
      return c.json(existingIdempotent.responseJson as GuessResponse, 200);
    }

    const prompts = extractPuzzlePrompts(puzzle, runtime.catalog);
    const currentState = toSessionState(session, puzzle, prompts, nowMs);

    const lockResult = lockRoundAsMissed({
      state: currentState,
      nowMs,
      skip: body.skip,
    });

    if (!lockResult.ok) {
      throw new HttpApiError(409, lockResult.errorCode, lockResult.message);
    }

    const responsePayload: GuessResponse = {
      outcome: "timeout",
      message: body.skip
        ? "Round skipped (0 pts)."
        : "Time expired! Round locked as missed (0 pts).",
      roundResult: lockResult.roundResult,
      session: lockResult.state,
    };

    const saveResult =
      await runtime.storage.sessionRepo.saveGuessEventAndUpdateSession({
        guessEvent: {
          id: randomUUID(),
          sessionId: session.id,
          roundIndex: currentState.currentRoundIndex,
          idempotencyKey: body.idempotencyKey,
          rawInput: body.skip ? "__skip__" : "__timeout__",
          matchedEntityId: null,
          outcome: "timeout",
          pointsAwarded: 0,
          effectiveRate: null,
          rarityTier: "missed",
          responseJson: responsePayload,
        },
        sessionUpdate: {
          id: session.id,
          status: lockResult.state.status,
          currentRoundIndex: lockResult.state.currentRoundIndex,
          currentRoundStatus: lockResult.state.currentRoundStatus,
          currentRoundStartedAt: new Date(lockResult.state.currentRoundStartedAt),
          currentRoundExpiresAt: new Date(lockResult.state.currentRoundExpiresAt),
          totalScore: lockResult.state.totalScore,
          roundsStateJson: lockResult.state.rounds,
          completedAt:
            lockResult.state.status === "completed" ? new Date(nowMs) : null,
        },
      });

    if (!saveResult.applied) {
      return c.json(saveResult.guessEvent.responseJson as GuessResponse, 200);
    }

    await runtime.storage.statsStore.recordRoundHit(
      puzzle.id,
      currentState.currentRoundIndex,
      null,
    );

    if (lockResult.state.status === "completed") {
      await runtime.storage.statsStore.recordCompletedScore(
        puzzle.id,
        session.id,
        lockResult.state.totalScore,
      );
    }

    return c.json(responsePayload, 200);
  });

  api.post("/sessions/:id/next-round", async (c) => {
    const nowMs = now();
    const runtime = c.get("runtime");
    const playerTokenHash = c.get("playerTokenHash");
    const sessionId = c.req.param("id");

    const { session, puzzle } = await loadOwnedSessionOrThrow(
      runtime,
      sessionId,
      playerTokenHash,
    );

    const prompts = extractPuzzlePrompts(puzzle, runtime.catalog);
    const currentState = toSessionState(session, puzzle, prompts, nowMs);

    const advanceResult = advanceRound({
      state: currentState,
      nowMs,
    });

    if (!advanceResult.ok) {
      throw new HttpApiError(
        409,
        advanceResult.errorCode,
        advanceResult.message,
      );
    }

    const updated = await runtime.storage.sessionRepo.updateSession({
      id: session.id,
      status: advanceResult.state.status,
      currentRoundIndex: advanceResult.state.currentRoundIndex,
      currentRoundStatus: advanceResult.state.currentRoundStatus,
      currentRoundStartedAt: new Date(advanceResult.state.currentRoundStartedAt),
      currentRoundExpiresAt: new Date(advanceResult.state.currentRoundExpiresAt),
      totalScore: advanceResult.state.totalScore,
      roundsStateJson: advanceResult.state.rounds,
      completedAt: session.completedAt,
    });

    const payload: NextRoundResponse = {
      session: toSessionState(updated, puzzle, prompts, nowMs),
    };

    return c.json(payload, 200);
  });

  api.get("/sessions/:id/reveal", async (c) => {
    const nowMs = now();
    const runtime = c.get("runtime");
    const playerTokenHash = c.get("playerTokenHash");
    const sessionId = c.req.param("id");

    const { session, puzzle } = await loadOwnedSessionOrThrow(
      runtime,
      sessionId,
      playerTokenHash,
    );

    if (session.status !== "completed") {
      throw new HttpApiError(
        409,
        API_ERROR_CODES.CONFLICT,
        "Cannot reveal answers before all 7 rounds are completed.",
      );
    }

    const realScores = await runtime.storage.statsStore.getPuzzleScores(puzzle.id);

    const roundPriors: number[][] = [];
    const roundsBreakdown: RevealRoundBreakdown[] = [];

    for (let roundIndex = 0; roundIndex < ROUNDS_PER_RUN; roundIndex++) {
      const compiledRound = getCompiledRoundData(
        puzzle,
        roundIndex,
        runtime.catalog,
        runtime.compiledRoundsCache,
      );
      const roundCounts = await runtime.storage.statsStore.getAllRoundGuessCounts(
        puzzle.id,
        roundIndex,
      );

      roundPriors.push(compiledRound.answers.map((entity) => entity.prior));

      const playerResult = session.roundsStateJson.find(
        (entry) => entry.roundIndex === roundIndex,
      );
      if (!playerResult) {
        throw new HttpApiError(
          500,
          API_ERROR_CODES.INTERNAL_ERROR,
          `Completed session "${session.id}" is missing round ${roundIndex} result.`,
        );
      }

      const scoredEntities: RevealExampleEntity[] = compiledRound.answers.map(
        (entity) => {
          const scored = scoreGuess({
            guessCount: roundCounts.guessCounts[entity.entityId] ?? 0,
            totalPlayers: roundCounts.totalPlayers,
            prior: entity.prior,
          });
          return {
            entityId: entity.entityId,
            name: entity.canonicalName,
            rarityTier: scored.rarityTier,
            effectiveRate: scored.effectiveRate,
            points: scored.points,
            ...(entity.legacy ? { legacy: true } : {}),
          };
        },
      );

      const topCommon = [...scoredEntities]
        .sort((a, b) => {
          if (b.effectiveRate !== a.effectiveRate) {
            return b.effectiveRate - a.effectiveRate;
          }
          return a.name.localeCompare(b.name);
        })
        .slice(0, 3);

      const nonLegacyCandidates = scoredEntities.filter(
        (entity) =>
          entity.entityId !== playerResult.entityId &&
          !compiledRound.entitiesById.get(entity.entityId)?.legacy,
      );
      const missedPool =
        nonLegacyCandidates.length > 0
          ? nonLegacyCandidates
          : scoredEntities.filter(
              (entity) => entity.entityId !== playerResult.entityId,
            );
      const missedAncient = missedPool
        .sort((a, b) => {
          if (a.effectiveRate !== b.effectiveRate) {
            return a.effectiveRate - b.effectiveRate;
          }
          return a.name.localeCompare(b.name);
        })
        .slice(0, 4);

      const allAnswers: RevealExampleEntity[] = [...scoredEntities].sort(
        (a, b) => {
          if (a.effectiveRate !== b.effectiveRate) {
            return a.effectiveRate - b.effectiveRate;
          }
          return a.name.localeCompare(b.name);
        },
      );

      const tierOrder: readonly RevealRarityTier[] = [
        "common",
        "uncommon",
        "rare",
        "ancient",
      ];
      const rarityBreakdown: RevealTierBucket[] = tierOrder.map((tier) => {
        const matching = allAnswers.filter(
          (entity) => entity.rarityTier === tier,
        );
        const ascending = tier === "rare" || tier === "ancient";
        matching.sort((a, b) => {
          if (a.effectiveRate !== b.effectiveRate) {
            return ascending
              ? a.effectiveRate - b.effectiveRate
              : b.effectiveRate - a.effectiveRate;
          }
          return a.name.localeCompare(b.name);
        });

        const examples = matching.slice(0, 4);
        if (playerResult.entityId) {
          const playerInTier = matching.find(
            (entity) => entity.entityId === playerResult.entityId,
          );
          if (
            playerInTier &&
            !examples.some((entity) => entity.entityId === playerInTier.entityId)
          ) {
            examples[examples.length - 1] = playerInTier;
          }
        }

        return {
          tier,
          totalCount: matching.length,
          examples,
        };
      });

      roundsBreakdown.push({
        roundIndex,
        promptId: compiledRound.promptSummary.promptId,
        promptTitle: compiledRound.promptSummary.title,
        promptSubtitle: compiledRound.promptSummary.subtitle,
        playerResult,
        totalValidCount: Math.max(1, compiledRound.answers.length),
        topCommon,
        missedAncient,
        rarityBreakdown,
        allAnswers,
      });
    }

    const baselineScores = generateSyntheticBaseline(
      roundPriors,
      50,
      hashStringSeed(puzzle.id),
    );

    const percentileResult = computePercentile({
      playerScore: session.totalScore,
      realScores,
      baselineScores,
    });

    const histogramPool = percentileResult.isEstimated
      ? [...realScores, ...baselineScores]
      : realScores;
    const histogram = buildScoreHistogram(session.totalScore, histogramPool);

    const scheduledDate =
      session.mode === "daily"
        ? getUtcDateString(session.startedAt.getTime())
        : null;

    const shareText = formatShareText({
      puzzleTitle: puzzle.title,
      scheduledDate,
      mode: session.mode,
      branch: puzzle.branch,
      patchVersion: puzzle.patchVersion,
      totalScore: session.totalScore,
      topPercent: percentileResult.topPercent,
      isEstimated: percentileResult.isEstimated,
      rounds: roundsBreakdown.map((round) => ({
        rarityTier: round.playerResult.rarityTier,
      })),
    });

    const [existingFeedbackRecord, puzzleRating] = await Promise.all([
      runtime.storage.feedbackRepo.getFeedbackBySessionId(session.id),
      runtime.storage.feedbackRepo.getPuzzleRatingStats(puzzle.id),
    ]);

    const payload: RevealResponse = {
      sessionId: session.id,
      puzzleId: puzzle.id,
      puzzleSlug: puzzle.slug,
      puzzleTitle: puzzle.title,
      mode: session.mode,
      branch: puzzle.branch,
      patchVersion: puzzle.patchVersion,
      scheduledDate,
      totalScore: session.totalScore,
      maxPossibleScore: MAX_TOTAL_SCORE,
      percentile: percentileResult.percentile,
      topPercent: percentileResult.topPercent,
      isEstimated: percentileResult.isEstimated,
      totalPlayers: percentileResult.totalRealPlayers,
      histogram,
      rounds: roundsBreakdown,
      shareText,
      completedAt: (session.completedAt ?? new Date(nowMs)).toISOString(),
      existingFeedback: existingFeedbackRecord
        ? toRunFeedbackSummary(existingFeedbackRecord)
        : null,
      puzzleRating,
    };

    return c.json(payload, 200);
  });

  api.post("/sessions/:id/feedback", async (c) => {
    const runtime = c.get("runtime");
    const playerTokenHash = c.get("playerTokenHash");
    const sessionId = c.req.param("id");
    const body = await parseJsonBody(c, SubmitFeedbackRequestSchema);

    const { session, puzzle } = await loadOwnedSessionOrThrow(
      runtime,
      sessionId,
      playerTokenHash,
    );

    if (session.status !== "completed") {
      throw new HttpApiError(
        409,
        API_ERROR_CODES.CONFLICT,
        "Feedback can only be submitted after completing all 7 rounds.",
      );
    }

    const saved = await runtime.storage.feedbackRepo.upsertFeedback({
      id: randomUUID(),
      sessionId: session.id,
      puzzleId: puzzle.id,
      playerTokenHash,
      rating: body.rating ?? null,
      suggestionText: body.suggestionText ?? null,
    });
    const puzzleRating =
      await runtime.storage.feedbackRepo.getPuzzleRatingStats(puzzle.id);

    const payload: SubmitFeedbackResponse = {
      feedback: toRunFeedbackSummary(saved),
      puzzleRating,
    };

    return c.json(payload, 200);
  });

  api.get("/admin/feedback", async (c) => {
    const expectedKey =
      deps?.adminKey ?? process.env.SPIRILLION_ADMIN_KEY?.trim();
    const authHeader = c.req.header("authorization") ?? "";
    const providedKey = authHeader.startsWith("Bearer ")
      ? authHeader.slice("Bearer ".length).trim()
      : "";

    if (
      !expectedKey ||
      !providedKey ||
      !constantTimeSecretEqual(expectedKey, providedKey)
    ) {
      throw new HttpApiError(
        403,
        API_ERROR_CODES.FORBIDDEN,
        "Valid admin bearer key is required.",
      );
    }

    const runtime = c.get("runtime");
    const rawLimit = Number(c.req.query("limit") ?? "100");
    const limit = Number.isFinite(rawLimit)
      ? Math.min(500, Math.max(1, Math.trunc(rawLimit)))
      : 100;

    const rawStatus = c.req.query("status");
    let statusFilter: z.infer<typeof FeedbackStatusSchema> | undefined;
    if (rawStatus) {
      const parsedStatus = FeedbackStatusSchema.safeParse(rawStatus);
      if (!parsedStatus.success) {
        throw new HttpApiError(
          400,
          API_ERROR_CODES.VALIDATION_ERROR,
          "Invalid feedback status filter.",
        );
      }
      statusFilter = parsedStatus.data;
    }

    const records = await runtime.storage.feedbackRepo.listFeedback({
      limit,
      status: statusFilter,
    });
    const items = records.map(toRunFeedbackSummary);
    const payload: AdminFeedbackListResponse = {
      items,
      total: items.length,
    };

    return c.json(payload, 200);
  });

  api.patch("/admin/feedback/:id", async (c) => {
    const expectedKey =
      deps?.adminKey ?? process.env.SPIRILLION_ADMIN_KEY?.trim();
    const authHeader = c.req.header("authorization") ?? "";
    const providedKey = authHeader.startsWith("Bearer ")
      ? authHeader.slice("Bearer ".length).trim()
      : "";

    if (
      !expectedKey ||
      !providedKey ||
      !constantTimeSecretEqual(expectedKey, providedKey)
    ) {
      throw new HttpApiError(
        403,
        API_ERROR_CODES.FORBIDDEN,
        "Valid admin bearer key is required.",
      );
    }

    const body = await parseJsonBody(c, UpdateFeedbackStatusRequestSchema);
    const feedbackId = c.req.param("id");
    const runtime = c.get("runtime");

    const updated = await runtime.storage.feedbackRepo.updateFeedbackStatus(
      feedbackId,
      body.status,
    );
    if (!updated) {
      throw new HttpApiError(
        404,
        API_ERROR_CODES.NOT_FOUND,
        `Feedback "${feedbackId}" was not found.`,
      );
    }

    return c.json({ feedback: toRunFeedbackSummary(updated) }, 200);
  });

  return root;
}
