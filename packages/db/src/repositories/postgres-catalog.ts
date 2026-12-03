import { and, asc, desc, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { GameMode } from "@spirillion/shared";
import * as schema from "../schema.js";
import { catalogSnapshots, puzzles } from "../schema.js";
import type {
  CatalogRepository,
  StoredCatalogSnapshotRecord,
  StoredPuzzleRecord,
  UpsertCatalogSnapshotInput,
  UpsertPuzzleInput,
} from "../ports.js";

export type PostgresDb = PostgresJsDatabase<typeof schema>;

function toSnapshotRecord(
  row: typeof catalogSnapshots.$inferSelect,
): StoredCatalogSnapshotRecord {
  return {
    version: row.version,
    branch: row.branch,
    patchVersion: row.patchVersion,
    payloadHash: row.payloadHash,
    payloadJson: row.payloadJson,
    createdAt: row.createdAt,
  };
}

function toPuzzleRecord(
  row: typeof puzzles.$inferSelect,
): StoredPuzzleRecord {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    mode: row.mode,
    scheduledDate: row.scheduledDate ?? null,
    branch: row.branch,
    patchVersion: row.patchVersion,
    catalogVersion: row.catalogVersion,
    roundsJson: row.roundsJson,
    createdAt: row.createdAt,
  };
}

export class PostgresCatalogRepository implements CatalogRepository {
  constructor(private readonly db: PostgresDb) {}

  async upsertCatalogSnapshot(
    snapshot: UpsertCatalogSnapshotInput,
  ): Promise<StoredCatalogSnapshotRecord> {
    const [row] = await this.db
      .insert(catalogSnapshots)
      .values({
        version: snapshot.version,
        branch: snapshot.branch,
        patchVersion: snapshot.patchVersion,
        payloadHash: snapshot.payloadHash,
        payloadJson: snapshot.payloadJson,
      })
      .onConflictDoUpdate({
        target: catalogSnapshots.version,
        set: {
          branch: snapshot.branch,
          patchVersion: snapshot.patchVersion,
          payloadHash: snapshot.payloadHash,
          payloadJson: snapshot.payloadJson,
        },
      })
      .returning();

    if (!row) {
      throw new Error(`Failed to upsert catalog snapshot ${snapshot.version}`);
    }
    return toSnapshotRecord(row);
  }

  async getLatestCatalogSnapshot(): Promise<StoredCatalogSnapshotRecord | null> {
    const [row] = await this.db
      .select()
      .from(catalogSnapshots)
      .orderBy(desc(catalogSnapshots.createdAt))
      .limit(1);

    return row ? toSnapshotRecord(row) : null;
  }

  async upsertPuzzles(
    inputs: UpsertPuzzleInput[],
  ): Promise<StoredPuzzleRecord[]> {
    if (inputs.length === 0) {
      return [];
    }

    return this.db.transaction(async (tx) => {
      const results: StoredPuzzleRecord[] = [];
      for (const puzzle of inputs) {
        const [row] = await tx
          .insert(puzzles)
          .values({
            id: puzzle.id,
            slug: puzzle.slug,
            title: puzzle.title,
            description: puzzle.description,
            mode: puzzle.mode,
            scheduledDate: puzzle.scheduledDate,
            branch: puzzle.branch,
            patchVersion: puzzle.patchVersion,
            catalogVersion: puzzle.catalogVersion,
            roundsJson: puzzle.roundsJson,
          })
          .onConflictDoUpdate({
            target: puzzles.id,
            set: {
              slug: puzzle.slug,
              title: puzzle.title,
              description: puzzle.description,
              mode: puzzle.mode,
              scheduledDate: puzzle.scheduledDate,
              branch: puzzle.branch,
              patchVersion: puzzle.patchVersion,
              catalogVersion: puzzle.catalogVersion,
              roundsJson: puzzle.roundsJson,
            },
          })
          .returning();

        if (!row) {
          throw new Error(`Failed to upsert puzzle ${puzzle.id}`);
        }
        results.push(toPuzzleRecord(row));
      }
      return results;
    });
  }

  async createPuzzleIfAbsent(
    puzzle: UpsertPuzzleInput,
  ): Promise<StoredPuzzleRecord> {
    const [inserted] = await this.db
      .insert(puzzles)
      .values({
        id: puzzle.id,
        slug: puzzle.slug,
        title: puzzle.title,
        description: puzzle.description,
        mode: puzzle.mode,
        scheduledDate: puzzle.scheduledDate,
        branch: puzzle.branch,
        patchVersion: puzzle.patchVersion,
        catalogVersion: puzzle.catalogVersion,
        roundsJson: puzzle.roundsJson,
      })
      .onConflictDoNothing({ target: puzzles.id })
      .returning();

    if (inserted) {
      return toPuzzleRecord(inserted);
    }

    const existing = await this.getPuzzleById(puzzle.id);
    if (!existing) {
      throw new Error(`Failed to create or load puzzle ${puzzle.id}`);
    }
    return existing;
  }

  async listPuzzles(mode?: GameMode): Promise<StoredPuzzleRecord[]> {
    const rows = mode
      ? await this.db
          .select()
          .from(puzzles)
          .where(eq(puzzles.mode, mode))
          .orderBy(desc(puzzles.scheduledDate), asc(puzzles.createdAt))
      : await this.db
          .select()
          .from(puzzles)
          .orderBy(desc(puzzles.scheduledDate), asc(puzzles.createdAt));

    return rows.map(toPuzzleRecord);
  }

  async getPuzzleById(id: string): Promise<StoredPuzzleRecord | null> {
    const [row] = await this.db
      .select()
      .from(puzzles)
      .where(eq(puzzles.id, id))
      .limit(1);

    return row ? toPuzzleRecord(row) : null;
  }

  async getPuzzleBySlug(slug: string): Promise<StoredPuzzleRecord | null> {
    const [row] = await this.db
      .select()
      .from(puzzles)
      .where(eq(puzzles.slug, slug))
      .limit(1);

    return row ? toPuzzleRecord(row) : null;
  }

  async getDailyPuzzleByDate(
    utcDate: string,
  ): Promise<StoredPuzzleRecord | null> {
    const [row] = await this.db
      .select()
      .from(puzzles)
      .where(
        and(eq(puzzles.mode, "daily"), eq(puzzles.scheduledDate, utcDate)),
      )
      .limit(1);

    return row ? toPuzzleRecord(row) : null;
  }
}
