import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { Locale } from '../../types/dictionary';
import { LOCALES, TranslationBundle } from '../../i18n';

interface UtilityRibbonProps {
  locale: Locale;
  t: TranslationBundle;
  darkMode: boolean;
  onToggleDark: () => void;
  onChangeLocale: (next: Locale) => void;
  onNavigate: (path: string) => void;
}

export function UtilityRibbon({
  locale,
  t,
  darkMode,
  onToggleDark,
  onChangeLocale,
  onNavigate,
}: UtilityRibbonProps) {
  return (
    <div className="border-b border-[#E2DDD2] dark:border-[#332E28] bg-[#EFEAE0]/60 dark:bg-[#1A1714]">
      <div className="max-w-[1200px] mx-auto px-6 py-2 flex flex-wrap items-center justify-between gap-4 text-xs text-[#57534E] dark:text-[#C7C1B8]">
        <div className="flex items-center gap-4 flex-wrap">
          <a
            href={`/${locale}/assistant`}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/${locale}/assistant`);
            }}
            className="font-medium text-[#9A3412] dark:text-[#D97706] hover:underline whitespace-nowrap"
          >
            {t.nav.assistant}
          </a>
          <span aria-hidden="true">·</span>
          <a
            href={`/${locale}/researchers`}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/${locale}/researchers`);
            }}
            className="hover:text-[#1C1917] dark:hover:text-[#F5F2EB] whitespace-nowrap"
          >
            {t.nav.researchers}
          </a>
          <span aria-hidden="true">·</span>
          <a
            href={`/${locale}/about`}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/${locale}/about`);
            }}
            className="hover:text-[#1C1917] dark:hover:text-[#F5F2EB] whitespace-nowrap"
          >
            {t.nav.about}
          </a>
          <span aria-hidden="true">·</span>
          <a
            href={`/${locale}/contact`}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/${locale}/contact`);
            }}
            className="hover:text-[#1C1917] dark:hover:text-[#F5F2EB] whitespace-nowrap"
          >
            {t.nav.contact}
          </a>
        </div>

        <div className="flex items-center gap-3">
          <div
            role="group"
            aria-label="Language selection"
            className="inline-flex items-center gap-1 p-0.5 bg-[#E2DDD2]/70 dark:bg-[#26221E] rounded-md"
          >
            {LOCALES.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => onChangeLocale(item.code)}
                aria-label={`Switch language to ${item.label}`}
                aria-pressed={locale === item.code}
                className={`px-2 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 ${
                  locale === item.code
                    ? 'bg-white dark:bg-[#141210] text-[#1C1917] dark:text-[#F5F2EB] shadow-xs'
                    : 'text-[#57534E] dark:text-[#C7C1B8] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]'
                }`}
              >
                {item.nativeLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleDark}
            aria-label={darkMode ? 'Switch to light archival theme' : 'Switch to dark archival theme'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#F8F5EE] dark:hover:bg-[#26221E] whitespace-nowrap shrink-0"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
