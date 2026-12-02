import { loadCatalogFromDir, loadDefaultCatalog } from "./compiler.js";
import { validateCatalog } from "./validator.js";

function main(): void {
  const customDir = process.argv[2];
  const snapshot = customDir ? loadCatalogFromDir(customDir) : loadDefaultCatalog();
  const result = validateCatalog(snapshot);

  console.log(
    `Catalog ${snapshot.version}: ${result.stats.entityCount} entities, ${result.stats.promptCount} prompts, ${result.stats.puzzleCount} puzzles`,
  );

  for (const [promptId, count] of Object.entries(result.stats.promptAnswerCounts)) {
    console.log(`  - ${promptId}: ${count} answers`);
  }

  if (result.warnings.length > 0) {
    console.warn(`Warnings (${result.warnings.length}):`);
    for (const warning of result.warnings) {
      console.warn(`  [WARN] ${warning}`);
    }
  }

  if (!result.ok) {
    console.error(`Validation failed with ${result.errors.length} error(s):`);
    for (const error of result.errors) {
      console.error(`  [ERROR] ${error}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log("Catalog validation passed with 0 errors.");
}

main();
