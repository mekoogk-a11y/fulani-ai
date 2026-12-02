import React, { useEffect, useRef, useState } from 'react';
import { Download, Loader2, Mic, Play, RotateCcw, Volume2 } from 'lucide-react';
import { Locale } from '../../types/dictionary';
import { TranslationBundle } from '../../i18n';
import {
  DEFAULT_SUDANESE_PROMO_SCRIPT,
  PROMO_MALE_VOICES,
  PromoMaleVoiceId,
} from '../../lib/ai/promoVoice';

interface PromoVoiceCardProps {
  locale: Locale;
  t: TranslationBundle;
}

function decodeBase64ToWavBlob(base64: string, mimeType: string): Blob {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/wav' });
}

export function PromoVoiceCard({ locale, t }: PromoVoiceCardProps) {
  const [script, setScript] = useState<string>(DEFAULT_SUDANESE_PROMO_SCRIPT);
  const [voiceName, setVoiceName] = useState<PromoMaleVoiceId>('Fenrir');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const getVoiceLabel = (voice: (typeof PROMO_MALE_VOICES)[number]) => {
    if (locale === 'ar') return voice.labelAr;
    if (locale === 'fr') return voice.labelFr;
    if (locale === 'ff') return voice.labelFf;
    return voice.labelEn;
  };

  const handleGenerate = async () => {
    const trimmed = script.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setErrorMsg(null);

    try {
      const response = await fetch('/api/promo-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script: trimmed,
          voiceName,
        }),
      });

      const data = (await response.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };

      if (!response.ok || !data.audioBase64) {
        throw new Error(data.error || `Request failed with status ${response.status}`);
      }

      const wavBlob = decodeBase64ToWavBlob(data.audioBase64, data.mimeType || 'audio/wav');
      const nextUrl = URL.createObjectURL(wavBlob);

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      objectUrlRef.current = nextUrl;
      setAudioUrl(nextUrl);

      window.setTimeout(() => {
        if (audioRef.current) {
          audioRef.current.currentTime = 0;
          void audioRef.current.play().catch(() => {
            // Autoplay may be blocked without direct gesture continuation; native controls remain ready
          });
        }
      }, 60);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate promotional audio right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetScript = () => {
    setScript(DEFAULT_SUDANESE_PROMO_SCRIPT);
    setErrorMsg(null);
  };

  return (
    <div
      data-testid="sudanese-promo-voice-card"
      className="mt-4 bg-[#F8F5EE] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 space-y-5"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#9A3412] dark:text-[#D97706]">
            <Mic className="w-4 h-4 shrink-0" />
            <h3 className="font-serif text-lg font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
              {t.landing.appeal.promoVoiceTitle}
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-[#57534E] dark:text-[#C7C1B8]">
            {t.landing.appeal.promoVoiceSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label htmlFor="promo-male-voice" className="sr-only">
            {t.landing.appeal.promoVoiceSelectLabel}
          </label>
          <select
            id="promo-male-voice"
            value={voiceName}
            onChange={(e) => setVoiceName(e.target.value as PromoMaleVoiceId)}
            disabled={loading}
            className="px-3 py-2 text-xs font-medium rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] text-[#1C1917] dark:text-[#F5F2EB]"
          >
            {PROMO_MALE_VOICES.map((voice) => (
              <option key={voice.id} value={voice.id}>
                {getVoiceLabel(voice)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={loading || !script.trim()}
            data-testid="promo-voice-generate-btn"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-[#9A3412] dark:bg-[#D97706] text-white hover:bg-[#7C2D12] dark:hover:bg-[#B45309] disabled:opacity-50 whitespace-nowrap"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : audioUrl ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            <span>
              {loading
                ? t.landing.appeal.promoVoiceGenerating
                : audioUrl
                ? t.landing.appeal.promoVoiceRegenerate
                : t.landing.appeal.promoVoiceGenerate}
            </span>
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <label
            htmlFor="promo-sudanese-script"
            className="text-xs font-medium text-[#78716C] dark:text-[#9C958B]"
          >
            {t.landing.appeal.promoVoiceScriptLabel}
          </label>
          {script !== DEFAULT_SUDANESE_PROMO_SCRIPT && (
            <button
              type="button"
              onClick={handleResetScript}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#9A3412] dark:text-[#D97706] hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t.landing.appeal.promoVoiceResetScript}</span>
            </button>
          )}
        </div>
        <textarea
          id="promo-sudanese-script"
          dir="rtl"
          rows={3}
          maxLength={1500}
          value={script}
          onChange={(e) => setScript(e.target.value)}
          disabled={loading}
          className="w-full px-4 py-3 text-sm leading-relaxed rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] text-[#1C1917] dark:text-[#F5F2EB] focus:outline-none focus:border-[#9A3412] dark:focus:border-[#D97706]"
        />
      </div>

      {errorMsg && (
        <div
          role="alert"
          dir="ltr"
          className="p-3 rounded-md bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 border border-[#FECACA] dark:border-[#991B1B] text-xs text-[#991B1B] dark:text-[#FECACA]"
        >
          {errorMsg}
        </div>
      )}

      {audioUrl && (
        <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-3 border-t border-[#E2DDD2] dark:border-[#332E28]">
          <audio
            ref={audioRef}
            controls
            src={audioUrl}
            data-testid="promo-voice-audio-player"
            className="w-full sm:flex-1 h-10"
          />
          <a
            href={audioUrl}
            download="fulani-ai-sudanese-promo.wav"
            data-testid="promo-voice-download-link"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#1E1B18] text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E] whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.landing.appeal.promoVoiceDownload}</span>
          </a>
        </div>
      )}
    </div>
  );
}
