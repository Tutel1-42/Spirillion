import {
  API_ERROR_CODES,
  BAYESIAN_SMOOTHING_K,
  ROUND_DURATION_MS,
  ROUNDS_PER_RUN,
  TIMER_GRACE_MS,
  type CatalogBranch,
  type GameMode,
  type GuessOutcome,
  type LockedRoundResult,
  type PromptSummary,
  type SessionState,
} from "@spirillion/shared";
import { matchGuess, type CompiledDictionary } from "./matcher.js";
import { scoreGuess } from "./scoring.js";

/**
 * Checks whether a round's ISO expiration timestamp has elapsed beyond the allowed grace period.
 */
export function isRoundTimerExpired(
  expiresAtIso: string,
  nowMs: number,
  graceMs: number = TIMER_GRACE_MS,
): boolean {
  const expiresMs = Date.parse(expiresAtIso);
  if (Number.isNaN(expiresMs)) {
    return true;
  }
  return nowMs > expiresMs + graceMs;
}

export interface CreateInitialRunStateInput {
  sessionId: string;
  puzzleId: string;
  puzzleSlug: string;
  puzzleTitle: string;
  mode: GameMode;
  branch: CatalogBranch;
  patchVersion: string;
  prompts: PromptSummary[];
  startedAtMs: number;
  roundDurationMs?: number;
}

/**
 * Creates the initial active SessionState at round 0 with a fresh round timer.
 */
export function createInitialRunState(input: CreateInitialRunStateInput): SessionState {
  if (input.prompts.length !== ROUNDS_PER_RUN) {
    throw new Error(
      `Expected ${ROUNDS_PER_RUN} prompts to start a run, received ${input.prompts.length}.`,
    );
  }

  const firstPrompt = input.prompts[0];
  if (!firstPrompt) {
    throw new Error("Missing initial prompt at roundIndex 0.");
  }

  const durationMs = input.roundDurationMs ?? ROUND_DURATION_MS;
  const startedIso = new Date(input.startedAtMs).toISOString();
  const expiresIso = new Date(input.startedAtMs + durationMs).toISOString();

  return {
    sessionId: input.sessionId,
    puzzleId: input.puzzleId,
    puzzleSlug: input.puzzleSlug,
    puzzleTitle: input.puzzleTitle,
    mode: input.mode,
    branch: input.branch,
    patchVersion: input.patchVersion,
    status: "active",
    currentRoundIndex: 0,
    currentRoundStatus: "active",
    currentRoundPrompt: firstPrompt,
    currentRoundStartedAt: startedIso,
    currentRoundExpiresAt: expiresIso,
    serverNow: startedIso,
    totalScore: 0,
    rounds: [],
    prompts: [...input.prompts],
  };
}

export interface CandidateScoringInfo {
  canonicalName?: string;
  guessCount: number;
  totalPlayers: number;
  prior: number;
}

export interface EvaluateRoundGuessInput {
  state: SessionState;
  rawInput: string;
  dictionary: CompiledDictionary;
  nowMs: number;
  getCandidateInfo: (entityId: string) => CandidateScoringInfo | undefined;
  graceMs?: number;
  smoothingK?: number;
}

export type EvaluateRoundGuessResult =
  | {
      ok: true;
      outcome: GuessOutcome;
      message: string;
      suggestedAnswer?: string | null;
      roundResult: LockedRoundResult | null;
      state: SessionState;
    }
  | {
      ok: false;
      errorCode:
        | typeof API_ERROR_CODES.SESSION_COMPLETED
        | typeof API_ERROR_CODES.ROUND_NOT_ACTIVE;
      message: string;
      state: SessionState;
    };

function withServerNow(state: SessionState, nowMs: number): SessionState {
  return {
    ...state,
    serverNow: new Date(nowMs).toISOString(),
  };
}

function buildMissedRoundState(state: SessionState, nowMs: number): {
  roundResult: LockedRoundResult;
  nextState: SessionState;
} {
  const nowIso = new Date(nowMs).toISOString();
  const roundResult: LockedRoundResult = {
    roundIndex: state.currentRoundIndex,
    promptId: state.currentRoundPrompt.promptId,
    promptTitle: state.currentRoundPrompt.title,
    status: "missed",
    entityId: null,
    entityName: null,
    rarityTier: "missed",
    pointsAwarded: 0,
    effectiveRate: null,
    matchType: null,
    lockedAt: nowIso,
  };

  const isFinalRound = state.currentRoundIndex === ROUNDS_PER_RUN - 1;
  const nextState: SessionState = {
    ...state,
    status: isFinalRound ? "completed" : "active",
    currentRoundStatus: "revealed",
    serverNow: nowIso,
    rounds: [...state.rounds, roundResult],
  };

  return { roundResult, nextState };
}

/**
 * Purely evaluates a player's guess against the active round, timer grace window,
 * cross-round duplicate constraint, compiled dictionary, and rarity scoring.
 */
export function evaluateRoundGuess(
  input: EvaluateRoundGuessInput,
): EvaluateRoundGuessResult {
  const {
    state,
    rawInput,
    dictionary,
    nowMs,
    getCandidateInfo,
    graceMs = TIMER_GRACE_MS,
    smoothingK = BAYESIAN_SMOOTHING_K,
  } = input;

  if (state.status === "completed") {
    return {
      ok: false,
      errorCode: API_ERROR_CODES.SESSION_COMPLETED,
      message: "This run has already been completed.",
      state,
    };
  }

  if (state.currentRoundStatus !== "active") {
    return {
      ok: false,
      errorCode: API_ERROR_CODES.ROUND_NOT_ACTIVE,
      message: "The current round is not active.",
      state,
    };
  }

  if (isRoundTimerExpired(state.currentRoundExpiresAt, nowMs, graceMs)) {
    const { roundResult, nextState } = buildMissedRoundState(state, nowMs);
    return {
      ok: true,
      outcome: "timeout",
      message: "Time expired before your guess could be locked.",
      roundResult,
      state: nextState,
    };
  }

  const match = matchGuess(rawInput, dictionary);

  if (match.kind === "no_match") {
    return {
      ok: true,
      outcome: "invalid",
      message: "Not a valid answer for this prompt. Keep guessing!",
      roundResult: null,
      state: withServerNow(state, nowMs),
    };
  }

  if (match.kind === "ambiguous") {
    return {
      ok: true,
      outcome: "ambiguous",
      message: "Multiple entities match that input. Please be more specific.",
      roundResult: null,
      state: withServerNow(state, nowMs),
    };
  }

  const alreadyUsed = state.rounds.some(
    (round) => round.status === "locked" && round.entityId === match.entityId,
  );
  if (alreadyUsed) {
    return {
      ok: true,
      outcome: "duplicate",
      message: "You already used that answer in a previous round. Try another!",
      roundResult: null,
      state: withServerNow(state, nowMs),
    };
  }

  const candidateInfo = getCandidateInfo(match.entityId);
  const canonicalName =
    candidateInfo?.canonicalName ??
    dictionary.entitiesById.get(match.entityId)?.canonicalName ??
    match.entityId;

  if (match.matchType === "fuzzy") {
    return {
      ok: true,
      outcome: "suggestion",
      message: `Did you mean "${canonicalName}"?`,
      suggestedAnswer: canonicalName,
      roundResult: null,
      state: withServerNow(state, nowMs),
    };
  }

  const scored = scoreGuess({
    guessCount: candidateInfo?.guessCount ?? 0,
    totalPlayers: candidateInfo?.totalPlayers ?? 0,
    prior: candidateInfo?.prior ?? 0.1,
    smoothingK,
  });

  const nowIso = new Date(nowMs).toISOString();
  const roundResult: LockedRoundResult = {
    roundIndex: state.currentRoundIndex,
    promptId: state.currentRoundPrompt.promptId,
    promptTitle: state.currentRoundPrompt.title,
    status: "locked",
    entityId: match.entityId,
    entityName: canonicalName,
    rarityTier: scored.rarityTier,
    pointsAwarded: scored.points,
    effectiveRate: scored.effectiveRate,
    matchType: match.matchType,
    lockedAt: nowIso,
  };

  const isFinalRound = state.currentRoundIndex === ROUNDS_PER_RUN - 1;
  const nextState: SessionState = {
    ...state,
    status: isFinalRound ? "completed" : "active",
    currentRoundStatus: "revealed",
    serverNow: nowIso,
    totalScore: state.totalScore + scored.points,
    rounds: [...state.rounds, roundResult],
  };

  return {
    ok: true,
    outcome: "valid",
    message: `Locked ${canonicalName} (${scored.rarityTier}) for ${scored.points} pts!`,
    roundResult,
    state: nextState,
  };
}

export interface LockRoundAsMissedInput {
  state: SessionState;
  nowMs: number;
  skip?: boolean;
}

export type LockRoundAsMissedResult =
  | {
      ok: true;
      roundResult: LockedRoundResult;
      state: SessionState;
    }
  | {
      ok: false;
      errorCode:
        | typeof API_ERROR_CODES.SESSION_COMPLETED
        | typeof API_ERROR_CODES.ROUND_NOT_ACTIVE
        | typeof API_ERROR_CODES.TIMER_NOT_EXPIRED;
      message: string;
      state: SessionState;
    };

/**
 * Locks the active round as missed (0 pts) due to timeout or explicit player skip.
 */
export function lockRoundAsMissed(
  input: LockRoundAsMissedInput,
): LockRoundAsMissedResult {
  const { state, nowMs, skip = false } = input;

  if (state.status === "completed") {
    return {
      ok: false,
      errorCode: API_ERROR_CODES.SESSION_COMPLETED,
      message: "This run has already been completed.",
      state,
    };
  }

  if (state.currentRoundStatus !== "active") {
    return {
      ok: false,
      errorCode: API_ERROR_CODES.ROUND_NOT_ACTIVE,
      message: "The current round is not active.",
      state,
    };
  }

  if (!skip) {
    const expiresMs = Date.parse(state.currentRoundExpiresAt);
    if (!Number.isNaN(expiresMs) && nowMs < expiresMs) {
      return {
        ok: false,
        errorCode: API_ERROR_CODES.TIMER_NOT_EXPIRED,
        message: "Round timer has not expired yet.",
        state,
      };
    }
  }

  const { roundResult, nextState } = buildMissedRoundState(state, nowMs);
  return {
    ok: true,
    roundResult,
    state: nextState,
  };
}

export interface AdvanceRoundInput {
  state: SessionState;
  nowMs: number;
  roundDurationMs?: number;
}

export type AdvanceRoundResult =
  | {
      ok: true;
      state: SessionState;
    }
  | {
      ok: false;
      errorCode:
        | typeof API_ERROR_CODES.SESSION_COMPLETED
        | typeof API_ERROR_CODES.ROUND_NOT_REVEALED;
      message: string;
      state: SessionState;
    };

/**
 * Advances from a revealed round to the next round in active state with a fresh 30s timer.
 */
export function advanceRound(input: AdvanceRoundInput): AdvanceRoundResult {
  const { state, nowMs, roundDurationMs = ROUND_DURATION_MS } = input;

  if (state.status === "completed" || state.currentRoundIndex >= ROUNDS_PER_RUN - 1) {
    return {
      ok: false,
      errorCode: API_ERROR_CODES.SESSION_COMPLETED,
      message: "No remaining rounds to advance to.",
      state,
    };
  }

  if (state.currentRoundStatus !== "revealed") {
    return {
      ok: false,
      errorCode: API_ERROR_CODES.ROUND_NOT_REVEALED,
      message: "Current round must be revealed before advancing.",
      state,
    };
  }

  const nextIndex = state.currentRoundIndex + 1;
  const nextPrompt = state.prompts[nextIndex];
  if (!nextPrompt) {
    return {
      ok: false,
      errorCode: API_ERROR_CODES.SESSION_COMPLETED,
      message: "Next round prompt is unavailable.",
      state,
    };
  }

  const nowIso = new Date(nowMs).toISOString();
  const expiresIso = new Date(nowMs + roundDurationMs).toISOString();

  return {
    ok: true,
    state: {
      ...state,
      currentRoundIndex: nextIndex,
      currentRoundStatus: "active",
      currentRoundPrompt: nextPrompt,
      currentRoundStartedAt: nowIso,
      currentRoundExpiresAt: expiresIso,
      serverNow: nowIso,
    },
  };
}
