import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Database,
  FileText,
  Globe2,
  Landmark,
  Mail,
  MessageCircle,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Volume2,
} from 'lucide-react';
import { DictionaryEntry, Locale } from '../../types/dictionary';
import { DatasetRelease, Dialect } from '../../types/dialect';
import {
  PlatformSupportSettings,
  TransparencyRecord,
  TransparencySummary,
} from '../../types/database';
import { TranslationBundle, isRtlLocale } from '../../i18n';
import { formatWhatsAppUrl } from '../../lib/validation/entryValidation';
import { FulaniAiEmblem, WovenHairlineDivider } from '../ui/HeritageMotifs';
import { PromoVoiceCard } from './PromoVoiceCard';

interface HomeViewProps {
  locale: Locale;
  t: TranslationBundle;
  entries: DictionaryEntry[];
  dialects: Dialect[];
  datasets: DatasetRelease[];
  supportSettings: PlatformSupportSettings;
  transparencySummary: TransparencySummary;
  transparencyRecords: TransparencyRecord[];
  onNavigate: (path: string) => void;
}

export function speakHeadword(text: string, slow = false) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = slow ? 0.58 : 0.85;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Graceful no-op when speech synthesis is unavailable
  }
}

export function HomeView({
  locale,
  t,
  entries,
  dialects,
  datasets,
  supportSettings,
  transparencySummary,
  transparencyRecords,
  onNavigate,
}: HomeViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState('');
  const [copiedAccount, setCopiedAccount] = useState(false);

  const isRtl = isRtlLocale(locale);
  const ArrowDir = isRtl ? ArrowLeft : ArrowRight;

  const featuredEntries = entries.slice(0, 3);
  const allocations = transparencyRecords.filter((r) => r.recordType === 'allocation');
  const milestones = transparencyRecords.filter((r) => r.recordType === 'milestone');
  const reports = transparencyRecords.filter((r) => r.recordType === 'report');

  const getTranslation = (entry: DictionaryEntry) =>
    locale === 'ar'
      ? entry.translations.ar
      : locale === 'fr'
      ? entry.translations.fr
      : entry.translations.en;

  const handleStartAssistant = (promptText?: string) => {
    const clean = (promptText ?? quickPrompt).trim();
    if (clean && typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem('fulani_ai_starter_prompt', clean);
      } catch {
        // Ignore storage restriction
      }
    }
    onNavigate(`/${locale}/assistant`);
  };

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(supportSettings.accountNumber);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 2600);
    } catch {
      // Clipboard fallback omitted safely
    }
  };

  const whatsappUrl = formatWhatsAppUrl(supportSettings.whatsappNumber);

  const compactNavLinks = [
    { label: t.nav.dictionary, path: `/${locale}/dictionary`, icon: <BookOpen className="w-4 h-4 text-[#9A3412] dark:text-[#D97706]" /> },
    { label: t.nav.dialects, path: `/${locale}/dialects`, icon: <Globe2 className="w-4 h-4 text-[#1E3A8A] dark:text-[#60A5FA]" /> },
    { label: t.nav.datasets, path: `/${locale}/datasets`, icon: <Database className="w-4 h-4 text-[#9A3412] dark:text-[#D97706]" /> },
    { label: t.nav.contribute, path: `/${locale}/contribute`, icon: <Plus className="w-4 h-4 text-[#1E3A8A] dark:text-[#60A5FA]" /> },
    { label: t.nav.researchers, path: `/${locale}/researchers`, icon: <Users className="w-4 h-4 text-[#9A3412] dark:text-[#D97706]" /> },
  ];

  return (
    <div className="space-y-14 pb-10">
      {/* 1. STREAMLINED HERO WITH DIRECT FULANI AI ENTRY */}
      <section className="max-w-[1160px] mx-auto px-6 pt-8 lg:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-center gap-3.5">
              <FulaniAiEmblem className="w-12 h-12 shrink-0" />
              <div>
                <p className="font-serif text-xl font-semibold tracking-tight text-[#9A3412] dark:text-[#D97706]">
                  FULANI AI
                </p>
                <p className="text-xs font-medium text-[#57534E] dark:text-[#C7C1B8]">
                  {t.hero.arabicName}
                </p>
              </div>
            </div>

            <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.6rem] font-semibold leading-[1.2] tracking-tight text-[#1C1917] dark:text-[#F5F2EB] text-balance">
              {t.hero.title}
            </h1>

            <p className="text-sm sm:text-base text-[#57534E] dark:text-[#C7C1B8] leading-relaxed max-w-2xl">
              {t.hero.subtitle}
            </p>

            {/* Direct Prompt Launcher into ChatGPT-style Assistant */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleStartAssistant();
              }}
              className="flex items-center gap-2 rounded-xl bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] p-1.5 shadow-sm max-w-2xl"
            >
              <Sparkles className="w-4 h-4 ms-2.5 text-[#9A3412] dark:text-[#D97706] shrink-0" />
              <input
                type="text"
                dir="auto"
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder={t.assistant.inputPlaceholder}
                className="flex-1 min-w-0 bg-transparent px-2 py-2 text-sm text-[#1C1917] dark:text-[#F5F2EB] placeholder:text-[#78716C] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#9A3412] dark:bg-[#D97706] text-white text-xs sm:text-sm font-semibold hover:bg-[#7C2D12] dark:hover:bg-[#B45309] shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t.nav.assistant}</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate(`/${locale}/dictionary`)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
              >
                <span>{t.hero.primaryCta}</span>
                <ArrowDir className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => document.getElementById('support')?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md bg-[#1E3A8A] dark:bg-[#2563EB] text-white hover:bg-[#1E40AF]"
              >
                <Landmark className="w-3.5 h-3.5" />
                <span>{t.hero.secondaryCta}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <figure className="h-full min-h-[240px] max-h-[340px] rounded-xl overflow-hidden border border-[#E2DDD2] dark:border-[#332E28] bg-[#EFEAE0] dark:bg-[#26221E]">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/fulani_manuscript_hero_1796116576526.jpg"
                  alt="Archival Fulfulde and Ajami linguistic manuscripts"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover min-h-[240px] max-h-[340px]"
                />
              ) : (
                <div className="h-[260px] flex flex-col items-center justify-center p-8 text-center space-y-2">
                  <BookOpen className="w-8 h-8 text-[#9A3412]" />
                  <p className="font-serif text-lg">FULANI AI</p>
                </div>
              )}
            </figure>
          </div>
        </div>

        {/* Compact 4-Metric Strip + Quick Platform Links */}
        <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 border border-[#E2DDD2] dark:border-[#332E28] rounded-xl bg-white dark:bg-[#1E1B18] divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-[#E2DDD2] dark:divide-[#332E28]">
          <div className="p-4 space-y-0.5">
            <p className="font-mono text-xl font-semibold tabular-nums">{entries.length.toLocaleString()}</p>
            <p className="text-xs text-[#78716C] dark:text-[#9C958B]">{t.metrics.entriesLabel}</p>
          </div>
          <div className="p-4 space-y-0.5">
            <p className="font-mono text-xl font-semibold tabular-nums">{dialects.length}</p>
            <p className="text-xs text-[#78716C] dark:text-[#9C958B]">{t.metrics.dialectsLabel}</p>
          </div>
          <div className="p-4 space-y-0.5">
            <p className="font-mono text-xl font-semibold tabular-nums">{datasets.length}</p>
            <p className="text-xs text-[#78716C] dark:text-[#9C958B]">{t.metrics.datasetsLabel}</p>
          </div>
          <div className="p-4 space-y-0.5">
            <p className="font-mono text-xl font-semibold tabular-nums">3</p>
            <p className="text-xs text-[#78716C] dark:text-[#9C958B]">{t.metrics.scriptsLabel} · Latin, Ajami, IPA</p>
          </div>
        </div>

        <nav
          aria-label="Platform sections"
          className="mt-4 flex flex-wrap items-center gap-2"
        >
          {compactNavLinks.map((link) => (
            <button
              key={link.path}
              type="button"
              onClick={() => onNavigate(link.path)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] text-xs font-medium hover:border-[#9A3412] dark:hover:border-[#D97706] transition-colors"
            >
              {link.icon}
              <span>{link.label}</span>
            </button>
          ))}
        </nav>
      </section>

      <WovenHairlineDivider />

      {/* 2. COMPACT FEATURED LEXICON & STARTER PROMPTS */}
      <section className="max-w-[1160px] mx-auto px-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-widest text-[#9A3412] dark:text-[#D97706] font-medium">
              {t.landing.services.index}
            </p>
            <h2 className="font-serif text-2xl font-semibold">{t.dictionary.title}</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(`/${locale}/dictionary`)}
            className="text-xs sm:text-sm font-medium text-[#9A3412] dark:text-[#D97706] hover:underline"
          >
            {t.landing.services.viewAllEntries} ({entries.length})
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {featuredEntries.map((entry) => (
            <article
              key={entry.id}
              className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-5 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/${locale}/dictionary/${entry.slug}`)}
                    className="font-serif text-xl font-semibold hover:text-[#9A3412] dark:hover:text-[#D97706] text-start"
                  >
                    {entry.headword}
                  </button>
                  {entry.ajami && (
                    <span dir="rtl" className="text-lg font-serif text-[#9A3412] dark:text-[#D97706]">
                      {entry.ajami}
                    </span>
                  )}
                </div>
                <p className="text-xs font-mono text-[#78716C] dark:text-[#9C958B]">
                  {entry.ipa} · {entry.dialectName}
                </p>
                <p className="text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {getTranslation(entry)}
                </p>
              </div>
              <div className="pt-2 border-t border-[#E2DDD2] dark:border-[#332E28] flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => speakHeadword(entry.headword, false)}
                    className="inline-flex items-center gap-1 text-[#57534E] dark:text-[#C7C1B8] hover:text-[#1C1917]"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{t.dictionary.listenPronunciation}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => speakHeadword(entry.headword, true)}
                    className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[#E2DDD2] dark:border-[#332E28]"
                  >
                    0.65x
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleStartAssistant(entry.headword)}
                  className="text-[#9A3412] dark:text-[#D97706] font-medium hover:underline"
                >
                  {t.assistant.cardTitle}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 3. COMMUNITY APPEAL & SUDANESE ANNOUNCER */}
      <section className="max-w-[1160px] mx-auto px-6">
        <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-6 lg:p-8 space-y-5">
          <div className="space-y-1.5 max-w-3xl">
            <p className="text-xs uppercase tracking-widest text-[#9A3412] dark:text-[#D97706] font-medium">
              {t.landing.appeal.index}
            </p>
            <h2 className="font-serif text-2xl font-semibold">{t.landing.appeal.title}</h2>
            <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
              {t.landing.appeal.p1} {t.landing.appeal.p3}
            </p>
          </div>
          <PromoVoiceCard locale={locale} t={t} />
        </div>
      </section>

      {/* 4. BANK ACCOUNT & DIRECT WHATSAPP SUPPORT */}
      <section id="support" className="max-w-[1160px] mx-auto px-6 space-y-5 scroll-mt-20">
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-widest text-[#9A3412] dark:text-[#D97706] font-medium">
            {t.landing.support.index}
          </p>
          <h2 className="font-serif text-2xl font-semibold">{t.landing.support.title}</h2>
          <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] max-w-2xl">
            {t.landing.support.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <Landmark className="w-5 h-5 text-[#9A3412] dark:text-[#D97706]" />
              <div>
                <p className="text-xs text-[#78716C] dark:text-[#9C958B]">{t.landing.support.bankLabel}</p>
                <p className="font-serif text-lg font-semibold">{supportSettings.bankName}</p>
              </div>
            </div>

            <div className="bg-[#F8F5EE] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#78716C] dark:text-[#9C958B]">{t.landing.support.accountLabel}</p>
                <p
                  dir="ltr"
                  data-testid="bank-account-number"
                  className="font-mono text-2xl font-semibold tracking-wider tabular-nums mt-0.5"
                >
                  {supportSettings.accountNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyAccount()}
                data-testid="copy-account-button"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-[#9A3412] dark:bg-[#D97706] text-white"
              >
                {copiedAccount ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>
                  {copiedAccount ? t.landing.support.copiedButton : t.landing.support.copyButton}
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <MessageCircle className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80]" />
                <p className="text-xs text-[#78716C] dark:text-[#9C958B]">{t.landing.support.whatsappLabel}</p>
              </div>
              <p dir="ltr" className="font-mono text-xl font-semibold tabular-nums">
                {supportSettings.whatsappNumber}
              </p>
            </div>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="whatsapp-direct-link"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md bg-[#15803D] text-white hover:bg-[#166534]"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{t.landing.support.whatsappCta}</span>
            </a>
          </div>
        </div>
      </section>

      {/* 5. TRANSPARENCY & REPORTS (ZERO FAKE NUMBERS) */}
      <section className="max-w-[1160px] mx-auto px-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2DDD2] dark:border-[#332E28] pb-3">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-widest text-[#1E3A8A] dark:text-[#60A5FA] font-medium">
              {t.landing.transparency.index}
            </p>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold">
              {t.landing.transparency.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/dashboard/transparency')}
            className="text-xs font-medium text-[#9A3412] dark:text-[#D97706] hover:underline"
          >
            {t.landing.transparency.manageInDashboard}
          </button>
        </div>

        <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-[#78716C] dark:text-[#9C958B]">
              <ShieldCheck className="w-4 h-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
              <span>{t.landing.transparency.totalLabel}</span>
            </div>
            {transparencySummary.hasPublishedTotal ? (
              <p className="font-mono text-2xl font-semibold tabular-nums">
                {transparencySummary.totalAmount.toLocaleString()} {transparencySummary.currency}
              </p>
            ) : (
              <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
                <strong className="text-[#1C1917] dark:text-[#F5F2EB]">
                  {t.landing.transparency.unpublishedBadge}:
                </strong>{' '}
                {t.landing.transparency.unpublishedBody}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-3 text-xs font-mono text-[#78716C] dark:text-[#9C958B]">
            <span>{t.landing.transparency.allocationsTitle}: {allocations.length}</span>
            <span>·</span>
            <span>{t.landing.transparency.milestonesTitle}: {milestones.length}</span>
            <span>·</span>
            <span>{t.landing.transparency.reportsTitle}: {reports.length}</span>
          </div>
        </div>

        {transparencyRecords.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {transparencyRecords.slice(0, 3).map((rec) => (
              <div
                key={rec.id}
                className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-4 space-y-1 text-xs"
              >
                <div className="flex items-center gap-1.5 font-mono text-[#9A3412] dark:text-[#D97706]">
                  <FileText className="w-3.5 h-3.5" />
                  <span>{rec.recordType} · {rec.statusLabel}</span>
                </div>
                <p className="font-serif text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {rec.title}
                </p>
                <p className="text-[#57534E] dark:text-[#C7C1B8]">{rec.summary}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 6. COMPACT CLOSING MANIFESTO */}
      <section className="max-w-[1160px] mx-auto px-6">
        <div className="bg-[#EFEAE0] dark:bg-[#26221E] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <p className="font-serif text-base sm:text-lg font-medium leading-relaxed max-w-3xl">
            {t.landing.contactClosing.manifesto}
          </p>
          <button
            type="button"
            onClick={() => onNavigate(`/${locale}/contact`)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md bg-[#9A3412] dark:bg-[#D97706] text-white shrink-0"
          >
            <Mail className="w-4 h-4" />
            <span>{t.landing.contactClosing.contactCta}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
