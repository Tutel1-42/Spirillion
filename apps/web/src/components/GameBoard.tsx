"use client";

import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CornerDownLeft,
  Lock,
  Play,
  SkipForward,
  Sparkles,
  Trophy,
  Wand2,
} from "lucide-react";
import {
  CATALOG_PATCH_VERSION,
  MAX_TOTAL_SCORE,
  ROUNDS_PER_RUN,
  type GameMode,
  type GuessOutcome,
  type PuzzleSummary,
  type RarityTier,
  type RevealResponse,
  type SessionState,
} from "@spirillion/shared";
import {
  ApiClientError,
  advanceNextRound,
  fetchReveal,
  generateIdempotencyKey,
  startSession,
  submitGuess,
  submitTimeout,
} from "@/lib/api-client";
import { useClimberCharacter } from "@/lib/climber-character";
import { useLocalStats } from "@/lib/local-stats";
import { playSoundEffect } from "@/lib/sound-effects";
import { CharacterPicker } from "./CharacterPicker";
import { CountdownTimer } from "./CountdownTimer";
import { RevealPanel } from "./RevealPanel";
import { RoundProgressTrack } from "./RoundProgressTrack";
import { SpireClimbScene } from "./SpireClimbScene";
import { SpireStageBackdrop } from "./SpireStageBackdrop";
import { CATEGORY_META, RARITY_STYLES } from "./rarity-ui";
import {
  computeClimbDurationSec,
  getSpireStage,
  pickAct1Theme,
} from "./spire-stage";

interface GameBoardProps {
  mode: GameMode;
  initialPuzzle: PuzzleSummary;
  initialSession?: SessionState | null;
}

interface FeedbackState {
  outcome: GuessOutcome | "error";
  message: string;
}

interface SuggestionState {
  originalInput: string;
  suggestedAnswer: string;
}

interface PointsPopState {
  key: number;
  points: number;
  rarityTier: RarityTier;
}

export function GameBoard({
  mode,
  initialPuzzle,
  initialSession = null,
}: GameBoardProps) {
  const { recordCompletedRun } = useLocalStats();
  const { characterId, setCharacterId } = useClimberCharacter();

  const [session, setSession] = useState<SessionState | null>(initialSession);
  const [reveal, setReveal] = useState<RevealResponse | null>(null);
  const [loadingReveal, setLoadingReveal] = useState(false);

  const [guessInput, setGuessInput] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [suggestion, setSuggestion] = useState<SuggestionState | null>(null);
  const [shakeCount, setShakeCount] = useState(0);
  const [climbTriggerKey, setClimbTriggerKey] = useState(0);
  const [isClimbing, setIsClimbing] = useState(false);
  const [activeClimbDurationSec, setActiveClimbDurationSec] = useState(0.9);
  const [pointsPop, setPointsPop] = useState<PointsPopState | null>(null);

  const [isStarting, setIsStarting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const climbTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPromptSoundKeyRef = useRef<string | null>(null);
  const lastVictorySoundSessionRef = useRef<string | null>(null);
  const pendingGuessKeyRef = useRef<{ input: string; key: string } | null>(null);
  const pendingTimeoutKeyRef = useRef<{ roundIndex: number; key: string } | null>(
    null,
  );

  const clearClimbTimer = useCallback(() => {
    if (climbTimerRef.current !== null) {
      clearTimeout(climbTimerRef.current);
      climbTimerRef.current = null;
    }
  }, []);

  const finishClimbNow = useCallback(() => {
    clearClimbTimer();
    setIsClimbing(false);
  }, [clearClimbTimer]);

  useEffect(() => {
    return () => {
      clearClimbTimer();
    };
  }, [clearClimbTimer]);

  // Sync if props change (e.g., navigation between packs)
  useEffect(() => {
    clearClimbTimer();
    setSession(initialSession);
    setReveal(null);
    setGuessInput("");
    setFeedback(null);
    setSuggestion(null);
    setClimbTriggerKey(0);
    setIsClimbing(false);
    setActiveClimbDurationSec(0.9);
    setPointsPop(null);
    setErrorBanner(null);
  }, [initialPuzzle.id, initialSession, clearClimbTimer]);

  // Fetch post-game reveal whenever session transitions to completed
  useEffect(() => {
    if (!session || session.status !== "completed") {
      return;
    }

    let cancelled = false;
    setLoadingReveal(true);
    setErrorBanner(null);

    fetchReveal(session.sessionId)
      .then((data) => {
        if (cancelled) {
          return;
        }
        setReveal(data);
        recordCompletedRun({
          sessionId: data.sessionId,
          puzzleSlug: data.puzzleSlug,
          puzzleTitle: data.puzzleTitle,
          mode: data.mode,
          totalScore: data.totalScore,
          completedAt: data.completedAt,
          scheduledDate: data.scheduledDate,
        });
      })
      .catch((err) => {
        if (cancelled) {
          return;
        }
        setErrorBanner(
          err instanceof Error
            ? err.message
            : "Failed to load post-game reveal.",
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingReveal(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [session, recordCompletedRun]);

  // Play chime once each time an active round prompt is entered
  useEffect(() => {
    if (
      session?.status === "active" &&
      session.currentRoundStatus === "active"
    ) {
      const promptKey = `${session.sessionId}:${session.currentRoundIndex}`;
      if (lastPromptSoundKeyRef.current !== promptKey) {
        lastPromptSoundKeyRef.current = promptKey;
        playSoundEffect("promptEnter");
      }
    }
  }, [
    session?.sessionId,
    session?.currentRoundIndex,
    session?.currentRoundStatus,
    session?.status,
  ]);

  // Play victory chord once when a completed run reveal is shown
  useEffect(() => {
    if (
      session?.status === "completed" &&
      !isClimbing &&
      reveal &&
      lastVictorySoundSessionRef.current !== session.sessionId
    ) {
      lastVictorySoundSessionRef.current = session.sessionId;
      playSoundEffect("victory");
    }
  }, [isClimbing, reveal, session?.sessionId, session?.status]);

  // Auto-focus guess input when an active round starts or returns from submission/suggestion
  useEffect(() => {
    if (
      !isSubmitting &&
      session?.status === "active" &&
      session.currentRoundStatus === "active"
    ) {
      inputRef.current?.focus();
    }
  }, [
    isSubmitting,
    suggestion,
    session?.sessionId,
    session?.currentRoundIndex,
    session?.currentRoundStatus,
    session?.status,
  ]);

  const handleStartRun = useCallback(async () => {
    if (isStarting) {
      return;
    }
    clearClimbTimer();
    setIsStarting(true);
    setErrorBanner(null);
    setReveal(null);
    setFeedback(null);
    setSuggestion(null);
    setClimbTriggerKey(0);
    setIsClimbing(false);
    setActiveClimbDurationSec(0.9);
    setPointsPop(null);
    setGuessInput("");
    pendingGuessKeyRef.current = null;
    pendingTimeoutKeyRef.current = null;

    try {
      const started = await startSession({
        puzzleId: initialPuzzle.id,
        mode,
      });
      setSession(started);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Could not start Spire run.",
      );
    } finally {
      setIsStarting(false);
    }
  }, [clearClimbTimer, initialPuzzle.id, isStarting, mode]);

  const applySuggestion = useCallback(() => {
    if (!suggestion) {
      return;
    }
    setGuessInput(suggestion.suggestedAnswer);
    setSuggestion(null);
    setFeedback(null);
    pendingGuessKeyRef.current = null;
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  }, [suggestion]);

  const handleGuessSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (
      !session ||
      session.status !== "active" ||
      session.currentRoundStatus !== "active" ||
      isSubmitting
    ) {
      return;
    }

    const trimmed = guessInput.trim();
    if (!trimmed) {
      setSuggestion(null);
      setFeedback({
        outcome: "invalid",
        message: "Type a Slay the Spire 2 card, relic, potion, or enemy name.",
      });
      setShakeCount((c) => c + 1);
      playSoundEffect("error");
      return;
    }

    // Pressing Enter while an autocorrect suggestion is active applies the suggestion to the input
    if (suggestion && trimmed === suggestion.originalInput) {
      applySuggestion();
      return;
    }

    const idempotencyKey =
      pendingGuessKeyRef.current &&
      pendingGuessKeyRef.current.input === trimmed
        ? pendingGuessKeyRef.current.key
        : generateIdempotencyKey();
    pendingGuessKeyRef.current = { input: trimmed, key: idempotencyKey };

    setIsSubmitting(true);
    setErrorBanner(null);

    try {
      const result = await submitGuess(
        session.sessionId,
        trimmed,
        idempotencyKey,
      );
      setSession(result.session);

      if (result.outcome === "valid") {
        pendingGuessKeyRef.current = null;
        setFeedback(null);
        setSuggestion(null);
        setGuessInput("");

        const pts = result.roundResult?.pointsAwarded ?? 0;
        const rawDuration = computeClimbDurationSec(pts);
        const reducedMotion =
          typeof window !== "undefined" &&
          window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const effectiveDuration = reducedMotion ? 0.3 : rawDuration;

        clearClimbTimer();
        setActiveClimbDurationSec(effectiveDuration);
        setIsClimbing(true);
        setClimbTriggerKey((k) => k + 1);
        playSoundEffect("valid", {
          rarityTier: result.roundResult?.rarityTier,
        });

        const holdMs =
          Math.round(effectiveDuration * 1000) +
          (result.session.status === "completed" ? 450 : 0);
        climbTimerRef.current = setTimeout(() => {
          climbTimerRef.current = null;
          setIsClimbing(false);
        }, holdMs);

        if (result.roundResult && pts > 0) {
          setPointsPop({
            key: Date.now(),
            points: pts,
            rarityTier: result.roundResult.rarityTier,
          });
        }
      } else if (result.outcome === "timeout") {
        pendingGuessKeyRef.current = null;
        setFeedback(null);
        setSuggestion(null);
        setGuessInput("");
        playSoundEffect("missed");
      } else if (result.outcome === "suggestion" && result.suggestedAnswer) {
        pendingGuessKeyRef.current = null;
        setFeedback(null);
        setSuggestion({
          originalInput: trimmed,
          suggestedAnswer: result.suggestedAnswer,
        });
        playSoundEffect("suggestion");
        inputRef.current?.focus();
      } else {
        // Invalid, duplicate, or ambiguous: non-penalizing hint; keep round active
        pendingGuessKeyRef.current = null;
        setSuggestion(null);
        setFeedback({
          outcome: result.outcome,
          message: result.message,
        });
        if (result.outcome === "invalid") {
          setShakeCount((c) => c + 1);
        }
        playSoundEffect("error");
        inputRef.current?.focus();
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorBanner(err.message);
      } else {
        setErrorBanner("Network error submitting guess. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTimeoutOrSkip = useCallback(
    async (skip: boolean) => {
      if (
        !session ||
        session.status !== "active" ||
        session.currentRoundStatus !== "active" ||
        isSubmitting
      ) {
        return;
      }

      const key =
        pendingTimeoutKeyRef.current &&
        pendingTimeoutKeyRef.current.roundIndex === session.currentRoundIndex
          ? pendingTimeoutKeyRef.current.key
          : generateIdempotencyKey();
      pendingTimeoutKeyRef.current = {
        roundIndex: session.currentRoundIndex,
        key,
      };

      clearClimbTimer();
      setIsClimbing(false);
      setIsSubmitting(true);
      setErrorBanner(null);
      setFeedback(null);
      setSuggestion(null);
      setPointsPop(null);

      try {
        const result = await submitTimeout(session.sessionId, skip, key);
        pendingTimeoutKeyRef.current = null;
        setGuessInput("");
        setSession(result.session);
        playSoundEffect("missed");
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : "Could not resolve round timeout.",
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [clearClimbTimer, isSubmitting, session],
  );

  const handleNextRound = useCallback(async () => {
    if (
      !session ||
      session.status !== "active" ||
      session.currentRoundStatus !== "revealed" ||
      isAdvancing
    ) {
      return;
    }

    clearClimbTimer();
    setIsClimbing(false);
    setIsAdvancing(true);
    setErrorBanner(null);
    setFeedback(null);
    setSuggestion(null);
    setPointsPop(null);
    setGuessInput("");
    pendingGuessKeyRef.current = null;
    pendingTimeoutKeyRef.current = null;

    try {
      const next = await advanceNextRound(session.sessionId);
      setSession(next.session);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Could not advance to next round.",
      );
    } finally {
      setIsAdvancing(false);
    }
  }, [clearClimbTimer, isAdvancing, session]);

  // Allow pressing Enter to advance while viewing a revealed round (after climb finishes)
  useEffect(() => {
    if (
      isClimbing ||
      !session ||
      session.status !== "active" ||
      session.currentRoundStatus !== "revealed"
    ) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Enter" && !event.repeat) {
        event.preventDefault();
        void handleNextRound();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleNextRound, isClimbing, session]);

  const latestRevealedRound = useMemo(() => {
    if (!session || session.rounds.length === 0) {
      return null;
    }
    return (
      session.rounds.find((r) => r.roundIndex === session.currentRoundIndex) ??
      session.rounds[session.rounds.length - 1] ??
      null
    );
  }, [session]);

  const act1Theme = useMemo(
    () => pickAct1Theme(initialPuzzle.id),
    [initialPuzzle.id],
  );
  const currentStage = getSpireStage(session?.totalScore ?? 0, act1Theme);

  // 1. Completed state -> Final Reveal (wait for Round 7 climb animation to finish)
  if (session?.status === "completed" && !isClimbing) {
    if (loadingReveal && !reveal) {
      return (
        <div className="spire-panel rounded-2xl p-8 text-center space-y-3">
          <div className="inline-block h-8 w-8 rounded-full border-2 border-[#d4af37] border-t-transparent animate-spin" />
          <p className="text-sm text-slate-300">
            Calculating Spire percentiles and deep-cut stats...
          </p>
        </div>
      );
    }

    if (reveal) {
      return (
        <RevealPanel
          reveal={reveal}
          onPlayAgain={mode === "archive" ? handleStartRun : undefined}
          isStartingNewRun={isStarting}
        />
      );
    }

    return (
      <div className="spire-panel rounded-2xl p-6 text-center space-y-4">
        <p className="text-red-300 text-sm">
          {errorBanner ?? "Unable to load reveal summary."}
        </p>
        <button
          type="button"
          onClick={() => setSession({ ...session })}
          className="rounded-lg bg-[#d4af37] px-4 py-2 text-sm font-semibold text-[#090c12] cursor-pointer"
        >
          Retry Reveal
        </button>
      </div>
    );
  }

  // 2. Briefing state (before starting run)
  if (!session) {
    return (
      <>
        <SpireStageBackdrop stage={currentStage} />
        <SpireClimbScene
          variant="background"
          totalScore={0}
          rounds={[]}
          focused={false}
          act1Theme={act1Theme}
          characterId={characterId}
        />
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="relative z-10 space-y-6"
        >
        <section className="spire-panel rounded-2xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-3 py-1 text-xs font-semibold text-[#d4af37]">
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  {mode === "daily" ? "Daily Spire Challenge" : "Archive Practice Pack"}
                </span>
              </span>
              <span className="inline-flex items-center rounded-full border border-purple-400/35 bg-purple-500/10 px-2.5 py-1 text-xs font-medium text-purple-200">
                Beta {initialPuzzle.patchVersion || CATALOG_PATCH_VERSION}
              </span>
            </div>

            {initialPuzzle.scheduledDate && (
              <span className="font-mono-tabular text-xs text-slate-400">
                {initialPuzzle.scheduledDate}
              </span>
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#f3ede0] tracking-wide">
            {initialPuzzle.title}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-300 max-w-2xl">
            {initialPuzzle.description}
          </p>

          {errorBanner && (
            <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {errorBanner}
            </div>
          )}

          <div className="mt-5 space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Choose Your Climber
            </span>
            <CharacterPicker value={characterId} onChange={setCharacterId} />
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button
              type="button"
              data-testid="start-run-btn"
              disabled={isStarting}
              onClick={handleStartRun}
              className="inline-flex items-center gap-2.5 rounded-xl bg-[#d4af37] px-6 py-3 text-sm sm:text-base font-bold text-[#090c12] hover:bg-[#e1be4f] disabled:opacity-60 transition-all cursor-pointer spire-gold-glow"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {isStarting ? "Entering the Spire..." : "Start 7-Round Run"}
              </span>
            </button>
            <span className="text-xs sm:text-sm text-slate-400">
              30 seconds per round • Rarer picks earn up to 1,500 pts
            </span>
          </div>
        </section>

        <section
          data-testid="sealed-rounds-briefing"
          className="spire-panel-subtle rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#d4af37]">
                7 Sealed Rounds
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-400">
                Prompts stay hidden until each 30-second floor begins — quick
                thinking is part of the climb.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: ROUNDS_PER_RUN }, (_, index) => (
              <div
                key={index}
                className="rounded-xl border border-slate-800/90 bg-[#0b1019]/85 py-3 px-1 flex flex-col items-center justify-center gap-1.5 text-slate-400"
              >
                <Lock className="w-3.5 h-3.5 text-[#c8a252]/70" />
                <span className="font-mono-tabular text-[11px] font-semibold text-slate-300">
                  {index + 1}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-800/70 pt-3 text-xs text-slate-400">
            <span>• 30s quick-think timer per floor</span>
            <span>• No duplicate answers across rounds</span>
            <span>• Earn up to 10,500 pts to reach the Summit</span>
          </div>
        </section>
      </motion.div>
      </>
    );
  }

  // 3. Active / Climbing / Round Revealed state
  const currentPrompt = session.currentRoundPrompt;
  const catMeta = CATEGORY_META[currentPrompt.categoryHint];
  const CategoryIcon = catMeta.Icon;
  const isRevealed =
    session.currentRoundStatus === "revealed" || session.status === "completed";
  const isFinalRound = session.currentRoundIndex >= ROUNDS_PER_RUN - 1;
  const isSuggestionReady = Boolean(
    suggestion && guessInput.trim() === suggestion.originalInput,
  );
  const isValidRevealed =
    isRevealed && latestRevealedRound?.status === "locked";
  const isSpireFocused = isClimbing || isValidRevealed;
  const currentFloor = Math.min(
    50,
    Math.round(
      Math.min(1, Math.max(0, session.totalScore / MAX_TOTAL_SCORE)) * 50,
    ),
  );

  return (
    <>
      <SpireStageBackdrop stage={currentStage} />
      <SpireClimbScene
        variant="background"
        totalScore={session.totalScore}
        rounds={session.rounds}
        latestRound={latestRevealedRound}
        climbTriggerKey={climbTriggerKey}
        climbDurationSec={activeClimbDurationSec}
        focused={isSpireFocused}
        isClimbing={isClimbing}
        act1Theme={act1Theme}
        characterId={characterId}
      />
      <div className="relative z-10 max-w-2xl mx-auto min-h-[calc(100vh-11rem)] flex flex-col justify-between gap-5">
        {/* Progress Track & Score / Timer Header */}
        <div
          className={`spire-panel-subtle backdrop-blur-md rounded-2xl p-4 sm:p-5 space-y-4 transition-opacity duration-500 ${
            isClimbing ? "opacity-75" : "opacity-100"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="relative">
                <motion.div
                  key={`score-pill-${session.totalScore}`}
                  initial={session.totalScore > 0 ? { scale: 1.08 } : false}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 280, damping: 18 }}
                  className="rounded-xl border border-[#d4af37]/30 bg-[#0b1019] px-3 py-1.5 flex items-center gap-2"
                >
                  <Trophy className="w-4 h-4 text-[#d4af37]" />
                  <span className="text-xs text-slate-400">Score</span>
                  <span
                    data-testid="live-total-score"
                    className="font-mono-tabular text-base font-bold text-[#f3ede0]"
                  >
                    {session.totalScore.toLocaleString()}
                  </span>
                </motion.div>

                <AnimatePresence>
                  {pointsPop && (
                    <motion.span
                      key={pointsPop.key}
                      aria-hidden="true"
                      initial={{ opacity: 0, y: 4, scale: 0.85 }}
                      animate={{ opacity: [0, 1, 1, 0], y: -20, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 1.25, times: [0, 0.15, 0.7, 1] }}
                      className={`pointer-events-none absolute -top-2 right-1 font-mono-tabular text-xs font-extrabold ${
                        RARITY_STYLES[pointsPop.rarityTier].textClass
                      }`}
                    >
                      +{pointsPop.points.toLocaleString()}
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/70 bg-[#0b1019]/80 px-2.5 py-1.5 text-xs text-slate-300">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: currentStage.accentHex,
                    boxShadow: `0 0 8px ${currentStage.accentHex}`,
                  }}
                />
                <span className="font-display font-semibold text-[#f3ede0]">
                  {currentStage.displayName}
                </span>
                <span className="text-slate-500">•</span>
                <span className="font-mono-tabular font-semibold text-[#d4af37]">
                  Floor {currentFloor} / 50
                </span>
              </span>
            </div>

            <CountdownTimer
              expiresAt={session.currentRoundExpiresAt}
              serverNow={session.serverNow}
              isActive={
                session.status === "active" &&
                session.currentRoundStatus === "active"
              }
              roundKey={`${session.sessionId}-${session.currentRoundIndex}`}
              onExpire={() => void handleTimeoutOrSkip(false)}
            />
          </div>

          <RoundProgressTrack
            prompts={session.prompts}
            rounds={session.rounds}
            currentRoundIndex={session.currentRoundIndex}
            isRunCompleted={false}
          />
        </div>

        {errorBanner && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {errorBanner}
          </div>
        )}

        {/* Main Prompt Card (hidden during valid climb & round reveal so Spire takes focus) */}
        <AnimatePresence mode="wait">
          {!isRevealed && session.status === "active" ? (
            <motion.section
              key={`round-card-${session.currentRoundIndex}`}
              data-testid="prompt-card"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12, scale: 0.97 }}
              transition={{ duration: 0.24, ease: "easeOut" }}
              className="spire-panel backdrop-blur-md rounded-2xl p-6 sm:p-8 my-auto"
            >
              <div className="flex items-center justify-between gap-2 mb-4">
                <span
                  data-testid="round-indicator"
                  className="inline-flex items-center gap-2 rounded-full border border-[#d4af37]/35 bg-[#d4af37]/10 px-3 py-1 text-xs font-semibold text-[#d4af37]"
                >
                  <CategoryIcon className="w-3.5 h-3.5" />
                  <span>
                    Round {session.currentRoundIndex + 1} / {ROUNDS_PER_RUN}
                  </span>
                  <span className="text-[#c8a252]/70">•</span>
                  <span>{catMeta.label}</span>
                </span>
              </div>

              <h1
                data-testid="prompt-title"
                className="font-display text-2xl sm:text-3xl font-bold text-[#f3ede0]"
              >
                {currentPrompt.title}
              </h1>
              <p className="mt-1.5 text-sm sm:text-base text-slate-300">
                {currentPrompt.subtitle}
              </p>

              <form onSubmit={handleGuessSubmit} className="mt-6 space-y-4">
                <div
                  key={shakeCount}
                  className={shakeCount > 0 ? "animate-shake" : ""}
                >
                  <label htmlFor="spire-guess-input" className="sr-only">
                    Your Slay the Spire 2 guess
                  </label>
                  <input
                    ref={inputRef}
                    id="spire-guess-input"
                    data-testid="guess-input"
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Type an exact or close Slay the Spire 2 name..."
                    value={guessInput}
                    onChange={(e) => {
                      setGuessInput(e.target.value);
                      if (suggestion) {
                        setSuggestion(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && suggestion) {
                        e.preventDefault();
                        setSuggestion(null);
                      }
                    }}
                    readOnly={isSubmitting}
                    aria-busy={isSubmitting}
                    className="w-full rounded-xl border border-[#c8a252]/35 bg-[#090c12]/90 px-4 py-3.5 text-base text-[#f3ede0] placeholder:text-slate-500 focus:border-[#d4af37] focus:outline-none focus:ring-2 focus:ring-[#d4af37]/25 read-only:opacity-75 transition-all"
                  />
                </div>

                {suggestion && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                    data-testid="guess-suggestion"
                    role="status"
                    className="rounded-xl border border-[#d4af37]/50 bg-[#d4af37]/10 px-4 py-3 text-sm text-[#f3ede0] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Wand2 className="w-4 h-4 text-[#d4af37] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div>
                          Did you mean{" "}
                          <strong className="text-[#d4af37]">
                            {suggestion.suggestedAnswer}
                          </strong>
                          ?
                        </div>
                        <p className="text-xs text-slate-300/90 mt-0.5">
                          Press Enter to apply, or keep typing to edit.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="accept-suggestion-btn"
                      onClick={applySuggestion}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#d4af37]/60 bg-[#090c12]/80 px-3 py-1.5 text-xs font-semibold text-[#d4af37] hover:bg-[#d4af37] hover:text-[#090c12] transition-colors cursor-pointer shrink-0"
                    >
                      <span>Use &ldquo;{suggestion.suggestedAnswer}&rdquo;</span>
                      <CornerDownLeft className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                )}

                {feedback && (
                  <div
                    data-testid="guess-feedback"
                    role="status"
                    className={`rounded-xl border px-4 py-2.5 text-sm flex items-center gap-2.5 ${
                      feedback.outcome === "duplicate" ||
                      feedback.outcome === "ambiguous"
                        ? "border-amber-500/45 bg-amber-500/10 text-amber-200"
                        : "border-rose-500/45 bg-rose-500/10 text-rose-200"
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{feedback.message}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="submit"
                    data-testid="submit-guess-btn"
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-6 py-3 text-sm font-bold text-[#090c12] hover:bg-[#e1be4f] disabled:opacity-60 transition-colors cursor-pointer spire-gold-glow"
                  >
                    {isSuggestionReady ? (
                      <>
                        <CornerDownLeft className="w-4 h-4" />
                        <span>Use Suggestion</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>{isSubmitting ? "Checking..." : "Submit"}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="skip-round-btn"
                    disabled={isSubmitting}
                    onClick={() => void handleTimeoutOrSkip(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#111723] px-4 py-3 text-sm font-medium text-slate-300 hover:border-red-500/50 hover:text-red-300 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                    <span>Skip (0 pts)</span>
                  </button>
                </div>
              </form>
            </motion.section>
          ) : isClimbing && latestRevealedRound ? (
            <motion.div
              key={`climb-hud-${climbTriggerKey}`}
              data-testid="climb-focus-hud"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.25 }}
              className={`mt-auto rounded-2xl border backdrop-blur-md bg-[#090c12]/80 px-4 py-3 sm:px-5 sm:py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                RARITY_STYLES[latestRevealedRound.rarityTier].borderClass
              }`}
            >
              <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    RARITY_STYLES[latestRevealedRound.rarityTier].badgeClass
                  }`}
                >
                  <span>
                    {RARITY_STYLES[latestRevealedRound.rarityTier].emoji}
                  </span>
                  <span>
                    {RARITY_STYLES[latestRevealedRound.rarityTier].label}
                  </span>
                </span>
                <span className="font-display text-base sm:text-lg font-bold text-[#f3ede0] truncate">
                  {latestRevealedRound.entityName}
                </span>
                <span className="font-mono-tabular text-sm sm:text-base font-extrabold text-[#d4af37]">
                  +{latestRevealedRound.pointsAwarded.toLocaleString()} pts
                </span>
              </div>

              <div className="flex items-center gap-3 ml-auto">
                <span className="text-xs text-slate-300 font-mono-tabular">
                  Climbing to Floor {currentFloor}...
                </span>
                <button
                  type="button"
                  data-testid="skip-climb-btn"
                  onClick={finishClimbNow}
                  className="rounded-lg border border-slate-700/80 bg-[#111723]/90 px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-[#d4af37]/50 hover:text-[#f3ede0] transition-colors cursor-pointer"
                >
                  Skip
                </button>
              </div>
            </motion.div>
          ) : (
            latestRevealedRound &&
            session.status === "active" && (
              <motion.div
                key={`round-revealed-${session.currentRoundIndex}`}
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.24, ease: "easeOut" }}
                data-testid="round-revealed-panel"
                className={`relative overflow-hidden mt-auto rounded-2xl border backdrop-blur-md bg-[#0b1019]/90 p-5 sm:p-6 space-y-4 ${
                  RARITY_STYLES[latestRevealedRound.rarityTier].borderClass
                }`}
              >
                {latestRevealedRound.status === "locked" && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#d4af37]/20 to-transparent animate-spire-shimmer"
                  />
                )}

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-xs uppercase tracking-wider text-slate-400">
                      {latestRevealedRound.status === "locked"
                        ? "Locked Answer"
                        : "Round Missed"}
                    </span>
                    <h2
                      data-testid="revealed-entity-name"
                      className="font-display text-2xl font-bold text-[#f3ede0] mt-0.5"
                    >
                      {latestRevealedRound.entityName ?? "Missed (0 pts)"}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <motion.span
                      initial={
                        latestRevealedRound.status === "locked"
                          ? { scale: 0.72, opacity: 0 }
                          : false
                      }
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{
                        type: "spring",
                        stiffness: 280,
                        damping: 18,
                      }}
                      data-testid="revealed-rarity-badge"
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                        RARITY_STYLES[latestRevealedRound.rarityTier].badgeClass
                      }`}
                    >
                      <span>
                        {RARITY_STYLES[latestRevealedRound.rarityTier].emoji}
                      </span>
                      <span>
                        {RARITY_STYLES[latestRevealedRound.rarityTier].label}
                      </span>
                    </motion.span>
                    <motion.span
                      initial={
                        latestRevealedRound.status === "locked"
                          ? { scale: 0.72, opacity: 0 }
                          : false
                      }
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{
                        type: "spring",
                        stiffness: 260,
                        damping: 16,
                        delay: 0.05,
                      }}
                      data-testid="revealed-points"
                      className="font-mono-tabular text-xl font-extrabold text-[#d4af37]"
                    >
                      +{latestRevealedRound.pointsAwarded.toLocaleString()} pts
                    </motion.span>
                  </div>
                </div>

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-4">
                  <div className="text-xs sm:text-sm text-slate-400">
                    {latestRevealedRound.effectiveRate !== null ? (
                      <span>
                        Effective pick rate:{" "}
                        <strong className="font-mono-tabular text-slate-200">
                          {(latestRevealedRound.effectiveRate * 100).toFixed(1)}%
                        </strong>
                        {latestRevealedRound.matchType === "fuzzy" && (
                          <span className="ml-2 text-[#d4af37]">
                            (Fuzzy match)
                          </span>
                        )}
                      </span>
                    ) : (
                      <span>No points awarded for this round.</span>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid="next-round-btn"
                    disabled={isAdvancing}
                    onClick={() => void handleNextRound()}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#d4af37] px-5 py-2.5 text-sm font-bold text-[#090c12] hover:bg-[#e1be4f] disabled:opacity-60 transition-colors cursor-pointer spire-gold-glow"
                  >
                    <span>
                      {isAdvancing
                        ? "Loading..."
                        : isFinalRound
                          ? "View Final Reveal"
                          : "Next Round"}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
