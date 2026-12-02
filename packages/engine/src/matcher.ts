import { normalizeInput, normalizeLabelVariants } from "./normalize.js";

export interface MatchCandidate {
  entityId: string;
  canonicalName: string;
  aliases: string[];
}

export interface FuzzyEntry {
  entityId: string;
  normalizedLabel: string;
  wordCount: number;
}

export interface CompiledDictionary {
  exactMap: Map<string, string[]>;
  fuzzyEntries: FuzzyEntry[];
  entitiesById: Map<string, MatchCandidate>;
}

export type MatchResult =
  | {
      kind: "matched";
      entityId: string;
      matchType: "exact" | "fuzzy";
      distance: number;
    }
  | {
      kind: "ambiguous";
      candidateIds: string[];
    }
  | {
      kind: "no_match";
    };

/**
 * Optimal String Alignment (restricted Damerau-Levenshtein) distance where
 * adjacent character transpositions count as 1 edit.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const stride = n + 1;
  const dp = new Int32Array((m + 1) * stride);

  for (let i = 0; i <= m; i++) {
    dp[i * stride] = i;
  }
  for (let j = 0; j <= n; j++) {
    dp[j] = j;
  }

  for (let i = 1; i <= m; i++) {
    const aChar = a.charCodeAt(i - 1);
    const aPrev = i > 1 ? a.charCodeAt(i - 2) : -1;

    for (let j = 1; j <= n; j++) {
      const bChar = b.charCodeAt(j - 1);
      const cost = aChar === bChar ? 0 : 1;

      const del = (dp[(i - 1) * stride + j] ?? 0) + 1;
      const ins = (dp[i * stride + (j - 1)] ?? 0) + 1;
      const sub = (dp[(i - 1) * stride + (j - 1)] ?? 0) + cost;

      let best = del < ins ? del : ins;
      if (sub < best) best = sub;

      if (i > 1 && j > 1 && aChar === b.charCodeAt(j - 2) && aPrev === bChar) {
        const trans = (dp[(i - 2) * stride + (j - 2)] ?? 0) + 1;
        if (trans < best) best = trans;
      }

      dp[i * stride + j] = best;
    }
  }

  return dp[m * stride + n] ?? 0;
}

/**
 * Compiles a per-round candidate dictionary with pre-normalized exact and fuzzy lookup tables.
 */
export function compileRoundDictionary(candidates: MatchCandidate[]): CompiledDictionary {
  const exactSets = new Map<string, Set<string>>();
  const fuzzyEntries: FuzzyEntry[] = [];
  const seenFuzzy = new Set<string>();
  const entitiesById = new Map<string, MatchCandidate>();

  for (const candidate of candidates) {
    entitiesById.set(candidate.entityId, candidate);

    const labels = [candidate.canonicalName, ...candidate.aliases];
    for (const label of labels) {
      const variants = normalizeLabelVariants(label);
      for (const variant of variants) {
        let bucket = exactSets.get(variant);
        if (!bucket) {
          bucket = new Set<string>();
          exactSets.set(variant, bucket);
        }
        bucket.add(candidate.entityId);

        if (variant.length >= 6) {
          const dedupeKey = `${candidate.entityId}\0${variant}`;
          if (!seenFuzzy.has(dedupeKey)) {
            seenFuzzy.add(dedupeKey);
            fuzzyEntries.push({
              entityId: candidate.entityId,
              normalizedLabel: variant,
              wordCount: variant.split(" ").length,
            });
          }
        }
      }
    }
  }

  const exactMap = new Map<string, string[]>();
  for (const [key, ids] of exactSets) {
    exactMap.set(key, Array.from(ids));
  }

  return { exactMap, fuzzyEntries, entitiesById };
}

function qualifiesFuzzy(
  normInput: string,
  inputWordCount: number,
  candidate: string,
  candidateWordCount: number,
  dist: number,
): boolean {
  const maxLen = Math.max(normInput.length, candidate.length);

  if (maxLen <= 10) {
    if (dist > 1) return false;
    const sameFirst = normInput.charCodeAt(0) === candidate.charCodeAt(0);
    const transposedFirst =
      normInput.length >= 2 &&
      candidate.length >= 2 &&
      normInput.charCodeAt(0) === candidate.charCodeAt(1) &&
      normInput.charCodeAt(1) === candidate.charCodeAt(0);
    return sameFirst || transposedFirst;
  }

  // maxLen >= 11
  if (dist > 2) return false;
  if (dist / maxLen > 0.15) return false;

  if (candidateWordCount >= 2) {
    if (inputWordCount < 2) return false;
    if (Math.abs(inputWordCount - candidateWordCount) > 1) return false;
  }

  return true;
}

/**
 * Matches a raw player input against a compiled round dictionary.
 * Applies strict exact matching first, disables fuzzy matching for short (<= 5 char) inputs,
 * and uses guarded adaptive Damerau-Levenshtein matching for longer inputs.
 */
export function matchGuess(rawInput: string, dictionary: CompiledDictionary): MatchResult {
  const rawNorm = normalizeInput(rawInput, { stripArticles: false });
  const normInput = normalizeInput(rawInput, { stripArticles: true });

  if (normInput.length === 0 && rawNorm.length === 0) {
    return { kind: "no_match" };
  }

  // Exact pass: check raw-normalized first, then article-stripped normalized
  const rawHits = rawNorm.length > 0 ? dictionary.exactMap.get(rawNorm) : undefined;
  const exactHits =
    rawHits && rawHits.length > 0
      ? rawHits
      : normInput.length > 0
        ? dictionary.exactMap.get(normInput)
        : undefined;

  if (exactHits && exactHits.length > 0) {
    if (exactHits.length === 1 && exactHits[0] !== undefined) {
      return {
        kind: "matched",
        entityId: exactHits[0],
        matchType: "exact",
        distance: 0,
      };
    }
    return {
      kind: "ambiguous",
      candidateIds: [...exactHits],
    };
  }

  // No fuzzy matching on 1-5 char normalized inputs
  if (normInput.length <= 5) {
    return { kind: "no_match" };
  }

  const inputWordCount = normInput.split(" ").length;
  let bestDist = Infinity;
  let bestEntityIds = new Set<string>();

  for (const entry of dictionary.fuzzyEntries) {
    const candidate = entry.normalizedLabel;
    if (Math.abs(candidate.length - normInput.length) > 2) {
      continue;
    }

    const dist = damerauLevenshtein(normInput, candidate);
    if (dist > bestDist) {
      continue;
    }

    if (!qualifiesFuzzy(normInput, inputWordCount, candidate, entry.wordCount, dist)) {
      continue;
    }

    if (dist < bestDist) {
      bestDist = dist;
      bestEntityIds = new Set<string>([entry.entityId]);
    } else {
      bestEntityIds.add(entry.entityId);
    }
  }

  if (bestEntityIds.size === 0) {
    return { kind: "no_match" };
  }

  if (bestEntityIds.size === 1) {
    const [entityId] = bestEntityIds;
    if (entityId !== undefined) {
      return {
        kind: "matched",
        entityId,
        matchType: "fuzzy",
        distance: bestDist,
      };
    }
  }

  return {
    kind: "ambiguous",
    candidateIds: Array.from(bestEntityIds),
  };
}
