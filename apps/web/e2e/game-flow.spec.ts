import {
  expect,
  test,
  type BrowserContext,
  type Page,
} from "@playwright/test";

/**
 * Guaranteed valid Slay the Spire 2 Beta v0.114.0 entity answers
 * keyed by prompt title across all 20 catalog prompts (multiple candidates
 * so overlapping prompts never reuse an already-locked entity in the same run).
 */
const VALID_ANSWERS_BY_PROMPT_TITLE: Record<string, string[]> = {
  "Name an Ironclad Card": ["Bash", "Anger", "Impervious", "Offering"],
  "Name a Silent Card": ["Outbreak", "Neutralize", "Backflip", "Adrenaline"],
  "Name a Defect Card": ["Subroutine", "Ball Lightning", "Glacier", "Echo Form"],
  "Name a Fool Card": ["Optimism", "Twin Shot", "Mythic Form", "Arrow Stab"],
  "Name a Necrobinder, Regent, or Fool Card": [
    "Afterlife",
    "Pillar of Creation",
    "Florescence",
  ],
  "Name a Card with Exhaust": ["True Grit", "Offering", "Adrenaline", "Apotheosis"],
  "Name a Power Card": ["Dark Embrace", "Demon Form", "Echo Form", "Wraith Form"],
  "Name an Attack Card": ["Bludgeon", "Adaptive Strike", "All for One", "Ashen Strike"],
  "Name a Skill Card": ["Armaments", "Shrug It Off", "Acrobatics", "Hologram"],
  "Name a Card that Gains Block": ["Body Slam", "Iron Wave", "Survivor", "Leap"],
  "Name a Relic": ["Burning Blood", "Anchor", "Akabeko", "Vajra"],
  "Name a Boss or Ancient Relic": [
    "Alchemical Coffer",
    "Astrolabe",
    "Runic Pyramid",
    "Snecko Eye",
  ],
  "Name a Potion": ["Fire Potion", "Block Potion", "Strength Potion", "Ambergris"],
  "Name a Slay the Spire 2 Boss": [
    "Vantom",
    "Waterfall Giant",
    "Ceremonial Beast",
    "Lagavulin Matriarch",
  ],
  "Name a Slay the Spire 2 Elite": ["Bygone Effigy", "Byrdonis", "Terror Eel"],
  "Name an Act 1 Enemy, Elite, or Boss": ["Vine Shambler", "Fogmog", "Kin Priest"],
  "Name an Act 2 Hive Enemy, Elite, or Boss": [
    "The Insatiable",
    "Knowledge Demon",
    "Tunneler",
  ],
  "Name an Act 3 Glory Enemy, Elite, or Boss": ["Queen", "Test Subject", "Aeonglass"],
  "Name a Poison or Orb Card": ["Deadly Poison", "Bouncing Flask", "Zap"],
  "Name a Shiv or Discard Card": ["Blade Dance", "Cloak and Dagger", "Acrobatics"],
};

function resolveAnswerForPrompt(
  promptTitle: string,
  usedAnswers: Set<string>,
): string {
  const trimmed = promptTitle.trim();
  const candidates = VALID_ANSWERS_BY_PROMPT_TITLE[trimmed];
  if (!candidates || candidates.length === 0) {
    throw new Error(`No E2E lookup answer mapped for prompt: "${trimmed}"`);
  }
  const available = candidates.find((c) => !usedAnswers.has(c.toLowerCase()));
  if (!available) {
    throw new Error(`All E2E candidates already used for prompt: "${trimmed}"`);
  }
  usedAnswers.add(available.toLowerCase());
  return available;
}

test.describe.serial("Daily Challenge playthrough and reload persistence", () => {
  let context: BrowserContext;
  let page: Page;
  let completedScoreText = "";

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    await context
      .grantPermissions(["clipboard-read", "clipboard-write"])
      .catch(() => undefined);
    page = await context.newPage();
  });

  test.afterAll(async () => {
    await context.close();
  });

  test("Daily 7-round full playthrough with invalid guess, skip, reveal, and share", async () => {
    await page.goto("/");

    await expect(page.getByTestId("beta-patch-badge")).toContainText(
      "Beta v0.114.0",
    );

    const startBtn = page.getByTestId("start-run-btn");
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    await expect(page.getByTestId("round-indicator")).toContainText(
      "Round 1 / 7",
    );

    // Invalid guess on Round 1 should show feedback and keep Round 1 active
    await page.getByTestId("guess-input").fill("zzzznotacard");
    await page.getByTestId("submit-guess-btn").click();
    await expect(page.getByTestId("guess-feedback")).toBeVisible();
    await expect(page.getByTestId("round-indicator")).toContainText(
      "Round 1 / 7",
    );

    // Complete all 7 rounds: skip Round 2 to verify Missed (0 pts), solve the rest
    const usedAnswers = new Set<string>();
    for (let round = 1; round <= 7; round++) {
      await expect(page.getByTestId("round-indicator")).toContainText(
        `Round ${round} / 7`,
      );

      if (round === 2) {
        await page.getByTestId("skip-round-btn").click();
        if (round < 7) {
          await expect(page.getByTestId("revealed-entity-name")).toContainText(
            "Missed",
          );
          await expect(page.getByTestId("revealed-rarity-badge")).toContainText(
            "Missed",
          );
          await expect(page.getByTestId("revealed-points")).toContainText("+0 pts");
        }
      } else {
        const promptTitle = await page.getByTestId("prompt-title").innerText();
        const validAnswer = resolveAnswerForPrompt(promptTitle, usedAnswers);

        await page.getByTestId("guess-input").fill(validAnswer);
        await page.getByTestId("submit-guess-btn").click();

        if (round < 7) {
          await expect(page.getByTestId("round-revealed-panel")).toBeVisible();
          await expect(page.getByTestId("revealed-rarity-badge")).toBeVisible();
          await expect(page.getByTestId("revealed-points")).toContainText("pts");
        }
      }

      if (round < 7) {
        await page.getByTestId("next-round-btn").click();
      }
    }

    // Post-Game Reveal assertions
    await expect(page.getByTestId("reveal-panel")).toBeVisible();
    const totalScoreEl = page.getByTestId("reveal-total-score");
    await expect(totalScoreEl).toBeVisible();
    completedScoreText = await totalScoreEl.innerText();

    await expect(page.getByTestId("reveal-percentile-banner")).toContainText(
      "Better than",
    );
    await expect(page.getByTestId("reveal-histogram")).toBeVisible();
    await expect(page.getByTestId("reveal-round-row")).toHaveCount(7);

    const copyBtn = page.getByTestId("copy-share-btn");
    await copyBtn.click();
    await expect(copyBtn).toContainText("Copied!");
  });

  test("Reload persistence on Daily preserves completed reveal state", async () => {
    await page.reload();

    await expect(page.getByTestId("reveal-panel")).toBeVisible();
    await expect(page.getByTestId("reveal-total-score")).toHaveText(
      completedScoreText,
    );
    await expect(page.getByTestId("reveal-round-row")).toHaveCount(7);
  });
});

test("Archive & Practice Mode launches a pack and grades Round 1", async ({
  page,
}) => {
  await page.goto("/archive");

  const firstPack = page.locator('[data-testid^="archive-pack-"]').first();
  await expect(firstPack).toBeVisible();
  await firstPack.click();

  await expect(page).toHaveURL(/\/play\/.+/);
  await page.getByTestId("start-run-btn").click();

  await expect(page.getByTestId("round-indicator")).toContainText("Round 1 / 7");
  const promptTitle = await page.getByTestId("prompt-title").innerText();
  const validAnswer = resolveAnswerForPrompt(promptTitle, new Set<string>());

  await page.getByTestId("guess-input").fill(validAnswer);
  await page.getByTestId("submit-guess-btn").click();

  await expect(page.getByTestId("round-revealed-panel")).toBeVisible();
  await expect(page.getByTestId("revealed-points")).toContainText("pts");
});

test("Mobile viewport 390x844 has no horizontal overflow and keeps controls visible", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await expect(page.getByTestId("beta-patch-badge")).toBeVisible();
  await expect(page.getByTestId("start-run-btn")).toBeVisible();

  const briefingOverflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth <= document.documentElement.clientWidth;
  });
  expect(briefingOverflow).toBe(true);

  await page.getByTestId("start-run-btn").click();

  await expect(page.getByTestId("guess-input")).toBeVisible();
  await expect(page.getByTestId("submit-guess-btn")).toBeVisible();
  await expect(page.getByTestId("skip-round-btn")).toBeVisible();

  const activeOverflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth <= document.documentElement.clientWidth;
  });
  expect(activeOverflow).toBe(true);
});
