import { describe, expect, it } from "vitest";
import {
  compilePuzzlePack,
  generateDailyPuzzlePack,
  loadDefaultCatalog,
} from "../index.js";

function addUtcDays(baseIso: string, offset: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + offset)).toISOString().slice(0, 10);
}

describe("dynamic daily puzzle generator", () => {
  it("deterministically generates identical 7-round daily packs for the same UTC date", () => {
    const catalog = loadDefaultCatalog();
    const first = generateDailyPuzzlePack("2026-12-03", catalog);
    const second = generateDailyPuzzlePack("2026-12-03", catalog);

    expect(first).toEqual(second);
    expect(first.id).toBe("daily-2026-12-03");
    expect(first.slug).toBe("daily-2026-12-03");
    expect(first.mode).toBe("daily");
    expect(first.roundPromptIds).toHaveLength(7);
    expect(new Set(first.roundPromptIds).size).toBe(7);

    const compiled = compilePuzzlePack(first, catalog);
    expect(compiled.rounds).toHaveLength(7);
    for (const round of compiled.rounds) {
      expect(round.answers.length).toBeGreaterThanOrEqual(10);
    }
  });

  it("generates 365 consecutive unique daily puzzles with strong day-to-day variety", () => {
    const catalog = loadDefaultCatalog();
    const seenIds = new Set<string>();
    const allUsedPrompts = new Set<string>();
    let previousPrompts = new Set<string>();

    for (let day = 0; day < 365; day++) {
      const date = addUtcDays("2026-01-01", day);
      const pack = generateDailyPuzzlePack(date, catalog);

      expect(seenIds.has(pack.id)).toBe(false);
      seenIds.add(pack.id);
      expect(pack.roundPromptIds).toHaveLength(7);
      expect(new Set(pack.roundPromptIds).size).toBe(7);

      // Adjacent days should repeat at most 1 prompt across all 365 days
      if (day > 0) {
        const overlap = pack.roundPromptIds.filter((id) =>
          previousPrompts.has(id),
        );
        expect(overlap.length).toBeLessThanOrEqual(1);
      }

      previousPrompts = new Set(pack.roundPromptIds);
      for (const id of pack.roundPromptIds) {
        allUsedPrompts.add(id);
      }
    }

    // Over a year, the generator should exercise the vast majority of the 88-prompt bank
    expect(allUsedPrompts.size).toBeGreaterThanOrEqual(75);
  });

  it("throws on invalid UTC date strings", () => {
    const catalog = loadDefaultCatalog();
    expect(() => generateDailyPuzzlePack("not-a-date", catalog)).toThrow();
  });
});
