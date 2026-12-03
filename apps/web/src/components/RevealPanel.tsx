"use client";

import { type FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Archive,
  Award,
  BarChart3,
  Check,
  Copy,
  MessageSquarePlus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Star,
  Trophy,
  X,
} from "lucide-react";
import type {
  PuzzleRatingStats,
  RevealRarityTier,
  RevealResponse,
  RevealRoundBreakdown,
  RunFeedbackSummary,
} from "@spirillion/shared";
import { submitRunFeedback } from "@/lib/api-client";
import { useClimberCharacter } from "@/lib/climber-character";
import { SpireClimbScene } from "./SpireClimbScene";
import { SpireStageBackdrop } from "./SpireStageBackdrop";
import { RARITY_STYLES } from "./rarity-ui";
import { getSpireStage, pickAct1Theme } from "./spire-stage";

const RATING_LABELS: Record<number, string> = {
  1: "Rough",
  2: "Okay",
  3: "Fun",
  4: "Great",
  5: "Legendary",
};

const TAB_ORDER: readonly RevealRarityTier[] = [
  "ancient",
  "rare",
  "uncommon",
  "common",
];

const TIER_TAB_STYLES: Record<
  RevealRarityTier,
  { idle: string; active: string; count: string }
> = {
  ancient: {
    idle: "border-purple-500/25 bg-[#111723]/80 text-purple-300 hover:border-purple-400/55",
    active: "border-purple-400 bg-purple-500/20 text-purple-100 shadow-[0_0_12px_rgba(168,85,247,0.25)]",
    count: "text-purple-300/90",
  },
  rare: {
    idle: "border-yellow-500/25 bg-[#111723]/80 text-yellow-300 hover:border-yellow-400/55",
    active: "border-yellow-400 bg-yellow-500/20 text-yellow-100 shadow-[0_0_12px_rgba(234,179,8,0.25)]",
    count: "text-yellow-300/90",
  },
  uncommon: {
    idle: "border-blue-500/25 bg-[#111723]/80 text-blue-300 hover:border-blue-400/55",
    active: "border-blue-400 bg-blue-500/20 text-blue-100 shadow-[0_0_12px_rgba(59,130,246,0.25)]",
    count: "text-blue-300/90",
  },
  common: {
    idle: "border-slate-700/80 bg-[#111723]/80 text-slate-300 hover:border-slate-500",
    active: "border-slate-400 bg-slate-500/25 text-[#f3ede0]",
    count: "text-slate-400",
  },
};

function formatPickRate(rate: number): string {
  return rate < 0.005 ? "<1%" : `${(rate * 100).toFixed(0)}%`;
}

const TIER_CARD_STYLES: Record<
  RevealRarityTier,
  {
    container: string;
    headerText: string;
    chip: string;
    rateText: string;
  }
> = {
  common: {
    container: "bg-[#111723]/80 border-slate-700/75",
    headerText: "text-slate-300",
    chip: "bg-slate-800/80 border-slate-700/70 text-slate-200",
    rateText: "text-slate-400",
  },
  uncommon: {
    container: "bg-[#111723]/80 border-blue-500/35",
    headerText: "text-blue-300",
    chip: "bg-blue-500/10 border-blue-500/30 text-blue-100",
    rateText: "text-blue-300/90",
  },
  rare: {
    container: "bg-[#111723]/80 border-yellow-500/35",
    headerText: "text-yellow-300",
    chip: "bg-yellow-500/10 border-yellow-500/30 text-yellow-100",
    rateText: "text-yellow-300/90",
  },
  ancient: {
    container: "bg-[#111723]/80 border-purple-500/35",
    headerText: "text-purple-300",
    chip: "bg-purple-500/10 border-purple-500/30 text-purple-200",
    rateText: "text-purple-300",
  },
};

interface RevealPanelProps {
  reveal: RevealResponse;
  onPlayAgain?: () => void;
  isStartingNewRun?: boolean;
}

export function RevealPanel({
  reveal,
  onPlayAgain,
  isStartingNewRun = false,
}: RevealPanelProps) {
  const [copied, setCopied] = useState(false);
  const { characterId } = useClimberCharacter();

  const act1Theme = useMemo(
    () => pickAct1Theme(reveal.puzzleId),
    [reveal.puzzleId],
  );
  const finalStage = getSpireStage(
    reveal.totalScore,
    act1Theme,
    reveal.maxPossibleScore,
  );

  const maxBucketCount = Math.max(
    1,
    ...reveal.histogram.map((bucket) => bucket.count),
  );

  const handleCopyShare = async () => {
    let didCopy = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(reveal.shareText);
        didCopy = true;
      }
    } catch {
      didCopy = false;
    }

    if (!didCopy) {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = reveal.shareText;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        didCopy = document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        didCopy = false;
      }
    }

    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <>
      <SpireStageBackdrop stage={finalStage} />
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        data-testid="reveal-panel"
        className="relative z-10 space-y-6"
      >
      {/* Hero Score + Percentile Banner */}
      <section className="spire-panel rounded-2xl p-6 sm:p-8 text-center relative overflow-hidden">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-3 py-1 text-xs font-semibold text-[#d4af37] mb-3">
          <Trophy className="w-3.5 h-3.5" />
          <span>
            {reveal.mode === "daily" ? "Daily Run Complete" : "Practice Run Complete"}
          </span>
          <span>•</span>
          <span>Beta {reveal.patchVersion}</span>
        </div>

        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#f3ede0]">
          {reveal.puzzleTitle}
        </h1>

        <div className="mt-5 flex flex-col items-center">
          <div
            data-testid="reveal-total-score"
            className="font-mono-tabular text-4xl sm:text-5xl font-extrabold text-[#d4af37] tracking-tight"
          >
            {reveal.totalScore.toLocaleString()}{" "}
            <span className="text-xl sm:text-2xl font-medium text-slate-400">
              / {reveal.maxPossibleScore.toLocaleString()}
            </span>
          </div>

          <div
            data-testid="reveal-percentile-banner"
            className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#d4af37]/30 bg-[#0b1019]/85 px-4 py-2.5 text-sm text-[#f3ede0]"
          >
            <Award className="w-4 h-4 text-[#d4af37] shrink-0" />
            <span>
              Better than{" "}
              <strong className="text-[#d4af37] font-mono-tabular">
                {reveal.percentile}%
              </strong>{" "}
              of Spire climbers —{" "}
              <strong className="text-[#f3ede0] font-mono-tabular">
                Top {reveal.topPercent}%
              </strong>
            </span>
            {reveal.isEstimated && (
              <span
                data-testid="estimated-percentile-badge"
                className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300"
              >
                Estimated (fewer than 10 live runs)
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Ranked across {reveal.totalPlayers.toLocaleString()} recorded{" "}
            {reveal.totalPlayers === 1 ? "run" : "runs"}
          </p>

          <SpireClimbScene
            totalScore={reveal.totalScore}
            maxScore={reveal.maxPossibleScore}
            rounds={reveal.rounds.map((r) => r.playerResult)}
            variant="summary"
            act1Theme={act1Theme}
            characterId={characterId}
          />
        </div>

        {onPlayAgain && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              data-testid="play-again-btn"
              disabled={isStartingNewRun}
              onClick={onPlayAgain}
              className="inline-flex items-center gap-2 rounded-xl bg-[#d4af37] px-5 py-2.5 text-sm font-semibold text-[#090c12] hover:bg-[#e1be4f] disabled:opacity-60 transition-colors cursor-pointer spire-gold-glow"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isStartingNewRun ? "Starting..." : "Play Again"}</span>
            </button>
            <Link
              href="/archive"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#111723] px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-[#d4af37]/50 hover:text-[#f3ede0] transition-colors"
            >
              <Archive className="w-4 h-4 text-[#d4af37]" />
              <span>All Packs</span>
            </Link>
          </div>
        )}
      </section>

      {/* Score Distribution Histogram & Share Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <section
          data-testid="reveal-histogram"
          className="lg:col-span-3 spire-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#d4af37]" />
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#f3ede0]">
                Score Distribution
              </h2>
            </div>
            <span className="text-xs text-slate-400">0 – 10,500 pts</span>
          </div>

          <div className="h-40 flex items-end gap-1.5 sm:gap-2 pt-6">
            {reveal.histogram.map((bucket) => {
              const heightPct = Math.max(
                8,
                Math.round((bucket.count / maxBucketCount) * 100),
              );
              return (
                <div
                  key={`${bucket.min}-${bucket.max}`}
                  title={`${bucket.min.toLocaleString()}–${bucket.max.toLocaleString()}: ${bucket.count} runs`}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group"
                >
                  <span className="text-[10px] font-mono-tabular text-slate-400 opacity-80 group-hover:opacity-100">
                    {bucket.count}
                  </span>
                  <div
                    className={`w-full rounded-t-md transition-all ${
                      bucket.isPlayerBucket
                        ? "bg-gradient-to-t from-[#c8a252] to-[#f0d068] shadow-[0_0_16px_rgba(212,175,55,0.45)]"
                        : "bg-slate-700/70 group-hover:bg-slate-600/80"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between text-[10px] font-mono-tabular text-slate-500 border-t border-slate-800 pt-2">
            <span>0</span>
            <span>3,500</span>
            <span>7,000</span>
            <span>10,500</span>
          </div>
        </section>

        <section className="lg:col-span-2 spire-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-[#d4af37]" />
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#f3ede0]">
                Share Your Ascent
              </h2>
            </div>
            <pre
              data-testid="share-grid-preview"
              className="rounded-xl border border-slate-800 bg-[#090c12]/90 p-3.5 text-xs sm:text-sm font-mono text-slate-200 whitespace-pre-wrap break-words leading-relaxed"
            >
              {reveal.shareText}
            </pre>
          </div>

          <button
            type="button"
            data-testid="copy-share-btn"
            onClick={handleCopyShare}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-4 py-2.5 text-sm font-semibold text-[#090c12] hover:bg-[#e1be4f] transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Share Grid</span>
              </>
            )}
          </button>
        </section>
      </div>

      {/* Rate This Run & Suggest a Future Question */}
      <RunFeedbackCard
        sessionId={reveal.sessionId}
        initialFeedback={reveal.existingFeedback ?? null}
        initialPuzzleRating={
          reveal.puzzleRating ?? { averageRating: null, ratingCount: 0 }
        }
      />

      {/* 7-Round Breakdown */}
      <section className="spire-panel rounded-2xl p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-[#f3ede0] mb-4">
          7-Round Spire Breakdown
        </h2>
        <div className="space-y-4">
          {reveal.rounds.map((round) => (
            <RevealRoundCard key={round.roundIndex} round={round} />
          ))}
        </div>
      </section>
    </motion.div>
    </>
  );
}

function RunFeedbackCard({
  sessionId,
  initialFeedback,
  initialPuzzleRating,
}: {
  sessionId: string;
  initialFeedback: RunFeedbackSummary | null;
  initialPuzzleRating: PuzzleRatingStats;
}) {
  const [rating, setRating] = useState<number | null>(
    initialFeedback?.rating ?? null,
  );
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const [suggestionText, setSuggestionText] = useState<string>(
    initialFeedback?.suggestionText ?? "",
  );
  const [puzzleRating, setPuzzleRating] =
    useState<PuzzleRatingStats>(initialPuzzleRating);
  const [savedFeedback, setSavedFeedback] = useState<RunFeedbackSummary | null>(
    initialFeedback,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const displayedRating = hoveredStar ?? rating ?? 0;
  const canSubmit =
    !isSaving && (rating !== null || suggestionText.trim().length > 0);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }

    setIsSaving(true);
    setFeedbackError(null);
    try {
      const result = await submitRunFeedback(sessionId, {
        rating,
        suggestionText: suggestionText.trim() || null,
      });
      setSavedFeedback(result.feedback);
      setPuzzleRating(result.puzzleRating);
      setRating(result.feedback.rating);
      setSuggestionText(result.feedback.suggestionText ?? "");
    } catch (err) {
      setFeedbackError(
        err instanceof Error
          ? err.message
          : "Could not save your feedback. Please try again.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      data-testid="run-feedback-card"
      className="spire-panel rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MessageSquarePlus className="w-4 h-4 text-[#d4af37]" />
          <h2 className="font-display text-base sm:text-lg font-semibold text-[#f3ede0]">
            Rate This Run &amp; Suggest a Question
          </h2>
        </div>

        {puzzleRating.ratingCount > 0 && puzzleRating.averageRating !== null && (
          <span
            data-testid="puzzle-average-rating"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#d4af37]/35 bg-[#d4af37]/10 px-2.5 py-0.5 text-xs font-mono-tabular text-[#d4af37]"
          >
            <Star className="w-3 h-3 fill-[#d4af37] text-[#d4af37]" />
            <span>
              {puzzleRating.averageRating.toFixed(1)} ·{" "}
              {puzzleRating.ratingCount}{" "}
              {puzzleRating.ratingCount === 1 ? "rating" : "ratings"}
            </span>
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-slate-300">
            How fun was this run?
          </span>
          <div
            role="radiogroup"
            aria-label="Rate this run from 1 to 5 stars"
            className="inline-flex items-center gap-1"
            onMouseLeave={() => setHoveredStar(null)}
          >
            {[1, 2, 3, 4, 5].map((starValue) => {
              const isFilled = starValue <= displayedRating;
              return (
                <button
                  key={starValue}
                  type="button"
                  role="radio"
                  aria-checked={rating === starValue}
                  aria-label={`${starValue} ${starValue === 1 ? "star" : "stars"} — ${RATING_LABELS[starValue]}`}
                  data-testid={`feedback-star-${starValue}`}
                  onMouseEnter={() => setHoveredStar(starValue)}
                  onFocus={() => setHoveredStar(starValue)}
                  onBlur={() => setHoveredStar(null)}
                  onClick={() => setRating(starValue)}
                  className="rounded-lg p-1.5 transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-[#d4af37]/40 cursor-pointer"
                >
                  <Star
                    className={`w-5 h-5 transition-colors ${
                      isFilled
                        ? "fill-[#d4af37] text-[#d4af37]"
                        : "text-slate-600 hover:text-slate-400"
                    }`}
                  />
                </button>
              );
            })}
          </div>
          {displayedRating > 0 && (
            <span className="text-xs font-semibold text-[#d4af37]">
              {displayedRating}/5 · {RATING_LABELS[displayedRating]}
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor={`feedback-suggestion-${sessionId}`}
              className="font-medium text-slate-300"
            >
              Suggest a future question or prompt (optional)
            </label>
            <span className="font-mono-tabular text-[11px] text-slate-500">
              {suggestionText.length} / 500
            </span>
          </div>
          <textarea
            id={`feedback-suggestion-${sessionId}`}
            data-testid="feedback-suggestion-input"
            value={suggestionText}
            onChange={(e) => setSuggestionText(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="e.g. Name a 0-cost card, Name a card that applies Vulnerable, Name a Shop-only relic..."
            className="w-full rounded-xl border border-slate-700/80 bg-[#090c12]/90 px-3.5 py-2.5 text-sm text-[#f3ede0] placeholder:text-slate-500 focus:border-[#d4af37]/70 focus:outline-none focus:ring-1 focus:ring-[#d4af37]/30 transition-colors resize-y"
          />
        </div>

        {feedbackError && (
          <p className="text-xs text-rose-300">{feedbackError}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            data-testid="submit-feedback-btn"
            disabled={!canSubmit}
            className="inline-flex items-center gap-2 rounded-xl bg-[#d4af37] px-4 py-2 text-sm font-semibold text-[#090c12] hover:bg-[#e1be4f] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {isSaving
                ? "Saving..."
                : savedFeedback
                  ? "Update Feedback"
                  : "Submit Feedback"}
            </span>
          </button>

          {savedFeedback && (
            <span
              data-testid="feedback-saved-badge"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Saved — thanks for helping shape future Spire runs!</span>
            </span>
          )}
        </div>
      </form>
    </section>
  );
}

function RevealRoundCard({ round }: { round: RevealRoundBreakdown }) {
  const { playerResult } = round;
  const style = RARITY_STYLES[playerResult.rarityTier];

  const [activeTier, setActiveTier] = useState<"all" | RevealRarityTier>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const countsByTier = useMemo(() => {
    const map: Record<RevealRarityTier, number> = {
      common: 0,
      uncommon: 0,
      rare: 0,
      ancient: 0,
    };
    for (const bucket of round.rarityBreakdown) {
      map[bucket.tier] = bucket.totalCount;
    }
    return map;
  }, [round.rarityBreakdown]);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const isFilteredView = activeTier !== "all" || trimmedQuery.length > 0;

  const filteredAnswers = useMemo(() => {
    if (!isFilteredView) {
      return [];
    }
    return round.allAnswers.filter((item) => {
      if (activeTier !== "all" && item.rarityTier !== activeTier) {
        return false;
      }
      if (trimmedQuery && !item.name.toLowerCase().includes(trimmedQuery)) {
        return false;
      }
      return true;
    });
  }, [activeTier, isFilteredView, round.allAnswers, trimmedQuery]);

  return (
    <div
      data-testid="reveal-round-row"
      className="rounded-xl border border-slate-800/90 bg-[#0b1019]/90 p-4 space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-mono-tabular text-[#d4af37] font-semibold">
              Round {round.roundIndex + 1}
            </span>
            <span>•</span>
            <span className="truncate">
              {round.totalValidCount} valid answers
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-semibold text-[#f3ede0] mt-0.5">
            {round.promptTitle}
          </h3>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.badgeClass}`}
          >
            <span>{style.emoji}</span>
            <span>{style.label}</span>
          </span>
          <span className="font-mono-tabular text-sm font-bold text-[#f3ede0] min-w-[76px] text-right">
            +{playerResult.pointsAwarded.toLocaleString()} pts
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm border-t border-slate-800/70 pt-2.5">
        <div>
          <span className="text-slate-400 mr-1.5">Your Pick:</span>
          {playerResult.entityName ? (
            <strong className="text-[#f3ede0]">
              {playerResult.entityName}
            </strong>
          ) : (
            <strong className="text-red-400">Missed</strong>
          )}
          {playerResult.effectiveRate !== null && (
            <span className="ml-2 text-xs font-mono-tabular text-slate-400">
              ({(playerResult.effectiveRate * 100).toFixed(1)}% pick rate)
            </span>
          )}
        </div>
      </div>

      {/* Clickable Rarity Tier Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <button
          type="button"
          data-testid="reveal-tier-all"
          onClick={() => setActiveTier("all")}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
            activeTier === "all"
              ? "border-[#f3ede0]/80 bg-[#f3ede0]/12 text-[#f3ede0]"
              : "border-slate-700/80 bg-[#111723]/80 text-slate-300 hover:border-slate-500"
          }`}
        >
          <span>All</span>
          <span className="font-mono-tabular text-[11px] text-slate-400">
            {round.allAnswers.length.toLocaleString()}
          </span>
        </button>

        {TAB_ORDER.map((tier) => {
          const tierStyle = RARITY_STYLES[tier];
          const tabStyle = TIER_TAB_STYLES[tier];
          const isActive = activeTier === tier;
          return (
            <button
              key={tier}
              type="button"
              data-testid={`reveal-tier-${tier}`}
              onClick={() => setActiveTier(isActive ? "all" : tier)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                isActive ? tabStyle.active : tabStyle.idle
              }`}
            >
              <span aria-hidden="true">{tierStyle.emoji}</span>
              <span>{tierStyle.label}</span>
              <span className={`font-mono-tabular text-[11px] ${tabStyle.count}`}>
                {countsByTier[tier].toLocaleString()}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search All Answers Input */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
        <input
          type="text"
          data-testid="reveal-answer-search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search all answers..."
          aria-label={`Search all valid answers for Round ${round.roundIndex + 1}`}
          className="w-full rounded-lg border border-slate-700/80 bg-[#090c12]/90 pl-8 pr-8 py-2 text-xs sm:text-sm text-[#f3ede0] placeholder:text-slate-500 focus:border-[#d4af37]/70 focus:outline-none focus:ring-1 focus:ring-[#d4af37]/30 transition-colors"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-[#f3ede0] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Default 2x2 All-Tier Overview OR Filtered/Searched Results */}
      {!isFilteredView ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5 text-xs">
          {round.rarityBreakdown.map((bucket) => {
            const tierStyle = RARITY_STYLES[bucket.tier];
            const cardStyle = TIER_CARD_STYLES[bucket.tier];

            return (
              <div
                key={bucket.tier}
                className={`rounded-lg border px-3 py-2 ${cardStyle.container}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveTier(bucket.tier)}
                    className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[10px] hover:underline cursor-pointer ${cardStyle.headerText}`}
                  >
                    <span aria-hidden="true">{tierStyle.emoji}</span>
                    <span>{tierStyle.label}</span>
                  </button>
                  <span className="font-mono-tabular text-[10px] text-slate-400">
                    {bucket.totalCount}{" "}
                    {bucket.totalCount === 1 ? "answer" : "answers"}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {bucket.examples.length > 0 ? (
                    bucket.examples.map((item) => {
                      const isPlayerPick =
                        item.entityId === playerResult.entityId;
                      return (
                        <span
                          key={item.entityId}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${
                            isPlayerPick
                              ? "border-[#d4af37]/80 bg-[#d4af37]/15 text-[#f3ede0]"
                              : cardStyle.chip
                          }`}
                        >
                          {isPlayerPick && (
                            <span
                              className="text-[#d4af37] text-[10px] font-bold"
                              title="Your pick"
                            >
                              ★
                            </span>
                          )}
                          <span>{item.name}</span>
                          <span
                            className={`font-mono-tabular ${
                              isPlayerPick
                                ? "text-[#d4af37]"
                                : cardStyle.rateText
                            }`}
                          >
                            {formatPickRate(item.effectiveRate)}
                          </span>
                          <span className="font-mono-tabular text-slate-400">
                            +{item.points}
                          </span>
                        </span>
                      );
                    })
                  ) : (
                    <span className="text-slate-500">None in this tier</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div
          data-testid="reveal-search-results"
          className="rounded-lg border border-slate-800/90 bg-[#090c12]/80 p-3 space-y-2 text-xs"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              Showing{" "}
              <strong className="font-mono-tabular text-slate-200">
                {filteredAnswers.length.toLocaleString()}
              </strong>{" "}
              of{" "}
              <strong className="font-mono-tabular text-slate-200">
                {round.allAnswers.length.toLocaleString()}
              </strong>{" "}
              valid answers
            </span>
            {(activeTier !== "all" || trimmedQuery.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setActiveTier("all");
                  setSearchQuery("");
                }}
                className="text-[#d4af37] hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          {filteredAnswers.length > 0 ? (
            <div className="max-h-56 overflow-y-auto pr-1 flex flex-wrap gap-1.5">
              {filteredAnswers.map((item) => {
                const tierKey =
                  item.rarityTier === "missed" ? "common" : item.rarityTier;
                const cardStyle = TIER_CARD_STYLES[tierKey];
                const tierStyle = RARITY_STYLES[tierKey];
                const isPlayerPick = item.entityId === playerResult.entityId;

                return (
                  <span
                    key={item.entityId}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${
                      isPlayerPick
                        ? "border-[#d4af37]/80 bg-[#d4af37]/15 text-[#f3ede0]"
                        : cardStyle.chip
                    }`}
                  >
                    <span aria-hidden="true" className="text-[10px]">
                      {tierStyle.emoji}
                    </span>
                    {isPlayerPick && (
                      <span
                        className="text-[#d4af37] text-[10px] font-bold"
                        title="Your pick"
                      >
                        ★
                      </span>
                    )}
                    <span>{item.name}</span>
                    {item.legacy && (
                      <span className="rounded bg-slate-700/80 px-1 text-[9px] uppercase tracking-wider text-slate-300">
                        Legacy
                      </span>
                    )}
                    <span
                      className={`font-mono-tabular ${
                        isPlayerPick ? "text-[#d4af37]" : cardStyle.rateText
                      }`}
                    >
                      {formatPickRate(item.effectiveRate)}
                    </span>
                    <span className="font-mono-tabular text-slate-400">
                      +{item.points}
                    </span>
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="py-2 text-center text-slate-400">
              No valid answers match &ldquo;{searchQuery.trim()}&rdquo;.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
