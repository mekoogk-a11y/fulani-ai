import React, { useState } from 'react';
import { DictionaryEntry, Locale } from '../../types/dictionary';
import { Dialect } from '../../types/dialect';
import { TranslationBundle } from '../../i18n';

interface DialectsViewProps {
  locale: Locale;
  t: TranslationBundle;
  dialects: Dialect[];
  entries: DictionaryEntry[];
  onNavigate: (path: string) => void;
}

export function DialectsView({
  locale,
  t,
  dialects,
  entries,
  onNavigate,
}: DialectsViewProps) {
  const [selectedId, setSelectedId] = useState<string>(dialects[0]?.id ?? '');
  const activeDialect = dialects.find((d) => d.id === selectedId) ?? dialects[0];
  const dialectEntries = entries.filter((e) => e.dialectId === activeDialect?.id);

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-12 space-y-12">
      <div className="space-y-2 max-w-2xl border-b border-[#E2DDD2] dark:border-[#332E28] pb-6">
        <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
          Regional Atlas
        </p>
        <h1 className="font-serif text-3xl lg:text-4xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
          {t.dialects.title}
        </h1>
        <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
          {t.dialects.subtitle}
        </p>
      </div>

      {/* Interactive Dialect Selector & Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-3">
          {dialects.map((dialect) => {
            const count = entries.filter((e) => e.dialectId === dialect.id).length;
            const isSelected = activeDialect?.id === dialect.id;
            return (
              <button
                key={dialect.id}
                type="button"
                onClick={() => setSelectedId(dialect.id)}
                className={`w-full text-left p-5 rounded-lg border transition-colors ${
                  isSelected
                    ? 'bg-white dark:bg-[#1E1B18] border-[#9A3412] dark:border-[#D97706]'
                    : 'bg-white/70 dark:bg-[#1E1B18]/60 border-[#E2DDD2] dark:border-[#332E28] hover:border-[#9A3412]/50'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-serif text-lg font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                    {dialect.name}
                  </h2>
                  <span className="font-mono text-xs text-[#78716C] dark:text-[#9C958B] tabular-nums">
                    {count} {t.dialects.entries}
                  </span>
                </div>
                <p className="text-xs text-[#78716C] dark:text-[#9C958B] mt-1">
                  {dialect.region} · {dialect.countries.join(', ')}
                </p>
              </button>
            );
          })}
        </div>

        {activeDialect && (
          <div className="lg:col-span-7 bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-8 space-y-6 h-fit">
            <div className="space-y-1 border-b border-[#E2DDD2] dark:border-[#332E28] pb-5">
              <p className="text-xs uppercase tracking-widest text-[#9A3412] dark:text-[#D97706]">
                {activeDialect.region}
              </p>
              <h2 className="font-serif text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                {activeDialect.name}
              </h2>
              <p className="text-sm text-[#78716C] dark:text-[#9C958B]">
                Endonym: {activeDialect.nativeName} · Code:{' '}
                <span className="font-mono">{activeDialect.code}</span>
              </p>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <dt className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
                  {t.dialects.speakers}
                </dt>
                <dd className="mt-1 font-mono text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {activeDialect.speakersEstimate}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
                  {t.dialects.scripts}
                </dt>
                <dd className="mt-1 text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {activeDialect.scriptSystems.join(' / ')}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
                  Countries
                </dt>
                <dd className="mt-1 text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {activeDialect.countries.join(', ')}
                </dd>
              </div>
            </dl>

            <div className="space-y-2 pt-4 border-t border-[#E2DDD2] dark:border-[#332E28]">
              <h3 className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
                Phonological &amp; Morphological Notes
              </h3>
              <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
                {activeDialect.phonologicalNotes}
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-[#E2DDD2] dark:border-[#332E28]">
              <h3 className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
                Attested Lexemes in Archive ({dialectEntries.length})
              </h3>
              {dialectEntries.length === 0 ? (
                <p className="text-sm text-[#78716C]">No entries yet for this variety.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {dialectEntries.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => onNavigate(`/${locale}/dictionary/${entry.slug}`)}
                      className="text-left p-3.5 rounded-md border border-[#E2DDD2] dark:border-[#332E28] hover:border-[#9A3412] transition-colors"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-serif font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                          {entry.headword}
                        </span>
                        <span className="font-mono text-xs text-[#78716C]">{entry.ipa}</span>
                      </div>
                      <p className="text-xs text-[#57534E] dark:text-[#C7C1B8] mt-1">
                        {entry.translations.en}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
