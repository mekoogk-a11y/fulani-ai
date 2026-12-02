import React from 'react';
import { Locale } from '../../types/dictionary';
import { TranslationBundle } from '../../i18n';

interface SiteFooterProps {
  locale: Locale;
  t: TranslationBundle;
  onNavigate: (path: string) => void;
}

export function SiteFooter({ locale, t, onNavigate }: SiteFooterProps) {
  const link = (path: string, label: string) => (
    <a
      href={path}
      onClick={(e) => {
        e.preventDefault();
        onNavigate(path);
      }}
      className="text-sm text-[#57534E] dark:text-[#C7C1B8] hover:text-[#1C1917] dark:hover:text-[#F5F2EB] transition-colors"
    >
      {label}
    </a>
  );

  return (
    <footer className="border-t border-[#E2DDD2] dark:border-[#332E28] bg-[#EFEAE0]/50 dark:bg-[#1A1714] mt-20">
      <div className="max-w-[1200px] mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-10">
        <div className="space-y-3">
          <p className="font-serif text-lg font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
            {t.brand}
          </p>
          <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed max-w-sm">
            {t.footer.tagline}
          </p>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B] font-medium">
            Archive
          </p>
          <div className="flex flex-col gap-2">
            {link(`/${locale}/assistant`, t.nav.assistant)}
            {link(`/${locale}/dictionary`, t.nav.dictionary)}
            {link(`/${locale}/dialects`, t.nav.dialects)}
            {link(`/${locale}/datasets`, t.nav.datasets)}
            {link(`/${locale}/researchers`, t.nav.researchers)}
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B] font-medium">
            Governance
          </p>
          <div className="flex flex-col gap-2">
            {link(`/${locale}/contribute`, t.nav.contribute)}
            {link(`/${locale}/about`, t.nav.about)}
            {link(`/${locale}/contact`, t.nav.contact)}
            {link('/dashboard', t.nav.dashboard)}
            {link('/dashboard/transparency', t.dashboard.transparency)}
          </div>
        </div>
      </div>
      <div className="border-t border-[#E2DDD2] dark:border-[#332E28]">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-[#78716C] dark:text-[#9C958B]">
          <span>Fulani AI Platform · CC BY-SA 4.0 Open Linguistic Archive</span>
          <span>Pulaar · Pular · Fulfulde</span>
        </div>
      </div>
    </footer>
  );
}
