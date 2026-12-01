import { DictionaryEntry, DictionarySearchFilters } from '../../types/dictionary';

/**
 * Normalizes Fulfulde special characters and diacritics for resilient search matching
 * (e.g. matching 'b', 'ɓ', 'd', 'ɗ', 'y', 'ƴ', 'ng', and Arabic Ajami substrings).
 */
export function normalizeLexicalText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/ɓ/g, 'b')
    .replace(/ɗ/g, 'd')
    .replace(/ƴ/g, 'y')
    .replace(/ŋ/g, 'n')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function toEntrySlug(headword: string): string {
  const base = normalizeLexicalText(headword)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
  return base || 'entry';
}

export function filterDictionaryEntries(
  entries: DictionaryEntry[],
  filters: DictionarySearchFilters
): DictionaryEntry[] {
  const qNorm = normalizeLexicalText(filters.query);
  const qRaw = filters.query.trim().toLowerCase();

  return entries.filter((entry) => {
    if (entry.status !== 'published') return false;
    if (filters.dialectId !== 'all' && entry.dialectId !== filters.dialectId) {
      return false;
    }
    if (filters.partOfSpeech !== 'all' && entry.partOfSpeech !== filters.partOfSpeech) {
      return false;
    }
    if (filters.scriptMode === 'ajami' && (!entry.ajami || entry.ajami.trim() === '')) {
      return false;
    }
    if (!qNorm && !qRaw) return true;

    const haystacks = [
      entry.headword,
      entry.ipa,
      entry.dialectName,
      entry.translations.en,
      entry.translations.fr,
      entry.definition.en,
      entry.definition.fr,
      entry.exampleFulfulde,
      entry.exampleTranslation,
      ...(entry.tags ?? []),
    ];

    const matchesNormalized = haystacks.some((field) =>
      normalizeLexicalText(field).includes(qNorm)
    );

    const matchesRawOrArabic =
      (entry.ajami && entry.ajami.toLowerCase().includes(qRaw)) ||
      entry.translations.ar.toLowerCase().includes(qRaw) ||
      entry.definition.ar.toLowerCase().includes(qRaw);

    return matchesNormalized || Boolean(matchesRawOrArabic);
  });
}

export function formatEntriesAsCsv(entries: DictionaryEntry[]): string {
  const headers = [
    'slug',
    'headword',
    'ajami',
    'ipa',
    'partOfSpeech',
    'nounClass',
    'dialectId',
    'translation_en',
    'translation_ar',
    'translation_fr',
    'exampleFulfulde',
  ];
  const escapeCell = (val: string | undefined) => {
    const safe = (val ?? '').replace(/"/g, '""');
    return `"${safe}"`;
  };
  const rows = entries.map((e) =>
    [
      e.slug,
      e.headword,
      e.ajami ?? '',
      e.ipa,
      e.partOfSpeech,
      e.nounClass ?? '',
      e.dialectId,
      e.translations.en,
      e.translations.ar,
      e.translations.fr,
      e.exampleFulfulde,
    ]
      .map(escapeCell)
      .join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}
