import { RULEBOOK_CHAPTERS, type RulebookChapter, type RulebookSection } from './content';
import { RULEBOOK_SEARCH_FEATURES, type RulebookSearchFeature } from './search-catalog';

export interface RulebookSearchResult {
  chapterIndex: number;
  sectionIndex: number;
  chapterId: string;
  chapterTitle: string;
  sectionTitle: string;
  excerpt: string;
  matchedFeatures: readonly string[];
  score: number;
  approximate: boolean;
}

type SearchField = { text: string; key: string };
type IndexedFeature = {
  label: string;
  name: string;
  aliases: readonly string[];
  shortcuts: readonly string[];
};
type IndexedSection = {
  chapterIndex: number;
  sectionIndex: number;
  chapterId: string;
  chapterTitle: string;
  sectionTitle: string;
  titles: readonly string[];
  fields: readonly SearchField[];
  features: readonly IndexedFeature[];
};

const ARROW_NAMES: Record<string, string> = {
  '↑': 'arrowup',
  '↓': 'arrowdown',
  '←': 'arrowleft',
  '→': 'arrowright',
};

/** Keep the original words while accepting Hangul spacing and keyboard punctuation variants. */
export function normalizeRulebookSearch(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('ko-KR')
    .replace(/[↑↓←→]/g, arrow => ARROW_NAMES[arrow])
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function indexSection(
  chapter: RulebookChapter,
  section: RulebookSection,
  chapterIndex: number,
  sectionIndex: number,
  features: readonly RulebookSearchFeature[],
): IndexedSection {
  const text = [
    ...section.paragraphs,
    ...(section.steps ?? []),
    ...(section.tip ? [section.tip] : []),
    ...section.illustrations.flatMap(item => [item.alt, item.caption]),
  ];
  return {
    chapterIndex,
    sectionIndex,
    chapterId: chapter.id,
    chapterTitle: chapter.title,
    sectionTitle: section.title,
    titles: [section.title, chapter.title, chapter.subtitle].map(normalizeRulebookSearch),
    fields: text.map(value => ({ text: value, key: normalizeRulebookSearch(value) })),
    features: features.map(feature => ({
      label: feature.label,
      name: normalizeRulebookSearch(feature.label),
      aliases: (feature.aliases ?? []).map(normalizeRulebookSearch).filter(Boolean),
      shortcuts: (feature.shortcuts ?? []).map(normalizeRulebookSearch).filter(Boolean),
    })),
  };
}

function buildIndex(): readonly IndexedSection[] {
  const bySection = new Map<string, RulebookSearchFeature[]>();
  for (const feature of RULEBOOK_SEARCH_FEATURES) {
    const key = feature.chapterId + '\n' + feature.sectionTitle;
    const entries = bySection.get(key) ?? [];
    entries.push(feature);
    bySection.set(key, entries);
  }
  return RULEBOOK_CHAPTERS.flatMap((chapter, chapterIndex) =>
    chapter.sections.map((section, sectionIndex) =>
      indexSection(chapter, section, chapterIndex, sectionIndex, bySection.get(chapter.id + '\n' + section.title) ?? []),
    ),
  );
}

const INDEX = buildIndex();

type SearchQuery = { full: string; terms: readonly string[] };

function parseQuery(value: string): SearchQuery | null {
  const full = normalizeRulebookSearch(value);
  if (!full) return null;
  // Modifier + key is one shortcut even when written with separators.
  const isCombination = /^(?:shift|ctrl|control|alt|meta|cmd|command|시프트|쉬프트|컨트롤|알트)(?:[a-z0-9]|arrow(?:up|down|left|right)|space|enter|esc|escape|tab|pageup|pagedown)$/.test(full);
  const terms = isCombination ? [full] : value.normalize('NFKC').trim()
    .split(/[\s,;·/()[\]{}]+/).map(normalizeRulebookSearch).filter(Boolean);
  return { full, terms };
}

/** A one-character Latin search is usually a real keyboard shortcut. */
function matchesTerm(field: string, term: string): boolean {
  if (!term) return false;
  return /^[a-z0-9]$/.test(term) ? field === term : field.includes(term);
}

function matchingStrength(fields: readonly string[], query: SearchQuery, exact: number, contains: number): number {
  if (fields.includes(query.full)) return exact;
  if (fields.some(field => matchesTerm(field, query.full))) return contains;
  if (query.terms.length > 1 && query.terms.every(term => fields.some(field => matchesTerm(field, term)))) {
    return contains - 8;
  }
  return 0;
}

function featureStrength(feature: IndexedFeature, query: SearchQuery): number {
  return Math.max(
    matchingStrength([feature.name], query, 120, 92),
    matchingStrength(feature.shortcuts, query, 118, 84),
    matchingStrength(feature.aliases, query, 116, 86),
    matchingStrength([feature.name, ...feature.aliases, ...feature.shortcuts], query, 110, 80),
  );
}

function excerptFor(section: IndexedSection, query: SearchQuery): string {
  return section.fields.find(field => matchesTerm(field.key, query.full))?.text
    ?? section.fields.find(field => query.terms.some(term => matchesTerm(field.key, term)))?.text
    ?? section.fields[0]?.text
    ?? '';
}

function resultFor(
  section: IndexedSection, query: SearchQuery, score: number, matchedFeatures: readonly string[], approximate = false,
): RulebookSearchResult {
  return {
    chapterIndex: section.chapterIndex,
    sectionIndex: section.sectionIndex,
    chapterId: section.chapterId,
    chapterTitle: section.chapterTitle,
    sectionTitle: section.sectionTitle,
    excerpt: excerptFor(section, query),
    matchedFeatures: Array.from(new Set(matchedFeatures)),
    score,
    approximate,
  };
}

function matchSection(section: IndexedSection, query: SearchQuery): RulebookSearchResult | null {
  const names = section.features.map(feature => ({ feature, strength: featureStrength(feature, query) }))
    .sort((a, b) => b.strength - a.strength);
  let matchedFeatures = names.filter(item => item.strength > 0).map(item => item.feature.label);
  const text = section.fields.map(field => field.key);
  const featureFields = section.features.flatMap(feature => [feature.name, ...feature.aliases, ...feature.shortcuts]);
  const score = Math.max(
    names[0]?.strength ?? 0,
    matchingStrength([section.titles[0]], query, 120, 96),
    matchingStrength(section.titles.slice(1), query, 103, 65),
    matchingStrength(text, query, 68, 40),
    matchingStrength([...section.titles, ...text, ...featureFields], query, 76, 34),
  );
  // If multiple words describe a section and a control separately, retain
  // the specific control name alongside the explanation.
  if (score && !matchedFeatures.length && query.terms.length > 1) {
    matchedFeatures = section.features.filter(feature =>
      query.terms.some(term => term.length > 1 &&
        [feature.name, ...feature.aliases, ...feature.shortcuts].some(field => matchesTerm(field, term))),
    ).map(feature => feature.label);
  }
  return score ? resultFor(section, query, score, matchedFeatures) : null;
}

/** A single insertion, deletion, replacement or adjacent transposition. */
function nearName(left: string, right: string): boolean {
  if (left === right || Math.abs(left.length - right.length) > 1) return false;
  const length = Math.min(left.length, right.length);
  let first = 0;
  while (first < length && left[first] === right[first]) first++;
  if (left.length === right.length) {
    const rest = first + 1;
    return left.slice(rest) === right.slice(rest)
      || (left[first] === right[rest] && left[rest] === right[first]
        && left.slice(first + 2) === right.slice(first + 2));
  }
  const longer = left.length > right.length ? left : right;
  const shorter = left.length > right.length ? right : left;
  return longer.slice(first + 1) === shorter.slice(first);
}

function matchSimilarSection(section: IndexedSection, query: SearchQuery): RulebookSearchResult | null {
  const names = section.features.filter(feature =>
    [feature.name, ...feature.aliases].some(name => name.length >= 4 && nearName(name, query.full)),
  ).map(feature => feature.label);
  const titleMatch = nearName(section.titles[0], query.full);
  if (!names.length && !titleMatch) return null;
  return resultFor(section, query, titleMatch ? 12 : 10, names, true);
}

/** Search the shipped guide and actual game controls, returning the best section once. */
export function searchRulebook(value: string): RulebookSearchResult[] {
  const query = parseQuery(value);
  if (!query) return [];
  let results = INDEX.flatMap(section => {
    const result = matchSection(section, query);
    return result ? [result] : [];
  });
  // Only suggest close spellings of explicit names if ordinary search found
  // nothing. Very short queries and key combinations are too ambiguous.
  if (!results.length && query.full.length >= 4 && query.full.length <= 36 &&
      /^[\p{L}]+$/u.test(query.full)) {
    results = INDEX.flatMap(section => {
      const result = matchSimilarSection(section, query);
      return result ? [result] : [];
    });
  }
  return results.sort((a, b) =>
    b.score - a.score || a.chapterIndex - b.chapterIndex || a.sectionIndex - b.sectionIndex,
  );
}
