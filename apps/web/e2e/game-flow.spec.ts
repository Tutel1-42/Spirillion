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
  "Name an Ancient Relic": [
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
  "Name a Shiv, Discard, or Sly Card": ["Blade Dance", "Cloak and Dagger", "Acrobatics"],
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

function makeFuzzyTypo(answer: string): string | null {
  const clean = answer.replace(/[^a-zA-Z0-9 ]/g, "");
  if (clean.length < 7) {
    return null;
  }
  for (let i = 2; i < answer.length - 1; i++) {
    const a = answer[i];
    const b = answer[i + 1];
    if (
      a &&
      b &&
      /[a-zA-Z]/.test(a) &&
      /[a-zA-Z]/.test(b) &&
      a.toLowerCase() !== b.toLowerCase()
    ) {
      return answer.slice(0, i) + b + a + answer.slice(i + 2);
    }
  }
  return null;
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
    await context?.close();
  });

  test("Daily 7-round full playthrough with sealed briefing, autocorrect suggestion, climb animation, skip, reveal, and share", async () => {
    await page.goto("/");

    await expect(page.getByTestId("beta-patch-badge")).toContainText(
      "Beta v0.114.0",
    );

    // Homepage must NOT reveal prompts before starting the run
    await expect(page.getByTestId("sealed-rounds-briefing")).toBeVisible();
    await expect(page.getByText("7-Round Preview")).toHaveCount(0);
    await expect(page.getByText("Name an Ironclad Card")).toHaveCount(0);
    await expect(page.getByText("Name a Relic")).toHaveCount(0);
    await expect(page.getByText("Name a Slay the Spire 2 Boss")).toHaveCount(0);

    // Select Silent character icon before starting the run
    await page.getByTestId("character-option-silent").click();
    await expect(page.getByTestId("spire-climber")).toHaveAttribute(
      "data-character",
      "silent",
    );
    await expect(page.getByTestId("spire-milestone-act3")).toContainText(
      "7,000 pts",
    );

    const startBtn = page.getByTestId("start-run-btn");
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    await expect(page.getByTestId("round-indicator")).toContainText(
      "Round 1 / 7",
    );
    await expect(page.getByTestId("spire-climb-scene")).toBeVisible();
    await expect(page.getByTestId("spire-climber")).toHaveAttribute(
      "data-altitude-pct",
      "0",
    );

    // Invalid guess on Round 1 should show feedback and keep Round 1 active
    await page.getByTestId("guess-input").fill("zzzznotacard");
    await page.getByTestId("submit-guess-btn").click();
    await expect(page.getByTestId("guess-feedback")).toBeVisible();
    await expect(page.getByTestId("round-indicator")).toContainText(
      "Round 1 / 7",
    );

    // Complete all 7 rounds: skip Round 2 to verify Missed (0 pts), test autocorrect suggestion once, solve the rest
    const usedAnswers = new Set<string>();
    let testedSuggestion = false;
    let previousAltitude = 0;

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
        const typo = !testedSuggestion ? makeFuzzyTypo(validAnswer) : null;

        if (typo) {
          // 1st Enter: fuzzy typo triggers "Did you mean ...?" without locking
          const input = page.getByTestId("guess-input");
          await input.fill(typo);
          await input.press("Enter");

          const suggestionBanner = page.getByTestId("guess-suggestion");
          await expect(suggestionBanner).toBeVisible();
          await expect(suggestionBanner).toContainText("Did you mean");
          await expect(suggestionBanner).toContainText(validAnswer);
          await expect(page.getByTestId("round-revealed-panel")).toHaveCount(0);

          // 2nd Enter: corrects input box to suggested answer
          await input.press("Enter");
          await expect(input).toHaveValue(validAnswer);
          await expect(suggestionBanner).toHaveCount(0);

          // 3rd Enter: submits corrected exact answer and locks round
          await input.press("Enter");
          testedSuggestion = true;
        } else {
          await page.getByTestId("guess-input").fill(validAnswer);
          await page.getByTestId("submit-guess-btn").click();
        }

        if (round < 7) {
          // Prompt hides on valid answer so the background Spire takes focus during climb
          await expect(page.getByTestId("prompt-title")).toHaveCount(0);
          await expect(page.getByTestId("spire-climb-scene")).toHaveAttribute(
            "data-focused",
            "true",
          );
          const climbDurationStr = await page
            .getByTestId("spire-climber")
            .getAttribute("data-climb-duration-ms");
          expect(Number(climbDurationStr ?? "0")).toBeGreaterThanOrEqual(650);

          await expect(page.getByTestId("round-revealed-panel")).toBeVisible();
          await expect(page.getByTestId("revealed-rarity-badge")).toBeVisible();
          await expect(page.getByTestId("revealed-points")).toContainText("pts");

          const altitudeStr = await page
            .getByTestId("spire-climber")
            .getAttribute("data-altitude-pct");
          const currentAltitude = Number(altitudeStr ?? "0");
          expect(currentAltitude).toBeGreaterThan(previousAltitude);
          previousAltitude = currentAltitude;
        }
      }

      if (round < 7) {
        await page.getByTestId("next-round-btn").click();
      }
    }

    expect(testedSuggestion).toBe(true);

    // Post-Game Reveal assertions
    await expect(page.getByTestId("reveal-panel")).toBeVisible();
    await expect(page.getByTestId("spire-climb-scene")).toBeVisible();
    await expect(page.getByTestId("spire-stage-backdrop")).toHaveAttribute(
      "data-stage",
      /.+/,
    );
    const totalScoreEl = page.getByTestId("reveal-total-score");
    await expect(totalScoreEl).toBeVisible();
    completedScoreText = await totalScoreEl.innerText();

    await expect(page.getByTestId("reveal-percentile-banner")).toContainText(
      "Better than",
    );
    await expect(page.getByTestId("reveal-histogram")).toBeVisible();
    await expect(page.getByTestId("reveal-round-row")).toHaveCount(7);
    await expect(page.getByTestId("reveal-tier-common")).toHaveCount(7);
    await expect(page.getByTestId("reveal-tier-uncommon")).toHaveCount(7);
    await expect(page.getByTestId("reveal-tier-rare")).toHaveCount(7);
    await expect(page.getByTestId("reveal-tier-ancient")).toHaveCount(7);
    await expect(page.getByTestId("reveal-answer-search")).toHaveCount(7);

    // Search answers in Round 1 breakdown
    await page.getByTestId("reveal-answer-search").first().fill("a");
    await expect(page.getByTestId("reveal-search-results")).toBeVisible();

    // Submit 5-star run rating and future question suggestion
    await page.getByTestId("feedback-star-5").click();
    await page
      .getByTestId("feedback-suggestion-input")
      .fill("Name a 0-cost card");
    await page.getByTestId("submit-feedback-btn").click();
    await expect(page.getByTestId("feedback-saved-badge")).toBeVisible();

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
    await expect(page.getByTestId("feedback-saved-badge")).toBeVisible();
    await expect(page.getByTestId("feedback-suggestion-input")).toHaveValue(
      "Name a 0-cost card",
    );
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
