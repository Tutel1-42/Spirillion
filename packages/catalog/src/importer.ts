import { z } from "zod";
import type { CharacterId, EntityCategory } from "@spirillion/shared";
import {
  type ActId,
  CardCostSchema,
  type CatalogEntity,
  CatalogEntitySchema,
} from "./schema.js";

export type ImporterAdapter = "canonical-json" | "spire-codex";

const SpireCodexRecordSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1),
  type: z.string().trim().min(1),
  character: z.string().trim().optional(),
  rarity: z.string().trim().optional(),
  cost: CardCostSchema.optional(),
  keywords: z.array(z.string()).optional(),
  description: z.string().optional(),
  act: z.string().trim().optional(),
  tags: z.array(z.string()).optional(),
  aliases: z.array(z.string()).optional(),
  prior: z.number().min(0.005).max(0.95).optional(),
  branch: z.enum(["main", "beta"]).optional(),
  addedInPatch: z.string().optional(),
});

const CARD_SUBTYPES = new Set(["card", "attack", "skill", "power", "status", "curse"]);

const KEYWORD_TAG_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bexhaust(?:s|ed|ing)?\b/i, "exhaust"],
  [/\bblock\b/i, "block"],
  [/\bstrength\b/i, "strength"],
  [/\bpoison\b/i, "poison"],
  [/\bshivs?\b/i, "shiv"],
  [/\bchannel(?:s|ed|ing)?\b|\borbs?\b|\bevok(?:e|es|ed|ing)\b/i, "orb"],
  [/\bfocus\b/i, "focus"],
  [/\bosty\b/i, "osty"],
  [/\bdoom\b/i, "doom"],
  [/\bsouls?\b/i, "soul"],
  [/\bethereal\b/i, "ethereal"],
  [/\bstars?\b/i, "stars"],
  [/\bmelody\b/i, "melody"],
  [/\barrow\b/i, "arrow"],
];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function mapCategory(rawType: string): { category: EntityCategory; extraTag?: string } {
  const normalized = rawType.trim().toLowerCase();
  if (CARD_SUBTYPES.has(normalized)) {
    return {
      category: "card",
      extraTag: normalized === "card" ? undefined : normalized,
    };
  }
  if (normalized === "relic") return { category: "relic" };
  if (normalized === "potion") return { category: "potion" };
  if (normalized === "enemy" || normalized === "monster") return { category: "enemy" };
  if (normalized === "elite") return { category: "elite" };
  if (normalized === "boss") return { category: "boss" };
  if (normalized === "event") return { category: "event" };

  throw new Error(`Unsupported Spire Codex entity type: "${rawType}"`);
}

function mapCharacter(rawCharacter: string | undefined, category: EntityCategory): CharacterId {
  if (!rawCharacter) {
    return category === "card" ? "colorless" : "none";
  }
  const normalized = rawCharacter.trim().toLowerCase().replace(/^the\s+/, "");
  switch (normalized) {
    case "ironclad":
      return "ironclad";
    case "silent":
      return "silent";
    case "defect":
      return "defect";
    case "necrobinder":
      return "necrobinder";
    case "regent":
      return "regent";
    case "fool":
      return "fool";
    case "colorless":
    case "neutral":
      return "colorless";
    case "none":
    case "shared":
    case "all":
      return "none";
    default:
      throw new Error(`Unsupported Spire Codex character: "${rawCharacter}"`);
  }
}

function mapAct(rawAct: string | undefined): ActId | undefined {
  if (!rawAct) return undefined;
  const normalized = rawAct.trim().toLowerCase().replace(/[\s-]+/g, "_");
  switch (normalized) {
    case "act1_overgrowth":
    case "overgrowth":
    case "act_1_overgrowth":
      return "act1_overgrowth";
    case "act1_underdocks":
    case "underdocks":
    case "act_1_underdocks":
      return "act1_underdocks";
    case "act2_hive":
    case "hive":
    case "act_2_hive":
      return "act2_hive";
    case "act3_glory":
    case "glory":
    case "act_3_glory":
      return "act3_glory";
    case "any":
      return "any";
    default:
      throw new Error(`Unsupported Spire Codex act: "${rawAct}"`);
  }
}

function defaultPriorForRarity(rarity: string | undefined, category: EntityCategory): number {
  const norm = rarity?.trim().toLowerCase();
  switch (norm) {
    case "starter":
    case "basic":
      return 0.5;
    case "common":
      return 0.4;
    case "uncommon":
      return 0.2;
    case "rare":
      return 0.08;
    case "boss":
      return category === "boss" ? 0.25 : 0.14;
    case "ancient":
      return 0.04;
    case "shop":
      return 0.12;
    default:
      return category === "boss" ? 0.25 : category === "elite" ? 0.18 : 0.15;
  }
}

function buildTags(
  record: z.infer<typeof SpireCodexRecordSchema>,
  extraTag: string | undefined,
): string[] {
  const tags = new Set<string>();
  if (extraTag) {
    tags.add(extraTag);
  }
  for (const tag of record.tags ?? []) {
    const clean = slugify(tag).replace(/-/g, "_");
    if (clean) tags.add(clean);
  }
  for (const kw of record.keywords ?? []) {
    const clean = slugify(kw).replace(/-/g, "_");
    if (clean) tags.add(clean);
  }
  if (record.description) {
    for (const [pattern, tag] of KEYWORD_TAG_PATTERNS) {
      if (pattern.test(record.description)) {
        tags.add(tag);
      }
    }
  }
  const descWithoutDiscardPile = (record.description ?? "").replace(/\bDiscard\s+Pile\b/gi, "");
  if (
    /\bDiscard(?:s|ed|ing)?\b/i.test(descWithoutDiscardPile) ||
    tags.has("sly") ||
    /\bSly\b/i.test(record.description ?? "")
  ) {
    tags.add("discard");
  }
  if (/\bshivs?\b/i.test(record.name)) {
    tags.add("shiv");
  }
  return [...tags];
}

function formatZodError(error: z.ZodError, context: string): Error {
  const summary = error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join(".") || "<root>"}: ${issue.message}`)
    .join("; ");
  return new Error(`${context}: ${summary}`);
}

/**
 * Imports external catalog records into validated `CatalogEntity[]`.
 */
export function importEntities(
  rawPayload: unknown,
  adapter: ImporterAdapter,
): CatalogEntity[] {
  if (adapter === "canonical-json") {
    const parsed = z.array(CatalogEntitySchema).safeParse(rawPayload);
    if (!parsed.success) {
      throw formatZodError(parsed.error, "Invalid canonical-json entity payload");
    }
    return parsed.data;
  }

  if (adapter === "spire-codex") {
    const parsedRecords = z.array(SpireCodexRecordSchema).safeParse(rawPayload);
    if (!parsedRecords.success) {
      throw formatZodError(parsedRecords.error, "Invalid spire-codex entity payload");
    }

    const usedIds = new Set<string>();
    const converted = parsedRecords.data.map((record) => {
      const { category, extraTag } = mapCategory(record.type);
      const character = mapCharacter(record.character, category);
      const act = mapAct(record.act);
      const rarity = record.rarity?.trim().toLowerCase();

      const baseSlug =
        record.id ??
        (character !== "none"
          ? `${category}-${character}-${slugify(record.name)}`
          : `${category}-${slugify(record.name)}`);

      let finalId = slugify(baseSlug);
      if (!finalId) {
        throw new Error(`Unable to derive valid id for entity "${record.name}"`);
      }
      if (usedIds.has(finalId)) {
        let suffix = 2;
        while (usedIds.has(`${finalId}-${suffix}`)) {
          suffix += 1;
        }
        finalId = `${finalId}-${suffix}`;
      }
      usedIds.add(finalId);

      return {
        id: finalId,
        name: record.name,
        category,
        character,
        rarity,
        ...(record.cost !== undefined ? { cost: record.cost } : {}),
        act,
        tags: buildTags(record, extraTag),
        aliases: (record.aliases ?? []).map((a) => a.trim()).filter(Boolean),
        prior: record.prior ?? defaultPriorForRarity(rarity, category),
        branch: record.branch ?? "beta",
        addedInPatch: record.addedInPatch,
      };
    });

    return z.array(CatalogEntitySchema).parse(converted);
  }

  throw new Error(`Unsupported importer adapter: ${String(adapter)}`);
}
