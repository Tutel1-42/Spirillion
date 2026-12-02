export interface NormalizeOptions {
  stripArticles?: boolean;
}

const COMBINING_DIACRITICS_RE = /[\u0300-\u036f]/g;
const UPGRADE_SUFFIX_RE = /\+\d*$/;
const APOSTROPHE_RE = /['\u2018\u2019]/g;
const NON_ALNUM_SPACE_RE = /[^a-z0-9\s]/g;
const WHITESPACE_RE = /\s+/g;
const LEADING_ARTICLE_RE = /^(?:the|a|an)\s+/;

/**
 * Normalizes a card, relic, potion, enemy, or event name/guess into a canonical
 * comparison key following the exact 6-step pipeline.
 */
export function normalizeInput(raw: string, options?: NormalizeOptions): string {
  // 1) Unicode NFD normalize and strip combining diacritics
  let s = raw.normalize("NFD").replace(COMBINING_DIACRITICS_RE, "");

  // 2) Trim and lowercase
  s = s.trim().toLowerCase();

  // 3) Strip trailing upgrade suffix after trim (e.g. "Strike+", "Searing Blow+3")
  s = s.replace(UPGRADE_SUFFIX_RE, "");

  // 4) Remove apostrophes/smart quotes, replace non-alphanumeric punctuation with space
  s = s.replace(APOSTROPHE_RE, "").replace(NON_ALNUM_SPACE_RE, " ");

  // 5) Collapse whitespace to single spaces and trim
  s = s.replace(WHITESPACE_RE, " ").trim();

  // 6) Strip leading English article only if remaining string length >= 2
  if (options?.stripArticles !== false) {
    const stripped = s.replace(LEADING_ARTICLE_RE, "");
    if (stripped.length >= 2) {
      s = stripped;
    }
  }

  return s;
}

/**
 * Returns deduplicated non-empty normalized variants for a dictionary label:
 * [withoutArticleStrip, withArticleStrip] so exact matching hits both
 * e.g. "The Kin" and "Kin".
 */
export function normalizeLabelVariants(label: string): string[] {
  const withoutArticle = normalizeInput(label, { stripArticles: false });
  const withArticle = normalizeInput(label, { stripArticles: true });

  const variants: string[] = [];
  if (withoutArticle.length > 0) {
    variants.push(withoutArticle);
  }
  if (withArticle.length > 0 && withArticle !== withoutArticle) {
    variants.push(withArticle);
  }
  return variants;
}
