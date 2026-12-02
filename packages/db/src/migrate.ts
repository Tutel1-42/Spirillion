import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

function getDefaultMigrationsDir(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../drizzle");
}

export async function runMigrations(
  databaseUrl = process.env.DATABASE_URL,
  migrationsFolder = getDefaultMigrationsDir(),
): Promise<void> {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to run database migrations");
  }

  const sqlClient = postgres(databaseUrl, { max: 1 });
  const db = drizzle(sqlClient);

  try {
    await migrate(db, { migrationsFolder });
  } finally {
    await sqlClient.end({ timeout: 5 });
  }
}

const isMainModule =
  Boolean(process.argv[1]) &&
  resolve(process.argv[1]!) === fileURLToPath(import.meta.url);

if (isMainModule) {
  runMigrations()
    .then(() => {
      console.log("Database migrations applied successfully.");
    })
    .catch((err: unknown) => {
      console.error("Failed to apply database migrations:", err);
      process.exitCode = 1;
    });
}
