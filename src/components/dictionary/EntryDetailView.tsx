import React from 'react';
import { ArrowLeft, Volume2 } from 'lucide-react';
import { DictionaryEntry, Locale } from '../../types/dictionary';
import { TranslationBundle } from '../../i18n';
import { speakHeadword } from './HomeView';
import { PronunciationRecorderWidget } from '../assistant/PronunciationRecorderWidget';

interface EntryDetailViewProps {
  locale: Locale;
  t: TranslationBundle;
  entry: DictionaryEntry | undefined;
  relatedEntries: DictionaryEntry[];
  onNavigate: (path: string) => void;
}

export function EntryDetailView({
  locale,
  t,
  entry,
  relatedEntries,
  onNavigate,
}: EntryDetailViewProps) {
  if (!entry) {
    return (
      <div className="max-w-[900px] mx-auto px-6 py-16 space-y-4">
        <h1 className="font-serif text-3xl font-medium">Entry not found</h1>
        <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
          The requested lexical entry could not be located in the archive.
        </p>
        <button
          type="button"
          onClick={() => onNavigate(`/${locale}/dictionary`)}
          className="px-4 py-2 text-sm font-medium rounded-md bg-[#9A3412] text-white"
        >
          {t.dictionary.backToLexicon}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1000px] mx-auto px-6 py-12 space-y-12">
      <button
        type="button"
        onClick={() => onNavigate(`/${locale}/dictionary`)}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#57534E] dark:text-[#C7C1B8] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t.dictionary.backToLexicon}</span>
      </button>

      {/* Museum Accession Header */}
      <article className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-8 lg:p-10 space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-6 border-b border-[#E2DDD2] dark:border-[#332E28] pb-8">
          <div className="space-y-3">
            <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
              Lexical Monograph · {entry.dialectName}
            </p>
            <h1 className="font-serif text-4xl lg:text-5xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
              {entry.headword}
            </h1>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-base text-[#57534E] dark:text-[#C7C1B8]">
                  {entry.ipa}
                </span>
                <button
                  type="button"
                  onClick={() => speakHeadword(entry.headword, false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#E2DDD2] dark:border-[#332E28] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{t.dictionary.listenPronunciation}</span>
                </button>
              </div>
              <PronunciationRecorderWidget
                targetId={entry.id}
                headword={entry.headword}
                dialectId={entry.dialectId}
                language="ff"
                labels={{
                  listen: t.assistant.voiceStudio.playVoice,
                  slowListen: t.assistant.voiceStudio.slowListen,
                  record: t.assistant.voiceStudio.recordPronunciation,
                  stopSave: t.assistant.voiceStudio.stopPronunciationRec,
                  saved: t.assistant.voiceStudio.pronunciationSaved,
                }}
              />
            </div>
          </div>

          {entry.ajami && (
            <div className="text-right space-y-1">
              <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
                {t.dictionary.ajamiScript}
              </p>
              <p dir="rtl" className="font-serif text-4xl text-[#9A3412] dark:text-[#D97706]">
                {entry.ajami}
              </p>
            </div>
          )}
        </div>

        {/* Accession Metadata Grid */}
        <dl className="grid grid-cols-1 md:grid-cols-3 gap-6 border-b border-[#E2DDD2] dark:border-[#332E28] pb-8">
          <div>
            <dt className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
              English Gloss
            </dt>
            <dd className="mt-1 text-base font-medium text-[#1C1917] dark:text-[#F5F2EB]">
              {entry.translations.en}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
              Arabic Gloss
            </dt>
            <dd
              dir="rtl"
              className="mt-1 text-base font-medium text-[#1C1917] dark:text-[#F5F2EB] text-right md:text-left"
            >
              {entry.translations.ar}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
              French Gloss
            </dt>
            <dd className="mt-1 text-base font-medium text-[#1C1917] dark:text-[#F5F2EB]">
              {entry.translations.fr}
            </dd>
          </div>
        </dl>

        {/* Definitions & Classification */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-6">
            <div className="space-y-2">
              <h2 className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
                Definition
              </h2>
              <p className="text-base text-[#1C1917] dark:text-[#F5F2EB] leading-relaxed">
                {locale === 'ar'
                  ? entry.definition.ar
                  : locale === 'fr'
                  ? entry.definition.fr
                  : entry.definition.en}
              </p>
            </div>

            <div className="space-y-2 pt-4 border-t border-[#E2DDD2] dark:border-[#332E28]">
              <h2 className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
                {t.dictionary.usageExample}
              </h2>
              <p className="font-serif text-xl italic text-[#1C1917] dark:text-[#F5F2EB]">
                “{entry.exampleFulfulde}”
              </p>
              <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
                {entry.exampleTranslation}
              </p>
            </div>

            {entry.etymology && (
              <div className="space-y-2 pt-4 border-t border-[#E2DDD2] dark:border-[#332E28]">
                <h2 className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
                  {t.dictionary.etymology}
                </h2>
                <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
                  {entry.etymology}
                </p>
              </div>
            )}
          </div>

          <aside className="lg:col-span-4 space-y-4 bg-[#F8F5EE] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 h-fit">
            <h2 className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
              Grammar &amp; Provenance
            </h2>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4 border-b border-[#E2DDD2] dark:border-[#332E28] pb-2">
                <dt className="text-[#78716C] dark:text-[#9C958B]">Part of speech</dt>
                <dd className="font-medium capitalize">{entry.partOfSpeech}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E2DDD2] dark:border-[#332E28] pb-2">
                <dt className="text-[#78716C] dark:text-[#9C958B]">{t.dictionary.nounClass}</dt>
                <dd className="font-mono">{entry.nounClass ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E2DDD2] dark:border-[#332E28] pb-2">
                <dt className="text-[#78716C] dark:text-[#9C958B]">Dialect</dt>
                <dd className="font-medium text-right">{entry.dialectName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#78716C] dark:text-[#9C958B]">Accession ID</dt>
                <dd className="font-mono text-xs">{entry.slug}</dd>
              </div>
            </dl>
          </aside>
        </div>
      </article>

      {relatedEntries.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-serif text-xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
            Related Lexemes
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {relatedEntries.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onNavigate(`/${locale}/dictionary/${rel.slug}`)}
                className="text-left bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-5 hover:border-[#9A3412] transition-colors"
              >
                <p className="font-serif text-lg font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {rel.headword}
                </p>
                <p className="text-xs text-[#78716C] dark:text-[#9C958B] mt-1">
                  {rel.dialectName} · {rel.translations.en}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
