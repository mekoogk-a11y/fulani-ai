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
  ShieldCheck,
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

export function speakHeadword(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.85;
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
  const [sahelImgFailed, setSahelImgFailed] = useState(false);
  const [audioImgFailed, setAudioImgFailed] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);

  const isRtl = isRtlLocale(locale);
  const ArrowDir = isRtl ? ArrowLeft : ArrowRight;

  const featuredLead = entries[0];
  const secondaryEntries = entries.slice(1, 4);

  const allocations = transparencyRecords.filter((r) => r.recordType === 'allocation');
  const milestones = transparencyRecords.filter((r) => r.recordType === 'milestone');
  const reports = transparencyRecords.filter((r) => r.recordType === 'report');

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

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(supportSettings.accountNumber);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 2600);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = supportSettings.accountNumber;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedAccount(true);
        window.setTimeout(() => setCopiedAccount(false), 2600);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const scrollToSupport = () => {
    const el = document.getElementById('support');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const whatsappUrl = formatWhatsAppUrl(supportSettings.whatsappNumber);

  const serviceCards = [
    {
      title: t.landing.services.cards.dictionaryTitle,
      body: t.landing.services.cards.dictionaryBody,
      path: `/${locale}/dictionary`,
      icon: <BookOpen className="w-5 h-5 text-[#9A3412] dark:text-[#D97706]" />,
    },
    {
      title: t.landing.services.cards.dialectsTitle,
      body: t.landing.services.cards.dialectsBody,
      path: `/${locale}/dialects`,
      icon: <Globe2 className="w-5 h-5 text-[#1E3A8A] dark:text-[#60A5FA]" />,
    },
    {
      title: t.landing.services.cards.datasetsTitle,
      body: t.landing.services.cards.datasetsBody,
      path: `/${locale}/datasets`,
      icon: <Database className="w-5 h-5 text-[#9A3412] dark:text-[#D97706]" />,
    },
    {
      title: t.landing.services.cards.researchersTitle,
      body: t.landing.services.cards.researchersBody,
      path: `/${locale}/researchers`,
      icon: <Users className="w-5 h-5 text-[#1E3A8A] dark:text-[#60A5FA]" />,
    },
    {
      title: t.landing.services.cards.contributeTitle,
      body: t.landing.services.cards.contributeBody,
      path: `/${locale}/contribute`,
      icon: <Plus className="w-5 h-5 text-[#9A3412] dark:text-[#D97706]" />,
    },
  ];

  return (
    <div className="space-y-20 pb-8">
      {/* 1. HERO SECTION */}
      <section className="max-w-[1200px] mx-auto px-6 pt-10 lg:pt-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between py-2 space-y-6">
            <div className="space-y-5">
              <div className="flex items-center gap-4">
                <FulaniAiEmblem className="w-14 h-14 shrink-0" />
                <div>
                  <p className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#9A3412] dark:text-[#D97706]">
                    FULANI AI
                  </p>
                  <p className="text-sm font-medium text-[#57534E] dark:text-[#C7C1B8]">
                    {t.hero.arabicName}
                  </p>
                </div>
              </div>

              <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold leading-[1.2] tracking-tight text-[#1C1917] dark:text-[#F5F2EB] text-balance">
                {t.hero.title}
              </h1>

              <p className="text-base text-[#57534E] dark:text-[#C7C1B8] leading-relaxed max-w-2xl">
                {t.hero.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate(`/${locale}/dictionary`)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md bg-[#9A3412] dark:bg-[#D97706] text-white hover:bg-[#7C2D12] dark:hover:bg-[#B45309] whitespace-nowrap shrink-0"
              >
                <span>{t.hero.primaryCta}</span>
                <ArrowDir className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={scrollToSupport}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md bg-[#1E3A8A] dark:bg-[#2563EB] text-white hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
              >
                <Landmark className="w-4 h-4" />
                <span>{t.hero.secondaryCta}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate(`/${locale}/contribute`)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E] whitespace-nowrap shrink-0"
              >
                <span>{t.hero.tertiaryCta}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <figure className="h-full min-h-[280px] rounded-lg overflow-hidden border border-[#E2DDD2] dark:border-[#332E28] bg-[#EFEAE0] dark:bg-[#26221E] flex flex-col">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/fulani_manuscript_hero_1796116576526.jpg"
                  alt="Archival Fulfulde and Ajami linguistic manuscripts"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover min-h-[300px] lg:h-full"
                />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-2">
                  <BookOpen className="w-8 h-8 text-[#9A3412]" />
                  <p className="font-serif text-lg">FULANI AI</p>
                </div>
              )}
            </figure>
          </div>
        </div>

        {/* 4-Column Live Platform Metrics */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border border-[#E2DDD2] dark:border-[#332E28] rounded-lg bg-white dark:bg-[#1E1B18] divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-[#E2DDD2] dark:divide-[#332E28]">
          <div className="p-6 space-y-1">
            <p className="font-mono text-2xl font-semibold text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
              {entries.length.toLocaleString()}
            </p>
            <p className="text-xs text-[#78716C] dark:text-[#9C958B]">{t.metrics.entriesLabel}</p>
          </div>
          <div className="p-6 space-y-1">
            <p className="font-mono text-2xl font-semibold text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
              {dialects.length}
            </p>
            <p className="text-xs text-[#78716C] dark:text-[#9C958B]">{t.metrics.dialectsLabel}</p>
          </div>
          <div className="p-6 space-y-1">
            <p className="font-mono text-2xl font-semibold text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
              {datasets.length}
            </p>
            <p className="text-xs text-[#78716C] dark:text-[#9C958B]">{t.metrics.datasetsLabel}</p>
          </div>
          <div className="p-6 space-y-1">
            <p className="font-mono text-2xl font-semibold text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
              3
            </p>
            <p className="text-xs text-[#78716C] dark:text-[#9C958B]">
              {t.metrics.scriptsLabel} · Latin, Ajami, IPA
            </p>
          </div>
        </div>
      </section>

      <WovenHairlineDivider />

      {/* 2. ABOUT SECTION */}
      <section className="max-w-[1200px] mx-auto px-6 space-y-8">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs uppercase tracking-widest text-[#9A3412] dark:text-[#D97706] font-medium">
            {t.landing.about.index}
          </p>
          <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
            {t.landing.about.title}
          </h2>
          <p className="text-base lg:text-lg text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
            {t.landing.about.body}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-2">
            <h3 className="font-serif text-lg font-medium text-[#1C1917] dark:text-[#F5F2EB]">
              {t.landing.about.pillar1Title}
            </h3>
            <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
              {t.landing.about.pillar1Body}
            </p>
          </div>
          <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-2">
            <h3 className="font-serif text-lg font-medium text-[#1C1917] dark:text-[#F5F2EB]">
              {t.landing.about.pillar2Title}
            </h3>
            <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
              {t.landing.about.pillar2Body}
            </p>
          </div>
          <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-2">
            <h3 className="font-serif text-lg font-medium text-[#1C1917] dark:text-[#F5F2EB]">
              {t.landing.about.pillar3Title}
            </h3>
            <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
              {t.landing.about.pillar3Body}
            </p>
          </div>
        </div>
      </section>

      {/* 3. VISION & MISSION */}
      <section className="max-w-[1200px] mx-auto px-6 space-y-6">
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
            {t.landing.vision.index}
          </p>
          <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
            {t.landing.vision.title}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <article className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] border-t-2 border-t-[#9A3412] dark:border-t-[#D97706] rounded-lg p-8 space-y-3">
            <h3 className="font-serif text-xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
              {t.landing.vision.visionTitle}
            </h3>
            <p className="text-sm sm:text-base text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
              {t.landing.vision.visionBody}
            </p>
          </article>

          <article className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] border-t-2 border-t-[#1E3A8A] dark:border-t-[#60A5FA] rounded-lg p-8 space-y-3">
            <h3 className="font-serif text-xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
              {t.landing.vision.missionTitle}
            </h3>
            <p className="text-sm sm:text-base text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
              {t.landing.vision.missionBody}
            </p>
          </article>
        </div>
      </section>

      {/* 4. EIGHT PROJECT OBJECTIVES */}
      <section className="max-w-[1200px] mx-auto px-6 space-y-8">
        <div className="space-y-2 border-b border-[#E2DDD2] dark:border-[#332E28] pb-4">
          <p className="text-xs uppercase tracking-widest text-[#9A3412] dark:text-[#D97706] font-medium">
            {t.landing.objectives.index}
          </p>
          <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
            {t.landing.objectives.title}
          </h2>
          <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
            {t.landing.objectives.subtitle}
          </p>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {t.landing.objectives.items.map((goal, idx) => (
            <li
              key={goal}
              className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-5 space-y-3"
            >
              <span className="font-mono text-xs font-semibold text-[#9A3412] dark:text-[#D97706] tabular-nums">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <p className="text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB] leading-relaxed">
                {goal}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <WovenHairlineDivider />

      {/* 5. PRODUCTS, SERVICES & LIVE LEXICON SHOWCASE */}
      <section className="max-w-[1200px] mx-auto px-6 space-y-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2DDD2] dark:border-[#332E28] pb-4">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
              {t.landing.services.index}
            </p>
            <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
              {t.landing.services.title}
            </h2>
            <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
              {t.landing.services.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(`/${locale}/dictionary`)}
            className="text-sm font-medium text-[#9A3412] dark:text-[#D97706] hover:underline whitespace-nowrap"
          >
            {t.landing.services.viewAllEntries} ({entries.length})
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {serviceCards.map((card) => (
            <article
              key={card.path}
              className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div>{card.icon}</div>
                <h3 className="font-serif text-lg font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {card.title}
                </h3>
                <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
                  {card.body}
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate(card.path)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9A3412] dark:text-[#D97706] hover:underline"
                >
                  <span>{t.landing.services.openModule}</span>
                  <ArrowDir className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Live Lexicon Highlight */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {featuredLead && (
            <article className="lg:col-span-6 bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs text-[#78716C] dark:text-[#9C958B]">
                  <span>{featuredLead.dialectName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{featuredLead.partOfSpeech}</span>
                  {featuredLead.nounClass && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{featuredLead.nounClass}</span>
                    </>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-4">
                  <div>
                    <h3 className="font-serif text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                      {featuredLead.headword}
                    </h3>
                    <p className="font-mono text-sm text-[#78716C] dark:text-[#9C958B] mt-1">
                      {featuredLead.ipa}
                    </p>
                  </div>
                  {featuredLead.ajami && (
                    <span
                      dir="rtl"
                      className="text-2xl font-serif text-[#9A3412] dark:text-[#D97706]"
                    >
                      {featuredLead.ajami}
                    </span>
                  )}
                </div>

                <p className="text-lg font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {getTranslation(featuredLead)}
                </p>
                <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
                  {getDefinition(featuredLead)}
                </p>
              </div>

              <div className="pt-4 border-t border-[#E2DDD2] dark:border-[#332E28] flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => speakHeadword(featuredLead.headword)}
                  aria-label={`Pronounce ${featuredLead.headword}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] dark:text-[#C7C1B8] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{t.dictionary.listenPronunciation}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(`/${locale}/dictionary/${featuredLead.slug}`)}
                  className="text-xs font-medium text-[#9A3412] dark:text-[#D97706] hover:underline"
                >
                  {t.landing.services.openMonograph}
                </button>
              </div>
            </article>
          )}

          <div className="lg:col-span-6 space-y-4">
            {secondaryEntries.map((entry) => (
              <article
                key={entry.id}
                className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-5 flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-[#78716C] dark:text-[#9C958B]">
                    <span>{entry.dialectName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.partOfSpeech}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{entry.ipa}</span>
                  </div>
                  <h3 className="font-serif text-xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/${locale}/dictionary/${entry.slug}`)}
                      className="text-[#1C1917] dark:text-[#F5F2EB] hover:text-[#9A3412] dark:hover:text-[#D97706] text-start"
                    >
                      {entry.headword}
                    </button>
                  </h3>
                  <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
                    {getTranslation(entry)}
                  </p>
                </div>
                {entry.ajami && (
                  <span
                    dir="rtl"
                    className="text-lg font-serif text-[#78716C] dark:text-[#9C958B] shrink-0"
                  >
                    {entry.ajami}
                  </span>
                )}
              </article>
            ))}
          </div>
        </div>

        {/* Dialect Continuum & Oral Field Corpus Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <article className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg overflow-hidden flex flex-col">
            <div className="aspect-[16/9] bg-[#EFEAE0] dark:bg-[#26221E] overflow-hidden">
              {!sahelImgFailed ? (
                <img
                  src="/src/assets/images/sahel_dialect_landscape_1796116577082.jpg"
                  alt="Sahelian acacia savanna across the Fulani linguistic continuum"
                  referrerPolicy="no-referrer"
                  onError={() => setSahelImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-6 text-sm text-[#78716C]">
                  {t.dialects.title}
                </div>
              )}
            </div>
            <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
              <div className="space-y-1.5">
                <h3 className="font-serif text-xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {t.dialects.title}
                </h3>
                <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
                  {t.dialects.subtitle}
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate(`/${locale}/dialects`)}
                  className="text-sm font-medium text-[#9A3412] dark:text-[#D97706] hover:underline"
                >
                  {t.landing.services.openModule}
                </button>
              </div>
            </div>
          </article>

          <article className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg overflow-hidden flex flex-col">
            <div className="aspect-[16/9] bg-[#EFEAE0] dark:bg-[#26221E] overflow-hidden">
              {!audioImgFailed ? (
                <img
                  src="/src/assets/images/linguistic_recording_studio_1796116576218.jpg"
                  alt="Oral linguistics field recording setup with condenser microphone"
                  referrerPolicy="no-referrer"
                  onError={() => setAudioImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-6 text-sm text-[#78716C]">
                  {t.datasets.title}
                </div>
              )}
            </div>
            <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
              <div className="space-y-1.5">
                <h3 className="font-serif text-xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {t.datasets.title}
                </h3>
                <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
                  {t.datasets.subtitle}
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate(`/${locale}/datasets`)}
                  className="text-sm font-medium text-[#9A3412] dark:text-[#D97706] hover:underline"
                >
                  {t.landing.services.openModule}
                </button>
              </div>
            </div>
          </article>
        </div>
      </section>

      <WovenHairlineDivider />

      {/* 6. COMMUNITY SUPPORT APPEAL */}
      <section className="max-w-[1200px] mx-auto px-6">
        <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-8 lg:p-12 space-y-6">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs uppercase tracking-widest text-[#9A3412] dark:text-[#D97706] font-medium">
              {t.landing.appeal.index}
            </p>
            <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
              {t.landing.appeal.title}
            </h2>
            <p className="font-serif text-xl font-medium text-[#9A3412] dark:text-[#D97706] pt-1">
              {t.landing.appeal.headline}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2 text-sm sm:text-base text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
            <p>{t.landing.appeal.p1}</p>
            <p>{t.landing.appeal.p2}</p>
            <p className="font-medium text-[#1C1917] dark:text-[#F5F2EB]">{t.landing.appeal.p3}</p>
          </div>
        </div>
      </section>

      {/* 7. USE OF FUNDS */}
      <section className="max-w-[1200px] mx-auto px-6 space-y-8">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
            {t.landing.useOfFunds.index}
          </p>
          <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
            {t.landing.useOfFunds.title}
          </h2>
          <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
            {t.landing.useOfFunds.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {t.landing.useOfFunds.items.map((item, idx) => (
            <div
              key={item}
              className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-5 flex items-start gap-4"
            >
              <span className="font-mono text-sm font-semibold text-[#1E3A8A] dark:text-[#60A5FA] tabular-nums shrink-0 mt-0.5">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <p className="text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB] leading-relaxed">
                {item}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 8. BANK ACCOUNT & DIRECT WHATSAPP SUPPORT */}
      <section id="support" className="max-w-[1200px] mx-auto px-6 space-y-8 scroll-mt-20">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-widest text-[#9A3412] dark:text-[#D97706] font-medium">
            {t.landing.support.index}
          </p>
          <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
            {t.landing.support.title}
          </h2>
          <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] max-w-2xl">
            {t.landing.support.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Bank Transfer Card */}
          <div className="lg:col-span-7 bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-8 space-y-6">
            <div className="flex items-center gap-3">
              <Landmark className="w-6 h-6 text-[#9A3412] dark:text-[#D97706]" />
              <div>
                <p className="text-xs text-[#78716C] dark:text-[#9C958B]">
                  {t.landing.support.bankLabel}
                </p>
                <p className="font-serif text-xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                  {supportSettings.bankName}
                </p>
              </div>
            </div>

            <div className="bg-[#F8F5EE] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] rounded-md p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#78716C] dark:text-[#9C958B]">
                  {t.landing.support.accountLabel}
                </p>
                <p
                  dir="ltr"
                  data-testid="bank-account-number"
                  className="font-mono text-3xl font-semibold tracking-wider text-[#1C1917] dark:text-[#F5F2EB] tabular-nums mt-1"
                >
                  {supportSettings.accountNumber}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleCopyAccount()}
                data-testid="copy-account-button"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-md bg-[#9A3412] dark:bg-[#D97706] text-white hover:bg-[#7C2D12] dark:hover:bg-[#B45309] whitespace-nowrap"
              >
                {copiedAccount ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>
                  {copiedAccount ? t.landing.support.copiedButton : t.landing.support.copyButton}
                </span>
              </button>
            </div>
          </div>

          {/* WhatsApp Direct Contact Card */}
          <div className="lg:col-span-5 bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <MessageCircle className="w-6 h-6 text-[#15803D] dark:text-[#4ADE80]" />
                <p className="text-xs text-[#78716C] dark:text-[#9C958B]">
                  {t.landing.support.whatsappLabel}
                </p>
              </div>
              <p
                dir="ltr"
                className="font-mono text-2xl font-semibold text-[#1C1917] dark:text-[#F5F2EB] tabular-nums"
              >
                {supportSettings.whatsappNumber}
              </p>
            </div>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="whatsapp-direct-link"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium rounded-md bg-[#15803D] text-white hover:bg-[#166534] whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{t.landing.support.whatsappCta}</span>
            </a>
          </div>
        </div>
      </section>

      <WovenHairlineDivider />

      {/* 9. FINANCIAL TRANSPARENCY & REPORTS (ZERO FAKE NUMBERS) */}
      <section className="max-w-[1200px] mx-auto px-6 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2DDD2] dark:border-[#332E28] pb-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs uppercase tracking-widest text-[#1E3A8A] dark:text-[#60A5FA] font-medium">
              {t.landing.transparency.index}
            </p>
            <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
              {t.landing.transparency.title}
            </h2>
            <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
              {t.landing.transparency.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/dashboard/transparency')}
            className="text-xs font-medium text-[#9A3412] dark:text-[#D97706] hover:underline whitespace-nowrap"
          >
            {t.landing.transparency.manageInDashboard}
          </button>
        </div>

        {/* Verified Total Summary Card */}
        <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-[#78716C] dark:text-[#9C958B]">
              <ShieldCheck className="w-4 h-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
              <span>{t.landing.transparency.totalLabel}</span>
            </div>

            {transparencySummary.hasPublishedTotal ? (
              <div className="space-y-1">
                <p className="font-mono text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
                  {transparencySummary.totalAmount.toLocaleString()} {transparencySummary.currency}
                </p>
                {transparencySummary.notes && (
                  <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
                    {transparencySummary.notes}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <p className="font-serif text-xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {t.landing.transparency.unpublishedBadge}
                </p>
                <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] max-w-2xl">
                  {t.landing.transparency.unpublishedBody}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Three Transparent Ledger Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Allocations */}
          <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-4">
            <h3 className="font-serif text-lg font-medium text-[#1C1917] dark:text-[#F5F2EB] border-b border-[#E2DDD2] dark:border-[#332E28] pb-3">
              {t.landing.transparency.allocationsTitle}
            </h3>
            {allocations.length === 0 ? (
              <p className="text-sm text-[#78716C] dark:text-[#9C958B] leading-relaxed">
                {t.landing.transparency.allocationsEmpty}
              </p>
            ) : (
              <ul className="space-y-3 divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
                {allocations.map((rec) => (
                  <li key={rec.id} className="pt-3 first:pt-0 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-sm text-[#1C1917] dark:text-[#F5F2EB]">
                        {rec.title}
                      </span>
                      {rec.amountLabel && (
                        <span className="font-mono text-xs text-[#9A3412] dark:text-[#D97706] tabular-nums">
                          {rec.amountLabel}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#78716C] dark:text-[#9C958B]">
                      {rec.categoryOrPhase} · {rec.statusLabel}
                    </p>
                    <p className="text-xs text-[#57534E] dark:text-[#C7C1B8]">{rec.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Milestones */}
          <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-4">
            <h3 className="font-serif text-lg font-medium text-[#1C1917] dark:text-[#F5F2EB] border-b border-[#E2DDD2] dark:border-[#332E28] pb-3">
              {t.landing.transparency.milestonesTitle}
            </h3>
            {milestones.length === 0 ? (
              <p className="text-sm text-[#78716C] dark:text-[#9C958B] leading-relaxed">
                {t.landing.transparency.milestonesEmpty}
              </p>
            ) : (
              <ul className="space-y-3 divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
                {milestones.map((rec) => (
                  <li key={rec.id} className="pt-3 first:pt-0 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-sm text-[#1C1917] dark:text-[#F5F2EB]">
                        {rec.title}
                      </span>
                      <span className="font-mono text-xs text-[#1E3A8A] dark:text-[#60A5FA]">
                        {rec.statusLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#78716C] dark:text-[#9C958B]">
                      {rec.categoryOrPhase}
                    </p>
                    <p className="text-xs text-[#57534E] dark:text-[#C7C1B8]">{rec.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Periodic Reports */}
          <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-4">
            <h3 className="font-serif text-lg font-medium text-[#1C1917] dark:text-[#F5F2EB] border-b border-[#E2DDD2] dark:border-[#332E28] pb-3">
              {t.landing.transparency.reportsTitle}
            </h3>
            {reports.length === 0 ? (
              <p className="text-sm text-[#78716C] dark:text-[#9C958B] leading-relaxed">
                {t.landing.transparency.reportsEmpty}
              </p>
            ) : (
              <ul className="space-y-3 divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
                {reports.map((rec) => (
                  <li key={rec.id} className="pt-3 first:pt-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-[#9A3412] dark:text-[#D97706] shrink-0" />
                      <span className="font-medium text-sm text-[#1C1917] dark:text-[#F5F2EB]">
                        {rec.title}
                      </span>
                    </div>
                    <p className="text-xs text-[#78716C] dark:text-[#9C958B]">
                      {rec.categoryOrPhase} · {rec.statusLabel}
                    </p>
                    <p className="text-xs text-[#57534E] dark:text-[#C7C1B8]">{rec.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* 10. CONTACT & CLOSING MANIFESTO */}
      <section className="max-w-[1200px] mx-auto px-6">
        <div className="bg-[#EFEAE0] dark:bg-[#26221E] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-8 lg:p-12 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs uppercase tracking-widest text-[#9A3412] dark:text-[#D97706] font-medium">
                {t.landing.contactClosing.index}
              </p>
              <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                {t.landing.contactClosing.title}
              </h2>
              <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
                {t.landing.contactClosing.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate(`/${locale}/contact`)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md bg-[#9A3412] dark:bg-[#D97706] text-white hover:bg-[#7C2D12] dark:hover:bg-[#B45309] whitespace-nowrap"
              >
                <Mail className="w-4 h-4" />
                <span>{t.landing.contactClosing.contactCta}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate(`/${locale}/contribute`)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md border border-[#D6CEBE] dark:border-[#4A433B] bg-white dark:bg-[#1E1B18] text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#F8F5EE] dark:hover:bg-[#141210] whitespace-nowrap"
              >
                <span>{t.landing.contactClosing.contributeCta}</span>
              </button>
            </div>
          </div>

          <div className="border-t border-[#D6CEBE] dark:border-[#3A342D] pt-8 flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <FulaniAiEmblem className="w-12 h-12 shrink-0" />
            <p className="font-serif text-lg lg:text-xl font-medium text-[#1C1917] dark:text-[#F5F2EB] leading-relaxed">
              {t.landing.contactClosing.manifesto}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
