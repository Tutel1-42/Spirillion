import type { CatalogRepository, StoredPuzzleRecord } from "@spirillion/db";

const MS_PER_UTC_DAY = 86_400_000;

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
 * 1. Exact `scheduledDate` match via `catalogRepo.getDailyPuzzleByDate`.
 * 2. Deterministic slug-sorted modulo rotation across all `"daily"` puzzles.
 */
export async function resolveDailyPuzzle(
  catalogRepo: CatalogRepository,
  utcDate: string,
): Promise<ResolvedDailyPuzzle> {
  const scheduled = await catalogRepo.getDailyPuzzleByDate(utcDate);
  if (scheduled) {
    return {
      puzzle: scheduled,
      scheduledDate: utcDate,
    };
  }

  const dailyPuzzles = await catalogRepo.listPuzzles("daily");
  if (dailyPuzzles.length === 0) {
    throw new Error("No daily puzzles are available in the catalog.");
  }

  const sorted = [...dailyPuzzles].sort((a, b) => a.slug.localeCompare(b.slug));
  const parsedDayMs = Date.parse(`${utcDate}T00:00:00Z`);
  if (Number.isNaN(parsedDayMs)) {
    throw new Error(`Invalid UTC date string: ${utcDate}`);
  }

  const dayIndex = Math.floor(parsedDayMs / MS_PER_UTC_DAY);
  const picked = sorted[Math.abs(dayIndex) % sorted.length];
  if (!picked) {
    throw new Error("Failed to select a daily puzzle from catalog.");
  }

  return {
    puzzle: picked,
    scheduledDate: utcDate,
  };
}
