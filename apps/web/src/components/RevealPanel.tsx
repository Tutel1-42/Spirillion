"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Archive,
  Award,
  BarChart3,
  Check,
  Copy,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";
import type { RevealResponse } from "@spirillion/shared";
import { RARITY_STYLES } from "./rarity-ui";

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
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      data-testid="reveal-panel"
      className="space-y-6"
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

      {/* 7-Round Breakdown */}
      <section className="spire-panel rounded-2xl p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-[#f3ede0] mb-4">
          7-Round Spire Breakdown
        </h2>
        <div className="space-y-3">
          {reveal.rounds.map((round) => {
            const { playerResult } = round;
            const style = RARITY_STYLES[playerResult.rarityTier];

            return (
              <div
                key={round.roundIndex}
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
                      <span className="truncate">{round.totalValidCount} valid answers</span>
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 text-xs">
                  <div className="rounded-lg bg-[#111723]/80 border border-slate-800/80 px-3 py-2">
                    <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] block mb-1">
                      Top Common
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {round.topCommon.length > 0 ? (
                        round.topCommon.map((item) => (
                          <span
                            key={item.entityId}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-800/80 border border-slate-700/70 px-2 py-0.5 text-slate-200"
                          >
                            <span>{item.name}</span>
                            <span className="font-mono-tabular text-slate-400">
                              {(item.effectiveRate * 100).toFixed(0)}%
                            </span>
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-500">None recorded</span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg bg-[#111723]/80 border border-purple-900/35 px-3 py-2">
                    <span className="text-purple-300 font-semibold uppercase tracking-wider text-[10px] block mb-1">
                      Missed Ancient Deep Cuts
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {round.missedAncient.length > 0 ? (
                        round.missedAncient.map((item) => (
                          <span
                            key={item.entityId}
                            className="inline-flex items-center gap-1 rounded-md bg-purple-500/10 border border-purple-500/30 px-2 py-0.5 text-purple-200"
                          >
                            <span>{item.name}</span>
                            <span className="font-mono-tabular text-purple-300">
                              +{item.points}
                            </span>
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-500">
                          All deep cuts claimed
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </motion.div>
  );
}
