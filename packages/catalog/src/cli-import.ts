import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { importEntities, type ImporterAdapter } from "./importer.js";

function printUsage(): void {
  console.error(
    "Usage: tsx src/cli-import.ts <input.json> [--adapter=spire-codex|canonical-json] [--out=output.json]",
  );
}

function main(): void {
  const args = process.argv.slice(2);
  const inputArg = args.find((arg) => !arg.startsWith("--"));
  if (!inputArg) {
    printUsage();
    process.exitCode = 1;
    return;
  }

  const adapterArg = args.find((arg) => arg.startsWith("--adapter="));
  const outArg = args.find((arg) => arg.startsWith("--out="));

  const adapter = (adapterArg?.split("=")[1] ?? "spire-codex") as ImporterAdapter;
  const inputPath = resolve(process.cwd(), inputArg);
  const rawPayload = JSON.parse(readFileSync(inputPath, "utf8")) as unknown;
  const entities = importEntities(rawPayload, adapter);

  const outputJson = JSON.stringify(entities, null, 2);
  if (outArg) {
    const outPath = resolve(process.cwd(), outArg.split("=").slice(1).join("="));
    writeFileSync(outPath, `${outputJson}\n`, "utf8");
    console.log(`Imported ${entities.length} entities (${adapter}) -> ${outPath}`);
  } else {
    console.log(outputJson);
  }
}

main();
