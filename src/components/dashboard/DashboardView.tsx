import React, { useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Check,
  Database,
  Globe2,
  LayoutDashboard,
  Plus,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { GovernancePanel } from './GovernancePanel';
import { DictionaryEntry, Locale, PartOfSpeech, SubmissionRecord } from '../../types/dictionary';
import { DatasetRelease, Dialect, ResearcherProfile } from '../../types/dialect';
import {
  PlatformSupportSettings,
  TransparencyRecord,
  TransparencyRecordType,
  TransparencySummary,
} from '../../types/database';
import { TranslationBundle } from '../../i18n';
import { DashboardTab } from '../layout/SiteHeader';
import { useAuth } from '../../lib/auth/AuthContext';
import {
  createTransparencyRecord,
  deleteTransparencyRecord,
  publishEntryFromDashboard,
  removeDictionaryEntry,
  reviewSubmission,
  savePlatformSupportSettings,
  saveTransparencySummary,
  seedFirestoreCatalogIfAdmin,
} from '../../lib/firebase/repository';
import {
  BLUEPRINT_LIMITS,
  validateSupportSettings,
  validateTransparencyRecord,
  validateTransparencySummary,
} from '../../lib/validation/entryValidation';

interface DashboardViewProps {
  locale: Locale;
  t: TranslationBundle;
  activeTab: DashboardTab;
  entries: DictionaryEntry[];
  dialects: Dialect[];
  datasets: DatasetRelease[];
  researchers: ResearcherProfile[];
  submissions: SubmissionRecord[];
  supportSettings: PlatformSupportSettings;
  transparencySummary: TransparencySummary;
  transparencyRecords: TransparencyRecord[];
  onNavigate: (path: string) => void;
  onEntryAdded: (entry: DictionaryEntry) => void;
  onEntryDeleted: (id: string) => void;
  onSubmissionUpdated: (id: string, status: 'approved' | 'rejected') => void;
  onSupportSettingsUpdated: (next: PlatformSupportSettings) => void;
  onTransparencySummaryUpdated: (next: TransparencySummary) => void;
  onTransparencyRecordCreated: (rec: TransparencyRecord) => void;
  onTransparencyRecordDeleted: (id: string) => void;
  onChangeLocale: (next: Locale) => void;
}

export function DashboardView({
  locale,
  t,
  activeTab,
  entries,
  dialects,
  datasets,
  researchers,
  submissions,
  supportSettings,
  transparencySummary,
  transparencyRecords,
  onNavigate,
  onEntryAdded,
  onEntryDeleted,
  onSubmissionUpdated,
  onSupportSettingsUpdated,
  onTransparencySummaryUpdated,
  onTransparencyRecordCreated,
  onTransparencyRecordDeleted,
  onChangeLocale,
}: DashboardViewProps) {
  const { user, isAdmin, signInWithGoogle } = useAuth();
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newHeadword, setNewHeadword] = useState('');
  const [newAjami, setNewAjami] = useState('');
  const [newIpa, setNewIpa] = useState('');
  const [newPos, setNewPos] = useState<PartOfSpeech>('noun');
  const [newNounClass, setNewNounClass] = useState('');
  const [newDialectId, setNewDialectId] = useState(dialects[0]?.id ?? 'pulaar-fuuta-tooro');
  const [newMeaningEn, setNewMeaningEn] = useState('');
  const [newMeaningAr, setNewMeaningAr] = useState('');
  const [newMeaningFr, setNewMeaningFr] = useState('');
  const [newExample, setNewExample] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const [bankNameInput, setBankNameInput] = useState(supportSettings.bankName);
  const [accountNumberInput, setAccountNumberInput] = useState(supportSettings.accountNumber);
  const [whatsappInput, setWhatsappInput] = useState(supportSettings.whatsappNumber);

  const [hasPublishedTotalInput, setHasPublishedTotalInput] = useState(
    transparencySummary.hasPublishedTotal
  );
  const [totalAmountInput, setTotalAmountInput] = useState(
    String(transparencySummary.totalAmount)
  );
  const [currencyInput, setCurrencyInput] = useState(transparencySummary.currency);
  const [notesInput, setNotesInput] = useState(transparencySummary.notes ?? '');

  const [recordTypeInput, setRecordTypeInput] = useState<TransparencyRecordType>('allocation');
  const [recordTitleInput, setRecordTitleInput] = useState('');
  const [recordCategoryInput, setRecordCategoryInput] = useState('');
  const [recordAmountInput, setRecordAmountInput] = useState('');
  const [recordStatusInput, setRecordStatusInput] = useState('');
  const [recordSummaryInput, setRecordSummaryInput] = useState('');

  const tabs: { id: DashboardTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: t.dashboard.overview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'entries', label: t.dashboard.entries, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'submissions', label: t.dashboard.submissions, icon: <Plus className="w-4 h-4" /> },
    { id: 'governance', label: t.dashboard.governance, icon: <ShieldAlert className="w-4 h-4" /> },
    { id: 'sources', label: t.dashboard.sources, icon: <BookMarked className="w-4 h-4" /> },
    { id: 'contributors', label: t.dashboard.contributors, icon: <Users className="w-4 h-4" /> },
    { id: 'datasets', label: t.dashboard.datasets, icon: <Database className="w-4 h-4" /> },
    { id: 'dialects', label: t.dashboard.dialects, icon: <Globe2 className="w-4 h-4" /> },
    { id: 'transparency', label: t.dashboard.transparency, icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'settings', label: t.dashboard.settings, icon: <Settings className="w-4 h-4" /> },
  ];

  const handleSeedSync = async () => {
    setActionError(null);
    try {
      const count = await seedFirestoreCatalogIfAdmin();
      setSyncMessage(`Synced ${count} archival records to Cloud Firestore.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to sync seed catalog.');
    }
  };

  const handlePublishEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!newHeadword.trim() || !newMeaningEn.trim()) {
      setActionError('Headword and English meaning are required.');
      return;
    }
    const dialectObj = dialects.find((d) => d.id === newDialectId) ?? dialects[0];
    try {
      const created = await publishEntryFromDashboard({
        headword: newHeadword,
        ajami: newAjami,
        ipa: newIpa || `/${newHeadword.toLowerCase()}/`,
        partOfSpeech: newPos,
        nounClass: newNounClass,
        dialectId: dialectObj.id,
        dialectName: dialectObj.name,
        meaningEn: newMeaningEn,
        meaningAr: newMeaningAr || newMeaningEn,
        meaningFr: newMeaningFr || newMeaningEn,
        exampleFulfulde: newExample || newHeadword,
        exampleTranslation: newMeaningEn,
      });
      onEntryAdded(created);
      setNewHeadword('');
      setNewAjami('');
      setNewIpa('');
      setNewMeaningEn('');
      setNewMeaningAr('');
      setNewMeaningFr('');
      setNewExample('');
      setShowAddForm(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to publish entry.');
    }
  };

  const handleDeleteEntry = async (id: string) => {
    setActionError(null);
    try {
      await removeDictionaryEntry(id);
      onEntryDeleted(id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove entry.');
    }
  };

  const handleReview = async (sub: SubmissionRecord, decision: 'approved' | 'rejected') => {
    setActionError(null);
    try {
      await reviewSubmission(sub.id, decision);
      onSubmissionUpdated(sub.id, decision);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update submission.');
    }
  };

  const handleSaveSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setSyncMessage(null);
    const check = validateSupportSettings({
      bankName: bankNameInput,
      accountNumber: accountNumberInput,
      whatsappNumber: whatsappInput,
    });
    if (!check.valid) {
      setActionError(Object.values(check.errors)[0] ?? 'Invalid support details.');
      return;
    }
    try {
      const saved = await savePlatformSupportSettings({
        bankName: bankNameInput,
        accountNumber: accountNumberInput,
        whatsappNumber: whatsappInput,
      });
      onSupportSettingsUpdated(saved);
      setSyncMessage('Support bank account and WhatsApp contact updated in Firestore.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save support settings.');
    }
  };

  const handleSaveSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setSyncMessage(null);
    const parsedAmount = Number(totalAmountInput);
    const check = validateTransparencySummary({
      hasPublishedTotal: hasPublishedTotalInput,
      totalAmount: parsedAmount,
      currency: currencyInput,
      notes: notesInput,
    });
    if (!check.valid) {
      setActionError(Object.values(check.errors)[0] ?? 'Invalid transparency summary.');
      return;
    }
    try {
      const saved = await saveTransparencySummary({
        hasPublishedTotal: hasPublishedTotalInput,
        totalAmount: parsedAmount,
        currency: currencyInput,
        notes: notesInput,
      });
      onTransparencySummaryUpdated(saved);
      setSyncMessage('Transparency summary saved to Cloud Firestore.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save transparency summary.');
    }
  };

  const handleCreateTransparencyRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setSyncMessage(null);
    const check = validateTransparencyRecord({
      recordType: recordTypeInput,
      title: recordTitleInput,
      categoryOrPhase: recordCategoryInput,
      amountLabel: recordAmountInput,
      statusLabel: recordStatusInput,
      summary: recordSummaryInput,
    });
    if (!check.valid) {
      setActionError(Object.values(check.errors)[0] ?? 'Invalid transparency record.');
      return;
    }
    try {
      const created = await createTransparencyRecord({
        recordType: recordTypeInput,
        title: recordTitleInput,
        categoryOrPhase: recordCategoryInput,
        amountLabel: recordAmountInput,
        statusLabel: recordStatusInput,
        summary: recordSummaryInput,
        published: true,
      });
      onTransparencyRecordCreated(created);
      setRecordTitleInput('');
      setRecordCategoryInput('');
      setRecordAmountInput('');
      setRecordStatusInput('');
      setRecordSummaryInput('');
      setSyncMessage('Published verified transparency record to Firestore.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create transparency record.');
    }
  };

  const handleDeleteTransparencyRecord = async (id: string) => {
    setActionError(null);
    try {
      await deleteTransparencyRecord(id);
      onTransparencyRecordDeleted(id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete record.');
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto flex flex-col lg:flex-row min-h-[75vh]">
      {/* Workspace Sidebar (240px) */}
      <aside className="w-full lg:w-[240px] shrink-0 border-b lg:border-b-0 lg:border-e border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] p-4 space-y-1">
        <p className="px-3 py-2 text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
          {t.dashboard.title}
        </p>
        <nav aria-label="Dashboard navigation" className="flex lg:flex-col gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const path = tab.id === 'overview' ? '/dashboard' : `/dashboard/${tab.id}`;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(path)}
                className={`flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#EFEAE0] dark:bg-[#26221E] text-[#1C1917] dark:text-[#F5F2EB]'
                    : 'text-[#57534E] dark:text-[#C7C1B8] hover:bg-[#F8F5EE] dark:hover:bg-[#141210]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 p-6 lg:p-10 space-y-8 min-w-0">
        {/* Contextual Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2DDD2] dark:border-[#332E28] pb-4">
          <div className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
            <span>{t.dashboard.title}</span>
            <span className="mx-2">/</span>
            <span className="font-medium text-[#1C1917] dark:text-[#F5F2EB] capitalize">
              {activeTab}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {!user ? (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-4 py-2 text-xs font-medium rounded-md bg-[#9A3412] text-white hover:bg-[#7C2D12] whitespace-nowrap"
              >
                Sign in to moderate
              </button>
            ) : isAdmin ? (
              <button
                type="button"
                onClick={() => void handleSeedSync()}
                className="px-4 py-2 text-xs font-medium rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] hover:bg-[#EFEAE0] whitespace-nowrap"
              >
                Sync Seed Catalog to Firestore
              </button>
            ) : (
              <span className="text-xs text-[#78716C] dark:text-[#9C958B]">
                Signed in as Contributor ({user.email})
              </span>
            )}
          </div>
        </div>

        {syncMessage && (
          <div className="p-3 rounded-md bg-[#F0FDF4] dark:bg-[#14532D]/30 border border-[#BBF7D0] text-xs text-[#166534] dark:text-[#BBF7D0]">
            {syncMessage}
          </div>
        )}
        {actionError && (
          <div className="p-3 rounded-md bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 border border-[#FECACA] text-xs text-[#991B1B] dark:text-[#FECACA]">
            {actionError}
          </div>
        )}

        {/* TAB: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E2DDD2] dark:border-[#332E28] rounded-lg bg-white dark:bg-[#1E1B18] divide-y lg:divide-y-0 lg:divide-x divide-[#E2DDD2] dark:divide-[#332E28]">
              <div className="p-5 space-y-1">
                <p className="text-xs text-[#78716C] dark:text-[#9C958B]">Published Entries</p>
                <p className="font-mono text-2xl font-semibold tabular-nums">{entries.length}</p>
              </div>
              <div className="p-5 space-y-1">
                <p className="text-xs text-[#78716C] dark:text-[#9C958B]">Pending Submissions</p>
                <p className="font-mono text-2xl font-semibold tabular-nums">
                  {submissions.filter((s) => s.status === 'pending').length}
                </p>
              </div>
              <div className="p-5 space-y-1">
                <p className="text-xs text-[#78716C] dark:text-[#9C958B]">Active Dialects</p>
                <p className="font-mono text-2xl font-semibold tabular-nums">{dialects.length}</p>
              </div>
              <div className="p-5 space-y-1">
                <p className="text-xs text-[#78716C] dark:text-[#9C958B]">Open Datasets</p>
                <p className="font-mono text-2xl font-semibold tabular-nums">{datasets.length}</p>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-4">
              <h2 className="font-serif text-xl font-medium">Recent Submissions Queue</h2>
              {submissions.length === 0 ? (
                <p className="text-sm text-[#78716C]">No submissions currently in queue.</p>
              ) : (
                <div className="divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
                  {submissions.slice(0, 5).map((sub) => (
                    <div
                      key={sub.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-4 text-sm"
                    >
                      <div>
                        <span className="font-serif font-medium">{sub.headword}</span>
                        <span className="text-xs text-[#78716C] mx-2">·</span>
                        <span className="text-xs text-[#57534E] dark:text-[#C7C1B8]">
                          {sub.meaningEn}
                        </span>
                      </div>
                      <span className="font-mono text-xs capitalize text-[#78716C]">
                        {sub.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: ENTRIES */}
        {activeTab === 'entries' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-serif text-2xl font-medium">Lexicon Entries</h2>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAddForm((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-[#9A3412] text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showAddForm ? 'Cancel' : 'New Entry'}</span>
                </button>
              )}
            </div>

            {showAddForm && isAdmin && (
              <form
                onSubmit={(e) => void handlePublishEntry(e)}
                className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-4"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <input
                    type="text"
                    placeholder="Headword *"
                    value={newHeadword}
                    onChange={(e) => setNewHeadword(e.target.value)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                  <input
                    type="text"
                    dir="rtl"
                    placeholder="Ajami script"
                    value={newAjami}
                    onChange={(e) => setNewAjami(e.target.value)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                  <input
                    type="text"
                    placeholder="IPA e.g. /nagge/"
                    value={newIpa}
                    onChange={(e) => setNewIpa(e.target.value)}
                    className="px-3 py-2 text-sm font-mono rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                  <select
                    value={newDialectId}
                    onChange={(e) => setNewDialectId(e.target.value)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  >
                    {dialects.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newPos}
                    onChange={(e) => setNewPos(e.target.value as PartOfSpeech)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  >
                    {BLUEPRINT_LIMITS.VALID_POS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Noun class (e.g. nge)"
                    value={newNounClass}
                    onChange={(e) => setNewNounClass(e.target.value)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <input
                    type="text"
                    placeholder="English meaning *"
                    value={newMeaningEn}
                    onChange={(e) => setNewMeaningEn(e.target.value)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                  <input
                    type="text"
                    dir="rtl"
                    placeholder="Arabic meaning"
                    value={newMeaningAr}
                    onChange={(e) => setNewMeaningAr(e.target.value)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                  <input
                    type="text"
                    placeholder="French meaning"
                    value={newMeaningFr}
                    onChange={(e) => setNewMeaningFr(e.target.value)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Example sentence in Fulfulde"
                  value={newExample}
                  onChange={(e) => setNewExample(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium rounded-md bg-[#9A3412] text-white"
                  >
                    Publish Entry
                  </button>
                </div>
              </form>
            )}

            <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2DDD2] dark:border-[#332E28] text-xs uppercase tracking-wider text-[#78716C] dark:text-[#9C958B]">
                  <tr>
                    <th className="py-3 px-4">Headword</th>
                    <th className="py-3 px-4">IPA</th>
                    <th className="py-3 px-4">Dialect</th>
                    <th className="py-3 px-4">English</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
                  {entries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#F8F5EE]/60 dark:hover:bg-[#141210]/40">
                      <td className="py-2.5 px-4 font-serif font-medium">{entry.headword}</td>
                      <td className="py-2.5 px-4 font-mono text-xs text-[#78716C]">{entry.ipa}</td>
                      <td className="py-2.5 px-4 text-xs">{entry.dialectName}</td>
                      <td className="py-2.5 px-4 text-xs text-[#57534E] dark:text-[#C7C1B8]">
                        {entry.translations.en}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/${locale}/dictionary/${entry.slug}`)}
                            className="text-xs text-[#9A3412] dark:text-[#D97706] hover:underline"
                          >
                            Open
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              aria-label={`Delete ${entry.headword}`}
                              onClick={() => void handleDeleteEntry(entry.id)}
                              className="text-[#78716C] hover:text-[#DC2626]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: SUBMISSIONS */}
        {activeTab === 'submissions' && (
          <div className="space-y-6">
            <h2 className="font-serif text-2xl font-medium">Editorial Review Queue</h2>
            {submissions.length === 0 ? (
              <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-8 text-center space-y-2">
                <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
                  No community submissions to review yet.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {submissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-[#78716C]">
                        <span>{sub.dialectId}</span>
                        <span>·</span>
                        <span>{sub.partOfSpeech}</span>
                        <span>·</span>
                        <span>By {sub.contributorName}</span>
                      </div>
                      <h3 className="font-serif text-lg font-medium">{sub.headword}</h3>
                      <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">{sub.meaningEn}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs uppercase mr-2 text-[#78716C]">
                        {sub.status}
                      </span>
                      {isAdmin && sub.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            aria-label={`Approve ${sub.headword}`}
                            onClick={() => void handleReview(sub, 'approved')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-[#16A34A] text-white"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Reject ${sub.headword}`}
                            onClick={() => void handleReview(sub, 'rejected')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-[#DC2626] text-[#DC2626]"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: LEARNING GOVERNANCE & REFERENCE SOURCES */}
        {(activeTab === 'governance' || activeTab === 'sources') && (
          <GovernancePanel
            mode={activeTab}
            t={t}
            entries={entries}
            submissions={submissions}
          />
        )}

        {/* TAB: CONTRIBUTORS */}
        {activeTab === 'contributors' && (
          <div className="space-y-4">
            <h2 className="font-serif text-2xl font-medium">Verified Researchers &amp; Editors</h2>
            <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
              {researchers.map((r) => (
                <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-serif font-medium">{r.name}</p>
                    <p className="text-xs text-[#78716C]">{r.affiliation}</p>
                  </div>
                  <p className="font-mono text-xs tabular-nums text-[#57534E] dark:text-[#C7C1B8]">
                    {r.publicationsCount} publications
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: DATASETS */}
        {activeTab === 'datasets' && (
          <div className="space-y-4">
            <h2 className="font-serif text-2xl font-medium">Managed Corpora</h2>
            <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
              {datasets.map((ds) => (
                <div key={ds.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-serif font-medium">{ds.title}</p>
                    <p className="text-xs text-[#78716C]">
                      {ds.version} · {ds.license}
                    </p>
                  </div>
                  <p className="font-mono text-xs tabular-nums">
                    {ds.recordCount.toLocaleString()} records ({ds.sizeLabel})
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: DIALECTS */}
        {activeTab === 'dialects' && (
          <div className="space-y-4">
            <h2 className="font-serif text-2xl font-medium">Dialect Registry</h2>
            <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
              {dialects.map((d) => (
                <div key={d.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-serif font-medium">{d.name}</p>
                    <p className="text-xs text-[#78716C]">
                      {d.region} · {d.countries.join(', ')}
                    </p>
                  </div>
                  <p className="font-mono text-xs tabular-nums">{d.speakersEstimate}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: TRANSPARENCY & SUPPORT */}
        {activeTab === 'transparency' && (
          <div className="space-y-8">
            <div className="space-y-1">
              <h2 className="font-serif text-2xl font-medium">{t.dashboard.transparency}</h2>
              <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
                {t.landing.transparency.subtitle}
              </p>
            </div>

            {!isAdmin && (
              <div
                dir="ltr"
                className="bg-[#EFEAE0] dark:bg-[#26221E] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-5 text-sm text-[#57534E] dark:text-[#C7C1B8]"
              >
                Sign in with an administrator account to edit bank settings or publish official transparency figures.
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Bank & WhatsApp Support Settings */}
              <form
                onSubmit={(e) => void handleSaveSupport(e)}
                className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-4"
              >
                <h3 className="font-serif text-lg font-medium">{t.landing.support.title}</h3>
                <div className="space-y-3">
                  <div>
                    <label htmlFor="support-bank" className="block text-xs font-medium mb-1">
                      {t.landing.support.bankLabel}
                    </label>
                    <input
                      id="support-bank"
                      type="text"
                      value={bankNameInput}
                      onChange={(e) => setBankNameInput(e.target.value)}
                      disabled={!isAdmin}
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210] disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label htmlFor="support-account" className="block text-xs font-medium mb-1">
                      {t.landing.support.accountLabel}
                    </label>
                    <input
                      id="support-account"
                      type="text"
                      dir="ltr"
                      value={accountNumberInput}
                      onChange={(e) => setAccountNumberInput(e.target.value)}
                      disabled={!isAdmin}
                      className="w-full px-3 py-2 text-sm font-mono rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210] disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label htmlFor="support-whatsapp" className="block text-xs font-medium mb-1">
                      {t.landing.support.whatsappLabel}
                    </label>
                    <input
                      id="support-whatsapp"
                      type="text"
                      dir="ltr"
                      value={whatsappInput}
                      onChange={(e) => setWhatsappInput(e.target.value)}
                      disabled={!isAdmin}
                      className="w-full px-3 py-2 text-sm font-mono rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210] disabled:opacity-60"
                    />
                  </div>
                </div>
                {isAdmin && (
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium rounded-md bg-[#9A3412] text-white hover:bg-[#7C2D12]"
                  >
                    Save Support Details
                  </button>
                )}
              </form>

              {/* Verified Financial Summary */}
              <form
                onSubmit={(e) => void handleSaveSummary(e)}
                className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-4"
              >
                <h3 className="font-serif text-lg font-medium">{t.landing.transparency.totalLabel}</h3>
                <label dir="ltr" className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={hasPublishedTotalInput}
                    onChange={(e) => setHasPublishedTotalInput(e.target.checked)}
                    disabled={!isAdmin}
                  />
                  <span>Publish verified contribution total on public page</span>
                </label>

                <div dir="ltr" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="summary-total" className="block text-xs font-medium mb-1">
                      Verified Total Amount
                    </label>
                    <input
                      id="summary-total"
                      type="number"
                      min={0}
                      step="any"
                      value={totalAmountInput}
                      onChange={(e) => setTotalAmountInput(e.target.value)}
                      disabled={!isAdmin}
                      className="w-full px-3 py-2 text-sm font-mono rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210] disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label htmlFor="summary-currency" className="block text-xs font-medium mb-1">
                      Currency
                    </label>
                    <input
                      id="summary-currency"
                      type="text"
                      value={currencyInput}
                      onChange={(e) => setCurrencyInput(e.target.value)}
                      disabled={!isAdmin}
                      className="w-full px-3 py-2 text-sm font-mono rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210] disabled:opacity-60"
                    />
                  </div>
                </div>

                <div dir="ltr">
                  <label htmlFor="summary-notes" className="block text-xs font-medium mb-1">
                    Official Notes (optional)
                  </label>
                  <textarea
                    id="summary-notes"
                    rows={2}
                    value={notesInput}
                    onChange={(e) => setNotesInput(e.target.value)}
                    disabled={!isAdmin}
                    className="w-full px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210] disabled:opacity-60"
                  />
                </div>

                {isAdmin && (
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium rounded-md bg-[#1E3A8A] text-white hover:bg-[#1E40AF]"
                  >
                    Update Financial Summary
                  </button>
                )}
              </form>
            </div>

            {/* Publish Transparency Record (Allocation / Milestone / Report) */}
            {isAdmin && (
              <form
                dir="ltr"
                onSubmit={(e) => void handleCreateTransparencyRecord(e)}
                className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-4"
              >
                <h3 className="font-serif text-lg font-medium">
                  Publish Disbursement, Milestone, or Periodic Report
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <select
                    value={recordTypeInput}
                    onChange={(e) => setRecordTypeInput(e.target.value as TransparencyRecordType)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  >
                    <option value="allocation">Allocation / Expense</option>
                    <option value="milestone">Execution Milestone</option>
                    <option value="report">Periodic Report</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Title *"
                    value={recordTitleInput}
                    onChange={(e) => setRecordTitleInput(e.target.value)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                  <input
                    type="text"
                    placeholder="Category or Phase *"
                    value={recordCategoryInput}
                    onChange={(e) => setRecordCategoryInput(e.target.value)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                  <input
                    type="text"
                    placeholder="Status label * (e.g. Verified)"
                    value={recordStatusInput}
                    onChange={(e) => setRecordStatusInput(e.target.value)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Amount label (optional)"
                    value={recordAmountInput}
                    onChange={(e) => setRecordAmountInput(e.target.value)}
                    className="px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                  <input
                    type="text"
                    placeholder="Verified summary details *"
                    value={recordSummaryInput}
                    onChange={(e) => setRecordSummaryInput(e.target.value)}
                    className="md:col-span-2 px-3 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium rounded-md bg-[#9A3412] text-white hover:bg-[#7C2D12]"
                  >
                    Publish Verified Record
                  </button>
                </div>
              </form>
            )}

            {/* Published Records Ledger */}
            <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
              {transparencyRecords.length === 0 ? (
                <div className="p-6 text-sm text-[#78716C] dark:text-[#9C958B]">
                  {t.landing.transparency.unpublishedBody}
                </div>
              ) : (
                transparencyRecords.map((rec) => (
                  <div key={rec.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-mono uppercase text-[#9A3412] dark:text-[#D97706]">
                        {rec.recordType} · {rec.categoryOrPhase} · {rec.statusLabel}
                      </p>
                      <p className="font-serif font-medium">{rec.title}</p>
                      <p className="text-xs text-[#57534E] dark:text-[#C7C1B8]">{rec.summary}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      {rec.amountLabel && (
                        <span className="font-mono text-xs tabular-nums">{rec.amountLabel}</span>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteTransparencyRecord(rec.id)}
                          aria-label={`Delete ${rec.title}`}
                          className="text-[#78716C] hover:text-[#DC2626]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB: SETTINGS */}
        {activeTab === 'settings' && (
          <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-6 max-w-xl">
            <h2 className="font-serif text-2xl font-medium">Workspace Preferences</h2>
            <div className="space-y-2">
              <label htmlFor="pref-locale" className="block text-xs font-medium">
                Default Interface Language
              </label>
              <select
                id="pref-locale"
                value={locale}
                onChange={(e) => onChangeLocale(e.target.value as Locale)}
                className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
              >
                <option value="ar">العربية (RTL)</option>
                <option value="en">English (LTR)</option>
                <option value="fr">Français (LTR)</option>
                <option value="ff">Fulfulde / Pulaar (LTR)</option>
              </select>
            </div>
            <div className="pt-4 border-t border-[#E2DDD2] dark:border-[#332E28] text-xs text-[#78716C] space-y-1">
              <p>Account: {user ? user.email : 'Guest mode (read-only)'}</p>
              <p>Role: {isAdmin ? 'Editorial Administrator' : user ? 'Contributor' : 'Public Visitor'}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
