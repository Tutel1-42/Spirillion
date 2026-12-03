import { describe, expect, it } from "vitest";
import { compileRoundDictionary, matchGuess, normalizeInput } from "@spirillion/engine";
import {
  compilePromptAnswers,
  compilePuzzlePack,
  importEntities,
  loadDefaultCatalog,
  validateCatalog,
} from "../index.js";

describe("catalog integrity (Beta v0.114.0)", () => {
  it("loads and validates the default catalog with 0 errors", () => {
    const snapshot = loadDefaultCatalog();
    const result = validateCatalog(snapshot);

    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.stats.entityCount).toBeGreaterThanOrEqual(1000);
    expect(result.stats.promptCount).toBeGreaterThanOrEqual(75);
    expect(result.stats.puzzleCount).toBeGreaterThanOrEqual(7);

    for (const puzzle of snapshot.puzzles) {
      expect(puzzle.roundPromptIds).toHaveLength(7);
      const compiled = compilePuzzlePack(puzzle, snapshot);
      expect(compiled.rounds).toHaveLength(7);
      for (const round of compiled.rounds) {
        expect(round.answers.length).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it("includes The Fool and Beta v0.114.0 signature cards", () => {
    const snapshot = loadDefaultCatalog();
    const foolCards = snapshot.entities.filter(
      (entity) => entity.category === "card" && entity.character === "fool",
    );

    expect(foolCards.length).toBeGreaterThanOrEqual(18);
    const foolCardNames = new Set(foolCards.map((c) => c.name));

    for (const requiredName of [
      "Optimism",
      "Twin Shot",
      "Arrow Stab",
      "Florescence",
      "Bounce",
      "Mythic Form",
    ]) {
      expect(foolCardNames.has(requiredName)).toBe(true);
    }

    const foolPrompt = snapshot.prompts.find((p) => p.id === "prompt-fool-card");
    expect(foolPrompt).toBeDefined();

    const foolAnswers = compilePromptAnswers(foolPrompt!, snapshot.entities);
    const dictionary = compileRoundDictionary(
      foolAnswers.map((entity) => ({
        entityId: entity.id,
        canonicalName: entity.name,
        aliases: entity.aliases,
      })),
    );

    expect(normalizeInput("  Twin   Shot+ ")).toBe("twin shot");
    const twinShotMatch = matchGuess("twin shot", dictionary);
    expect(twinShotMatch).toMatchObject({
      kind: "matched",
      entityId: "card-twin-shot",
      matchType: "exact",
    });
  });

  it("matches Outbreak for Silent and Subroutine for Defect in Beta v0.114.0", () => {
    const snapshot = loadDefaultCatalog();

    const silentPrompt = snapshot.prompts.find((p) => p.id === "prompt-silent-card");
    const defectPrompt = snapshot.prompts.find((p) => p.id === "prompt-defect-card");
    expect(silentPrompt).toBeDefined();
    expect(defectPrompt).toBeDefined();

    const silentDict = compileRoundDictionary(
      compilePromptAnswers(silentPrompt!, snapshot.entities).map((e) => ({
        entityId: e.id,
        canonicalName: e.name,
        aliases: e.aliases,
      })),
    );
    const defectDict = compileRoundDictionary(
      compilePromptAnswers(defectPrompt!, snapshot.entities).map((e) => ({
        entityId: e.id,
        canonicalName: e.name,
        aliases: e.aliases,
      })),
    );

    expect(matchGuess("outbreak", silentDict)).toMatchObject({
      kind: "matched",
      entityId: "card-outbreak",
      matchType: "exact",
    });
    expect(matchGuess("subroutine", defectDict)).toMatchObject({
      kind: "matched",
      entityId: "card-subroutine",
      matchType: "exact",
    });
  });

  it("accepts legacy and removed Slay the Spire 2 entities like Doormaker and Scare", () => {
    const snapshot = loadDefaultCatalog();

    const legacyEntities = snapshot.entities.filter((e) => e.legacy === true);
    expect(legacyEntities.length).toBeGreaterThanOrEqual(6);
    for (const entity of legacyEntities) {
      expect(entity.tags).toContain("legacy");
    }

    const buildDict = (promptId: string) => {
      const prompt = snapshot.prompts.find((p) => p.id === promptId);
      expect(prompt).toBeDefined();
      return compileRoundDictionary(
        compilePromptAnswers(prompt!, snapshot.entities).map((e) => ({
          entityId: e.id,
          canonicalName: e.name,
          aliases: e.aliases,
        })),
      );
    };

    const bossDict = buildDict("prompt-boss");
    const act3Dict = buildDict("prompt-act3-enemy");
    for (const dict of [bossDict, act3Dict]) {
      for (const input of ["Doormaker", "Door Maker", "The Doormaker", "Door"]) {
        expect(matchGuess(input, dict)).toMatchObject({
          kind: "matched",
          entityId: "boss-doormaker",
          matchType: "exact",
        });
      }
    }

    expect(matchGuess("Scare", buildDict("prompt-silent-card"))).toMatchObject({
      kind: "matched",
      entityId: "card-scare",
      matchType: "exact",
    });
    expect(matchGuess("Scare", buildDict("prompt-exhaust-card"))).toMatchObject({
      kind: "matched",
      entityId: "card-scare",
      matchType: "exact",
    });
    expect(matchGuess("Grapple", buildDict("prompt-ironclad-card"))).toMatchObject({
      kind: "matched",
      entityId: "card-grapple",
      matchType: "exact",
    });
    expect(matchGuess("Rapid Shot", buildDict("prompt-fool-card"))).toMatchObject({
      kind: "matched",
      entityId: "card-rapid-shot",
      matchType: "exact",
    });
    expect(
      matchGuess("Prepare", buildDict("prompt-shiv-or-discard-card")),
    ).toMatchObject({
      kind: "matched",
      entityId: "card-prepare",
      matchType: "exact",
    });
  });

  it("accepts Sly, plural Shiv, and inflected Exhaust synergy cards in their prompts", () => {
    const snapshot = loadDefaultCatalog();

    const buildDict = (promptId: string) => {
      const prompt = snapshot.prompts.find((p) => p.id === promptId);
      expect(prompt).toBeDefined();
      return compileRoundDictionary(
        compilePromptAnswers(prompt!, snapshot.entities).map((e) => ({
          entityId: e.id,
          canonicalName: e.name,
          aliases: e.aliases,
        })),
      );
    };

    const shivOrDiscardDict = buildDict("prompt-shiv-or-discard-card");
    for (const [guess, expectedId] of [
      ["Reflex", "card-reflex"],
      ["Tactician", "card-tactician"],
      ["Master Planner", "card-master-planner"],
      ["Hand Trick", "card-hand-trick"],
      ["Blade Dance", "card-blade-dance"],
      ["Accuracy", "card-accuracy"],
      ["Fan of Knives", "card-fan-of-knives"],
      ["Up My Sleeve", "card-up-my-sleeve"],
      ["Shiv", "card-shiv"],
    ] as const) {
      expect(matchGuess(guess, shivOrDiscardDict)).toMatchObject({
        kind: "matched",
        entityId: expectedId,
        matchType: "exact",
      });
    }

    for (const excluded of ["Beat Down", "Gunk Up", "Anger", "TURBO", "Hologram"]) {
      expect(matchGuess(excluded, shivOrDiscardDict)).toMatchObject({
        kind: "no_match",
      });
    }

    const exhaustDict = buildDict("prompt-exhaust-card");
    for (const [guess, expectedId] of [
      ["Dark Embrace", "card-dark-embrace"],
      ["Feel No Pain", "card-feel-no-pain"],
    ] as const) {
      expect(matchGuess(guess, exhaustDict)).toMatchObject({
        kind: "matched",
        entityId: expectedId,
        matchType: "exact",
      });
    }

    expect(matchGuess("Anger", buildDict("prompt-0-cost-card"))).toMatchObject({
      kind: "matched",
      entityId: "card-anger",
      matchType: "exact",
    });
    expect(matchGuess("Skewer", buildDict("prompt-x-cost-card"))).toMatchObject({
      kind: "matched",
      entityId: "card-skewer",
      matchType: "exact",
    });
    expect(matchGuess("Skewer", buildDict("prompt-0-cost-card"))).toMatchObject({
      kind: "no_match",
    });
    expect(
      matchGuess("Anchor", buildDict("prompt-relic-one-word")),
    ).toMatchObject({
      kind: "matched",
      entityId: "relic-anchor",
      matchType: "exact",
    });
    expect(
      matchGuess("Strike", buildDict("prompt-card-starts-s")),
    ).toMatchObject({
      kind: "matched",
      matchType: "exact",
    });
  });

  it("imports valid canonical-json and spire-codex payloads and rejects malformed ones", () => {
    const canonicalPayload = [
      {
        id: "card-ironclad-test-strike",
        name: "Test Strike",
        category: "card",
        character: "ironclad",
        rarity: "common",
        tags: ["attack"],
        aliases: ["TStrike"],
        prior: 0.35,
        branch: "beta",
      },
    ];

    const canonicalImported = importEntities(canonicalPayload, "canonical-json");
    expect(canonicalImported).toHaveLength(1);
    expect(canonicalImported[0]?.id).toBe("card-ironclad-test-strike");

    const spireCodexPayload = [
      {
        name: "Waxing Crescendo",
        type: "Skill",
        character: "The Fool",
        rarity: "Uncommon",
        keywords: ["Melody", "Exhaust"],
        description: "Gain 8 Block. Exhaust.",
        aliases: ["Waxing"],
        addedInPatch: "v0.114.0",
      },
      {
        name: "Abyssal Anchor",
        type: "Relic",
        rarity: "Boss",
        act: "Underdocks",
      },
      {
        name: "Reflex",
        type: "Skill",
        character: "Silent",
        rarity: "Uncommon",
        keywords: ["Sly"],
        description: "Draw 2 cards.",
      },
      {
        name: "Gunk Up",
        type: "Attack",
        character: "Defect",
        rarity: "Common",
        description: "Deal 4 damage 3 times. Add a Slimed into your Discard Pile.",
      },
    ];

    const codexImported = importEntities(spireCodexPayload, "spire-codex");
    expect(codexImported).toHaveLength(4);
    expect(codexImported[0]).toMatchObject({
      id: "card-fool-waxing-crescendo",
      name: "Waxing Crescendo",
      category: "card",
      character: "fool",
      rarity: "uncommon",
      branch: "beta",
      addedInPatch: "v0.114.0",
    });
    expect(codexImported[0]?.tags).toEqual(
      expect.arrayContaining(["skill", "melody", "exhaust", "block"]),
    );
    expect(codexImported[1]).toMatchObject({
      id: "relic-abyssal-anchor",
      category: "relic",
      character: "none",
      rarity: "boss",
      act: "act1_underdocks",
    });
    expect(codexImported[2]?.tags).toEqual(
      expect.arrayContaining(["skill", "sly", "discard"]),
    );
    expect(codexImported[3]?.tags).not.toContain("discard");

    expect(() => importEntities({ not: "an array" }, "canonical-json")).toThrow();
    expect(() =>
      importEntities([{ id: "bad", name: "", prior: 5 }], "canonical-json"),
    ).toThrow();
    expect(() =>
      importEntities([{ name: "Missing Type" }], "spire-codex"),
    ).toThrow();
    expect(() =>
      importEntities([{ name: "Unknown Type", type: "trinket" }], "spire-codex"),
    ).toThrow();
  });
});
