import {
  compileRoundDictionary,
  matchGuess,
  normalizeInput,
} from "@spirillion/engine";
import { compilePromptAnswers } from "./compiler.js";
import {
  type CatalogEntity,
  type CatalogSnapshot,
  CatalogSnapshotSchema,
} from "./schema.js";

export interface CatalogValidationStats {
  entityCount: number;
  promptCount: number;
  puzzleCount: number;
  promptAnswerCounts: Record<string, number>;
}

export interface CatalogValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: CatalogValidationStats;
}

const MIN_PROMPT_ANSWERS = 10;

function collectUniqueDuplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) {
      dupes.add(value);
    } else {
      seen.add(value);
    }
  }
  return [...dupes];
}

function checkPromptDictionary(
  promptId: string,
  answers: readonly CatalogEntity[],
  errors: string[],
): void {
  const labelOwnersExact = new Map<string, { entityId: string; label: string }>();
  const labelOwnersStripped = new Map<string, { entityId: string; label: string }>();

  for (const entity of answers) {
    const labels = [entity.name, ...entity.aliases];
    for (const label of labels) {
      const normExact = normalizeInput(label, { stripArticles: false });
      const normStripped = normalizeInput(label, { stripArticles: true });

      if (!normExact) {
        errors.push(
          `Prompt "${promptId}": entity "${entity.id}" has empty normalized label "${label}"`,
        );
        continue;
      }

      const prevExact = labelOwnersExact.get(normExact);
      if (prevExact && prevExact.entityId !== entity.id) {
        errors.push(
          `Prompt "${promptId}": label collision "${label}" (${entity.id}) vs "${prevExact.label}" (${prevExact.entityId})`,
        );
      } else if (!prevExact) {
        labelOwnersExact.set(normExact, { entityId: entity.id, label });
      }

      if (normStripped) {
        const prevStripped = labelOwnersStripped.get(normStripped);
        if (prevStripped && prevStripped.entityId !== entity.id) {
          errors.push(
            `Prompt "${promptId}": article-stripped collision "${label}" (${entity.id}) vs "${prevStripped.label}" (${prevStripped.entityId})`,
          );
        } else if (!prevStripped) {
          labelOwnersStripped.set(normStripped, { entityId: entity.id, label });
        }
      }
    }
  }

  const dictionary = compileRoundDictionary(
    answers.map((entity) => ({
      entityId: entity.id,
      canonicalName: entity.name,
      aliases: entity.aliases,
    })),
  );

  for (const entity of answers) {
    const canonicalMatch = matchGuess(entity.name, dictionary);
    if (
      canonicalMatch.kind !== "matched" ||
      canonicalMatch.entityId !== entity.id ||
      canonicalMatch.matchType !== "exact"
    ) {
      errors.push(
        `Prompt "${promptId}": canonical name "${entity.name}" (${entity.id}) failed exact self-match (got ${JSON.stringify(canonicalMatch)})`,
      );
    }

    for (const alias of entity.aliases) {
      const aliasMatch = matchGuess(alias, dictionary);
      if (aliasMatch.kind !== "matched" || aliasMatch.entityId !== entity.id) {
        errors.push(
          `Prompt "${promptId}": alias "${alias}" (${entity.id}) failed self-match (got ${JSON.stringify(aliasMatch)})`,
        );
      }
    }
  }
}

/**
 * Validates a full catalog snapshot: Zod schema, ID uniqueness, puzzle prompt
 * integrity, minimum answer pool sizes, zero collisions, and exact canonical
 * self-matching via `@spirillion/engine`.
 */
export function validateCatalog(snapshot: CatalogSnapshot): CatalogValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const promptAnswerCounts: Record<string, number> = {};

  const parsed = CatalogSnapshotSchema.safeParse(snapshot);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`Schema error at ${issue.path.join(".") || "<root>"}: ${issue.message}`);
    }
    return {
      ok: false,
      errors,
      warnings,
      stats: {
        entityCount: Array.isArray(snapshot?.entities) ? snapshot.entities.length : 0,
        promptCount: Array.isArray(snapshot?.prompts) ? snapshot.prompts.length : 0,
        puzzleCount: Array.isArray(snapshot?.puzzles) ? snapshot.puzzles.length : 0,
        promptAnswerCounts,
      },
    };
  }

  const data = parsed.data;

  for (const dupeId of collectUniqueDuplicates(data.entities.map((e) => e.id))) {
    errors.push(`Duplicate entity id: "${dupeId}"`);
  }
  for (const dupeName of collectUniqueDuplicates(
    data.entities.map((e) => normalizeInput(e.name, { stripArticles: false })),
  )) {
    warnings.push(`Duplicate normalized entity name across catalog: "${dupeName}"`);
  }
  for (const dupePromptId of collectUniqueDuplicates(data.prompts.map((p) => p.id))) {
    errors.push(`Duplicate prompt id: "${dupePromptId}"`);
  }
  for (const dupePuzzleId of collectUniqueDuplicates(data.puzzles.map((p) => p.id))) {
    errors.push(`Duplicate puzzle id: "${dupePuzzleId}"`);
  }
  for (const dupeSlug of collectUniqueDuplicates(data.puzzles.map((p) => p.slug))) {
    errors.push(`Duplicate puzzle slug: "${dupeSlug}"`);
  }

  const promptById = new Map(data.prompts.map((p) => [p.id, p]));

  for (const puzzle of data.puzzles) {
    const seenPromptIds = new Set<string>();
    for (const promptId of puzzle.roundPromptIds) {
      if (!promptById.has(promptId)) {
        errors.push(`Puzzle "${puzzle.id}" references missing prompt "${promptId}"`);
      }
      if (seenPromptIds.has(promptId)) {
        errors.push(`Puzzle "${puzzle.id}" repeats prompt "${promptId}" in the same run`);
      }
      seenPromptIds.add(promptId);
    }
  }

  for (const prompt of data.prompts) {
    const answers = compilePromptAnswers(prompt, data.entities);
    promptAnswerCounts[prompt.id] = answers.length;

    if (answers.length < MIN_PROMPT_ANSWERS) {
      errors.push(
        `Prompt "${prompt.id}" has only ${answers.length} valid entities (minimum ${MIN_PROMPT_ANSWERS})`,
      );
      continue;
    }

    checkPromptDictionary(prompt.id, answers, errors);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      entityCount: data.entities.length,
      promptCount: data.prompts.length,
      puzzleCount: data.puzzles.length,
      promptAnswerCounts,
    },
  };
}
