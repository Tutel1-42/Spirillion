import { describe, expect, it } from "vitest";
import {
  CLIMBER_CHARACTERS,
  getClimberCharacter,
} from "@/lib/climber-character";
import {
  computeClimbDurationSec,
  getSpireMilestones,
  getSpireStage,
  pickAct1Theme,
} from "../spire-stage";

describe("spire-stage helpers", () => {
  it("scales climb animation duration monotonically with points awarded", () => {
    expect(computeClimbDurationSec(0)).toBe(0.45);
    expect(computeClimbDurationSec(-50)).toBe(0.45);

    const low = computeClimbDurationSec(200);
    const mid = computeClimbDurationSec(800);
    const high = computeClimbDurationSec(1400);
    const max = computeClimbDurationSec(1500);

    expect(low).toBeGreaterThan(0.65);
    expect(mid).toBeGreaterThan(low);
    expect(high).toBeGreaterThan(mid);
    expect(max).toBe(3);
    expect(computeClimbDurationSec(2500)).toBe(3);
  });

  it("maps score thresholds to Spire act stages and milestones", () => {
    expect(getSpireStage(0, "overgrowth").id).toBe("overgrowth");
    expect(getSpireStage(0, "underdocks").id).toBe("underdocks");
    expect(getSpireStage(3600, "overgrowth").id).toBe("hive");
    expect(getSpireStage(7000, "overgrowth").id).toBe("city");
    expect(getSpireStage(9999, "overgrowth").id).toBe("city");
    expect(getSpireStage(10000, "overgrowth").id).toBe("summit");

    const milestones = getSpireMilestones(10_500);
    expect(milestones.map((m) => [m.id, m.pointsRequired])).toEqual([
      ["summit", 10_000],
      ["act3", 7_000],
      ["act2", 3_500],
      ["act1", 0],
    ]);
  });

  it("deterministically picks Act 1 theme from puzzle seed", () => {
    const a = pickAct1Theme("daily-puzzle-1");
    const b = pickAct1Theme("daily-puzzle-1");
    expect(a).toBe(b);
    expect(["overgrowth", "underdocks"]).toContain(a);
  });

  it("provides all 6 StS2 climber character icons with safe fallback", () => {
    expect(CLIMBER_CHARACTERS).toHaveLength(6);
    expect(getClimberCharacter("silent")).toMatchObject({
      id: "silent",
      name: "Silent",
      iconSrc: "/icons/characters/silent.png",
    });
    expect(getClimberCharacter("unknown-id").id).toBe("ironclad");
  });
});
