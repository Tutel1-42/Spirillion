import {
  compilePuzzlePack,
  generateDailyPuzzlePack,
  type CatalogSnapshot,
} from "@spirillion/catalog";
import type { CatalogRepository, StoredPuzzleRecord } from "@spirillion/db";

export interface ResolvedDailyPuzzle {
  puzzle: StoredPuzzleRecord;
  scheduledDate: string;
}

/**
 * Formats a UTC epoch timestamp in milliseconds as `YYYY-MM-DD`.
 */
export function getUtcDateString(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/**
 * Resolves the active daily puzzle for a UTC date:
 * 1. Exact `scheduledDate` match via `catalogRepo.getDailyPuzzleByDate` (serves
 *    already-generated dailies or manually scheduled special dailies).
 * 2. Deterministically generates a unique `daily-YYYY-MM-DD` puzzle from the
 *    catalog prompt bank and persists it atomically via `createPuzzleIfAbsent`.
 */
export async function resolveDailyPuzzle(
  catalogRepo: CatalogRepository,
  catalog: CatalogSnapshot,
  utcDate: string,
): Promise<ResolvedDailyPuzzle> {
  const scheduled = await catalogRepo.getDailyPuzzleByDate(utcDate);
  if (scheduled) {
    return {
      puzzle: scheduled,
      scheduledDate: utcDate,
    };
  }

  const generatedPack = generateDailyPuzzlePack(utcDate, catalog);
  const compiled = compilePuzzlePack(generatedPack, catalog);

  const persisted = await catalogRepo.createPuzzleIfAbsent({
    id: generatedPack.id,
    slug: generatedPack.slug,
    title: generatedPack.title,
    description: generatedPack.description,
    mode: "daily",
    scheduledDate: utcDate,
    branch: generatedPack.branch,
    patchVersion: generatedPack.patchVersion,
    catalogVersion: catalog.version,
    roundsJson: compiled.rounds,
  });

  return {
    puzzle: persisted,
    scheduledDate: utcDate,
  };
}
