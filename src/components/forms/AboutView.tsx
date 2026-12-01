import React from 'react';
import { TranslationBundle } from '../../i18n';

export function AboutView({ t }: { t: TranslationBundle }) {
  return (
    <div className="max-w-[900px] mx-auto px-6 py-12 space-y-10">
      <div className="space-y-3 border-b border-[#E2DDD2] dark:border-[#332E28] pb-6">
        <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
          Institutional Mandate
        </p>
        <h1 className="font-serif text-3xl lg:text-4xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
          {t.nav.about}
        </h1>
      </div>

      <article className="space-y-6 text-base text-[#57534E] dark:text-[#C7C1B8] leading-relaxed max-w-prose">
        <p className="first-letter:text-5xl first-letter:font-serif first-letter:font-semibold first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:text-[#1C1917] dark:first-letter:text-[#F5F2EB]">
          Spoken by tens of millions across more than twenty countries—from Fuuta Tooro on the Senegal River to the highlands of Fuuta Jalon, the Inner Niger Delta, Adamawa, and the Blue Nile basin of Sudan—Fulfulde represents one of Africa’s most geographically extensive linguistic continuums.
        </p>
        <p>
          The Fulani AI Platform bridges community lexicography and computational linguistics. By preserving Latin UNESCO-1966 orthography, historical Ajami Arabic-script literacy, Adlam script traditions, and phonetic IPA transcriptions side by side, our open datasets ensure that modern speech and language technologies serve every regional dialect equitably.
        </p>
        <h2 className="font-serif text-2xl font-medium text-[#1C1917] dark:text-[#F5F2EB] pt-4">
          Editorial &amp; Open Licensing Standards
        </h2>
        <p>
          All published lexical entries are released under Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0), with dialect provenance, noun-class classification, and contributor attribution preserved across every JSON and CSV export.
        </p>
      </article>
    </div>
  );
}
