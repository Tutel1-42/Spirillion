import { ROUNDS_PER_RUN } from "@spirillion/shared";
import type {
  CatalogPromptDefinition,
  CatalogSnapshot,
  PromptBucket,
  PuzzlePackDefinition,
} from "./schema.js";

const MS_PER_UTC_DAY = 86_400_000;

const DAILY_SLOT_TEMPLATES: readonly (readonly PromptBucket[])[] = [
  [
    "class_card",
    "relic",
    "card_mechanic",
    "card_rarity_cost",
    "encounter",
    "potion",
    "wordplay",
  ],
  [
    "card_rarity_cost",
    "class_card",
    "relic",
    "card_mechanic",
    "wordplay",
    "potion",
    "encounter",
  ],
  [
    "class_card",
    "card_mechanic",
    "potion",
    "card_rarity_cost",
    "relic",
    "wordplay",
    "encounter",
  ],
  [
    "wordplay",
    "class_card",
    "relic",
    "card_rarity_cost",
    "card_mechanic",
    "potion",
    "encounter",
  ],
] as const;

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleDeterministic<T>(items: readonly T[], seedKey: string): T[] {
  const copy = [...items];
  const rand = createMulberry32(hashSeed(seedKey));
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

function inferBucket(prompt: CatalogPromptDefinition): PromptBucket {
  if (prompt.bucket) {
    return prompt.bucket;
  }
  if (
    prompt.filter.nameStartsWith ||
    prompt.filter.wordCountMin !== undefined ||
    prompt.filter.wordCountMax !== undefined ||
    prompt.filter.hasPunctuation !== undefined
  ) {
    return "wordplay";
  }
  if (prompt.categoryHint === "relic") return "relic";
  if (prompt.categoryHint === "potion") return "potion";
  if (
    prompt.categoryHint === "boss" ||
    prompt.categoryHint === "elite" ||
    prompt.categoryHint === "enemy" ||
    prompt.categoryHint === "mixed"
  ) {
    return "encounter";
  }
  if (prompt.filter.costs || prompt.filter.minCost !== undefined || prompt.filter.rarities) {
    return "card_rarity_cost";
  }
  if (prompt.filter.tagsAny || prompt.filter.tagsAll) {
    return "card_mechanic";
  }
  return "class_card";
}

function isBroadOverlapPair(a: string, b: string): boolean {
  const pair = [a, b].sort().join("|");
  return (
    pair === "prompt-act1-enemy|prompt-overgrowth-enemy" ||
    pair === "prompt-act1-enemy|prompt-underdocks-enemy" ||
    pair === "prompt-boss|prompt-act3-enemy" ||
    pair === "prompt-relic-any|prompt-relic-ancient-or-boss"
  );
}

function parseUtcDayNumber(utcDate: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(utcDate)) {
    throw new Error(`Invalid UTC date string: ${utcDate}`);
  }
  const parsedMs = Date.parse(`${utcDate}T00:00:00Z`);
  if (Number.isNaN(parsedMs)) {
    throw new Error(`Invalid UTC date string: ${utcDate}`);
  }
  return Math.floor(parsedMs / MS_PER_UTC_DAY);
}

/**
 * Deterministically generates a balanced 7-round daily puzzle pack for a UTC
 * date (`YYYY-MM-DD`) using cycle-windowed shuffling per prompt bucket so
 * prompts do not repeat within a bucket's full cycle.
 */
export function generateDailyPuzzlePack(
  utcDate: string,
  catalog: CatalogSnapshot,
): PuzzlePackDefinition {
  if (catalog.prompts.length < ROUNDS_PER_RUN) {
    throw new Error(
      `Catalog must contain at least ${ROUNDS_PER_RUN} prompts to generate a daily puzzle.`,
    );
  }

  const dayNumber = parseUtcDayNumber(utcDate);
  const absDay = Math.abs(dayNumber);
  const template = DAILY_SLOT_TEMPLATES[absDay % DAILY_SLOT_TEMPLATES.length]!;

  const byBucket = new Map<PromptBucket, CatalogPromptDefinition[]>();
  for (const prompt of catalog.prompts) {
    const bucket = inferBucket(prompt);
    const list = byBucket.get(bucket) ?? [];
    list.push(prompt);
    byBucket.set(bucket, list);
  }
  for (const list of byBucket.values()) {
    list.sort((a, b) => a.id.localeCompare(b.id));
  }

  const selectedIds: string[] = [];
  const selectedSet = new Set<string>();
  const bucketUsageCount = new Map<PromptBucket, number>();

  const pickFromBucket = (bucket: PromptBucket): string | null => {
    const pool = byBucket.get(bucket);
    if (!pool || pool.length === 0) {
      return null;
    }

    const offsetWithinDay = bucketUsageCount.get(bucket) ?? 0;
    bucketUsageCount.set(bucket, offsetWithinDay + 1);

    const cycleIndex = Math.floor(absDay / pool.length);
    const shuffled = shuffleDeterministic(
      pool,
      `${catalog.version}:${bucket}:cycle-${cycleIndex}`,
    );
    if (cycleIndex > 0 && pool.length > 1) {
      const prevShuffled = shuffleDeterministic(
        pool,
        `${catalog.version}:${bucket}:cycle-${cycleIndex - 1}`,
      );
      if (shuffled[0]?.id === prevShuffled[prevShuffled.length - 1]?.id) {
        const first = shuffled.shift()!;
        shuffled.push(first);
      }
    }
    const startIdx = (absDay + offsetWithinDay * 3) % shuffled.length;

    for (let step = 0; step < shuffled.length; step++) {
      const candidate = shuffled[(startIdx + step) % shuffled.length]!;
      if (selectedSet.has(candidate.id)) {
        continue;
      }
      if (selectedIds.some((prev) => isBroadOverlapPair(prev, candidate.id))) {
        continue;
      }
      return candidate.id;
    }

    for (let step = 0; step < shuffled.length; step++) {
      const candidate = shuffled[(startIdx + step) % shuffled.length]!;
      if (!selectedSet.has(candidate.id)) {
        return candidate.id;
      }
    }

    return null;
  };

  for (const bucket of template) {
    const picked = pickFromBucket(bucket);
    if (picked) {
      selectedIds.push(picked);
      selectedSet.add(picked);
    }
  }

  // Fallback for small test catalogs with fewer populated buckets
  if (selectedIds.length < ROUNDS_PER_RUN) {
    const allSorted = [...catalog.prompts].sort((a, b) =>
      a.id.localeCompare(b.id),
    );
    const shuffledAll = shuffleDeterministic(
      allSorted,
      `${catalog.version}:fallback:${utcDate}`,
    );
    for (const candidate of shuffledAll) {
      if (selectedIds.length >= ROUNDS_PER_RUN) {
        break;
      }
      if (!selectedSet.has(candidate.id)) {
        selectedIds.push(candidate.id);
        selectedSet.add(candidate.id);
      }
    }
  }

  const id = `daily-${utcDate}`;
  return {
    id,
    slug: id,
    title: `Daily Spire · ${utcDate}`,
    description:
      "7-round Slay the Spire 2 daily climb — dynamically rotated prompts with live community rarity scoring.",
    mode: "daily",
    branch: catalog.branch,
    patchVersion: catalog.patchVersion,
    roundPromptIds: selectedIds.slice(0, ROUNDS_PER_RUN),
  };
}
