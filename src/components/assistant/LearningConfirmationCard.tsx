import React, { useState } from 'react';
import { BookPlus, Check, Edit3, X } from 'lucide-react';
import type { TranslationBundle } from '../../i18n';
import type { LearningEntryType, LearningPartOfSpeech } from '../../types/database';
import { FULANI_DIALECTS } from '../../lib/ai/languageEngine';
import type { LearningCandidateState } from './AssistantTypes';

interface LearningConfirmationCardProps {
  candidate: LearningCandidateState;
  t: TranslationBundle;
  onConfirmSave: (edited: LearningCandidateState) => Promise<void>;
  onDismiss: (candidateId: string) => void;
}

export function LearningConfirmationCard({
  candidate,
  t,
  onConfirmSave,
  onDismiss,
}: LearningConfirmationCardProps) {
  const vs = t.assistant.voiceStudio;
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<LearningCandidateState>(candidate);

  if (candidate.dismissed) {
    return null;
  }

  const isSaved = Boolean(candidate.savedSubmissionId);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onConfirmSave(draft);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-[#D97706]/40 bg-[#FFFBF2] dark:bg-[#231D15] p-3.5 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-[#9A3412] dark:text-[#FBBF24]">
          <BookPlus className="w-4 h-4 shrink-0" />
          <span>
            {candidate.intentType === 'implicit_correction'
              ? vs.teachCorrectionTitle
              : vs.teachDetectedTitle}
          </span>
        </div>
        <span className="px-2 py-0.5 rounded font-mono text-[10px] border border-[#D97706]/30 bg-white dark:bg-[#141210] text-[#57534E] dark:text-[#C7C1B8]">
          {isSaved ? vs.statusProposed : `${Math.round(candidate.confidenceScore * 100)}%`}
        </span>
      </div>

      {candidate.reason && (
        <p className="text-[11px] text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
          {candidate.reason}
        </p>
      )}

      {!editing ? (
        <div className="rounded-lg bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-baseline gap-2">
            <span dir="ltr" className="font-mono text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
              {draft.headword}
            </span>
            {draft.pronunciationGuide && (
              <span dir="ltr" className="text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                [{draft.pronunciationGuide}]
              </span>
            )}
            <span className="px-1.5 py-0.5 text-[10px] rounded bg-[#F4EFE6] dark:bg-[#26221E] text-[#57534E] dark:text-[#C7C1B8]">
              {draft.entryType} · {draft.partOfSpeech}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px]">
            <p dir="rtl">
              <strong className="text-[#57534E] dark:text-[#A8A29E]">AR:</strong>{' '}
              {draft.translations.ar || '—'}
            </p>
            <p dir="ltr">
              <strong className="text-[#57534E] dark:text-[#A8A29E]">EN:</strong>{' '}
              {draft.translations.en || '—'}
            </p>
            <p dir="ltr">
              <strong className="text-[#57534E] dark:text-[#A8A29E]">FR:</strong>{' '}
              {draft.translations.fr || '—'}
            </p>
          </div>
          <p className="text-[11px] text-[#78716C] dark:text-[#A8A29E]">
            {vs.sourceLabel}: {draft.sourceName} ·{' '}
            {FULANI_DIALECTS.find((d) => d.id === draft.dialectId)?.name ?? draft.dialectId}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <input
            type="text"
            dir="ltr"
            value={draft.headword}
            onChange={(e) => setDraft((p) => ({ ...p, headword: e.target.value }))}
            placeholder={vs.trainHeadwordLabel}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs"
          />
          <input
            type="text"
            dir="ltr"
            value={draft.pronunciationGuide}
            onChange={(e) => setDraft((p) => ({ ...p, pronunciationGuide: e.target.value }))}
            placeholder={vs.trainPronunciationLabel}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs"
          />
          <input
            type="text"
            dir="rtl"
            value={draft.translations.ar}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                translations: { ...p.translations, ar: e.target.value },
              }))
            }
            placeholder={vs.trainMeaningArLabel}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs"
          />
          <input
            type="text"
            dir="ltr"
            value={draft.translations.en}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                translations: { ...p.translations, en: e.target.value },
              }))
            }
            placeholder={vs.trainMeaningEnLabel}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs"
          />
          <input
            type="text"
            dir="ltr"
            value={draft.translations.fr}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                translations: { ...p.translations, fr: e.target.value },
              }))
            }
            placeholder={vs.trainMeaningFrLabel}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs"
          />
          <div className="flex gap-1.5">
            <select
              value={draft.entryType}
              onChange={(e) =>
                setDraft((p) => ({ ...p, entryType: e.target.value as LearningEntryType }))
              }
              className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs"
            >
              <option value="word">word</option>
              <option value="phrase">phrase</option>
              <option value="sentence">sentence</option>
              <option value="grammar">grammar</option>
            </select>
            <select
              value={draft.partOfSpeech}
              onChange={(e) =>
                setDraft((p) => ({ ...p, partOfSpeech: e.target.value as LearningPartOfSpeech }))
              }
              className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs"
            >
              <option value="noun">noun</option>
              <option value="verb">verb</option>
              <option value="adjective">adjective</option>
              <option value="adverb">adverb</option>
              <option value="pronoun">pronoun</option>
              <option value="proverb">proverb</option>
              <option value="phrase">phrase</option>
              <option value="sentence">sentence</option>
              <option value="grammar">grammar</option>
            </select>
          </div>
          <select
            value={draft.dialectId}
            onChange={(e) => setDraft((p) => ({ ...p, dialectId: e.target.value }))}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs"
          >
            {FULANI_DIALECTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={draft.sourceName}
            onChange={(e) => setDraft((p) => ({ ...p, sourceName: e.target.value }))}
            placeholder={vs.sourceLabel}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs"
          />
        </div>
      )}

      {!isSaved ? (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            disabled={saving || !draft.headword.trim()}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#9A3412] dark:bg-[#D97706] text-white font-medium hover:bg-[#7C2D12] disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{vs.confirmSaveProposed}</span>
          </button>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] text-[#1C1917] dark:text-[#F5F2EB]"
          >
            <Edit3 className="w-3 h-3" />
            <span>{vs.editLesson}</span>
          </button>
          <button
            type="button"
            onClick={() => onDismiss(candidate.candidateId)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917]"
          >
            <X className="w-3 h-3" />
            <span>{vs.dismissLesson}</span>
          </button>
        </div>
      ) : (
        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
          {vs.statusProposed} — #{candidate.savedSubmissionId}
        </p>
      )}
    </div>
  );
}
