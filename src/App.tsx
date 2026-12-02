import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './lib/auth/AuthContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { AppRoute, DashboardTab, SiteHeader } from './components/layout/SiteHeader';
import { UtilityRibbon } from './components/layout/UtilityRibbon';
import { SiteFooter } from './components/layout/SiteFooter';
import { HomeView } from './components/dictionary/HomeView';
import { DictionaryView } from './components/dictionary/DictionaryView';
import { EntryDetailView } from './components/dictionary/EntryDetailView';
import { DialectsView } from './components/dialects/DialectsView';
import { DatasetsView } from './components/datasets/DatasetsView';
import { ResearchersView } from './components/researchers/ResearchersView';
import { ContributeView } from './components/forms/ContributeView';
import { AboutView } from './components/forms/AboutView';
import { ContactView } from './components/forms/ContactView';
import { AssistantView } from './components/assistant/AssistantView';
import { DashboardView } from './components/dashboard/DashboardView';
import { getTranslations, isRtlLocale, isValidLocale } from './i18n';
import { DictionaryEntry, Locale, SubmissionRecord } from './types/dictionary';
import { DatasetRelease, Dialect, ResearcherProfile } from './types/dialect';
import {
  PlatformSupportSettings,
  TransparencyRecord,
  TransparencySummary,
} from './types/database';
import {
  SEED_DATASETS,
  SEED_DIALECTS,
  SEED_DICTIONARY_ENTRIES,
  SEED_RESEARCHERS,
  SEED_SUBMISSIONS,
} from './lib/seed/catalog';
import {
  DEFAULT_SUPPORT_SETTINGS,
  DEFAULT_TRANSPARENCY_SUMMARY,
} from './lib/validation/entryValidation';
import {
  fetchDatasets,
  fetchDialects,
  fetchPlatformSupportSettings,
  fetchPublishedEntries,
  fetchResearchers,
  fetchSubmissions,
  fetchTransparencyRecords,
  fetchTransparencySummary,
} from './lib/firebase/repository';

function parseLocation(pathname: string): { locale: Locale; route: AppRoute } {
  const parts = pathname.split('/').filter(Boolean);

  if (parts[0] === 'dashboard') {
    const validTabs: DashboardTab[] = [
      'overview',
      'entries',
      'submissions',
      'governance',
      'sources',
      'contributors',
      'datasets',
      'dialects',
      'transparency',
      'settings',
    ];
    const tabCandidate = (parts[1] ?? 'overview') as DashboardTab;
    return {
      locale: 'ar',
      route: {
        page: 'dashboard',
        tab: validTabs.includes(tabCandidate) ? tabCandidate : 'overview',
      },
    };
  }

  let locale: Locale = 'ar';
  let rest = parts;
  if (isValidLocale(parts[0])) {
    locale = parts[0];
    rest = parts.slice(1);
  }

  if (rest.length === 0) return { locale, route: { page: 'home' } };
  if (rest[0] === 'dictionary' && rest[1]) {
    return { locale, route: { page: 'entry', slug: decodeURIComponent(rest[1]) } };
  }
  if (rest[0] === 'dictionary') return { locale, route: { page: 'dictionary' } };
  if (rest[0] === 'dialects') return { locale, route: { page: 'dialects' } };
  if (rest[0] === 'datasets') return { locale, route: { page: 'datasets' } };
  if (rest[0] === 'researchers') return { locale, route: { page: 'researchers' } };
  if (rest[0] === 'assistant') return { locale, route: { page: 'assistant' } };
  if (rest[0] === 'contribute') return { locale, route: { page: 'contribute' } };
  if (rest[0] === 'about') return { locale, route: { page: 'about' } };
  if (rest[0] === 'contact') return { locale, route: { page: 'contact' } };

  return { locale, route: { page: 'not-found' } };
}

function PlatformShell() {
  const { user, isAdmin } = useAuth();
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [localeOverride, setLocaleOverride] = useState<Locale | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(false);

  const [entries, setEntries] = useState<DictionaryEntry[]>(SEED_DICTIONARY_ENTRIES);
  const [dialects, setDialects] = useState<Dialect[]>(SEED_DIALECTS);
  const [datasets, setDatasets] = useState<DatasetRelease[]>(SEED_DATASETS);
  const [researchers, setResearchers] = useState<ResearcherProfile[]>(SEED_RESEARCHERS);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>(SEED_SUBMISSIONS);
  const [supportSettings, setSupportSettings] =
    useState<PlatformSupportSettings>(DEFAULT_SUPPORT_SETTINGS);
  const [transparencySummary, setTransparencySummary] = useState<TransparencySummary>(
    DEFAULT_TRANSPARENCY_SUMMARY
  );
  const [transparencyRecords, setTransparencyRecords] = useState<TransparencyRecord[]>([]);

  const parsed = parseLocation(pathname);
  const activeLocale: Locale =
    parsed.route.page === 'dashboard' && localeOverride ? localeOverride : parsed.locale;
  const t = getTranslations(activeLocale);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.documentElement.lang = activeLocale;
    document.documentElement.dir = isRtlLocale(activeLocale) ? 'rtl' : 'ltr';
  }, [activeLocale]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchPublishedEntries(),
      fetchDialects(),
      fetchDatasets(),
      fetchResearchers(),
      fetchPlatformSupportSettings(),
      fetchTransparencySummary(),
    ]).then(([e, d, ds, r, support, summary]) => {
      if (!active) return;
      setEntries(e);
      setDialects(d);
      setDatasets(ds);
      setResearchers(r);
      setSupportSettings(support);
      setTransparencySummary(summary);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchTransparencyRecords(isAdmin).then((records) => {
      if (active) setTransparencyRecords(records);
    });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!user) {
      setSubmissions(SEED_SUBMISSIONS);
      return;
    }
    let active = true;
    void fetchSubmissions(isAdmin, user.uid)
      .then((rows) => {
        if (active && rows.length > 0) setSubmissions(rows);
      })
      .catch(() => {
        // Keep seeded preview queue if permissions/network fail gracefully
      });
    return () => {
      active = false;
    };
  }, [user, isAdmin]);

  const navigate = (nextPath: string) => {
    if (nextPath !== pathname) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const changeLocale = (nextLocale: Locale) => {
    setLocaleOverride(nextLocale);
    if (parsed.route.page === 'dashboard') return;
    const parts = pathname.split('/').filter(Boolean);
    const rest = isValidLocale(parts[0]) ? parts.slice(1) : parts;
    const nextPath = `/${nextLocale}${rest.length ? `/${rest.join('/')}` : ''}`;
    navigate(nextPath);
  };

  const renderMain = () => {
    switch (parsed.route.page) {
      case 'home':
        return (
          <HomeView
            locale={activeLocale}
            t={t}
            entries={entries}
            dialects={dialects}
            datasets={datasets}
            supportSettings={supportSettings}
            transparencySummary={transparencySummary}
            transparencyRecords={transparencyRecords}
            onNavigate={navigate}
          />
        );
      case 'dictionary':
        return (
          <DictionaryView
            locale={activeLocale}
            t={t}
            entries={entries}
            dialects={dialects}
            onNavigate={navigate}
          />
        );
      case 'entry': {
        const slug = parsed.route.slug;
        const found = entries.find((e) => e.slug === slug);
        const related = entries
          .filter((e) => e.slug !== slug && e.dialectId === found?.dialectId)
          .slice(0, 3);
        return (
          <EntryDetailView
            locale={activeLocale}
            t={t}
            entry={found}
            relatedEntries={related}
            onNavigate={navigate}
          />
        );
      }
      case 'dialects':
        return (
          <DialectsView
            locale={activeLocale}
            t={t}
            dialects={dialects}
            entries={entries}
            onNavigate={navigate}
          />
        );
      case 'datasets':
        return <DatasetsView t={t} datasets={datasets} entries={entries} />;
      case 'researchers':
        return <ResearchersView t={t} researchers={researchers} />;
      case 'assistant':
        return (
          <AssistantView
            locale={activeLocale}
            t={t}
            entries={entries}
            onNavigate={navigate}
          />
        );
      case 'contribute':
        return (
          <ContributeView
            t={t}
            dialects={dialects}
            mySubmissions={submissions.filter(
              (s) => !user || s.contributorUid === user.uid || isAdmin
            )}
            onSubmissionCreated={(rec) => setSubmissions((prev) => [rec, ...prev])}
          />
        );
      case 'about':
        return <AboutView t={t} />;
      case 'contact':
        return <ContactView t={t} />;
      case 'dashboard':
        return (
          <DashboardView
            locale={activeLocale}
            t={t}
            activeTab={parsed.route.tab}
            entries={entries}
            dialects={dialects}
            datasets={datasets}
            researchers={researchers}
            submissions={submissions}
            supportSettings={supportSettings}
            transparencySummary={transparencySummary}
            transparencyRecords={transparencyRecords}
            onNavigate={navigate}
            onEntryAdded={(entry) => setEntries((prev) => [entry, ...prev])}
            onEntryDeleted={(id) =>
              setEntries((prev) => prev.filter((item) => item.id !== id))
            }
            onSubmissionUpdated={(id, status) =>
              setSubmissions((prev) =>
                prev.map((item) => (item.id === id ? { ...item, status } : item))
              )
            }
            onSupportSettingsUpdated={(next) => setSupportSettings(next)}
            onTransparencySummaryUpdated={(next) => setTransparencySummary(next)}
            onTransparencyRecordCreated={(rec) =>
              setTransparencyRecords((prev) => [rec, ...prev])
            }
            onTransparencyRecordDeleted={(id) =>
              setTransparencyRecords((prev) => prev.filter((item) => item.id !== id))
            }
            onChangeLocale={changeLocale}
          />
        );
      case 'not-found':
      default:
        return (
          <div className="max-w-[800px] mx-auto px-6 py-20 space-y-4">
            <p className="text-xs uppercase tracking-widest text-[#9A3412]">404</p>
            <h1 className="font-serif text-3xl font-medium">Page not found</h1>
            <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
              Return to the multilingual archive home to browse dictionary entries and dialects.
            </p>
            <button
              type="button"
              onClick={() => navigate(`/${activeLocale}`)}
              className="px-4 py-2 text-sm font-medium rounded-md bg-[#9A3412] text-white"
            >
              Return Home
            </button>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F5EE] dark:bg-[#141210] text-[#1C1917] dark:text-[#F5F2EB]">
      <SiteHeader
        locale={activeLocale}
        t={t}
        route={parsed.route}
        onNavigate={navigate}
      />
      <UtilityRibbon
        locale={activeLocale}
        t={t}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onChangeLocale={changeLocale}
        onNavigate={navigate}
      />
      <main className="flex-1">{renderMain()}</main>
      <SiteFooter locale={activeLocale} t={t} onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <PlatformShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
