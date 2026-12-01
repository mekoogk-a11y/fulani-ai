import React, { useState } from 'react';
import { ResearcherProfile } from '../../types/dialect';
import { TranslationBundle } from '../../i18n';

interface ResearchersViewProps {
  t: TranslationBundle;
  researchers: ResearcherProfile[];
}

export function ResearchersView({ t, researchers }: ResearchersViewProps) {
  const [query, setQuery] = useState('');

  const filtered = researchers.filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.affiliation.toLowerCase().includes(q) ||
      r.focusArea.toLowerCase().includes(q) ||
      r.dialects.some((d) => d.toLowerCase().includes(q))
    );
  });

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-12 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#E2DDD2] dark:border-[#332E28] pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
            Editorial &amp; Academic Council
          </p>
          <h1 className="font-serif text-3xl lg:text-4xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
            {t.nav.researchers}
          </h1>
          <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
            Linguists, oral historians, and lexicographers curating cross-dialectal standards across Senegal, Guinea, Mali, Nigeria, Cameroon, and Sudan.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <label htmlFor="researcher-search" className="sr-only">
            Filter researchers
          </label>
          <input
            id="researcher-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by dialect or institution..."
            className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] focus:outline-none focus:ring-2 focus:ring-[#9A3412]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filtered.map((r) => (
          <article
            key={r.id}
            className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-3"
          >
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-serif text-xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                {r.name}
              </h2>
              <span className="font-mono text-xs text-[#78716C] dark:text-[#9C958B] tabular-nums">
                {r.publicationsCount} publications
              </span>
            </div>
            <p className="text-xs text-[#9A3412] dark:text-[#D97706] font-medium">
              {r.affiliation}
            </p>
            <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
              {r.focusArea}
            </p>
            <p className="text-xs text-[#78716C] dark:text-[#9C958B] pt-2 border-t border-[#E2DDD2] dark:border-[#332E28]">
              Dialects: {r.dialects.join(' · ')}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}
