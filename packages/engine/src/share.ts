import {
  MAX_TOTAL_SCORE,
  RARITY_META,
  type CatalogBranch,
  type GameMode,
  type RarityTier,
} from "@spirillion/shared";

export interface FormatShareTextInput {
  puzzleTitle: string;
  scheduledDate?: string | null;
  mode: GameMode;
  branch?: CatalogBranch;
  patchVersion: string;
  totalScore: number;
  topPercent: number;
  isEstimated?: boolean;
  rounds: ReadonlyArray<{ rarityTier: RarityTier }>;
}

/**
 * Formats a Wordle-style shareable Spirillion summary card with rarity emojis,
 * total score, patch badge, and percentile standing.
 */
export function formatShareText({
  puzzleTitle,
  scheduledDate,
  mode,
  branch = "beta",
  patchVersion,
  totalScore,
  topPercent,
  isEstimated = false,
  rounds,
}: FormatShareTextInput): string {
  const tag = scheduledDate
    ? ` (${scheduledDate})`
    : mode === "archive"
      ? " (Archive)"
      : "";

  const header = `Spirillion — ${puzzleTitle}${tag}`;
  const grid = rounds.map((round) => RARITY_META[round.rarityTier].emoji).join("");
  const formattedScore = totalScore.toLocaleString("en-US");
  const formattedMax = MAX_TOTAL_SCORE.toLocaleString("en-US");
  const estSuffix = isEstimated ? " (est.)" : "";
  const standingLine = `Score: ${formattedScore} / ${formattedMax} · Top ${topPercent}%${estSuffix}`;
  const branchLabel = branch === "beta" ? "Beta" : "Main";
  const versionLine = `${branchLabel} ${patchVersion}`;

  return [header, grid, standingLine, versionLine].join("\n");
}
