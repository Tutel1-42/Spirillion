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
      className="w-full flex items-center justify-between gap-1.5 sm:gap-2"
    >
      {prompts.map((prompt, index) => {
        const result = resultsByIndex.get(index);
        const isCurrent = !isRunCompleted && index === currentRoundIndex;

        let nodeStyle =
          "bg-[#111723] border-slate-700/80 text-slate-500";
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
            "bg-[#d4af37]/20 border-[#d4af37] text-[#d4af37] animate-spire-pulse-gold";
        }

        return (
          <div key={prompt.promptId + index} className="flex-1 flex items-center gap-1.5 sm:gap-2">
            <div
              title={titleText}
              className={`w-full h-9 sm:h-10 rounded-lg border flex items-center justify-center gap-1 px-1 text-xs font-semibold transition-all ${nodeStyle}`}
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
