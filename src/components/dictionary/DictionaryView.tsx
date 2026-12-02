import React, { useMemo, useState } from 'react';
import { Download, Search, Volume2 } from 'lucide-react';
import { DictionaryEntry, DictionarySearchFilters, Locale } from '../../types/dictionary';
import { Dialect } from '../../types/dialect';
import { TranslationBundle } from '../../i18n';
import { filterDictionaryEntries, formatEntriesAsCsv } from '../../lib/search/dictionarySearch';
import { speakHeadword } from './HomeView';

interface DictionaryViewProps {
  locale: Locale;
  t: TranslationBundle;
  entries: DictionaryEntry[];
  dialects: Dialect[];
  onNavigate: (path: string) => void;
}

const POS_OPTIONS = ['all', 'noun', 'verb', 'phrase', 'adjective', 'proverb'];

export function DictionaryView({
  locale,
  t,
  entries,
  dialects,
  onNavigate,
}: DictionaryViewProps) {
  const [filters, setFilters] = useState<DictionarySearchFilters>({
    query: '',
    dialectId: 'all',
    partOfSpeech: 'all',
    scriptMode: 'all',
  });

  const filtered = useMemo(() => filterDictionaryEntries(entries, filters), [entries, filters]);

  const getTranslation = (entry: DictionaryEntry) =>
    locale === 'ar'
      ? entry.translations.ar
      : locale === 'fr'
      ? entry.translations.fr
      : entry.translations.en;

  const getDefinition = (entry: DictionaryEntry) =>
    locale === 'ar'
      ? entry.definition.ar
      : locale === 'fr'
      ? entry.definition.fr
      : entry.definition.en;

  const handleExportCsv = () => {
    const csv = formatEntriesAsCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fulani-lexicon-${filters.dialectId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-12 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#E2DDD2] dark:border-[#332E28] pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
            Archive Index
          </p>
          <h1 className="font-serif text-3xl lg:text-4xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
            {t.dictionary.title}
          </h1>
          <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
            {t.dictionary.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E] whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV ({filtered.length})</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-7 relative">
            <label htmlFor="dictionary-search" className="sr-only">
              {t.dictionary.searchPlaceholder}
            </label>
            <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="dictionary-search"
              type="search"
              value={filters.query}
              onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
              placeholder={t.dictionary.searchPlaceholder}
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210] text-[#1C1917] dark:text-[#F5F2EB] focus:outline-none focus:ring-2 focus:ring-[#9A3412]"
            />
          </div>

          <div className="md:col-span-5">
            <label htmlFor="dialect-filter" className="sr-only">
              Filter by dialect
            </label>
            <select
              id="dialect-filter"
              value={filters.dialectId}
              onChange={(e) => setFilters((f) => ({ ...f, dialectId: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210] text-[#1C1917] dark:text-[#F5F2EB] focus:outline-none focus:ring-2 focus:ring-[#9A3412]"
            >
              <option value="all">{t.dictionary.allDialects}</option>
              {dialects.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div
            role="group"
            aria-label="Part of speech filter"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#EFEAE0] dark:bg-[#26221E] rounded-md"
          >
            {POS_OPTIONS.map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => setFilters((f) => ({ ...f, partOfSpeech: pos }))}
                aria-pressed={filters.partOfSpeech === pos}
                className={`px-3 py-1 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap shrink-0 ${
                  filters.partOfSpeech === pos
                    ? 'bg-white dark:bg-[#141210] text-[#1C1917] dark:text-[#F5F2EB] shadow-xs'
                    : 'text-[#57534E] dark:text-[#9C958B] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]'
                }`}
              >
                {pos === 'all' ? t.dictionary.allPos : pos}
              </button>
            ))}
          </div>

          <p className="text-xs text-[#78716C] dark:text-[#9C958B] tabular-nums">
            <span className="font-mono font-medium text-[#1C1917] dark:text-[#F5F2EB]">
              {filtered.length}
            </span>{' '}
            {locale === 'en' && filtered.length === 1 ? 'entry shown' : t.dictionary.resultsCount}
          </p>
        </div>
      </div>

      {/* Results List or Empty State */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-12 text-center space-y-3">
          <h2 className="font-serif text-xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
            {t.dictionary.emptyTitle}
          </h2>
          <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
            {t.dictionary.emptyBody}
          </p>
          <button
            type="button"
            onClick={() =>
              setFilters({
                query: '',
                dialectId: 'all',
                partOfSpeech: 'all',
                scriptMode: 'all',
              })
            }
            className="mt-2 px-4 py-2 text-xs font-medium rounded-md bg-[#9A3412] text-white hover:bg-[#7C2D12]"
          >
            {t.dictionary.resetFilters}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6" data-testid="dictionary-results">
          {filtered.map((entry) => (
            <article
              key={entry.id}
              className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs text-[#78716C] dark:text-[#9C958B]">
                  <span>{entry.dialectName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.partOfSpeech}</span>
                  {entry.nounClass && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Class {entry.nounClass}</span>
                    </>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/${locale}/dictionary/${entry.slug}`)}
                        className="text-[#1C1917] dark:text-[#F5F2EB] hover:text-[#9A3412] dark:hover:text-[#D97706] text-left"
                      >
                        {entry.headword}
                      </button>
                    </h2>
                    <p className="font-mono text-xs text-[#78716C] dark:text-[#9C958B] mt-0.5">
                      {entry.ipa}
                    </p>
                  </div>
                  {entry.ajami && (
                    <span
                      dir="rtl"
                      className="text-xl font-serif text-[#9A3412] dark:text-[#D97706]"
                    >
                      {entry.ajami}
                    </span>
                  )}
                </div>

                <p className="text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {getTranslation(entry)}
                </p>
                <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed line-clamp-2">
                  {getDefinition(entry)}
                </p>
              </div>

              <div className="pt-3 border-t border-[#E2DDD2] dark:border-[#332E28] flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => speakHeadword(entry.headword, false)}
                    aria-label={`Pronounce ${entry.headword}`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] dark:text-[#C7C1B8] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{t.dictionary.listenPronunciation}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => speakHeadword(entry.headword, true)}
                    aria-label={`Slow pronounce ${entry.headword}`}
                    className="text-[11px] font-mono px-2 py-0.5 rounded border border-[#E2DDD2] dark:border-[#332E28] text-[#57534E] dark:text-[#C7C1B8] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
                  >
                    0.65x
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(`/${locale}/dictionary/${entry.slug}`)}
                  className="text-xs font-medium text-[#9A3412] dark:text-[#D97706] hover:underline"
                >
                  View entry
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
