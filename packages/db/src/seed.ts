import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  compilePuzzlePack,
  generateDailyPuzzlePack,
  loadDefaultCatalog,
  type CatalogSnapshot,
} from "@spirillion/catalog";
import { createStorageFromEnv } from "./client.js";
import type { StorageBundle, UpsertPuzzleInput } from "./ports.js";

export interface SeedDatabaseOptions {
  dailyDate?: string;
}

export interface SeedDatabaseResult {
  snapshotVersion: string;
  puzzlesUpserted: number;
}

function addUtcDays(isoDate: string, offsetDays: number): string {
  const [yearStr, monthStr, dayStr] = isoDate.split("-");
  const date = new Date(
    Date.UTC(
      Number(yearStr),
      Number(monthStr) - 1,
      Number(dayStr) + offsetDays,
    ),
  );
  return date.toISOString().slice(0, 10);
}

export async function seedDatabase(
  storage: StorageBundle,
  catalog?: CatalogSnapshot,
  options?: SeedDatabaseOptions,
): Promise<SeedDatabaseResult> {
  const snapshot = catalog ?? loadDefaultCatalog();
  const payloadHash = createHash("sha256")
    .update(JSON.stringify(snapshot))
    .digest("hex");

  await storage.catalogRepo.upsertCatalogSnapshot({
    version: snapshot.version,
    branch: snapshot.branch,
    patchVersion: snapshot.patchVersion,
    payloadHash,
    payloadJson: snapshot,
  });

  const baseDailyDate =
    options?.dailyDate ?? new Date().toISOString().slice(0, 10);
  let dailyIndex = 0;

  const puzzleInputs: UpsertPuzzleInput[] = snapshot.puzzles.map((pack) => {
    const compiled = compilePuzzlePack(pack, snapshot);
    const scheduledDate =
      pack.mode === "daily" ? addUtcDays(baseDailyDate, dailyIndex++) : null;

    return {
      id: pack.id,
      slug: pack.slug,
      title: pack.title,
      description: pack.description,
      mode: pack.mode,
      scheduledDate,
      branch: pack.branch,
      patchVersion: pack.patchVersion,
      catalogVersion: snapshot.version,
      roundsJson: compiled.rounds,
    };
  });

  const hasStaticDaily = snapshot.puzzles.some((pack) => pack.mode === "daily");
  if (!hasStaticDaily) {
    const dynamicDaily = generateDailyPuzzlePack(baseDailyDate, snapshot);
    const compiledDaily = compilePuzzlePack(dynamicDaily, snapshot);
    puzzleInputs.push({
      id: dynamicDaily.id,
      slug: dynamicDaily.slug,
      title: dynamicDaily.title,
      description: dynamicDaily.description,
      mode: "daily",
      scheduledDate: baseDailyDate,
      branch: dynamicDaily.branch,
      patchVersion: dynamicDaily.patchVersion,
      catalogVersion: snapshot.version,
      roundsJson: compiledDaily.rounds,
    });
  }

  const upserted = await storage.catalogRepo.upsertPuzzles(puzzleInputs);

  return {
    snapshotVersion: snapshot.version,
    puzzlesUpserted: upserted.length,
  };
}

const isMainModule =
  Boolean(process.argv[1]) &&
  resolve(process.argv[1]!) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const storage = createStorageFromEnv();
  seedDatabase(storage)
    .then(async (result) => {
      console.log(
        `Seeded catalog ${result.snapshotVersion} (${result.puzzlesUpserted} puzzles).`,
      );
      await storage.close();
    })
    .catch(async (err: unknown) => {
      console.error("Failed to seed database:", err);
      await storage.close();
      process.exitCode = 1;
    });
}
