"use client";

import type { LockedRoundResult, PromptSummary } from "@spirillion/shared";
import { RARITY_STYLES } from "./rarity-ui";

interface RoundProgressTrackProps {
  prompts: PromptSummary[];
  rounds: LockedRoundResult[];
  currentRoundIndex: number;
  isRunCompleted: boolean;
}

export function RoundProgressTrack({
  prompts,
  rounds,
  currentRoundIndex,
  isRunCompleted,
}: RoundProgressTrackProps) {
  const resultsByIndex = new Map<number, LockedRoundResult>();
  for (const r of rounds) {
    resultsByIndex.set(r.roundIndex, r);
  }

  return (
    <div
      aria-label="7-round Spire progress"
      className="relative w-full flex items-center justify-between gap-1.5 sm:gap-2"
    >
      {/* Dashed StS2 Spire map route connector */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-1/2 -translate-y-1/2 border-t border-dashed border-[#c89b3c]/35"
      />

      {prompts.map((prompt, index) => {
        const result = resultsByIndex.get(index);
        const isCurrent = !isRunCompleted && index === currentRoundIndex;

        let nodeStyle =
          "bg-gradient-to-b from-[#182128] to-[#0d1218] border-[#2d3b43] text-[#78868c] shadow-[0_0_0_1.5px_#05070a,inset_0_1px_0_rgba(56,189,248,0.1)]";
        let titleText = isCurrent
          ? `Round ${index + 1}: ${prompt.title}`
          : `Round ${index + 1}: Sealed`;

        if (result) {
          const style = RARITY_STYLES[result.rarityTier];
          nodeStyle = style.nodeClass;
          titleText = result.entityName
            ? `Round ${index + 1}: ${result.entityName} (${style.label}, +${result.pointsAwarded} pts)`
            : `Round ${index + 1}: Missed (0 pts)`;
        } else if (isCurrent) {
          nodeStyle =
            "bg-gradient-to-b from-[#403012] to-[#1f1609] border-[#ecc463] text-[#fde9a6] animate-spire-pulse-gold";
        }

        return (
          <div
            key={prompt.promptId + index}
            className="relative z-10 flex-1 flex items-center"
          >
            <div
              title={titleText}
              className={`w-full h-9 sm:h-10 rounded-[5px] border flex items-center justify-center gap-1 px-1 text-xs font-bold transition-all ${nodeStyle}`}
            >
              <span className="font-mono-tabular">{index + 1}</span>
              {result && (
                <span className="hidden sm:inline text-[11px]" aria-hidden="true">
                  {RARITY_STYLES[result.rarityTier].emoji}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
