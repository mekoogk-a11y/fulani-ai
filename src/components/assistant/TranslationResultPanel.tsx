import React, { useState } from 'react';
import { Mic, RotateCcw, Volume2 } from 'lucide-react';
import type { TranslationBundle } from '../../i18n';
import type { VoiceLanguage } from '../../types/database';
import { LANG_LABELS, UiMessage, detectTextDirection } from './AssistantTypes';
import { PronunciationRecorderWidget } from './PronunciationRecorderWidget';

interface TranslationResultPanelProps {
  message: UiMessage;
  dialectId: string;
  t: TranslationBundle;
  onPlaySpeech: (msgId: string, text: string, lang?: VoiceLanguage, slow?: boolean) => Promise<void>;
}

export function TranslationResultPanel({
  message,
  dialectId,
  t,
  onPlaySpeech,
}: TranslationResultPanelProps) {
  const vs = t.assistant.voiceStudio;
  const [showRecorder, setShowRecorder] = useState(false);
  const tb = message.translationBreakdown;

  if (!tb) return null;

  return (
    <div className="space-y-2.5">
      {message.originalText && (
        <div className="rounded-lg bg-[#F4EFE6] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] px-3 py-2 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-[#78716C] dark:text-[#A8A29E]">
            <span>{vs.originalTextLabel}</span>
            <span>
              {LANG_LABELS[tb.sourceLanguage]} → {LANG_LABELS[tb.targetLanguage]}
            </span>
          </div>
          <p dir={detectTextDirection(message.originalText)} className="text-xs text-[#57534E] dark:text-[#C7C1B8]">
            {message.originalText}
          </p>
        </div>
      )}

      <div className="space-y-1">
        <p className="text-[10px] font-mono uppercase tracking-wider text-[#047857] dark:text-emerald-400">
          {vs.translatedTextLabel}
        </p>
        <p
          dir={detectTextDirection(message.text)}
          className="text-sm sm:text-base font-medium leading-relaxed text-[#1C1917] dark:text-[#F5F2EB] whitespace-pre-wrap"
        >
          {message.text}
        </p>
      </div>

      {tb.meaningAndContext && (
        <div className="text-xs text-[#57534E] dark:text-[#C7C1B8] bg-[#F8F5EE] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg px-3 py-2">
          <strong className="text-[#1C1917] dark:text-[#F5F2EB]">{vs.translationContextLabel}: </strong>
          <span>{tb.meaningAndContext}</span>
        </div>
      )}

      {tb.alternatives.length > 0 && (
        <div className="text-xs space-y-1">
          <p className="font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
            {vs.translationAlternativesLabel}:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {tb.alternatives.map((alt) => (
              <span
                key={alt}
                dir={detectTextDirection(alt)}
                className="px-2 py-0.5 rounded bg-[#F4EFE6] dark:bg-[#26221E] border border-[#E2DDD2] dark:border-[#332E28] text-[11px] text-[#1C1917] dark:text-[#F5F2EB]"
              >
                {alt}
              </span>
            ))}
          </div>
        </div>
      )}

      {tb.dialectDifferences && (
        <p className="text-xs text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
          <strong className="text-[#9A3412] dark:text-[#FBBF24]">{vs.translationDialectDiffLabel}: </strong>
          {tb.dialectDifferences}
        </p>
      )}

      {tb.unverifiedWords.length > 0 && (
        <div className="text-xs rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-amber-900 dark:text-amber-200">
          <strong>{vs.translationUnverifiedLabel}: </strong>
          <span>{tb.unverifiedWords.join(', ')}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <button
          type="button"
          onClick={() => void onPlaySpeech(message.id, message.text, tb.targetLanguage, false)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E2DDD2] dark:border-[#332E28] text-[11px] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
        >
          <Volume2 className="w-3 h-3 text-[#9A3412] dark:text-[#D97706]" />
          <span>{vs.playVoice}</span>
        </button>
        <button
          type="button"
          onClick={() => void onPlaySpeech(`${message.id}-slow`, message.text, tb.targetLanguage, true)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E2DDD2] dark:border-[#332E28] text-[11px] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
        >
          <RotateCcw className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
          <span>{vs.slowListen}</span>
        </button>
        <button
          type="button"
          onClick={() => setShowRecorder((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E2DDD2] dark:border-[#332E28] text-[11px] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
        >
          <Mic className="w-3 h-3 text-[#9A3412] dark:text-[#D97706]" />
          <span>{vs.recordPronunciation}</span>
        </button>
      </div>

      {showRecorder && (
        <div className="pt-2 border-t border-[#E2DDD2] dark:border-[#332E28]">
          <PronunciationRecorderWidget
            targetId={message.id}
            headword={tb.targetLanguage === 'ff' ? message.text.slice(0, 120) : (message.originalText || message.text).slice(0, 120)}
            dialectId={dialectId}
            language={tb.targetLanguage}
            labels={{
              listen: vs.playVoice,
              slowListen: vs.slowListen,
              record: vs.recordPronunciation,
              stopSave: vs.stopPronunciationRec,
              saved: vs.pronunciationSaved,
            }}
            onSpeakText={(txt, lng, slow) => onPlaySpeech(`${message.id}-pron`, txt, lng, slow)}
          />
        </div>
      )}
    </div>
  );
}
