import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileUp,
  History,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { TranslationBundle } from '../../i18n';
import type {
  KnowledgeAuditLog,
  KnowledgeStatus,
  LanguageSource,
  LearningSubmission,
  PronunciationRecord,
  SearchAnalytic,
} from '../../types/database';
import type { DictionaryEntry, SubmissionRecord } from '../../types/dictionary';
import { useAuth } from '../../lib/auth/AuthContext';
import { FULANI_DIALECTS } from '../../lib/ai/languageEngine';
import {
  createLanguageSource,
  createLearningSubmission,
  deleteLanguageSource,
  fetchKnowledgeAuditLogs,
  fetchLanguageSources,
  fetchLearningKnowledgeForContext,
  fetchPronunciationRecords,
  fetchTopSearchAnalytics,
  moderateLearningSubmission,
  moderatePronunciationRecord,
} from '../../lib/firebase/learningRepository';
import { base64ToAudioBlob } from '../assistant/AssistantTypes';

interface GovernancePanelProps {
  mode: 'governance' | 'sources';
  t: TranslationBundle;
  entries: DictionaryEntry[];
  submissions: SubmissionRecord[];
}

export function GovernancePanel({
  mode,
  t,
  entries,
  submissions,
}: GovernancePanelProps) {
  const { user, isAdmin } = useAuth();
  const vs = t.assistant.voiceStudio;

  const [learningItems, setLearningItems] = useState<LearningSubmission[]>([]);
  const [pronunciations, setPronunciations] = useState<PronunciationRecord[]>([]);
  const [sources, setSources] = useState<LanguageSource[]>([]);
  const [auditLogs, setAuditLogs] = useState<KnowledgeAuditLog[]>([]);
  const [topSearches, setTopSearches] = useState<SearchAnalytic[]>([]);

  const [statusFilter, setStatusFilter] = useState<KnowledgeStatus | 'all'>('all');
  const [reviewNote, setReviewNote] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reference source form
  const [srcTitle, setSrcTitle] = useState('');
  const [srcAuthor, setSrcAuthor] = useState('');
  const [srcType, setSrcType] =
    useState<LanguageSource['sourceType']>('academic_lexicon');
  const [srcTier, setSrcTier] =
    useState<LanguageSource['reliabilityTier']>('scholarly');
  const [srcUrl, setSrcUrl] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchLearningKnowledgeForContext(isAdmin, user?.uid),
      fetchPronunciationRecords(isAdmin, user?.uid),
      fetchLanguageSources(),
      fetchKnowledgeAuditLogs(isAdmin, user?.uid),
      fetchTopSearchAnalytics(),
    ]).then(([learnRows, pronRows, srcRows, logRows, searchRows]) => {
      if (!active) return;
      setLearningItems(learnRows);
      setPronunciations(pronRows);
      setSources(srcRows);
      setAuditLogs(logRows);
      setTopSearches(searchRows);
    });
    return () => {
      active = false;
    };
  }, [isAdmin, user?.uid]);

  const counts = useMemo(() => {
    const wordsCount =
      entries.filter((e) => e.partOfSpeech !== 'phrase' && e.partOfSpeech !== 'proverb')
        .length + learningItems.filter((i) => i.entryType === 'word').length;
    const phrasesCount =
      entries.filter((e) => e.partOfSpeech === 'phrase' || e.partOfSpeech === 'proverb')
        .length + learningItems.filter((i) => i.entryType === 'phrase').length;
    const sentencesCount = learningItems.filter((i) => i.entryType === 'sentence').length;
    const pendingCount =
      submissions.filter((s) => s.status === 'pending').length +
      learningItems.filter(
        (i) => i.status === 'proposed' || i.status === 'under_review'
      ).length;
    const approvedCount =
      entries.length + learningItems.filter((i) => i.status === 'approved').length;
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recentCount = learningItems.filter(
      (i) => new Date(i.createdAt).getTime() >= cutoff
    ).length;
    return {
      wordsCount,
      phrasesCount,
      sentencesCount,
      pendingCount,
      approvedCount,
      recentCount,
    };
  }, [entries, submissions, learningItems]);

  const contributors = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of learningItems) {
      map.set(item.contributorName, (map.get(item.contributorName) ?? 0) + 1);
    }
    for (const s of submissions) {
      map.set(s.contributorName, (map.get(s.contributorName) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [learningItems, submissions]);

  const filteredLearning = useMemo(
    () =>
      statusFilter === 'all'
        ? learningItems
        : learningItems.filter((i) => i.status === statusFilter),
    [learningItems, statusFilter]
  );

  const handleModerate = async (
    sub: LearningSubmission,
    decision: KnowledgeStatus
  ) => {
    setError(null);
    setNotice(null);
    try {
      const updated = await moderateLearningSubmission({
        submission: sub,
        decision,
        reviewerNotes: reviewNote.trim() || undefined,
      });
      setLearningItems((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setReviewNote('');
      setNotice(`Updated "${sub.headword}" → ${decision}`);

      const token = await user?.getIdToken().catch(() => null);
      if (token) {
        void fetch('/api/admin/review', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            submissionId: sub.id,
            decision,
            reviewerNotes: reviewNote.trim() || undefined,
          }),
        }).catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to moderate item.');
    }
  };

  const handleModerateAudio = async (
    rec: PronunciationRecord,
    decision: KnowledgeStatus
  ) => {
    setError(null);
    try {
      await moderatePronunciationRecord(rec, decision);
      setPronunciations((prev) =>
        prev.map((p) => (p.id === rec.id ? { ...p, status: decision } : p))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update audio status.');
    }
  };

  const handleExport = (format: 'json' | 'csv') => {
    const combined = [
      ...entries.map((e) => ({
        id: e.id,
        headword: e.headword,
        dialectId: e.dialectId,
        partOfSpeech: e.partOfSpeech,
        ar: e.translations.ar,
        en: e.translations.en,
        fr: e.translations.fr,
        status: 'approved',
      })),
      ...learningItems.map((i) => ({
        id: i.id,
        headword: i.headword,
        dialectId: i.dialectId,
        partOfSpeech: i.partOfSpeech,
        ar: i.translations.ar,
        en: i.translations.en,
        fr: i.translations.fr,
        status: i.status,
      })),
    ];

    let content = '';
    let mime = 'application/json';
    if (format === 'json') {
      content = JSON.stringify(combined, null, 2);
    } else {
      mime = 'text/csv;charset=utf-8;';
      const header = 'id,headword,dialectId,partOfSpeech,ar,en,fr,status';
      const rows = combined.map((r) =>
        [r.id, r.headword, r.dialectId, r.partOfSpeech, r.ar, r.en, r.fr, r.status]
          .map((c) => `"${String(c || '').replace(/"/g, '""')}"`)
          .join(',')
      );
      content = [header, ...rows].join('\n');
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fulani-ai-knowledge.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      if (!Array.isArray(parsed)) {
        throw new Error('JSON file must be an array of vocabulary items.');
      }
      let imported = 0;
      for (const raw of parsed.slice(0, 25)) {
        const obj = raw as Record<string, unknown>;
        const headword = String(obj.headword ?? '').trim();
        if (!headword) continue;
        const dialectId = String(obj.dialectId ?? FULANI_DIALECTS[0].id);
        const created = await createLearningSubmission({
          entryType: 'word',
          headword,
          sourceLanguage: 'ff',
          pronunciationGuide: String(obj.pronunciationGuide ?? headword),
          partOfSpeech: 'noun',
          translations: {
            ar: String(obj.ar ?? obj.meaningAr ?? ''),
            en: String(obj.en ?? obj.meaningEn ?? headword),
            fr: String(obj.fr ?? obj.meaningFr ?? ''),
          },
          dialectId,
          dialectName:
            FULANI_DIALECTS.find((d) => d.id === dialectId)?.name ?? dialectId,
          sourceName: 'Bulk Admin Import',
          initialStatus: 'proposed',
        });
        setLearningItems((prev) => [created, ...prev]);
        imported += 1;
      }
      setNotice(`Imported ${imported} items into review queue.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk import failed.');
    }
  };

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcTitle.trim() || !srcAuthor.trim()) return;
    setError(null);
    try {
      const created = await createLanguageSource({
        title: srcTitle,
        author: srcAuthor,
        sourceType: srcType,
        reliabilityTier: srcTier,
        referenceUrl: srcUrl || undefined,
      });
      setSources((prev) => [created, ...prev]);
      setSrcTitle('');
      setSrcAuthor('');
      setSrcUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save reference source.');
    }
  };

  if (mode === 'sources') {
    return (
      <div className="space-y-6">
        <h2 className="font-serif text-2xl font-medium">{t.dashboard.sources}</h2>
        {error && <p className="text-xs text-red-700">{error}</p>}

        {isAdmin && (
          <form
            onSubmit={(e) => void handleCreateSource(e)}
            className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-5 space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
              <input
                type="text"
                placeholder="Source Title *"
                value={srcTitle}
                onChange={(e) => setSrcTitle(e.target.value)}
                className="px-3 py-2 rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
              />
              <input
                type="text"
                placeholder="Author / Elder / Institution *"
                value={srcAuthor}
                onChange={(e) => setSrcAuthor(e.target.value)}
                className="px-3 py-2 rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
              />
              <input
                type="url"
                placeholder="Reference URL (optional)"
                value={srcUrl}
                onChange={(e) => setSrcUrl(e.target.value)}
                className="px-3 py-2 rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <select
                value={srcType}
                onChange={(e) =>
                  setSrcType(e.target.value as LanguageSource['sourceType'])
                }
                className="px-3 py-2 rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
              >
                <option value="academic_lexicon">Academic Lexicon</option>
                <option value="field_recording">Field Recording</option>
                <option value="community_elder">Community Elder</option>
                <option value="manuscript">Manuscript</option>
                <option value="user_contribution">User Contribution</option>
              </select>
              <select
                value={srcTier}
                onChange={(e) =>
                  setSrcTier(e.target.value as LanguageSource['reliabilityTier'])
                }
                className="px-3 py-2 rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
              >
                <option value="scholarly">Scholarly</option>
                <option value="editorial">Editorial</option>
                <option value="community">Community</option>
                <option value="unverified">Unverified</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#9A3412] text-white font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Reference Source</span>
              </button>
            </div>
          </form>
        )}

        <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
          {sources.length === 0 ? (
            <p className="p-6 text-sm text-[#78716C]">No linguistic reference sources logged yet.</p>
          ) : (
            sources.map((src) => (
              <div key={src.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-serif font-medium">{src.title}</p>
                  <p className="text-xs text-[#78716C]">
                    {src.author} · {src.sourceType} · {src.reliabilityTier}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    aria-label={`Delete ${src.title}`}
                    onClick={() =>
                      void deleteLanguageSource(src.id).then(() =>
                        setSources((p) => p.filter((x) => x.id !== src.id))
                      )
                    }
                    className="text-[#78716C] hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-serif text-2xl font-medium">{t.dashboard.governance}</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => handleExport('json')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          {isAdmin && (
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#9A3412] text-white cursor-pointer">
              <FileUp className="w-3.5 h-3.5" />
              <span>Import JSON</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleBulkImportJson(e)}
                className="hidden"
              />
            </label>
          )}
        </div>
      </div>

      {notice && (
        <p className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </p>
      )}
      {error && (
        <p className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </p>
      )}

      {/* Analytics Counts */}
      <div className="grid grid-cols-2 md:grid-cols-6 border border-[#E2DDD2] dark:border-[#332E28] rounded-xl bg-white dark:bg-[#1E1B18] divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse divide-[#E2DDD2] dark:divide-[#332E28]">
        {[
          { label: 'Words', val: counts.wordsCount },
          { label: 'Phrases', val: counts.phrasesCount },
          { label: 'Sentences', val: counts.sentencesCount },
          { label: 'Pending Review', val: counts.pendingCount },
          { label: 'Approved', val: counts.approvedCount },
          { label: 'New (7d)', val: counts.recentCount },
        ].map((stat) => (
          <div key={stat.label} className="p-4 space-y-1">
            <p className="text-[11px] text-[#78716C]">{stat.label}</p>
            <p className="font-mono text-xl font-semibold tabular-nums">{stat.val}</p>
          </div>
        ))}
      </div>

      {/* Top Searches & Contributors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-5 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
            Top Searched Terms
          </h3>
          {topSearches.length === 0 ? (
            <p className="text-xs text-[#78716C]">No search telemetry recorded yet.</p>
          ) : (
            <div className="space-y-1.5 text-xs">
              {topSearches.slice(0, 6).map((s) => (
                <div key={s.id} className="flex justify-between">
                  <span className="font-mono">{s.queryText}</span>
                  <span className="text-[#78716C]">{s.searchCount}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-5 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
            Contributor Activity
          </h3>
          {contributors.length === 0 ? (
            <p className="text-xs text-[#78716C]">No contributors yet.</p>
          ) : (
            <div className="space-y-1.5 text-xs">
              {contributors.map((c) => (
                <div key={c.name} className="flex justify-between">
                  <span>{c.name}</span>
                  <span className="font-mono text-[#78716C]">{c.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Learning Submissions Moderation Queue */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-serif text-xl font-medium">
            Community Learning Submissions ({filteredLearning.length})
          </h3>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(
              [
                'all',
                'proposed',
                'under_review',
                'approved',
                'dialect_specific',
                'corrected',
                'disputed',
              ] as const
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md border ${
                  statusFilter === st
                    ? 'bg-[#9A3412] text-white border-[#9A3412]'
                    : 'border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {isAdmin && (
          <input
            type="text"
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            placeholder="Optional reviewer note applied to next moderation click..."
            className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
          />
        )}

        <div className="space-y-2.5">
          {filteredLearning.length === 0 ? (
            <p className="text-sm text-[#78716C]">No submissions in this filter.</p>
          ) : (
            filteredLearning.map((item) => (
              <div
                key={item.id}
                className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-sm">{item.headword}</span>
                    <span className="px-2 py-0.5 rounded bg-[#F4EFE6] dark:bg-[#26221E] font-mono text-[10px]">
                      {item.status}
                    </span>
                    <span className="text-[#78716C]">
                      {item.dialectName} · {item.sourceName} · {item.contributorName}
                    </span>
                  </div>
                  <p className="text-xs text-[#57534E] dark:text-[#C7C1B8]">
                    {item.translations.ar} · {item.translations.en} · {item.translations.fr}
                  </p>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleModerate(item, 'approved')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white"
                    >
                      <Check className="w-3 h-3" />
                      <span>{vs.statusApproved}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleModerate(item, 'dialect_specific')}
                      className="px-2.5 py-1 rounded border border-[#E2DDD2] dark:border-[#332E28]"
                    >
                      {vs.statusDialectSpecific}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleModerate(item, 'disputed')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-400 text-red-700 dark:text-red-300"
                    >
                      <X className="w-3 h-3" />
                      <span>{vs.statusDisputed}</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Pronunciation Clips Moderation */}
      {pronunciations.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-serif text-xl font-medium">
            Pronunciation Audio ({pronunciations.length})
          </h3>
          <div className="space-y-2">
            {pronunciations.slice(0, 10).map((rec) => (
              <div
                key={rec.id}
                className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold">{rec.headword}</span>
                  <span className="mx-2 text-[#78716C]">·</span>
                  <span>{rec.speakerName} ({rec.status})</span>
                </div>
                <div className="flex items-center gap-2">
                  {rec.audioBase64 && (
                    <button
                      type="button"
                      onClick={() => {
                        const url = URL.createObjectURL(
                          base64ToAudioBlob(rec.audioBase64!, rec.mimeType)
                        );
                        const a = new Audio(url);
                        a.onended = () => URL.revokeObjectURL(url);
                        void a.play();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#E2DDD2] dark:border-[#332E28]"
                    >
                      <Play className="w-3 h-3" />
                      <span>Play</span>
                    </button>
                  )}
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleModerateAudio(rec, 'approved')}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerateAudio(rec, 'disputed')}
                        className="px-2.5 py-1 rounded border border-red-400 text-red-700"
                      >
                        Dispute
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Immutable Audit History */}
      <div className="space-y-3">
        <h3 className="flex items-center gap-2 font-serif text-xl font-medium">
          <History className="w-4 h-4 text-[#9A3412]" />
          <span>Immutable Edit & Audit Log ({auditLogs.length})</span>
        </h3>
        <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-xl divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
          {auditLogs.length === 0 ? (
            <p className="p-4 text-xs text-[#78716C]">No audit events recorded yet.</p>
          ) : (
            auditLogs.slice(0, 15).map((log) => (
              <div key={log.id} className="p-3 flex flex-wrap justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono uppercase text-[#9A3412] dark:text-[#D97706]">
                    {log.action}
                  </span>{' '}
                  <span className="font-medium">{log.summary}</span>
                </div>
                <span className="text-[#78716C]">
                  {log.actorName} · {log.createdAt.slice(0, 10)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
