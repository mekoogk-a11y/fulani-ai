import React, { useState } from 'react';
import { Code2, Download } from 'lucide-react';
import { DatasetRelease } from '../../types/dialect';
import { DictionaryEntry } from '../../types/dictionary';
import { TranslationBundle } from '../../i18n';
import { formatEntriesAsCsv } from '../../lib/search/dictionarySearch';

interface DatasetsViewProps {
  t: TranslationBundle;
  datasets: DatasetRelease[];
  entries: DictionaryEntry[];
}

const CATEGORIES = [
  { id: 'all', label: 'All releases' },
  { id: 'lexicon', label: 'Lexicons' },
  { id: 'orthography', label: 'Orthography' },
  { id: 'audio_speech', label: 'Audio & Speech' },
  { id: 'parallel_corpus', label: 'Parallel Corpora' },
];

export function DatasetsView({ t, datasets, entries }: DatasetsViewProps) {
  const [category, setCategory] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(datasets[0]?.id ?? null);

  const visible =
    category === 'all' ? datasets : datasets.filter((d) => d.category === category);

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = (ds: DatasetRelease) => {
    const payload = {
      dataset: ds.title,
      version: ds.version,
      license: ds.license,
      exportedAt: new Date().toISOString(),
      entries: entries.map((e) => ({
        slug: e.slug,
        headword: e.headword,
        ajami: e.ajami,
        ipa: e.ipa,
        partOfSpeech: e.partOfSpeech,
        nounClass: e.nounClass,
        dialect: e.dialectId,
        translations: e.translations,
        exampleFulfulde: e.exampleFulfulde,
      })),
    };
    downloadBlob(JSON.stringify(payload, null, 2), `${ds.slug}-${ds.version}.json`, 'application/json');
  };

  const handleDownloadCsv = (ds: DatasetRelease) => {
    downloadBlob(formatEntriesAsCsv(entries), `${ds.slug}-${ds.version}.csv`, 'text/csv;charset=utf-8;');
  };

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-12 space-y-10">
      <div className="space-y-2 max-w-2xl border-b border-[#E2DDD2] dark:border-[#332E28] pb-6">
        <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
          Open Corpora Repository
        </p>
        <h1 className="font-serif text-3xl lg:text-4xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
          {t.datasets.title}
        </h1>
        <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
          {t.datasets.subtitle}
        </p>
      </div>

      <div
        role="group"
        aria-label="Filter datasets by category"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EFEAE0] dark:bg-[#26221E] rounded-md"
      >
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            aria-pressed={category === cat.id}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              category === cat.id
                ? 'bg-white dark:bg-[#141210] text-[#1C1917] dark:text-[#F5F2EB] shadow-xs'
                : 'text-[#57534E] dark:text-[#9C958B] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="space-y-6">
        {visible.map((ds) => {
          const isOpen = expandedId === ds.id;
          return (
            <article
              key={ds.id}
              className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 lg:p-8 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C] dark:text-[#9C958B]">
                    <span className="font-mono">{ds.version}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ds.license}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {ds.recordCount.toLocaleString()} records
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{ds.sizeLabel}</span>
                  </div>
                  <h2 className="font-serif text-2xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                    {ds.title}
                  </h2>
                  <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
                    {ds.description}
                  </p>
                  <p className="text-xs text-[#78716C] dark:text-[#9C958B] pt-1">
                    Dialects covered: {ds.dialectsCovered.join(', ')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadJson(ds)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[#9A3412] dark:bg-[#D97706] text-white hover:bg-[#7C2D12] whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.datasets.downloadJson}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv(ds)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#E2DDD2] dark:border-[#332E28] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E] whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.datasets.downloadCsv}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : ds.id)}
                    aria-expanded={isOpen}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#E2DDD2] dark:border-[#332E28] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E] whitespace-nowrap"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>{t.datasets.previewSample}</span>
                  </button>
                </div>
              </div>

              {isOpen && (
                <pre className="p-4 rounded-md bg-[#F8F5EE] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] font-mono text-xs text-[#1C1917] dark:text-[#F5F2EB] overflow-x-auto">
                  {ds.sampleJson}
                </pre>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
