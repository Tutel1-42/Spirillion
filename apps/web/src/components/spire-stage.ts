import { MAX_POINTS_PER_ROUND, MAX_TOTAL_SCORE } from "@spirillion/shared";

/**
 * Scales the Spire climb animation duration (in seconds) by the points awarded
 * for the round — higher points produce a longer, more dramatic ascent.
 */
export function computeClimbDurationSec(
  pointsAwarded: number,
  maxRoundPoints: number = MAX_POINTS_PER_ROUND,
): number {
  if (!Number.isFinite(pointsAwarded) || pointsAwarded <= 0) {
    return 0.45;
  }
  const safeMax = maxRoundPoints > 0 ? maxRoundPoints : MAX_POINTS_PER_ROUND;
  const ratio = Math.min(1, Math.max(0, pointsAwarded / safeMax));
  return Number((0.65 + 2.35 * Math.pow(ratio, 1.15)).toFixed(2));
}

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

export interface SpireMilestone {
  id: "act1" | "act2" | "act3" | "summit";
  label: string;
  ratio: number;
  pointsRequired: number;
}

/**
 * Returns the Spire elevation milestones with required total point thresholds
 * (for the default 10,500 max score: 0 / 3,500 / 7,000 / 10,000 pts).
 */
export function getSpireMilestones(
  maxScore: number = MAX_TOTAL_SCORE,
): SpireMilestone[] {
  const safeMax = maxScore > 0 ? maxScore : MAX_TOTAL_SCORE;
  const act2Pts = Math.round(safeMax / 3);
  const act3Pts = Math.round((safeMax * 2) / 3);
  const summitPts =
    safeMax === MAX_TOTAL_SCORE ? 10_000 : Math.round(safeMax * 0.95);

  return [
    {
      id: "summit",
      label: "Summit",
      ratio: Math.min(1, summitPts / safeMax),
      pointsRequired: summitPts,
    },
    {
      id: "act3",
      label: "Act 3 · City",
      ratio: 2 / 3,
      pointsRequired: act3Pts,
    },
    {
      id: "act2",
      label: "Act 2 · Hive",
      ratio: 1 / 3,
      pointsRequired: act2Pts,
    },
    {
      id: "act1",
      label: "Act 1",
      ratio: 0,
      pointsRequired: 0,
    },
  ];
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
  const summitThreshold =
    safeMax === MAX_TOTAL_SCORE ? 10_000 / MAX_TOTAL_SCORE : 0.95;

  if (ratio >= summitThreshold) {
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
