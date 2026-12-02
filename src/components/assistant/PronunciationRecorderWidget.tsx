import React, { useEffect, useRef, useState } from 'react';
import { Mic, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import type { PronunciationRecord, VoiceLanguage } from '../../types/database';
import { useAuth } from '../../lib/auth/AuthContext';
import {
  createPronunciationRecord,
  fetchPronunciationRecords,
} from '../../lib/firebase/learningRepository';
import { LEARNING_BLUEPRINT_LIMITS } from '../../lib/validation/voiceValidation';
import {
  base64ToAudioBlob,
  blobToBase64,
  pickSupportedRecorderMime,
} from './AssistantTypes';

interface PronunciationRecorderWidgetProps {
  targetId: string;
  headword: string;
  dialectId: string;
  language?: VoiceLanguage;
  labels: {
    listen: string;
    slowListen: string;
    record: string;
    stopSave: string;
    saved: string;
  };
  onSpeakText?: (text: string, lang: VoiceLanguage, slow?: boolean) => Promise<void> | void;
  compact?: boolean;
}

export function PronunciationRecorderWidget({
  targetId,
  headword,
  dialectId,
  language = 'ff',
  labels,
  onSpeakText,
  compact = false,
}: PronunciationRecorderWidgetProps) {
  const { user, isAdmin, signInWithGoogle } = useAuth();
  const [records, setRecords] = useState<PronunciationRecord[]>([]);
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [slowBusy, setSlowBusy] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const autoStopTimerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPronunciationRecords(isAdmin, user?.uid, targetId).then((rows) => {
      if (active) setRecords(rows);
    });
    return () => {
      active = false;
    };
  }, [isAdmin, user?.uid, targetId]);

  useEffect(() => {
    return () => {
      if (autoStopTimerRef.current) window.clearTimeout(autoStopTimerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const playSynthesized = async (slow: boolean) => {
    setError(null);
    if (onSpeakText) {
      await onSpeakText(headword, language, slow);
      return;
    }
    setSlowBusy(slow);
    try {
      const res = await fetch('/api/ai/voice/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: headword,
          language,
          voiceName: language === 'ar' ? 'Fenrir' : 'Kore',
          dialectId,
        }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Unable to synthesize pronunciation.');
      }
      const blob = base64ToAudioBlob(data.audioBase64, data.mimeType || 'audio/wav');
      const url = URL.createObjectURL(blob);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(url);
      audio.playbackRate = slow ? 0.65 : 1.0;
      audioRef.current = audio;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setSlowBusy(false);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        setSlowBusy(false);
      };
      await audio.play();
    } catch (err) {
      setSlowBusy(false);
      setError(err instanceof Error ? err.message : 'Playback error');
    }
  };

  const playStoredClip = async (rec: PronunciationRecord, slow = false) => {
    if (!rec.audioBase64) return;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setPlayingId(rec.id);
    const blob = base64ToAudioBlob(rec.audioBase64, rec.mimeType);
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.playbackRate = slow ? 0.65 : 1.0;
    audioRef.current = audio;
    audio.onended = () => {
      URL.revokeObjectURL(url);
      setPlayingId(null);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      setPlayingId(null);
    };
    await audio.play().catch(() => setPlayingId(null));
  };

  const toggleRecord = async () => {
    if (recording && recorderRef.current && recorderRef.current.state !== 'inactive') {
      if (autoStopTimerRef.current) window.clearTimeout(autoStopTimerRef.current);
      recorderRef.current.stop();
      return;
    }

    if (!user || !user.emailVerified) {
      void signInWithGoogle();
      return;
    }

    setError(null);
    setNotice(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setError('Microphone recording is unavailable in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickSupportedRecorderMime();
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });

      chunksRef.current = [];
      startedAtRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        setRecording(false);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        const durationMs = Math.max(300, Date.now() - startedAtRef.current);
        const mimeType = (recorder.mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];

        if (blob.size < 200) {
          setError('Clip too short — speak clearly for at least 1 second.');
          return;
        }

        setSaving(true);
        try {
          const base64 = await blobToBase64(blob);
          if (base64.length > LEARNING_BLUEPRINT_LIMITS.AUDIO_BASE64_MAX) {
            throw new Error('Recording is slightly too long. Keep clips under 10 seconds.');
          }
          const created = await createPronunciationRecord({
            targetId,
            headword,
            dialectId,
            mimeType,
            audioBase64: base64,
            durationMs,
          });
          setRecords((prev) => [created, ...prev]);
          setNotice(labels.saved);

          const token = await user.getIdToken().catch(() => null);
          if (token) {
            void fetch('/api/ai/pronunciations', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                targetId,
                headword,
                dialectId,
                mimeType,
                audioBase64: base64,
                durationMs,
              }),
            }).catch(() => {});
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to save pronunciation.');
        } finally {
          setSaving(false);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      autoStopTimerRef.current = window.setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, 11_000);
    } catch {
      setError('Microphone access denied.');
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void playSynthesized(false)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#26221E] text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#EFEAE0] dark:hover:bg-[#332E28] transition-colors"
        >
          <Volume2 className="w-3.5 h-3.5 text-[#9A3412] dark:text-[#D97706]" />
          <span>{labels.listen}</span>
        </button>

        <button
          type="button"
          disabled={slowBusy}
          onClick={() => void playSynthesized(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#26221E] text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#EFEAE0] dark:hover:bg-[#332E28] transition-colors disabled:opacity-50"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400" />
          <span>{labels.slowListen}</span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => void toggleRecord()}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors disabled:opacity-50 ${
            recording
              ? 'bg-[#9A3412] text-white'
              : 'border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210] text-[#1C1917] dark:text-[#F5F2EB] hover:border-[#9A3412]'
          }`}
        >
          {recording ? (
            <>
              <Square className="w-3 h-3 fill-current" />
              <span>{labels.stopSave}</span>
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5 text-[#9A3412] dark:text-[#D97706]" />
              <span>{labels.record}</span>
            </>
          )}
        </button>
      </div>

      {notice && (
        <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">{notice}</p>
      )}
      {error && <p className="text-[11px] text-[#9A3412] dark:text-[#FCA5A5]">{error}</p>}

      {!compact && records.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {records.slice(0, 4).map((rec) => (
            <div
              key={rec.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F8F5EE] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs"
            >
              <div className="min-w-0">
                <span className="font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {rec.speakerName}
                </span>
                <span className="mx-1.5 text-[#78716C]">·</span>
                <span className="font-mono text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                  {(rec.durationMs / 1000).toFixed(1)}s · {rec.status}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void playStoredClip(rec, false)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#E2DDD2] dark:border-[#332E28] text-[11px] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
                >
                  <Play className="w-3 h-3" />
                  <span>{playingId === rec.id ? '...' : '1x'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void playStoredClip(rec, true)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#E2DDD2] dark:border-[#332E28] text-[11px] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
                >
                  <span>0.65x</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
