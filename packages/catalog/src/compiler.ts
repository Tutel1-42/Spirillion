import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizeInput } from "@spirillion/engine";
import { CATALOG_BRANCH, CATALOG_PATCH_VERSION } from "@spirillion/shared";
import defaultEntities from "../data/beta-v0.114.0/entities.json" with { type: "json" };
import defaultPrompts from "../data/beta-v0.114.0/prompts.json" with { type: "json" };
import defaultPuzzles from "../data/beta-v0.114.0/puzzles.json" with { type: "json" };
import {
  type CatalogEntity,
  type CatalogPromptDefinition,
  type CatalogSnapshot,
  CatalogSnapshotSchema,
  type PuzzlePackDefinition,
} from "./schema.js";

function readJsonFile(filePath: string): unknown {
  const raw = readFileSync(filePath, "utf8");
  return JSON.parse(raw) as unknown;
}

/**
 * Loads and schema-validates a catalog snapshot from a directory containing
 * `entities.json`, `prompts.json`, and `puzzles.json`.
 */
export function loadCatalogFromDir(
  dataDir: string,
  meta?: {
    version?: string;
    branch?: CatalogSnapshot["branch"];
    patchVersion?: string;
  },
): CatalogSnapshot {
  const entities = readJsonFile(resolve(dataDir, "entities.json"));
  const prompts = readJsonFile(resolve(dataDir, "prompts.json"));
  const puzzles = readJsonFile(resolve(dataDir, "puzzles.json"));

  const branch = meta?.branch ?? CATALOG_BRANCH;
  const patchVersion = meta?.patchVersion ?? CATALOG_PATCH_VERSION;
  const version = meta?.version ?? `${branch}-${patchVersion}`;

  return CatalogSnapshotSchema.parse({
    version,
    branch,
    patchVersion,
    entities,
    prompts,
    puzzles,
  });
}

/**
 * Loads the built-in Slay the Spire 2 Beta v0.114.0 catalog snapshot.
 */
export function loadDefaultCatalog(): CatalogSnapshot {
  return CatalogSnapshotSchema.parse({
    version: `${CATALOG_BRANCH}-${CATALOG_PATCH_VERSION}`,
    branch: CATALOG_BRANCH,
    patchVersion: CATALOG_PATCH_VERSION,
    entities: defaultEntities,
    prompts: defaultPrompts,
    puzzles: defaultPuzzles,
  });
}

/**
 * Evaluates a prompt's declarative filter against the catalog entity pool.
 * Exclusion IDs take precedence over all other criteria. When `includeIds` is
 * combined with other criteria, matched entities are unioned with `includeIds`;
 * when `includeIds` is the only filter, only those entities are returned.
 */
export function compilePromptAnswers(
  prompt: CatalogPromptDefinition,
  entities: readonly CatalogEntity[],
): CatalogEntity[] {
  const { filter } = prompt;
  const excluded = new Set(filter.excludeIds ?? []);
  const included = new Set(filter.includeIds ?? []);

  const hasAttributeFilters = Boolean(
    (filter.categories && filter.categories.length > 0) ||
      (filter.characters && filter.characters.length > 0) ||
      (filter.tagsAny && filter.tagsAny.length > 0) ||
      (filter.tagsAll && filter.tagsAll.length > 0) ||
      (filter.excludeTags && filter.excludeTags.length > 0) ||
      (filter.acts && filter.acts.length > 0) ||
      (filter.rarities && filter.rarities.length > 0) ||
      (filter.costs && filter.costs.length > 0) ||
      filter.minCost !== undefined ||
      (filter.nameStartsWith && filter.nameStartsWith.length > 0) ||
      filter.wordCountMin !== undefined ||
      filter.wordCountMax !== undefined ||
      filter.hasPunctuation !== undefined,
  );

  const matched = entities.filter((entity) => {
    if (excluded.has(entity.id)) {
      return false;
    }
    if (included.has(entity.id)) {
      return true;
    }
    if (!hasAttributeFilters) {
      return included.size === 0;
    }

    if (
      filter.categories &&
      filter.categories.length > 0 &&
      !filter.categories.includes(entity.category)
    ) {
      return false;
    }
    if (
      filter.characters &&
      filter.characters.length > 0 &&
      !filter.characters.includes(entity.character)
    ) {
      return false;
    }
    if (filter.acts && filter.acts.length > 0) {
      if (!entity.act || !filter.acts.includes(entity.act)) {
        return false;
      }
    }
    if (filter.rarities && filter.rarities.length > 0) {
      if (!entity.rarity || !filter.rarities.includes(entity.rarity)) {
        return false;
      }
    }
    if (
      filter.tagsAny &&
      filter.tagsAny.length > 0 &&
      !filter.tagsAny.some((tag) => entity.tags.includes(tag))
    ) {
      return false;
    }
    if (
      filter.tagsAll &&
      filter.tagsAll.length > 0 &&
      !filter.tagsAll.every((tag) => entity.tags.includes(tag))
    ) {
      return false;
    }
    if (
      filter.excludeTags &&
      filter.excludeTags.length > 0 &&
      filter.excludeTags.some((tag) => entity.tags.includes(tag))
    ) {
      return false;
    }
    if (filter.costs && filter.costs.length > 0) {
      if (entity.cost === undefined || !filter.costs.includes(entity.cost)) {
        return false;
      }
    }
    if (filter.minCost !== undefined) {
      if (typeof entity.cost !== "number" || entity.cost < filter.minCost) {
        return false;
      }
    }
    if (filter.nameStartsWith && filter.nameStartsWith.length > 0) {
      const trimmedLower = entity.name.trim().toLowerCase();
      if (
        !filter.nameStartsWith.some((ch) =>
          trimmedLower.startsWith(ch.toLowerCase()),
        )
      ) {
        return false;
      }
    }
    if (
      filter.wordCountMin !== undefined ||
      filter.wordCountMax !== undefined
    ) {
      const wordCount = entity.name
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
      if (filter.wordCountMin !== undefined && wordCount < filter.wordCountMin) {
        return false;
      }
      if (filter.wordCountMax !== undefined && wordCount > filter.wordCountMax) {
        return false;
      }
    }
    if (filter.hasPunctuation !== undefined) {
      const hasPunct = /['’\-:&!?]/.test(entity.name);
      if (hasPunct !== filter.hasPunctuation) {
        return false;
      }
    }

    return true;
  });

  // Deduplicate by normalized canonical name so multi-character cards with identical
  // names (e.g. Strike / Defend) stay valid per-character without colliding in shared prompts.
  const seenNames = new Set<string>();
  return matched.filter((entity) => {
    const key = normalizeInput(entity.name, { stripArticles: false });
    if (!key || seenNames.has(key)) {
      return false;
    }
    seenNames.add(key);
    return true;
  });
}

export interface CompiledRound {
  roundIndex: number;
  prompt: CatalogPromptDefinition;
  answers: CatalogEntity[];
}

export interface CompiledPuzzlePack {
  pack: PuzzlePackDefinition;
  rounds: CompiledRound[];
}

/**
 * Compiles a 7-round puzzle pack into resolved prompt definitions and answer banks.
 */
export function compilePuzzlePack(
  pack: PuzzlePackDefinition,
  snapshot: CatalogSnapshot,
): CompiledPuzzlePack {
  const promptById = new Map(snapshot.prompts.map((prompt) => [prompt.id, prompt]));

  const rounds: CompiledRound[] = pack.roundPromptIds.map((promptId, roundIndex) => {
    const prompt = promptById.get(promptId);
    if (!prompt) {
      throw new Error(
        `Puzzle "${pack.id}" references unknown prompt "${promptId}" at round ${roundIndex}`,
      );
    }
    return {
      roundIndex,
      prompt,
      answers: compilePromptAnswers(prompt, snapshot.entities),
    };
  });

  return { pack, rounds };
}
