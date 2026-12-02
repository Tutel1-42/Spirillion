import { describe, expect, it } from "vitest";
import { normalizeInput, normalizeLabelVariants } from "../normalize.js";

describe("normalizeInput", () => {
  it("strips unicode diacritics via NFD and lowercases", () => {
    expect(normalizeInput("  Café Crème  ")).toBe("cafe creme");
    expect(normalizeInput("Élan Vital")).toBe("elan vital");
  });

  it("strips trailing upgrade suffixes (+ and +N) after trim", () => {
    expect(normalizeInput("Strike+")).toBe("strike");
    expect(normalizeInput("  Strike+  ")).toBe("strike");
    expect(normalizeInput("Searing Blow+3")).toBe("searing blow");
    expect(normalizeInput("Searing Blow+12")).toBe("searing blow");
  });

  it("removes apostrophes/smart quotes without inserting spaces", () => {
    expect(normalizeInput("Philosopher's Stone")).toBe("philosophers stone");
    expect(normalizeInput("Philosopher\u2019s Stone")).toBe("philosophers stone");
    expect(normalizeInput("Bird\u2018s Eye")).toBe("birds eye");
  });

  it("replaces hyphens, underscores, and punctuation with spaces and collapses whitespace", () => {
    expect(normalizeInput("Bird-Faced   Urn")).toBe("bird faced urn");
    expect(normalizeInput("blood_for_blood!!")).toBe("blood for blood");
    expect(normalizeInput("  ---  ")).toBe("");
  });

  it("strips leading articles (the, a, an) only when remaining length >= 2", () => {
    expect(normalizeInput("The Kin")).toBe("kin");
    expect(normalizeInput("A Thousand Cuts")).toBe("thousand cuts");
    expect(normalizeInput("An Offering")).toBe("offering");
    expect(normalizeInput("The Champ")).toBe("champ");

    // Remaining length < 2 should NOT strip
    expect(normalizeInput("The A")).toBe("the a");
    expect(normalizeInput("A 1")).toBe("a 1");

    // Standalone article has no trailing space so stays intact
    expect(normalizeInput("The")).toBe("the");
  });

  it("preserves leading articles when stripArticles is false", () => {
    expect(normalizeInput("The Kin", { stripArticles: false })).toBe("the kin");
    expect(normalizeInput("A Thousand Cuts", { stripArticles: false })).toBe("a thousand cuts");
  });
});

describe("normalizeLabelVariants", () => {
  it("returns both article-preserved and article-stripped variants when distinct", () => {
    expect(normalizeLabelVariants("The Kin")).toEqual(["the kin", "kin"]);
    expect(normalizeLabelVariants("A Thousand Cuts")).toEqual([
      "a thousand cuts",
      "thousand cuts",
    ]);
  });

  it("deduplicates when there is no leading article or remaining length < 2", () => {
    expect(normalizeLabelVariants("Searing Blow+3")).toEqual(["searing blow"]);
    expect(normalizeLabelVariants("The X")).toEqual(["the x"]);
    expect(normalizeLabelVariants("   ")).toEqual([]);
  });
});
