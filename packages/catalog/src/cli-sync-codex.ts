import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeInput } from "@spirillion/engine";
import { CATALOG_PATCH_VERSION, type CharacterId } from "@spirillion/shared";
import { loadCatalogFromDir } from "./compiler.js";
import {
  type CardCost,
  type CatalogEntity,
  CatalogEntitySchema,
} from "./schema.js";
import { validateCatalog } from "./validator.js";

interface CodexVersionEntry {
  version: string;
  is_latest?: boolean;
  is_beta?: boolean;
}

const LEGACY_SKIP_MONSTER_IDS = new Set<string>(["DOOR"]);
const EXTRA_ALIASES_BY_ENTITY_ID: Record<string, string[]> = {
  "boss-doormaker": ["Door Maker", "Door"],
};
const LEGACY_ACT_OVERRIDES: Record<string, NonNullable<CatalogEntity["act"]>> = {
  "boss-doormaker": "act3_glory",
};

interface CodexCard {
  id: string;
  name: string;
  description?: string | null;
  type_key?: string | null;
  rarity_key?: string | null;
  color?: string | null;
  cost?: number | null;
  is_x_cost?: boolean | null;
  block?: number | null;
  keywords_key?: string[] | null;
  powers_applied?: Array<{ power_key?: string | null }> | null;
}

function mapCardCost(card: CodexCard): CardCost | undefined {
  if (card.is_x_cost === true) {
    return "X";
  }
  if (typeof card.cost === "number") {
    if (card.cost < 0) {
      return "unplayable";
    }
    if (Number.isInteger(card.cost)) {
      return card.cost;
    }
  }
  return undefined;
}

interface CodexRelic {
  id: string;
  name: string;
  rarity_key?: string | null;
  pool?: string | null;
}

interface CodexPotion {
  id: string;
  name: string;
  rarity_key?: string | null;
  pool?: string | null;
}

interface CodexMonster {
  id: string;
  name: string;
  type?: string | null;
  encounters?: Array<{ act?: string | null }> | null;
}

const VALID_CHARACTERS = new Set<CharacterId>([
  "ironclad",
  "silent",
  "defect",
  "necrobinder",
  "regent",
  "fool",
  "colorless",
  "none",
]);

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function hashUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function priorInRange(seed: string, min: number, max: number): number {
  const raw = min + hashUnit(seed) * (max - min);
  return Math.round(raw * 1000) / 1000;
}

function mapCharacter(raw: string | null | undefined): CharacterId {
  const lower = (raw ?? "none").toLowerCase();
  if (VALID_CHARACTERS.has(lower as CharacterId)) {
    return lower as CharacterId;
  }
  return "none";
}

function mapAct(raw: string | null | undefined): NonNullable<CatalogEntity["act"]> {
  const lower = (raw ?? "").toLowerCase();
  if (lower.includes("overgrowth")) return "act1_overgrowth";
  if (lower.includes("underdocks")) return "act1_underdocks";
  if (lower.includes("hive")) return "act2_hive";
  if (lower.includes("glory")) return "act3_glory";
  return "any";
}

function cardPrior(id: string, rarity: string): number {
  switch (rarity) {
    case "basic":
      return priorInRange(id, 0.55, 0.7);
    case "common":
      return priorInRange(id, 0.2, 0.42);
    case "uncommon":
      return priorInRange(id, 0.07, 0.2);
    case "rare":
      return priorInRange(id, 0.03, 0.14);
    default:
      return priorInRange(id, 0.01, 0.05);
  }
}

function relicPrior(id: string, rarity: string): number {
  switch (rarity) {
    case "starter":
      return priorInRange(id, 0.45, 0.65);
    case "common":
      return priorInRange(id, 0.18, 0.38);
    case "uncommon":
      return priorInRange(id, 0.08, 0.2);
    case "rare":
      return priorInRange(id, 0.04, 0.14);
    case "shop":
      return priorInRange(id, 0.03, 0.1);
    case "ancient":
      return priorInRange(id, 0.02, 0.1);
    default:
      return priorInRange(id, 0.01, 0.05);
  }
}

function potionPrior(id: string, rarity: string): number {
  switch (rarity) {
    case "common":
      return priorInRange(id, 0.25, 0.5);
    case "uncommon":
      return priorInRange(id, 0.1, 0.25);
    case "rare":
      return priorInRange(id, 0.03, 0.12);
    default:
      return priorInRange(id, 0.01, 0.05);
  }
}

function transformCard(card: CodexCard): CatalogEntity {
  const rawColor = (card.color ?? "none").toLowerCase();
  const character = mapCharacter(rawColor);
  const rarity = (card.rarity_key ?? "common").toLowerCase();
  const typeTag = (card.type_key ?? "skill").toLowerCase();
  const desc = card.description ?? "";

  const tags = new Set<string>([typeTag]);
  if (character === "none" && rawColor !== "none") {
    tags.add("non_class_pool");
    tags.add(rawColor);
  }
  for (const kw of card.keywords_key ?? []) {
    if (kw) tags.add(kw.toLowerCase());
  }

  if ((card.block != null && card.block > 0) || /\bBlock\b/i.test(desc)) {
    tags.add("block");
  }
  if (
    /\bPoison\b/i.test(desc) ||
    (card.powers_applied ?? []).some((p) => (p.power_key ?? "").toLowerCase() === "poison")
  ) {
    tags.add("poison");
  }
  if (
    /\b(Orbs?|Lightning|Frost|Dark|Plasma|Channel(?:s|ed|ing)?|Evok(?:e|es|ed|ing)|Focus)\b/i.test(
      desc,
    )
  ) {
    tags.add("orb");
  }
  if (/\bShivs?\b/i.test(desc) || /\bShivs?\b/i.test(card.name)) tags.add("shiv");
  const descWithoutDiscardPile = desc.replace(/\bDiscard\s+Pile\b/gi, "");
  if (
    /\bDiscard(?:s|ed|ing)?\b/i.test(descWithoutDiscardPile) ||
    tags.has("sly") ||
    /\bSly\b/i.test(desc)
  ) {
    tags.add("discard");
  }
  if (/\bExhaust(?:s|ed|ing)?\b/i.test(desc)) tags.add("exhaust");
  if (/\bStrength\b/i.test(desc)) tags.add("strength");
  if (/\bDoom\b/i.test(desc)) tags.add("doom");
  if (/\bOsty\b/i.test(desc)) tags.add("osty");
  if (/\bStars?\b/i.test(desc)) tags.add("stars");
  if (/\b(Arrow|Aim|Impale)\b/i.test(desc)) tags.add("arrow");
  if (/\b(Melody|Wah|Cho|Ki)\b/i.test(desc)) tags.add("melody");
  if (/\b(Sadness|Joy)\b/i.test(desc)) tags.add("emotion");
  if (character === "fool") tags.add("beta_v0114");

  const cost = mapCardCost(card);

  return {
    id: `card-${slugify(card.id)}`,
    name: card.name.trim(),
    category: "card",
    character,
    rarity,
    ...(cost !== undefined ? { cost } : {}),
    tags: [...tags],
    aliases: [],
    prior: cardPrior(card.id, rarity),
    branch: "beta",
    ...(character === "fool" ? { addedInPatch: CATALOG_PATCH_VERSION } : {}),
  };
}

function transformRelic(relic: CodexRelic): CatalogEntity {
  const pool = (relic.pool ?? "shared").toLowerCase();
  const character = pool === "shared" ? "none" : mapCharacter(pool);
  const rarity = (relic.rarity_key ?? "common").toLowerCase();

  return {
    id: `relic-${slugify(relic.id)}`,
    name: relic.name.trim(),
    category: "relic",
    character,
    rarity,
    tags: [rarity, pool],
    aliases: [],
    prior: relicPrior(relic.id, rarity),
    branch: "beta",
  };
}

function transformPotion(potion: CodexPotion): CatalogEntity {
  const pool = (potion.pool ?? "shared").toLowerCase();
  const character = pool === "shared" || pool === "event" ? "none" : mapCharacter(pool);
  const rarity = (potion.rarity_key ?? "common").toLowerCase();

  return {
    id: `potion-${slugify(potion.id)}`,
    name: potion.name.trim(),
    category: "potion",
    character,
    rarity,
    tags: [rarity, "potion"],
    aliases: [],
    prior: potionPrior(potion.id, rarity),
    branch: "beta",
  };
}

function transformMonster(monster: CodexMonster): CatalogEntity | null {
  const name = monster.name.trim();
  if (/\bSegment \(/i.test(name)) {
    return null;
  }

  const rawType = (monster.type ?? "Normal").toLowerCase();
  const category: CatalogEntity["category"] =
    rawType === "boss" ? "boss" : rawType === "elite" ? "elite" : "enemy";

  const firstActRaw = (monster.encounters ?? []).find((e) => e.act)?.act;
  const act = mapAct(firstActRaw);

  const aliases: string[] = [];
  if (/#C14\b/i.test(name)) {
    aliases.push(name.replace(/\s*#C14\b/i, "").trim());
  }

  const prior =
    category === "boss"
      ? priorInRange(monster.id, 0.18, 0.45)
      : category === "elite"
        ? priorInRange(monster.id, 0.12, 0.32)
        : priorInRange(monster.id, 0.04, 0.2);

  return {
    id: `${category}-${slugify(monster.id)}`,
    name,
    category,
    character: "none",
    act,
    tags: [category, act],
    aliases,
    prior,
    branch: "beta",
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

async function main(): Promise<void> {
  const versionArg = process.argv.find((arg) => arg.startsWith("--version="));
  const version = versionArg ? versionArg.split("=")[1]! : CATALOG_PATCH_VERSION;
  const baseUrl = "https://spire-codex.com/api";

  console.log(`Fetching Slay the Spire 2 ${version} catalog from Spire Codex...`);
  const [cards, relics, potions, monsters] = await Promise.all([
    fetchJson<CodexCard[]>(`${baseUrl}/cards?lang=eng&version=${encodeURIComponent(version)}`),
    fetchJson<CodexRelic[]>(`${baseUrl}/relics?lang=eng&version=${encodeURIComponent(version)}`),
    fetchJson<CodexPotion[]>(`${baseUrl}/potions?lang=eng&version=${encodeURIComponent(version)}`),
    fetchJson<CodexMonster[]>(`${baseUrl}/monsters?lang=eng&version=${encodeURIComponent(version)}`),
  ]);

  const currentEntities: CatalogEntity[] = [
    ...cards.map(transformCard),
    ...relics.map(transformRelic),
    ...potions.map(transformPotion),
    ...monsters.map(transformMonster).filter((e): e is CatalogEntity => e !== null),
  ];

  const seenIds = new Set<string>(currentEntities.map((e) => e.id));
  const seenCategoryNames = new Set<string>(
    currentEntities.map((e) => `${e.category}:${normalizeInput(e.name, { stripArticles: false })}`),
  );

  const legacyEntities: CatalogEntity[] = [];
  try {
    const versionList = await fetchJson<CodexVersionEntry[]>(`${baseUrl}/versions`);
    const targetIdx = versionList.findIndex((entry) => entry.version === version);
    const historicalVersions =
      targetIdx >= 0
        ? versionList.slice(targetIdx + 1)
        : versionList.filter((entry) => entry.version !== version);

    let newerVersion = version;
    for (const hist of historicalVersions) {
      const [hCards, hRelics, hPotions, hMonsters] = await Promise.all([
        fetchJson<CodexCard[]>(`${baseUrl}/cards?lang=eng&version=${encodeURIComponent(hist.version)}`).catch(() => []),
        fetchJson<CodexRelic[]>(`${baseUrl}/relics?lang=eng&version=${encodeURIComponent(hist.version)}`).catch(() => []),
        fetchJson<CodexPotion[]>(`${baseUrl}/potions?lang=eng&version=${encodeURIComponent(hist.version)}`).catch(() => []),
        fetchJson<CodexMonster[]>(`${baseUrl}/monsters?lang=eng&version=${encodeURIComponent(hist.version)}`).catch(() => []),
      ]);

      const candidates: CatalogEntity[] = [
        ...hCards.map(transformCard),
        ...hRelics.map(transformRelic),
        ...hPotions.map(transformPotion),
        ...hMonsters
          .filter((m) => !LEGACY_SKIP_MONSTER_IDS.has(m.id.toUpperCase()))
          .map(transformMonster)
          .filter((e): e is CatalogEntity => e !== null),
      ];

      for (const candidate of candidates) {
        const normKey = `${candidate.category}:${normalizeInput(candidate.name, { stripArticles: false })}`;
        if (seenIds.has(candidate.id) || seenCategoryNames.has(normKey)) {
          continue;
        }
        seenIds.add(candidate.id);
        seenCategoryNames.add(normKey);

        const extraAliases = EXTRA_ALIASES_BY_ENTITY_ID[candidate.id] ?? [];
        const mergedAliases = Array.from(new Set([...candidate.aliases, ...extraAliases]));
        const actOverride = LEGACY_ACT_OVERRIDES[candidate.id];
        const resolvedAct =
          actOverride && candidate.act === "any" ? actOverride : candidate.act;
        const baseTags =
          actOverride && candidate.act === "any"
            ? candidate.tags.map((t) => (t === "any" ? actOverride : t))
            : candidate.tags;
        const mergedTags = Array.from(new Set([...baseTags, "legacy"]));

        legacyEntities.push({
          ...candidate,
          ...(resolvedAct !== undefined ? { act: resolvedAct } : {}),
          tags: mergedTags,
          aliases: mergedAliases,
          prior: Math.min(candidate.prior, 0.04),
          legacy: true,
          removedInPatch: newerVersion,
        });
      }

      newerVersion = hist.version;
    }
  } catch (err) {
    console.warn("Warning: could not fetch historical Spire Codex versions for legacy entities:", err);
  }

  const entities: CatalogEntity[] = [...currentEntities, ...legacyEntities];
  entities.sort((a, b) => a.id.localeCompare(b.id));
  const validatedEntities = entities.map((e) => CatalogEntitySchema.parse(e));

  const currentDir = dirname(fileURLToPath(import.meta.url));
  const dataDir = resolve(currentDir, "../data/beta-v0.114.0");
  const outPath = resolve(dataDir, "entities.json");

  writeFileSync(outPath, `${JSON.stringify(validatedEntities, null, 2)}\n`, "utf8");
  console.log(
    `Wrote ${validatedEntities.length} entities (${cards.length} cards, ${relics.length} relics, ${potions.length} potions, ${currentEntities.length - cards.length - relics.length - potions.length} monsters, ${legacyEntities.length} legacy) to ${outPath}`,
  );

  const snapshot = loadCatalogFromDir(dataDir, {
    version: `beta-${version}`,
    branch: "beta",
    patchVersion: version,
  });
  const validation = validateCatalog(snapshot);

  if (validation.warnings.length > 0) {
    console.warn(`Warnings (${validation.warnings.length}):`);
    for (const warning of validation.warnings) {
      console.warn(`  - ${warning}`);
    }
  }

  if (!validation.ok) {
    console.error("Catalog validation failed after sync:");
    for (const err of validation.errors) {
      console.error(`  - ${err}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log("Post-sync catalog validation passed with 0 errors:");
  for (const [promptId, count] of Object.entries(validation.stats.promptAnswerCounts)) {
    console.log(`  - ${promptId}: ${count} answers`);
  }
}

main().catch((err: unknown) => {
  console.error("Spire Codex sync failed:", err);
  process.exitCode = 1;
});
