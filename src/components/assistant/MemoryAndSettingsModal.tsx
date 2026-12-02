import React, { useMemo, useState } from 'react';
import {
  Brain,
  Check,
  Edit3,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { TranslationBundle } from '../../i18n';
import type {
  DialectAnnotation,
  LearningSubmission,
  TrainedLexeme,
  VoiceLanguage,
} from '../../types/database';
import {
  AssistantLanguageOrAuto,
  AssistantTargetLanguage,
  AssistantTaskMode,
  FULANI_DIALECTS,
  VerifiedLexemeRecord,
  hybridKnowledgeSearch,
} from '../../lib/ai/languageEngine';
import {
  ALLOWED_TTS_VOICES,
  SpeechLanguageCapability,
  TtsVoiceName,
} from '../../lib/ai/speechAdapters';
import { validateTrainedLexemeInput } from '../../lib/validation/voiceValidation';
import { detectTextDirection } from './AssistantTypes';
import { PronunciationRecorderWidget } from './PronunciationRecorderWidget';

interface MemoryAndSettingsModalProps {
  openTab: 'memory' | 'settings' | null;
  onClose: () => void;
  onSwitchTab: (tab: 'memory' | 'settings') => void;
  t: TranslationBundle;
  selectedDialect: string;
  onChangeDialect: (d: string) => void;
  sourceLanguage: AssistantLanguageOrAuto;
  onChangeSourceLanguage: (l: AssistantLanguageOrAuto) => void;
  targetLanguage: AssistantTargetLanguage;
  onChangeTargetLanguage: (l: AssistantTargetLanguage) => void;
  taskMode: AssistantTaskMode;
  onChangeTaskMode: (m: AssistantTaskMode) => void;
  autoSpeak: boolean;
  onChangeAutoSpeak: (v: boolean) => void;
  ttsVoice: TtsVoiceName;
  onChangeTtsVoice: (v: TtsVoiceName) => void;
  capabilities: SpeechLanguageCapability[];
  lexiconEntries: VerifiedLexemeRecord[];
  trainedLexemes: TrainedLexeme[];
  learningSubmissions: LearningSubmission[];
  dialectAnnotations: DialectAnnotation[];
  onPlaySpeech: (id: string, text: string, lang?: VoiceLanguage, slow?: boolean) => Promise<void>;
  onSearchLogged: (query: string) => void;
  onSaveSubmissionDirect: (payload: {
    headword: string;
    pronunciationGuide: string;
    ipa?: string;
    ajami?: string;
    partOfSpeech: TrainedLexeme['partOfSpeech'];
    translations: { ar: string; en: string; fr: string };
    exampleSentence?: string;
    usageContext?: string;
    dialectId: string;
  }) => Promise<void>;
  onCorrectSubmission: (
    sub: LearningSubmission,
    patch: { headword: string; translations: { ar: string; en: string; fr: string } }
  ) => Promise<void>;
  onBoostTrained: (item: TrainedLexeme) => Promise<void>;
  onDeleteTrained: (id: string) => Promise<void>;
  onSaveAnnotation: (term: string, note: string) => Promise<void>;
}

export function MemoryAndSettingsModal({
  openTab,
  onClose,
  onSwitchTab,
  t,
  selectedDialect,
  onChangeDialect,
  sourceLanguage,
  onChangeSourceLanguage,
  targetLanguage,
  onChangeTargetLanguage,
  taskMode,
  onChangeTaskMode,
  autoSpeak,
  onChangeAutoSpeak,
  ttsVoice,
  onChangeTtsVoice,
  capabilities,
  lexiconEntries,
  trainedLexemes,
  learningSubmissions,
  dialectAnnotations,
  onPlaySpeech,
  onSearchLogged,
  onSaveSubmissionDirect,
  onCorrectSubmission,
  onBoostTrained,
  onDeleteTrained,
  onSaveAnnotation,
}: MemoryAndSettingsModalProps) {
  const vs = t.assistant.voiceStudio;
  const [searchQuery, setSearchQuery] = useState('');
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editHeadword, setEditHeadword] = useState('');
  const [editAr, setEditAr] = useState('');
  const [editEn, setEditEn] = useState('');
  const [editFr, setEditFr] = useState('');

  // Quick teach form
  const [headword, setHeadword] = useState('');
  const [pronunciation, setPronunciation] = useState('');
  const [ipa, setIpa] = useState('');
  const [ajami, setAjami] = useState('');
  const [pos, setPos] = useState<TrainedLexeme['partOfSpeech']>('noun');
  const [meaningAr, setMeaningAr] = useState('');
  const [meaningEn, setMeaningEn] = useState('');
  const [meaningFr, setMeaningFr] = useState('');
  const [example, setExample] = useState('');
  const [context, setContext] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [annTerm, setAnnTerm] = useState('');
  const [annNote, setAnnNote] = useState('');
  const [annSaved, setAnnSaved] = useState(false);

  const hybridResults = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    return hybridKnowledgeSearch({
      queryText: q,
      extraEntries: lexiconEntries,
      preferredDialectId: selectedDialect,
      limit: 8,
    });
  }, [searchQuery, lexiconEntries, selectedDialect]);

  if (!openTab) return null;

  const handleAutoFill = async () => {
    if (!headword.trim()) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/train/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawInput: headword.trim(),
          dialectId: selectedDialect,
          lexiconEntries: lexiconEntries.slice(0, 30),
        }),
      });
      const data = (await res.json()) as {
        headword?: string;
        pronunciationGuide?: string;
        ipa?: string;
        ajami?: string;
        partOfSpeech?: TrainedLexeme['partOfSpeech'];
        translations?: { ar?: string; en?: string; fr?: string };
        exampleSentence?: string;
        usageContext?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Analysis failed.');
      if (data.headword) setHeadword(data.headword);
      if (data.pronunciationGuide) setPronunciation(data.pronunciationGuide);
      if (data.ipa) setIpa(data.ipa);
      if (data.ajami) setAjami(data.ajami);
      if (data.partOfSpeech) setPos(data.partOfSpeech);
      if (data.translations?.ar) setMeaningAr(data.translations.ar);
      if (data.translations?.en) setMeaningEn(data.translations.en);
      if (data.translations?.fr) setMeaningFr(data.translations.fr);
      if (data.exampleSentence) setExample(data.exampleSentence);
      if (data.usageContext) setContext(data.usageContext);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze word.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    const v = validateTrainedLexemeInput({
      headword,
      ajami,
      ipa,
      pronunciationGuide: pronunciation || headword,
      partOfSpeech: pos,
      dialectId: selectedDialect,
      translations: { ar: meaningAr, en: meaningEn, fr: meaningFr },
      exampleSentence: example,
      usageContext: context,
      trainingWeight: 1.5,
    });
    if (!v.valid) {
      setError(v.error || 'Please check the vocabulary fields.');
      return;
    }
    setSaving(true);
    try {
      await onSaveSubmissionDirect({
        headword: v.headword,
        pronunciationGuide: v.pronunciationGuide,
        ipa: v.ipa,
        ajami: v.ajami,
        partOfSpeech: v.partOfSpeech,
        translations: v.translations,
        exampleSentence: v.exampleSentence,
        usageContext: v.usageContext,
        dialectId: selectedDialect,
      });
      setHeadword('');
      setPronunciation('');
      setIpa('');
      setAjami('');
      setMeaningAr('');
      setMeaningEn('');
      setMeaningFr('');
      setExample('');
      setContext('');
      setNotice(vs.trainSavedNotice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={openTab === 'memory' ? vs.memoryDrawer : vs.settingsDrawer}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] shadow-2xl overflow-hidden text-[#1C1917] dark:text-[#F5F2EB]">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#141210] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSwitchTab('memory')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
                openTab === 'memory'
                  ? 'bg-[#9A3412] dark:bg-[#D97706] text-white'
                  : 'text-[#57534E] dark:text-[#C7C1B8] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]'
              }`}
            >
              <Brain className="w-3.5 h-3.5" />
              <span>{vs.memoryDrawer}</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('settings')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
                openTab === 'settings'
                  ? 'bg-[#9A3412] dark:bg-[#D97706] text-white'
                  : 'text-[#57534E] dark:text-[#C7C1B8] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{vs.settingsDrawer}</span>
            </button>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#57534E] dark:text-[#C7C1B8] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {openTab === 'memory' ? (
            <>
              {/* Hybrid Search */}
              <div className="space-y-2.5">
                <label
                  htmlFor="hybrid-knowledge-search"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#C7C1B8]"
                >
                  {vs.searchKnowledgeLabel}
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 absolute top-2.5 start-3 text-[#78716C]" />
                  <input
                    id="hybrid-knowledge-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      if (val.trim().length >= 3) onSearchLogged(val.trim());
                    }}
                    placeholder={t.dictionary.searchPlaceholder}
                    className="w-full ps-9 pe-3 py-2 rounded-xl bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-sm focus:outline-none focus:border-[#9A3412]"
                  />
                </div>
                {hybridResults.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {hybridResults.map(({ entry: res }) => (
                      <div
                        key={res.id}
                        className="rounded-xl bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span dir="ltr" className="font-mono text-sm font-semibold">
                              {res.headword}
                            </span>
                            <span className="px-1.5 py-0.5 text-[10px] rounded bg-[#F4EFE6] dark:bg-[#26221E] text-[#57534E] dark:text-[#C7C1B8]">
                              {res.knowledgeStatus || res.sourceType || 'core'}
                            </span>
                          </div>
                          <p className="text-xs text-[#57534E] dark:text-[#C7C1B8]">
                            {res.translations.ar} · {res.translations.en} · {res.translations.fr}
                          </p>
                        </div>
                        <PronunciationRecorderWidget
                          compact
                          targetId={res.id}
                          headword={res.headword}
                          dialectId={res.dialectId || selectedDialect}
                          labels={{
                            listen: vs.playVoice,
                            slowListen: vs.slowListen,
                            record: vs.recordPronunciation,
                            stopSave: vs.stopPronunciationRec,
                            saved: vs.pronunciationSaved,
                          }}
                          onSpeakText={(txt, lng, slow) =>
                            onPlaySpeech(`mem-srch-${res.id}`, txt, lng, slow)
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Teach & AI Auto-Fill */}
              <form
                onSubmit={(e) => void handleSaveNew(e)}
                className="rounded-xl bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{vs.trainStudioTitle}</h3>
                  <button
                    type="button"
                    disabled={analyzing || !headword.trim()}
                    onClick={() => void handleAutoFill()}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#9A3412]/10 dark:bg-[#D97706]/20 text-[#9A3412] dark:text-[#FBBF24] text-xs font-medium disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{analyzing ? vs.trainAiFilling : vs.trainAiFillBtn}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    type="text"
                    dir="ltr"
                    value={headword}
                    onChange={(e) => setHeadword(e.target.value)}
                    placeholder={vs.trainHeadwordLabel}
                    className="px-3 py-2 rounded-lg bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={pronunciation}
                    onChange={(e) => setPronunciation(e.target.value)}
                    placeholder={vs.trainPronunciationLabel}
                    className="px-3 py-2 rounded-lg bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                  />
                  <input
                    type="text"
                    dir="rtl"
                    value={meaningAr}
                    onChange={(e) => setMeaningAr(e.target.value)}
                    placeholder={vs.trainMeaningArLabel}
                    className="px-3 py-2 rounded-lg bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={meaningEn}
                    onChange={(e) => setMeaningEn(e.target.value)}
                    placeholder={vs.trainMeaningEnLabel}
                    className="px-3 py-2 rounded-lg bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={meaningFr}
                    onChange={(e) => setMeaningFr(e.target.value)}
                    placeholder={vs.trainMeaningFrLabel}
                    className="px-3 py-2 rounded-lg bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                  />
                  <select
                    value={pos}
                    onChange={(e) => setPos(e.target.value as TrainedLexeme['partOfSpeech'])}
                    className="px-3 py-2 rounded-lg bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                  >
                    <option value="noun">noun</option>
                    <option value="verb">verb</option>
                    <option value="adjective">adjective</option>
                    <option value="adverb">adverb</option>
                    <option value="pronoun">pronoun</option>
                    <option value="proverb">proverb</option>
                    <option value="phrase">phrase</option>
                  </select>
                </div>

                {error && <p className="text-xs text-[#9A3412] dark:text-[#FCA5A5]">{error}</p>}
                {notice && <p className="text-xs text-emerald-700 dark:text-emerald-400">{notice}</p>}

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#9A3412] dark:bg-[#D97706] text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{vs.trainSaveBtn}</span>
                </button>
              </form>

              {/* Community Learning Submissions + Owner Edit/Correction */}
              {learningSubmissions.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#C7C1B8]">
                    {t.dashboard.governance} ({learningSubmissions.length})
                  </h3>
                  <div className="space-y-2">
                    {learningSubmissions.slice(0, 15).map((sub) => {
                      const isEditing = editingSubId === sub.id;
                      return (
                        <div
                          key={sub.id}
                          className="rounded-xl bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span dir="ltr" className="font-mono text-sm font-semibold">
                                {sub.headword}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#F4EFE6] dark:bg-[#26221E] text-[#57534E] dark:text-[#C7C1B8]">
                                {sub.status}
                              </span>
                              <span className="text-[11px] text-[#78716C]">{sub.dialectName}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingSubId(null);
                                } else {
                                  setEditingSubId(sub.id);
                                  setEditHeadword(sub.headword);
                                  setEditAr(sub.translations.ar);
                                  setEditEn(sub.translations.en);
                                  setEditFr(sub.translations.fr);
                                }
                              }}
                              className="inline-flex items-center gap-1 text-xs text-[#9A3412] dark:text-[#FBBF24]"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>{vs.editLesson}</span>
                            </button>
                          </div>

                          {!isEditing ? (
                            <p dir={detectTextDirection(sub.translations.ar)} className="text-xs text-[#57534E] dark:text-[#C7C1B8]">
                              {sub.translations.ar} · {sub.translations.en} · {sub.translations.fr}
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                              <input
                                type="text"
                                dir="ltr"
                                value={editHeadword}
                                onChange={(e) => setEditHeadword(e.target.value)}
                                className="px-2.5 py-1.5 rounded bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                              />
                              <input
                                type="text"
                                dir="rtl"
                                value={editAr}
                                onChange={(e) => setEditAr(e.target.value)}
                                className="px-2.5 py-1.5 rounded bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                              />
                              <input
                                type="text"
                                dir="ltr"
                                value={editEn}
                                onChange={(e) => setEditEn(e.target.value)}
                                className="px-2.5 py-1.5 rounded bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                              />
                              <input
                                type="text"
                                dir="ltr"
                                value={editFr}
                                onChange={(e) => setEditFr(e.target.value)}
                                className="px-2.5 py-1.5 rounded bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void onCorrectSubmission(sub, {
                                    headword: editHeadword,
                                    translations: { ar: editAr, en: editEn, fr: editFr },
                                  }).then(() => setEditingSubId(null))
                                }
                                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-[#9A3412] text-white font-medium"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{vs.confirmSaveProposed}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Active Session / Personal Trained Lexemes */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#C7C1B8]">
                  {vs.trainSavedWordsTitle} ({trainedLexemes.length})
                </h3>
                {trainedLexemes.length === 0 ? (
                  <p className="text-xs text-[#78716C] dark:text-[#A8A29E]">{vs.trainEmpty}</p>
                ) : (
                  <div className="space-y-2">
                    {trainedLexemes.slice(0, 15).map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <p dir="ltr" className="font-mono text-sm font-semibold">
                            {item.headword}{' '}
                            <span className="text-[11px] font-normal text-[#78716C]">
                              ({vs.trainWeightLabel}: {item.trainingWeight.toFixed(1)})
                            </span>
                          </p>
                          <p className="text-xs text-[#57534E] dark:text-[#C7C1B8]">
                            {item.translations.ar} · {item.translations.en}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void onPlaySpeech(`tr-${item.id}`, item.headword, 'ff', false)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#E2DDD2] dark:border-[#332E28] text-xs"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>{vs.trainPronounceBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onBoostTrained(item)}
                            className="px-2 py-1 rounded border border-[#E2DDD2] dark:border-[#332E28] text-xs"
                          >
                            {vs.trainBoostBtn}
                          </button>
                          <button
                            type="button"
                            aria-label={vs.trainDeleteBtn}
                            onClick={() => void onDeleteTrained(item.id)}
                            className="p-1.5 rounded text-[#9A3412] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Settings Tab */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <label htmlFor="modal-dialect" className="block font-semibold">
                    {t.assistant.dialectLabel}
                  </label>
                  <select
                    id="modal-dialect"
                    dir="ltr"
                    value={selectedDialect}
                    onChange={(e) => onChangeDialect(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28]"
                  >
                    {FULANI_DIALECTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="modal-voice" className="block font-semibold">
                    TTS Voice (Gemini 3.8 Flash Lite)
                  </label>
                  <select
                    id="modal-voice"
                    value={ttsVoice}
                    onChange={(e) => onChangeTtsVoice(e.target.value as TtsVoiceName)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28]"
                  >
                    {ALLOWED_TTS_VOICES.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="modal-src-lang" className="block font-semibold">
                    {vs.sourceLangLabel}
                  </label>
                  <select
                    id="modal-src-lang"
                    value={sourceLanguage}
                    onChange={(e) => onChangeSourceLanguage(e.target.value as AssistantLanguageOrAuto)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28]"
                  >
                    <option value="auto">{vs.autoDetect}</option>
                    <option value="ff">Fulfulde / Pulaar</option>
                    <option value="ar">العربية (Arabic)</option>
                    <option value="en">English</option>
                    <option value="fr">Français</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="modal-tgt-lang" className="block font-semibold">
                    {vs.targetLangLabel}
                  </label>
                  <select
                    id="modal-tgt-lang"
                    value={targetLanguage}
                    onChange={(e) => onChangeTargetLanguage(e.target.value as AssistantTargetLanguage)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28]"
                  >
                    {taskMode !== 'translate' && (
                      <option value="same">{vs.sameLanguage}</option>
                    )}
                    <option value="ff">Fulfulde / Pulaar</option>
                    <option value="ar">العربية (Arabic)</option>
                    <option value="en">English</option>
                    <option value="fr">Français</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] p-3.5 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {(['chat', 'translate', 'grammar', 'dialect'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChangeTaskMode(m)}
                      className={`px-3 py-1.5 rounded-lg font-medium ${
                        taskMode === m
                          ? 'bg-[#9A3412] dark:bg-[#D97706] text-white'
                          : 'bg-[#F8F5EE] dark:bg-[#1E1B18] text-[#57534E] dark:text-[#C7C1B8]'
                      }`}
                    >
                      {m === 'chat'
                        ? vs.modeChat
                        : m === 'translate'
                        ? vs.modeTranslate
                        : m === 'grammar'
                        ? vs.modeGrammar
                        : vs.modeDialect}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSpeak}
                    onChange={(e) => onChangeAutoSpeak(e.target.checked)}
                    className="rounded border-[#E2DDD2]"
                  />
                  <span>{vs.autoSpeak}</span>
                </label>
              </div>

              {/* Speech Capabilities Matrix */}
              <div className="rounded-xl bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] p-4 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#C7C1B8]">
                  {vs.capabilitiesTitle}
                </h3>
                <div className="space-y-1.5 text-xs">
                  {capabilities.map((cap) => (
                    <div
                      key={cap.language}
                      className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-b last:border-0 border-[#E2DDD2]/60 dark:border-[#332E28]"
                    >
                      <span className="font-medium">{cap.label}</span>
                      <span className="font-mono text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                        STT: {cap.sttLevel} · TTS: {cap.ttsLevel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dialect Annotation Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!annTerm.trim() || !annNote.trim()) return;
                  void onSaveAnnotation(annTerm, annNote).then(() => {
                    setAnnTerm('');
                    setAnnNote('');
                    setAnnSaved(true);
                  });
                }}
                className="rounded-xl bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] p-4 space-y-2.5 text-xs"
              >
                <h3 className="font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#C7C1B8]">
                  {vs.modeDialect} ({dialectAnnotations.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={annTerm}
                    onChange={(e) => setAnnTerm(e.target.value)}
                    placeholder="Word / Expression"
                    className="px-3 py-2 rounded-lg bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                  />
                  <input
                    type="text"
                    value={annNote}
                    onChange={(e) => setAnnNote(e.target.value)}
                    placeholder="Dialect usage note..."
                    className="px-3 py-2 rounded-lg bg-[#F8F5EE] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[#9A3412] dark:bg-[#D97706] text-white font-medium"
                >
                  {t.contribute.submitButton}
                </button>
                {annSaved && (
                  <p className="text-emerald-700 dark:text-emerald-400">
                    {t.contribute.successMessage}
                  </p>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
