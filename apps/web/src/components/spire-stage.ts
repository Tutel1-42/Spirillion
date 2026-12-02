import { MAX_TOTAL_SCORE } from "@spirillion/shared";

export type Act1Theme = "overgrowth" | "underdocks";
export type SpireStageId =
  | "overgrowth"
  | "underdocks"
  | "hive"
  | "city"
  | "summit";

export interface SpireStageMeta {
  id: SpireStageId;
  actLabel: string;
  biomeName: string;
  displayName: string;
  accentHex: string;
}

/**
 * Deterministically picks between Act 1 Overgrowth and Act 1 Underdocks for a given puzzle seed.
 */
export function pickAct1Theme(seed: string): Act1Theme {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2 === 0 ? "overgrowth" : "underdocks";
}

/**
 * Maps the player's current score to a Slay the Spire 2 Act/biome stage:
 * - Act I (0 - 33%): Overgrowth or Underdocks
 * - Act II (33% - 67%): The Hive
 * - Act III (67% - 95%): The City
 * - Summit (95%+): Spire Summit
 */
export function getSpireStage(
  totalScore: number,
  act1Theme: Act1Theme = "overgrowth",
  maxScore: number = MAX_TOTAL_SCORE,
): SpireStageMeta {
  const safeMax = maxScore > 0 ? maxScore : MAX_TOTAL_SCORE;
  const ratio = Math.min(1, Math.max(0, totalScore / safeMax));

  if (ratio >= 0.95) {
    return {
      id: "summit",
      actLabel: "Summit",
      biomeName: "Spire Summit",
      displayName: "Spire Summit",
      accentHex: "#f59e0b",
    };
  }

  if (ratio >= 2 / 3) {
    return {
      id: "city",
      actLabel: "Act III",
      biomeName: "The City",
      displayName: "Act III · The City",
      accentHex: "#818cf8",
    };
  }

  if (ratio >= 1 / 3) {
    return {
      id: "hive",
      actLabel: "Act II",
      biomeName: "The Hive",
      displayName: "Act II · The Hive",
      accentHex: "#f59e0b",
    };
  }

  if (act1Theme === "underdocks") {
    return {
      id: "underdocks",
      actLabel: "Act I",
      biomeName: "Underdocks",
      displayName: "Act I · Underdocks",
      accentHex: "#38bdf8",
    };
  }

  return {
    id: "overgrowth",
    actLabel: "Act I",
    biomeName: "Overgrowth",
    displayName: "Act I · Overgrowth",
    accentHex: "#34d399",
  };
}
