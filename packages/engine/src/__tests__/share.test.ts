import { describe, expect, it } from "vitest";
import { formatShareText } from "../share.js";

describe("formatShareText", () => {
  it("formats a crisp Wordle-style Spire summary with rarity emojis, score, top%, and Beta patch", () => {
    const text = formatShareText({
      puzzleTitle: "Ironclad Foundations",
      scheduledDate: "2026-12-02",
      mode: "daily",
      branch: "beta",
      patchVersion: "v0.114.0",
      totalScore: 5420,
      topPercent: 12,
      isEstimated: true,
      rounds: [
        { rarityTier: "ancient" },
        { rarityTier: "rare" },
        { rarityTier: "uncommon" },
        { rarityTier: "common" },
        { rarityTier: "missed" },
        { rarityTier: "rare" },
        { rarityTier: "ancient" },
      ],
    });

    expect(text).toContain("Spirillion — Ironclad Foundations (2026-12-02)");
    expect(text).toContain("🟪🟨🟦⬜⬛🟨🟪");
    expect(text).toContain("Score: 5,420 / 10,500 · Top 12% (est.)");
    expect(text).toContain("Beta v0.114.0");
  });

  it("omits (est.) when live percentile is established and marks archive runs", () => {
    const text = formatShareText({
      puzzleTitle: "Spire Bosses",
      scheduledDate: null,
      mode: "archive",
      branch: "main",
      patchVersion: "v0.114.0",
      totalScore: 7100,
      topPercent: 5,
      isEstimated: false,
      rounds: [
        { rarityTier: "ancient" },
        { rarityTier: "ancient" },
        { rarityTier: "rare" },
        { rarityTier: "rare" },
        { rarityTier: "uncommon" },
        { rarityTier: "common" },
        { rarityTier: "uncommon" },
      ],
    });

    expect(text).toContain("Spirillion — Spire Bosses (Archive)");
    expect(text).toContain("🟪🟪🟨🟨🟦⬜🟦");
    expect(text).toContain("Score: 7,100 / 10,500 · Top 5%");
    expect(text).not.toContain("(est.)");
    expect(text).toContain("Main v0.114.0");
  });
});
