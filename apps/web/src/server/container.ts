import {
  compilePuzzlePack,
  loadDefaultCatalog,
  type CatalogEntity,
  type CatalogPromptDefinition,
  type CatalogSnapshot,
  type CompiledRound,
} from "@spirillion/catalog";
import {
  createStorageFromEnv,
  seedDatabase,
  type StorageBundle,
  type StoredPuzzleRecord,
} from "@spirillion/db";
import { compileRoundDictionary, type CompiledDictionary } from "@spirillion/engine";
import { ROUNDS_PER_RUN, type PromptSummary } from "@spirillion/shared";

export interface CompiledEntityMeta {
  entityId: string;
  canonicalName: string;
  prior: number;
  aliases: string[];
  legacy: boolean;
}

export interface CompiledRoundData {
  roundIndex: number;
  prompt: CatalogPromptDefinition;
  promptSummary: PromptSummary;
  dictionary: CompiledDictionary;
  entitiesById: Map<string, CompiledEntityMeta>;
  answers: CompiledEntityMeta[];
}

export interface AppRuntime {
  storage: StorageBundle;
  catalog: CatalogSnapshot;
  compiledRoundsCache: Map<string, CompiledRoundData>;
}

const globalForRuntime = globalThis as typeof globalThis & {
  __spirillionAppRuntimePromise?: Promise<AppRuntime>;
};

function isValidCompiledRounds(roundsJson: unknown): roundsJson is CompiledRound[] {
  if (!Array.isArray(roundsJson) || roundsJson.length !== ROUNDS_PER_RUN) {
    return false;
  }
  return roundsJson.every(
    (item) =>
      item &&
      typeof item === "object" &&
      typeof (item as CompiledRound).roundIndex === "number" &&
      (item as CompiledRound).prompt &&
      Array.isArray((item as CompiledRound).answers),
  );
}

function resolveCompiledRoundsForPuzzle(
  puzzle: StoredPuzzleRecord,
  catalog: CatalogSnapshot,
): CompiledRound[] {
  if (isValidCompiledRounds(puzzle.roundsJson)) {
    return puzzle.roundsJson;
  }

  const pack = catalog.puzzles.find((entry) => entry.id === puzzle.id);
  if (!pack) {
    throw new Error(`Puzzle "${puzzle.id}" could not be compiled from catalog.`);
  }
  return compilePuzzlePack(pack, catalog).rounds;
}

/**
 * Extracts sanitized 7-round `PromptSummary[]` with all answer banks stripped.
 */
export function extractPuzzlePrompts(
  puzzle: StoredPuzzleRecord,
  catalog: CatalogSnapshot,
): PromptSummary[] {
  const rounds = resolveCompiledRoundsForPuzzle(puzzle, catalog);
  return rounds.map((round) => ({
    roundIndex: round.roundIndex,
    promptId: round.prompt.id,
    title: round.prompt.title,
    subtitle: round.prompt.subtitle,
    categoryHint: round.prompt.categoryHint,
  }));
}

/**
 * Builds and caches the compiled matching dictionary and entity metadata for a
 * `(puzzleId, roundIndex)` pair.
 */
export function getCompiledRoundData(
  puzzle: StoredPuzzleRecord,
  roundIndex: number,
  catalog: CatalogSnapshot,
  cache: Map<string, CompiledRoundData>,
): CompiledRoundData {
  const cacheKey = `${puzzle.catalogVersion}:${puzzle.id}:${roundIndex}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const rounds = resolveCompiledRoundsForPuzzle(puzzle, catalog);
  const round = rounds.find((entry) => entry.roundIndex === roundIndex) ?? rounds[roundIndex];
  if (!round) {
    throw new Error(`Round ${roundIndex} not found for puzzle "${puzzle.id}".`);
  }

  const entitiesById = new Map<string, CompiledEntityMeta>();
  const answers: CompiledEntityMeta[] = [];

  for (const entity of round.answers as CatalogEntity[]) {
    const meta: CompiledEntityMeta = {
      entityId: entity.id,
      canonicalName: entity.name,
      prior: entity.prior,
      aliases: entity.aliases,
      legacy: Boolean(entity.legacy),
    };
    entitiesById.set(meta.entityId, meta);
    answers.push(meta);
  }

  const dictionary = compileRoundDictionary(
    answers.map((meta) => ({
      entityId: meta.entityId,
      canonicalName: meta.canonicalName,
      aliases: meta.aliases,
    })),
  );

  const compiled: CompiledRoundData = {
    roundIndex: round.roundIndex,
    prompt: round.prompt,
    promptSummary: {
      roundIndex: round.roundIndex,
      promptId: round.prompt.id,
      title: round.prompt.title,
      subtitle: round.prompt.subtitle,
      categoryHint: round.prompt.categoryHint,
    },
    dictionary,
    entitiesById,
    answers,
  };

  cache.set(cacheKey, compiled);
  return compiled;
}

function shouldAutoSeedFromEnv(): boolean {
  const storageMode = process.env.SPIRILLION_STORAGE?.trim().toLowerCase();
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const redisUrl = process.env.REDIS_URL?.trim();
  return storageMode === "memory" || !databaseUrl || !redisUrl;
}

async function createAppRuntime(): Promise<AppRuntime> {
  const catalog = loadDefaultCatalog();
  const storage = createStorageFromEnv();

  if (shouldAutoSeedFromEnv()) {
    await seedDatabase(storage, catalog);
  }

  return {
    storage,
    catalog,
    compiledRoundsCache: new Map<string, CompiledRoundData>(),
  };
}

/**
 * Returns the lazily initialized singleton `AppRuntime`.
 */
export async function getAppRuntime(): Promise<AppRuntime> {
  if (!globalForRuntime.__spirillionAppRuntimePromise) {
    globalForRuntime.__spirillionAppRuntimePromise = createAppRuntime().catch(
      (err: unknown) => {
        globalForRuntime.__spirillionAppRuntimePromise = undefined;
        throw err;
      },
    );
  }
  return globalForRuntime.__spirillionAppRuntimePromise;
}
