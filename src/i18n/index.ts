import en from './en.json';
import ar from './ar.json';
import fr from './fr.json';
import ff from './ff.json';
import { Locale } from '../types/dictionary';

export const LOCALES: { code: Locale; label: string; nativeLabel: string; dir: 'ltr' | 'rtl' }[] = [
  { code: 'en', label: 'English', nativeLabel: 'EN', dir: 'ltr' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'AR', dir: 'rtl' },
  { code: 'fr', label: 'French', nativeLabel: 'FR', dir: 'ltr' },
  { code: 'ff', label: 'Fulfulde', nativeLabel: 'FF', dir: 'ltr' },
];

export type TranslationBundle = typeof en;

const bundles: Record<Locale, TranslationBundle> = {
  en,
  ar,
  fr,
  ff,
};

export function getTranslations(locale: Locale): TranslationBundle {
  return bundles[locale] ?? en;
}

export function isRtlLocale(locale: Locale): boolean {
  return locale === 'ar';
}

export function isValidLocale(value: string | undefined): value is Locale {
  return value === 'en' || value === 'ar' || value === 'fr' || value === 'ff';
}
