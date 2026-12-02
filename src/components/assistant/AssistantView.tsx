import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Check,
  CheckCircle2,
  Copy,
  FileUp,
  Globe2,
  Languages,
  MessageSquarePlus,
  Mic,
  MicOff,
  PanelLeft,
  Radio,
  RotateCcw,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { DictionaryEntry, Locale } from '../../types/dictionary';
import {
  AiConversation,
  DialectAnnotation,
  FeedbackRating,
  LearningSubmission,
  TrainedLexeme,
  VoiceLanguage,
} from '../../types/database';
import { TranslationBundle, isRtlLocale } from '../../i18n';
import { useAuth } from '../../lib/auth/AuthContext';
import { FulaniAiEmblem } from '../ui/HeritageMotifs';
import { VoiceWaveform } from './VoiceWaveform';
import { AssistantSidebar } from './AssistantSidebar';
import { LearningConfirmationCard } from './LearningConfirmationCard';
import { TranslationResultPanel } from './TranslationResultPanel';
import { MemoryAndSettingsModal } from './MemoryAndSettingsModal';
import {
  LANG_LABELS,
  LearningCandidateState,
  PendingTranscript,
  UiMessage,
  VoiceEngineState,
  base64ToAudioBlob,
  blobToBase64,
  detectTextDirection,
  generateSessionId,
  pickSupportedRecorderMime,
} from './AssistantTypes';
import {
  AssistantLanguageOrAuto,
  AssistantTargetLanguage,
  AssistantTaskMode,
  CORE_VERIFIED_LEXICON,
  FULANI_DIALECTS,
  VerifiedLexemeRecord,
  getDialectById,
} from '../../lib/ai/languageEngine';
import {
  SpeechLanguageCapability,
  TtsVoiceName,
  getSpeechProviderCapabilities,
} from '../../lib/ai/speechAdapters';
import { LiveVoiceBridgeClient } from '../../lib/ai/liveAudioClient';
import { validateTrainedLexemeInput } from '../../lib/validation/voiceValidation';
import {
  createDialectAnnotation,
  createVoiceSessionRecord,
  deleteTrainedLexeme,
  fetchDialectAnnotations,
  fetchSessionVoiceMessages,
  fetchSharedTrainedLexemes,
  fetchUserConversations,
  fetchUserTrainedLexemes,
  persistAiFeedback,
  persistSpeechTranscription,
  persistVoiceTurnMessage,
  reinforceTrainedLexeme,
  saveTrainedLexeme,
} from '../../lib/firebase/voiceRepository';
import {
  createLearningSubmission,
  fetchLearningKnowledgeForContext,
  incrementSearchAnalytic,
  persistTranslationHistory,
  updateProposedLearningSubmission,
} from '../../lib/firebase/learningRepository';

interface AssistantViewProps {
  locale: Locale;
  t: TranslationBundle;
  entries: DictionaryEntry[];
  onNavigate?: (path: string) => void;
}

export function AssistantView({ locale, t, entries, onNavigate }: AssistantViewProps) {
  const { user, isAdmin } = useAuth();
  const isRtl = isRtlLocale(locale);
  const vs = t.assistant.voiceStudio;

  const [sessionId, setSessionId] = useState<string>(generateSessionId);
  const [sessionPersisted, setSessionPersisted] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [modalTab, setModalTab] = useState<'memory' | 'settings' | null>(null);

  const [selectedDialect, setSelectedDialect] = useState<string>(FULANI_DIALECTS[0].id);
  const [sourceLanguage, setSourceLanguage] = useState<AssistantLanguageOrAuto>('auto');
  const [targetLanguage, setTargetLanguage] = useState<AssistantTargetLanguage>('same');
  const [taskMode, setTaskMode] = useState<AssistantTaskMode>('chat');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [ttsVoice, setTtsVoice] = useState<TtsVoiceName>('Kore');

  const [messages, setMessages] = useState<UiMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: t.assistant.welcomeMessage,
      verificationStatus: 'verified',
    },
  ]);
  const [input, setInput] = useState('');
  const [voiceState, setVoiceState] = useState<VoiceEngineState>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingTranscript, setPendingTranscript] = useState<PendingTranscript | null>(null);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [editingFeedbackMsgId, setEditingFeedbackMsgId] = useState<string | null>(null);
  const [correctionDraft, setCorrectionDraft] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [capabilities, setCapabilities] = useState<SpeechLanguageCapability[]>(() =>
    getSpeechProviderCapabilities()
  );
  const [savedConversations, setSavedConversations] = useState<AiConversation[]>([]);
  const [dialectAnnotations, setDialectAnnotations] = useState<DialectAnnotation[]>([]);
  const [learningSubmissions, setLearningSubmissions] = useState<LearningSubmission[]>([]);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // Live voice transcript states
  const [liveInputTranscript, setLiveInputTranscript] = useState('');
  const [liveOutputTranscript, setLiveOutputTranscript] = useState('');
  const [liveMatchedEntries, setLiveMatchedEntries] = useState<VerifiedLexemeRecord[]>([]);
  const [liveAiSpeaking, setLiveAiSpeaking] = useState(false);

  // Session + personal trained vocabulary
  const [trainedLexemes, setTrainedLexemes] = useState<TrainedLexeme[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.sessionStorage.getItem('fulani_ai_trained_session');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as TrainedLexeme[];
      }
    } catch {
      // Ignore storage read failure
    }
    return [];
  });

  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const liveClientRef = useRef<LiveVoiceBridgeClient | null>(null);
  const liveInputAccRef = useRef('');
  const liveOutputAccRef = useRef('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  }, []);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' ? { ...m, text: t.assistant.welcomeMessage } : m))
    );
  }, [t.assistant.welcomeMessage]);

  const trainedAsVerifiedRecords: VerifiedLexemeRecord[] = useMemo(
    () =>
      trainedLexemes.map((item) => ({
        id: item.id,
        headword: item.headword,
        ajami: item.ajami,
        ipa: item.ipa || '',
        pronunciationGuide: item.pronunciationGuide,
        usageContext: item.usageContext,
        partOfSpeech: item.partOfSpeech,
        nounClass: item.nounClass,
        dialectId: item.dialectId,
        dialectName: item.dialectName,
        translations: item.translations,
        exampleFulfulde: item.exampleSentence,
        trainingWeight: item.trainingWeight,
        isTrained: true,
        sourceType: 'trained',
      })),
    [trainedLexemes]
  );

  const learningAsRecords: VerifiedLexemeRecord[] = useMemo(
    () =>
      learningSubmissions.map((sub) => ({
        id: sub.id,
        headword: sub.headword,
        ajami: sub.ajami,
        ipa: sub.ipa || '',
        pronunciationGuide: sub.pronunciationGuide,
        usageContext: sub.usageContext,
        partOfSpeech: sub.partOfSpeech,
        dialectId: sub.dialectId,
        dialectName: sub.dialectName,
        translations: sub.translations,
        exampleFulfulde: sub.exampleSentence,
        trainingWeight: sub.status === 'approved' ? 1.8 : 1.1,
        sourceType: 'learning' as const,
        knowledgeStatus: sub.status,
        sourceName: sub.sourceName,
      })),
    [learningSubmissions]
  );

  const lexiconEntries: VerifiedLexemeRecord[] = useMemo(() => {
    const mapped: VerifiedLexemeRecord[] = entries.slice(0, 40).map((entry) => ({
      id: entry.id,
      headword: entry.headword,
      ajami: entry.ajami,
      ipa: entry.ipa,
      partOfSpeech: entry.partOfSpeech,
      nounClass: entry.nounClass,
      dialectId: entry.dialectId,
      dialectName: entry.dialectName,
      translations: entry.translations,
      definition: entry.definition,
      exampleFulfulde: entry.exampleFulfulde,
      exampleTranslation: entry.exampleTranslation,
      sourceType: 'dictionary',
      knowledgeStatus: 'approved',
    }));

    const seen = new Set<string>();
    const combined: VerifiedLexemeRecord[] = [];
    for (const item of [
      ...trainedAsVerifiedRecords,
      ...learningAsRecords,
      ...mapped,
      ...CORE_VERIFIED_LEXICON.map((c) => ({
        ...c,
        sourceType: 'core' as const,
        knowledgeStatus: 'approved' as const,
      })),
    ]) {
      const key = `${item.id}:${item.headword.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(item);
    }
    return combined;
  }, [entries, trainedAsVerifiedRecords, learningAsRecords]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(
        'fulani_ai_trained_session',
        JSON.stringify(trainedLexemes.slice(0, 50))
      );
    } catch {
      // Ignore storage errors
    }
  }, [trainedLexemes]);

  const refreshLearningKnowledge = useCallback(async () => {
    try {
      const rows = await fetchLearningKnowledgeForContext(isAdmin, user?.uid);
      setLearningSubmissions(rows);
    } catch {
      // Quiet fallback
    }
  }, [isAdmin, user?.uid]);

  useEffect(() => {
    void refreshLearningKnowledge();
  }, [refreshLearningKnowledge]);

  useEffect(() => {
    let active = true;
    const loadTrained = async () => {
      try {
        const shared = await fetchSharedTrainedLexemes();
        const mine =
          user?.uid && user.emailVerified ? await fetchUserTrainedLexemes(user.uid) : [];
        if (!active) return;
        const map = new Map<string, TrainedLexeme>();
        for (const item of [...mine, ...shared]) map.set(item.id, item);
        if (map.size > 0) {
          setTrainedLexemes((prev) => {
            const merged = new Map<string, TrainedLexeme>();
            for (const p of prev) merged.set(p.id, p);
            for (const [k, v] of map.entries()) merged.set(k, v);
            return Array.from(merged.values()).sort(
              (a, b) => b.trainingWeight - a.trainingWeight
            );
          });
        }
      } catch {
        // Keep session-local trained vocabulary
      }
    };
    void loadTrained();
    return () => {
      active = false;
    };
  }, [user?.uid, user?.emailVerified]);

  useEffect(() => {
    let active = true;
    fetch('/api/ai/speech-capabilities')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { capabilities?: SpeechLanguageCapability[] } | null) => {
        if (active && Array.isArray(data?.capabilities) && data.capabilities.length > 0) {
          setCapabilities(data.capabilities);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchDialectAnnotations(selectedDialect).then((rows) => {
      if (active) setDialectAnnotations(rows);
    });
    return () => {
      active = false;
    };
  }, [selectedDialect]);

  const refreshHistory = useCallback(async () => {
    if (!user?.uid || !user.emailVerified) {
      setSavedConversations([]);
      return;
    }
    try {
      const convs = await fetchUserConversations(user.uid);
      setSavedConversations(convs);
    } catch {
      // Non-blocking history load
    }
  }, [user?.uid, user?.emailVerified]);

  useEffect(() => {
    void refreshHistory();
  }, [refreshHistory]);

  const stopAudioPlayback = useCallback(() => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    setPlayingMsgId(null);
    setVoiceState((prev) => (prev === 'speaking' ? 'idle' : prev));
  }, []);

  const stopRecordingHardware = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setAnalyserNode(null);
  }, []);

  const stopLiveSession = useCallback(() => {
    if (liveClientRef.current) {
      liveClientRef.current.stop();
      liveClientRef.current = null;
    }
    setLiveAiSpeaking(false);
    setAnalyserNode(null);
    setVoiceState((prev) =>
      prev === 'live_active' || prev === 'live_connecting' ? 'idle' : prev
    );
  }, []);

  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      stopAudioPlayback();
      stopRecordingHardware();
      stopLiveSession();
      for (const url of cache.values()) URL.revokeObjectURL(url);
      cache.clear();
    };
  }, [stopAudioPlayback, stopRecordingHardware, stopLiveSession]);

  const playSpeechForMessage = async (
    msgId: string,
    text: string,
    langHint?: VoiceLanguage,
    slow = false,
    forceReplay = false
  ) => {
    if (playingMsgId === msgId && !forceReplay && !slow) {
      stopAudioPlayback();
      return;
    }

    stopAudioPlayback();
    setErrorMsg(null);
    setPlayingMsgId(msgId);
    setVoiceState('speaking');

    const language: VoiceLanguage =
      langHint || (detectTextDirection(text) === 'rtl' ? 'ar' : 'ff');
    const cacheKey = `${language}:${text.slice(0, 200)}`;

    try {
      let url = audioCacheRef.current.get(cacheKey);
      if (!url) {
        if (isOffline) throw new Error(vs.offlineNotice);
        const res = await fetch('/api/ai/voice/synthesize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: text.slice(0, 1400),
            language,
            voiceName: language === 'ar' ? 'Fenrir' : ttsVoice,
            dialectId: selectedDialect,
            trainedLexemes: trainedAsVerifiedRecords.slice(0, 40),
            lexiconEntries: lexiconEntries.slice(0, 30),
          }),
        });
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };
        if (!res.ok || !data.audioBase64) {
          throw new Error(data.error || `Speech synthesis failed (${res.status})`);
        }
        const blob = base64ToAudioBlob(data.audioBase64, data.mimeType || 'audio/wav');
        url = URL.createObjectURL(blob);
        audioCacheRef.current.set(cacheKey, url);
      }

      const audio = new Audio(url);
      audio.playbackRate = slow ? 0.65 : 1.0;
      activeAudioRef.current = audio;
      audio.onended = () => stopAudioPlayback();
      audio.onerror = () => {
        stopAudioPlayback();
        setErrorMsg('Audio playback could not start in this browser.');
      };
      await audio.play();
    } catch (err: unknown) {
      stopAudioPlayback();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to synthesize speech.');
    }
  };

  const ensureFirestoreSession = async (firstMessagePreview: string) => {
    if (!user?.emailVerified || sessionPersisted) return;
    try {
      await createVoiceSessionRecord({
        sessionId,
        language: sourceLanguage,
        targetLanguage,
        dialectId: selectedDialect,
        title: firstMessagePreview.slice(0, 72),
        primaryLanguage: sourceLanguage === 'auto' ? 'ff' : sourceLanguage,
      });
      setSessionPersisted(true);
    } catch {
      // Non-blocking
    }
  };

  const handleSaveTrainedWordDirect = async (
    payload: ReturnType<typeof validateTrainedLexemeInput>
  ) => {
    if (!payload.valid) return;
    const dialect = getDialectById(payload.dialectId);
    let saved: TrainedLexeme;
    if (user?.emailVerified) {
      saved = await saveTrainedLexeme({
        headword: payload.headword,
        ajami: payload.ajami,
        ipa: payload.ipa,
        pronunciationGuide: payload.pronunciationGuide,
        partOfSpeech: payload.partOfSpeech,
        nounClass: payload.nounClass,
        dialectId: payload.dialectId,
        dialectName: dialect.name,
        translations: payload.translations,
        exampleSentence: payload.exampleSentence,
        usageContext: payload.usageContext,
        trainingWeight: payload.trainingWeight,
      });
    } else {
      const nowIso = new Date().toISOString();
      saved = {
        id: `local-${Date.now().toString(36)}`,
        userId: 'session-local',
        headword: payload.headword,
        ajami: payload.ajami,
        ipa: payload.ipa,
        pronunciationGuide: payload.pronunciationGuide,
        partOfSpeech: payload.partOfSpeech,
        nounClass: payload.nounClass,
        dialectId: payload.dialectId,
        dialectName: dialect.name,
        translations: payload.translations,
        exampleSentence: payload.exampleSentence,
        usageContext: payload.usageContext,
        trainingWeight: payload.trainingWeight,
        usageCount: 0,
        masteryLevel: 'new',
        visibility: 'private',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }

    setTrainedLexemes((prev) => {
      const next = [
        saved,
        ...prev.filter((p) => p.headword.toLowerCase() !== saved.headword.toLowerCase()),
      ];
      if (liveClientRef.current) {
        const nextRecords: VerifiedLexemeRecord[] = next.map((item) => ({
          id: item.id,
          headword: item.headword,
          ajami: item.ajami,
          ipa: item.ipa || '',
          pronunciationGuide: item.pronunciationGuide,
          usageContext: item.usageContext,
          partOfSpeech: item.partOfSpeech,
          dialectId: item.dialectId,
          dialectName: item.dialectName,
          translations: item.translations,
          exampleFulfulde: item.exampleSentence,
          trainingWeight: item.trainingWeight,
          isTrained: true,
        }));
        liveClientRef.current.updateLexicon(nextRecords, lexiconEntries, true);
      }
      return next;
    });
  };

  const handleConfirmLearningCandidate = async (edited: LearningCandidateState) => {
    const dialect = getDialectById(edited.dialectId);

    // Always update current session memory so assistant learns immediately in this conversation
    const v = validateTrainedLexemeInput({
      headword: edited.headword,
      ajami: edited.ajami,
      ipa: edited.ipa,
      pronunciationGuide: edited.pronunciationGuide || edited.headword,
      partOfSpeech:
        edited.partOfSpeech === 'sentence' || edited.partOfSpeech === 'grammar'
          ? 'phrase'
          : edited.partOfSpeech,
      dialectId: edited.dialectId,
      dialectName: dialect.name,
      translations: edited.translations,
      exampleSentence: edited.exampleSentence,
      usageContext: edited.usageContext,
      trainingWeight: 1.6,
    });
    if (v.valid) {
      await handleSaveTrainedWordDirect(v);
    }

    let submissionId = `local-${Date.now().toString(36)}`;
    let savedStatus = 'proposed';

    if (user?.emailVerified) {
      const created = await createLearningSubmission({
        entryType: edited.entryType,
        headword: edited.headword,
        sourceLanguage: edited.sourceLanguage,
        pronunciationGuide: edited.pronunciationGuide || edited.headword,
        ipa: edited.ipa,
        ajami: edited.ajami,
        partOfSpeech: edited.partOfSpeech,
        translations: edited.translations,
        exampleSentence: edited.exampleSentence,
        usageContext: edited.usageContext,
        dialectId: edited.dialectId,
        dialectName: dialect.name,
        sourceName: edited.sourceName || 'Community Contribution',
        confidenceScore: edited.confidenceScore,
        correctionOfId: edited.correctionOfId,
        initialStatus: edited.requiresConfirmation ? 'under_review' : 'proposed',
      });
      submissionId = created.id;
      savedStatus = created.status;
      setLearningSubmissions((prev) => [created, ...prev]);

      // Optional Supabase PostgreSQL mirror sync when bearer token available
      const token = await user.getIdToken().catch(() => null);
      if (token) {
        void fetch('/api/ai/learning/submit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            id: created.id,
            entryType: edited.entryType,
            headword: edited.headword,
            sourceLanguage: edited.sourceLanguage,
            pronunciationGuide: edited.pronunciationGuide || edited.headword,
            ipa: edited.ipa,
            ajami: edited.ajami,
            partOfSpeech: edited.partOfSpeech,
            translations: edited.translations,
            exampleSentence: edited.exampleSentence,
            usageContext: edited.usageContext,
            dialectId: edited.dialectId,
            dialectName: dialect.name,
            sourceName: edited.sourceName,
            confidenceScore: edited.confidenceScore,
            correctionOfId: edited.correctionOfId,
            initialStatus: created.status,
          }),
        }).catch(() => {});
      }
    }

    setMessages((prev) =>
      prev.map((m) =>
        m.learningCandidate?.candidateId === edited.candidateId
          ? {
              ...m,
              learningCandidate: {
                ...edited,
                savedSubmissionId: submissionId,
                savedStatus,
              },
            }
          : m
      )
    );
  };

  const dispatchMessage = async (
    textToSend: string,
    sttMeta?: { transcript?: string; confidenceScore?: number; detectedLang?: VoiceLanguage }
  ) => {
    const trimmed = textToSend.trim();
    if (!trimmed || voiceState === 'thinking' || voiceState === 'transcribing') return;
    if (isOffline) {
      setErrorMsg(vs.offlineNotice);
      return;
    }

    if (voiceState === 'live_active' && liveClientRef.current) {
      liveClientRef.current.sendText(trimmed);
      setInput('');
      return;
    }

    setErrorMsg(null);
    setPendingTranscript(null);
    stopAudioPlayback();

    const userMsgId = `user-${Date.now()}`;
    const userMessage: UiMessage = {
      id: userMsgId,
      role: 'user',
      text: trimmed,
      language: sttMeta?.detectedLang || (sourceLanguage === 'auto' ? undefined : sourceLanguage),
      transcript: sttMeta?.transcript,
      confidenceScore: sttMeta?.confidenceScore,
    };

    const historyToSend = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setVoiceState('thinking');

    const activeTurnCount = messages.filter((m) => m.id !== 'welcome').length + 1;
    void ensureFirestoreSession(trimmed);

    try {
      let modelMsg: UiMessage;

      if (taskMode === 'translate') {
        const resolvedTarget: VoiceLanguage =
          targetLanguage === 'same' ? (sourceLanguage === 'ff' ? 'en' : 'ff') : targetLanguage;
        const response = await fetch('/api/ai/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: trimmed,
            sourceLanguage,
            targetLanguage: resolvedTarget,
            dialectId: selectedDialect,
            lexiconEntries: lexiconEntries.slice(0, 30),
            trainedLexemes: trainedAsVerifiedRecords.slice(0, 40),
          }),
        });
        const data = (await response.json()) as {
          translation?: string;
          sourceLanguage?: VoiceLanguage;
          targetLanguage?: VoiceLanguage;
          verificationStatus?: 'verified' | 'partial' | 'uncertain';
          meaningAndContext?: string;
          alternatives?: string[];
          dialectDifferences?: string;
          unverifiedWords?: string[];
          usageNote?: string;
          dialectNotes?: string;
          matchedEntries?: VerifiedLexemeRecord[];
          error?: string;
        };
        if (!response.ok || !data.translation) {
          throw new Error(data.error || `Translation failed (${response.status})`);
        }

        const resolvedSource = data.sourceLanguage || (sourceLanguage === 'auto' ? 'ar' : sourceLanguage);
        const resolvedFinalTarget = data.targetLanguage || resolvedTarget;

        modelMsg = {
          id: `model-${Date.now()}`,
          role: 'model',
          text: data.translation,
          originalText: trimmed,
          language: resolvedFinalTarget,
          verificationStatus: data.verificationStatus || 'partial',
          matchedEntries: data.matchedEntries,
          translationBreakdown: {
            sourceLanguage: resolvedSource,
            targetLanguage: resolvedFinalTarget,
            meaningAndContext: data.meaningAndContext || data.usageNote || '',
            alternatives: Array.isArray(data.alternatives) ? data.alternatives : [],
            dialectDifferences: data.dialectDifferences || data.dialectNotes || '',
            unverifiedWords: Array.isArray(data.unverifiedWords) ? data.unverifiedWords : [],
          },
        };

        if (user?.emailVerified) {
          void persistTranslationHistory({
            sourceLanguage: resolvedSource,
            targetLanguage: resolvedFinalTarget,
            dialectId: selectedDialect,
            sourceText: trimmed,
            translatedText: data.translation,
            verificationStatus: modelMsg.verificationStatus || 'partial',
          }).catch(() => {});
        }
      } else {
        const chatPromise = fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            dialectId: selectedDialect,
            sourceLanguage,
            targetLanguage,
            mode: taskMode,
            history: historyToSend,
            lexiconEntries: lexiconEntries.slice(0, 30),
            trainedLexemes: trainedAsVerifiedRecords.slice(0, 40),
          }),
        });

        const extractController = new AbortController();
        const extractTimer = window.setTimeout(() => extractController.abort(), 9000);
        const extractPromise = fetch('/api/ai/learning/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: extractController.signal,
          body: JSON.stringify({
            text: trimmed,
            dialectId: selectedDialect,
            extraEntries: lexiconEntries.slice(0, 25),
          }),
        })
          .catch(() => null)
          .finally(() => window.clearTimeout(extractTimer));

        const [response, extractRes] = await Promise.all([chatPromise, extractPromise]);
        const data = (await response.json()) as {
          reply?: string;
          detectedInputLanguage?: VoiceLanguage;
          responseLanguage?: VoiceLanguage;
          verificationStatus?: 'verified' | 'partial' | 'uncertain';
          linguisticNotes?: string;
          grammarCorrections?: string;
          uncertaintyDisclosure?: string;
          clarificationQuestion?: string;
          matchedEntries?: VerifiedLexemeRecord[];
          error?: string;
        };
        if (!response.ok || !data.reply) {
          throw new Error(data.error || `Assistant error (${response.status})`);
        }

        let learningCandidate: LearningCandidateState | undefined;
        if (extractRes && extractRes.ok) {
          const ext = (await extractRes.json()) as {
            isLearningIntent?: boolean;
            requiresConfirmation?: boolean;
            confirmationPrompt?: string;
            isCorrection?: boolean;
            entryType?: LearningCandidateState['entryType'];
            headword?: string;
            sourceLanguage?: VoiceLanguage;
            pronunciationGuide?: string;
            ipa?: string;
            ajami?: string;
            partOfSpeech?: LearningCandidateState['partOfSpeech'];
            translations?: { ar?: string; en?: string; fr?: string };
            exampleSentence?: string;
            usageContext?: string;
            sourceName?: string;
            confidenceScore?: number;
          };
          if (ext.isLearningIntent && ext.headword) {
            learningCandidate = {
              candidateId: `cand-${Date.now()}`,
              isLearningIntent: true,
              intentType: ext.isCorrection ? 'implicit_correction' : 'explicit_teach',
              reason: ext.confirmationPrompt || '',
              requiresConfirmation: Boolean(ext.requiresConfirmation),
              entryType: ext.entryType || 'word',
              headword: ext.headword,
              sourceLanguage: ext.sourceLanguage || 'ff',
              pronunciationGuide: ext.pronunciationGuide || ext.headword,
              ipa: ext.ipa,
              ajami: ext.ajami,
              partOfSpeech: ext.partOfSpeech || 'noun',
              translations: {
                ar: ext.translations?.ar || '',
                en: ext.translations?.en || '',
                fr: ext.translations?.fr || '',
              },
              exampleSentence: ext.exampleSentence,
              usageContext: ext.usageContext,
              dialectId: selectedDialect,
              sourceName: ext.sourceName || 'Community Contribution',
              confidenceScore: ext.confidenceScore ?? 0.72,
            };
          }
        }

        modelMsg = {
          id: `model-${Date.now()}`,
          role: 'model',
          text: data.reply,
          language: data.responseLanguage,
          verificationStatus: data.verificationStatus || 'partial',
          linguisticNotes: data.linguisticNotes,
          grammarCorrections: data.grammarCorrections,
          uncertaintyDisclosure: data.uncertaintyDisclosure,
          clarificationQuestion: data.clarificationQuestion,
          matchedEntries: data.matchedEntries,
          learningCandidate,
        };
      }

      setMessages((prev) => [...prev, modelMsg]);
      setVoiceState('idle');

      if (user?.emailVerified) {
        void persistVoiceTurnMessage({
          messageId: userMsgId,
          sessionId,
          role: 'user',
          language: userMessage.language || 'ff',
          targetLanguage: modelMsg.language || 'ff',
          text: trimmed,
          transcript: sttMeta?.transcript,
          confidenceScore: sttMeta?.confidenceScore,
          verificationStatus: sttMeta ? 'partial' : 'verified',
          dialectId: selectedDialect,
          nextMessageCount: activeTurnCount,
          conversationTitle: activeTurnCount === 1 ? trimmed.slice(0, 72) : undefined,
        })
          .then(() =>
            persistVoiceTurnMessage({
              messageId: modelMsg.id,
              sessionId,
              role: 'assistant',
              language: modelMsg.language || 'ff',
              targetLanguage: modelMsg.language || 'ff',
              text: modelMsg.text,
              verificationStatus: modelMsg.verificationStatus || 'partial',
              dialectId: selectedDialect,
              matchedEntryIds: modelMsg.matchedEntries?.map((e) => e.id),
              nextMessageCount: activeTurnCount + 1,
            })
          )
          .then(() => refreshHistory())
          .catch(() => {});
      }

      if (autoSpeak) {
        void playSpeechForMessage(modelMsg.id, modelMsg.text, modelMsg.language, false);
      }

      window.setTimeout(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    } catch (err: unknown) {
      setVoiceState('idle');
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reach Fulani AI Voice service.'
      );
    }
  };

  // Pick up starter prompt from Home navigation if present
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const starter = window.sessionStorage.getItem('fulani_ai_starter_prompt');
    if (starter && starter.trim()) {
      window.sessionStorage.removeItem('fulani_ai_starter_prompt');
      void dispatchMessage(starter.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleRecording = async () => {
    if (voiceState === 'recording') {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    stopAudioPlayback();
    setErrorMsg(null);
    setPendingTranscript(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setVoiceState('mic_denied');
      setErrorMsg(vs.statusMicDenied);
      inputRef.current?.focus();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        audioContextRef.current = ctx;
        setAnalyserNode(analyser);
      }

      const preferredMime = pickSupportedRecorderMime();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) recordedChunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        stopRecordingHardware();
        const mimeType = recorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(recordedChunksRef.current, { type: mimeType });
        recordedChunksRef.current = [];

        if (audioBlob.size < 256) {
          setVoiceState('idle');
          setErrorMsg('Recording was too short. Please try again.');
          return;
        }

        setVoiceState('transcribing');
        try {
          const audioBase64 = await blobToBase64(audioBlob);
          const res = await fetch('/api/ai/voice/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType,
              languageHint: sourceLanguage,
              dialectId: selectedDialect,
            }),
          });
          const data = (await res.json()) as {
            transcript?: string;
            detectedLanguage?: VoiceLanguage;
            confidenceScore?: number;
            verificationStatus?: 'verified' | 'needs_review' | 'rejected';
            requiresUserConfirmation?: boolean;
            uncertainSpeechWarning?: string;
            provider?: string;
            error?: string;
          };
          if (!res.ok) {
            throw new Error(data.error || `Speech transcription failed (${res.status})`);
          }

          const transcript = (data.transcript || '').trim();
          const detectedLanguage = data.detectedLanguage || 'ff';
          const confidenceScore =
            typeof data.confidenceScore === 'number' ? data.confidenceScore : 0.6;
          const verificationStatus = data.verificationStatus || 'needs_review';

          if (user?.emailVerified && transcript) {
            void ensureFirestoreSession(transcript).then(() =>
              persistSpeechTranscription({
                sessionId,
                language: detectedLanguage,
                transcript,
                provider: data.provider || 'gemini-3.5-transcribe',
                confidenceScore,
                verificationStatus,
              }).catch(() => {})
            );
          }

          setVoiceState('idle');

          if (
            data.requiresUserConfirmation ||
            verificationStatus !== 'verified' ||
            !transcript
          ) {
            setPendingTranscript({
              text: transcript,
              detectedLanguage,
              confidenceScore,
              verificationStatus,
              warning: data.uncertainSpeechWarning,
              provider: data.provider || 'gemini-3.5-transcribe',
            });
            return;
          }

          await dispatchMessage(transcript, {
            transcript,
            confidenceScore,
            detectedLang: detectedLanguage,
          });
        } catch (err: unknown) {
          setVoiceState('idle');
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to transcribe audio.'
          );
          inputRef.current?.focus();
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setVoiceState('recording');
    } catch {
      stopRecordingHardware();
      setVoiceState('mic_denied');
      setErrorMsg(vs.statusMicDenied);
      inputRef.current?.focus();
    }
  };

  const toggleLiveVoice = async () => {
    if (voiceState === 'live_active' || voiceState === 'live_connecting') {
      stopLiveSession();
      return;
    }

    if (voiceState === 'recording' && mediaRecorderRef.current?.state !== 'inactive') {
      mediaRecorderRef.current?.stop();
    }
    stopAudioPlayback();
    setErrorMsg(null);
    setPendingTranscript(null);
    setLiveInputTranscript('');
    setLiveOutputTranscript('');
    setLiveMatchedEntries([]);
    liveInputAccRef.current = '';
    liveOutputAccRef.current = '';

    setVoiceState('live_connecting');

    const client = new LiveVoiceBridgeClient({
      onStatus: (status, detail) => {
        if (status === 'connected') setVoiceState('live_active');
        else if (status === 'connecting') setVoiceState('live_connecting');
        else if (status === 'error') {
          setErrorMsg(detail || 'Live voice connection failed.');
          stopLiveSession();
        } else if (status === 'closed') {
          setLiveAiSpeaking(false);
          setAnalyserNode(null);
          setVoiceState((prev) =>
            prev === 'live_active' || prev === 'live_connecting' ? 'idle' : prev
          );
        }
      },
      onAnalyser: (analyser) => setAnalyserNode(analyser),
      onSpeakingChange: (speaking) => setLiveAiSpeaking(speaking),
      onInputTranscript: (chunk) => {
        liveInputAccRef.current = `${liveInputAccRef.current} ${chunk}`.trim();
        setLiveInputTranscript(liveInputAccRef.current);
      },
      onOutputTranscript: (chunk) => {
        liveOutputAccRef.current = `${liveOutputAccRef.current} ${chunk}`.trim();
        setLiveOutputTranscript(liveOutputAccRef.current);
      },
      onMatchedEntries: (matched) => setLiveMatchedEntries(matched),
      onProposedTrainedWord: (word) => {
        if (word.valid) void handleSaveTrainedWordDirect(word);
      },
      onTurnComplete: () => {
        const userText = liveInputAccRef.current.trim();
        const modelText = liveOutputAccRef.current.trim();
        if (userText || modelText) {
          const ts = Date.now();
          setMessages((prev) => {
            const added: UiMessage[] = [];
            if (userText) {
              added.push({
                id: `live-u-${ts}`,
                role: 'user',
                text: userText,
                verificationStatus: 'partial',
              });
            }
            if (modelText) {
              added.push({
                id: `live-m-${ts}`,
                role: 'model',
                text: modelText,
                verificationStatus: liveMatchedEntries.length > 0 ? 'verified' : 'partial',
                matchedEntries:
                  liveMatchedEntries.length > 0 ? liveMatchedEntries : undefined,
              });
            }
            return [...prev, ...added];
          });
        }
        liveInputAccRef.current = '';
        liveOutputAccRef.current = '';
      },
      onInterrupted: () => {
        liveOutputAccRef.current = '';
        setLiveOutputTranscript('');
      },
    });

    liveClientRef.current = client;

    try {
      await client.start({
        dialectId: selectedDialect,
        targetLanguage,
        voiceName: ttsVoice,
        trainedLexemes: trainedAsVerifiedRecords,
        lexiconEntries,
      });
    } catch (err: unknown) {
      stopLiveSession();
      setVoiceState('mic_denied');
      setErrorMsg(err instanceof Error ? err.message : vs.statusMicDenied);
    }
  };

  const handleFeedback = async (
    msg: UiMessage,
    rating: FeedbackRating,
    suggestedCorrection?: string
  ) => {
    setFeedbackNotice(null);
    const lang = msg.language || 'ff';
    try {
      const res = await fetch('/api/ai/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          messageId: msg.id,
          language: lang,
          rating,
          suggestedCorrection,
          dialectId: selectedDialect,
        }),
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        throw new Error(body.error || 'Could not save feedback.');
      }
      if (user?.emailVerified) {
        await persistAiFeedback({
          sessionId,
          messageId: msg.id,
          language: lang,
          rating,
          suggestedCorrection,
        }).catch(() => {});
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, feedbackGiven: rating } : m))
      );
      setEditingFeedbackMsgId(null);
      setCorrectionDraft('');
      setFeedbackNotice(vs.feedbackSaved);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit feedback.');
    }
  };

  const handleLoadConversation = async (conv: AiConversation) => {
    if (!user?.uid) return;
    stopAudioPlayback();
    setErrorMsg(null);
    setPendingTranscript(null);
    setSessionId(conv.sessionId);
    setSessionPersisted(true);
    setSelectedDialect(conv.dialectId || FULANI_DIALECTS[0].id);
    try {
      const rows = await fetchSessionVoiceMessages(user.uid, conv.sessionId);
      if (rows.length === 0) {
        setMessages([
          {
            id: 'welcome',
            role: 'model',
            text: t.assistant.welcomeMessage,
            verificationStatus: 'verified',
          },
        ]);
      } else {
        setMessages(
          rows.map((r) => ({
            id: r.id,
            role: r.role === 'assistant' ? 'model' : 'user',
            text: r.text,
            language: r.language,
            verificationStatus:
              r.verificationStatus === 'unverified' ? 'uncertain' : r.verificationStatus,
            transcript: r.transcript,
            confidenceScore: r.confidenceScore,
          }))
        );
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load saved conversation.'
      );
    }
  };

  const handleDocumentTranslateUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 512_000) {
      setErrorMsg('Document must be 500 KB or smaller.');
      return;
    }
    try {
      const content = (await file.text()).trim().slice(0, 1900);
      if (!content) {
        setErrorMsg('Selected document appears to be empty.');
        return;
      }
      setTaskMode('translate');
      if (targetLanguage === 'same') setTargetLanguage('ff');
      await dispatchMessage(content);
    } catch {
      setErrorMsg('Could not read the uploaded text file.');
    }
  };

  const handleCopyText = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      window.setTimeout(() => {
        setCopiedMsgId((prev) => (prev === msgId ? null : prev));
      }, 1800);
    } catch {
      // Ignore
    }
  };

  const handleReset = () => {
    stopAudioPlayback();
    stopLiveSession();
    setSessionId(generateSessionId());
    setSessionPersisted(false);
    setPendingTranscript(null);
    setErrorMsg(null);
    setFeedbackNotice(null);
    setLiveInputTranscript('');
    setLiveOutputTranscript('');
    setLiveMatchedEntries([]);
    setMessages([
      {
        id: 'welcome',
        role: 'model',
        text: t.assistant.welcomeMessage,
        verificationStatus: 'verified',
      },
    ]);
  };

  const activeStatusLabel =
    voiceState === 'live_connecting'
      ? vs.statusLiveConnecting
      : voiceState === 'live_active'
      ? vs.statusLiveConnected
      : voiceState === 'recording'
      ? vs.statusRecording
      : voiceState === 'transcribing'
      ? vs.statusTranscribing
      : voiceState === 'thinking'
      ? vs.statusThinking
      : voiceState === 'speaking'
      ? vs.statusSpeaking
      : voiceState === 'mic_denied'
      ? vs.statusMicDenied
      : vs.statusIdle;

  const isBusy =
    voiceState === 'thinking' ||
    voiceState === 'transcribing' ||
    voiceState === 'live_connecting';

  const showWelcomeStarters = messages.length <= 1;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-[calc(100vh-110px)] flex bg-[#F8F5EE] dark:bg-[#141210] text-[#1C1917] dark:text-[#F5F2EB] overflow-x-hidden"
    >
      {/* Left / Start Collapsible Sidebar */}
      <AssistantSidebar
        locale={locale}
        t={t}
        open={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        sessionId={sessionId}
        conversations={savedConversations}
        learnedCount={trainedLexemes.length + learningSubmissions.length}
        onNewChat={handleReset}
        onLoadConversation={(c) => void handleLoadConversation(c)}
        onOpenMemory={() => setModalTab('memory')}
        onOpenSettings={() => setModalTab('settings')}
        onNavigate={onNavigate}
      />

      {/* Main Conversational Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Workspace Top Bar */}
        <div className="sticky top-0 z-20 px-4 sm:px-6 py-2.5 border-b border-[#E2DDD2] dark:border-[#332E28] bg-white/95 dark:bg-[#1E1B18]/95 backdrop-blur-sm flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label={vs.sidebarToggle}
              onClick={() => setSidebarOpen((v) => !v)}
              className="p-2 rounded-lg border border-[#E2DDD2] dark:border-[#332E28] text-[#57534E] dark:text-[#C7C1B8] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E2DDD2] dark:border-[#332E28] text-xs font-medium hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-[#9A3412] dark:text-[#D97706]" />
              <span className="hidden sm:inline">{vs.newChat}</span>
            </button>

            <select
              aria-label={t.assistant.dialectLabel}
              dir="ltr"
              value={selectedDialect}
              onChange={(e) => setSelectedDialect(e.target.value)}
              className="max-w-[180px] sm:max-w-[230px] px-2.5 py-1.5 rounded-lg bg-[#F8F5EE] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs font-medium truncate focus:outline-none"
            >
              {FULANI_DIALECTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Compact Mode Switcher */}
            <div
              role="tablist"
              aria-label="Assistant mode"
              className="hidden md:inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F4EFE6] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28]"
            >
              {(
                [
                  { id: 'chat', label: vs.modeChat, icon: <Sparkles className="w-3 h-3" /> },
                  {
                    id: 'translate',
                    label: vs.modeTranslate,
                    icon: <Languages className="w-3 h-3" />,
                  },
                  {
                    id: 'grammar',
                    label: vs.modeGrammar,
                    icon: <ShieldCheck className="w-3 h-3" />,
                  },
                  {
                    id: 'dialect',
                    label: vs.modeDialect,
                    icon: <Globe2 className="w-3 h-3" />,
                  },
                ] as const
              ).map((tab) => {
                const active = taskMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setTaskMode(tab.id);
                      if (tab.id === 'translate' && targetLanguage === 'same') {
                        setTargetLanguage('ff');
                      }
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#9A3412] dark:bg-[#D97706] text-white'
                        : 'text-[#57534E] dark:text-[#C7C1B8] hover:text-[#1C1917] dark:hover:text-white'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setModalTab('memory')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#141210] text-xs font-medium hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
            >
              <Brain className="w-3.5 h-3.5 text-[#9A3412] dark:text-[#D97706]" />
              <span className="hidden sm:inline">{vs.memoryDrawer}</span>
            </button>

            <button
              type="button"
              aria-label={vs.settingsDrawer}
              onClick={() => setModalTab('settings')}
              className="p-2 rounded-lg border border-[#E2DDD2] dark:border-[#332E28] bg-white dark:bg-[#141210] text-[#57534E] dark:text-[#C7C1B8] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Translation 6-Direction Quick Bar when Translate Mode Active */}
        {taskMode === 'translate' && (
          <div className="px-4 sm:px-6 py-2 border-b border-[#E2DDD2] dark:border-[#332E28] bg-[#F4EFE6]/70 dark:bg-[#191613]">
            <div className="max-w-3xl mx-auto flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono uppercase text-[11px] text-[#78716C] dark:text-[#A8A29E]">
                {vs.translationDirectionLabel}:
              </span>
              <select
                aria-label={vs.sourceLangLabel}
                value={sourceLanguage}
                onChange={(e) =>
                  setSourceLanguage(e.target.value as AssistantLanguageOrAuto)
                }
                className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
              >
                <option value="auto">{vs.autoDetect}</option>
                <option value="ff">Fulfulde / Pulaar</option>
                <option value="ar">العربية</option>
                <option value="en">English</option>
                <option value="fr">Français</option>
              </select>
              <span aria-hidden="true">→</span>
              <select
                aria-label={vs.targetLangLabel}
                value={targetLanguage === 'same' ? 'ff' : targetLanguage}
                onChange={(e) =>
                  setTargetLanguage(e.target.value as AssistantTargetLanguage)
                }
                className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28]"
              >
                <option value="ff">Fulfulde / Pulaar</option>
                <option value="ar">العربية</option>
                <option value="en">English</option>
                <option value="fr">Français</option>
              </select>
            </div>
          </div>
        )}

        {/* Offline / Live / Transcript Banners */}
        {isOffline && (
          <div className="px-4 sm:px-6 pt-3">
            <div className="max-w-3xl mx-auto rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-900 px-4 py-2.5 flex items-center gap-2 text-xs text-red-800 dark:text-red-200">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>{vs.offlineNotice}</span>
            </div>
          </div>
        )}

        {/* Centered Chat Stream */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          <div className="max-w-3xl mx-auto space-y-5">
            {showWelcomeStarters && (
              <div className="text-center space-y-4 py-4">
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] shadow-sm">
                  <FulaniAiEmblem className="w-9 h-9" />
                </div>
                <div className="space-y-1.5">
                  <h1 className="font-serif text-2xl sm:text-3xl font-semibold">
                    {t.assistant.title}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#57534E] dark:text-[#C7C1B8] max-w-xl mx-auto leading-relaxed">
                    {t.assistant.subtitle}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-start pt-2">
                  {t.assistant.starters.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={isBusy}
                      onClick={() => void dispatchMessage(prompt)}
                      dir={detectTextDirection(prompt)}
                      className="p-3.5 rounded-xl bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] hover:border-[#9A3412] dark:hover:border-[#D97706] text-xs sm:text-sm text-[#1C1917] dark:text-[#F5F2EB] transition-colors text-start"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Live Voice Active Panel */}
            {(voiceState === 'live_active' ||
              liveInputTranscript ||
              liveOutputTranscript) && (
              <div
                role="region"
                aria-label={vs.liveBadge}
                className="rounded-xl border border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/20 p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    <Radio className="w-3.5 h-3.5" />
                    {vs.liveBadge}
                  </span>
                  {liveAiSpeaking && (
                    <span className="font-medium text-emerald-700 dark:text-emerald-300">
                      {vs.statusSpeaking}
                    </span>
                  )}
                </div>
                {liveInputTranscript && (
                  <p dir="auto">
                    <strong>{vs.liveInputTranscript}: </strong>
                    {liveInputTranscript}
                  </p>
                )}
                {liveOutputTranscript && (
                  <p dir="auto">
                    <strong>{vs.liveOutputTranscript}: </strong>
                    {liveOutputTranscript}
                  </p>
                )}
              </div>
            )}

            {/* Pending STT Confirmation Gate */}
            {pendingTranscript && (
              <div
                role="region"
                aria-label={vs.confirmTranscriptTitle}
                className="rounded-xl border border-[#D97706]/50 bg-[#FFFBF2] dark:bg-[#231D15] p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2 font-semibold text-[#9A3412] dark:text-[#FBBF24]">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    {vs.confirmTranscriptTitle}
                  </span>
                  <span className="font-mono text-[11px]">
                    {LANG_LABELS[pendingTranscript.detectedLanguage]} ·{' '}
                    {Math.round(pendingTranscript.confidenceScore * 100)}%
                  </span>
                </div>
                {pendingTranscript.warning && (
                  <p className="text-[#57534E] dark:text-[#C7C1B8]">
                    {pendingTranscript.warning}
                  </p>
                )}
                <textarea
                  rows={2}
                  dir="auto"
                  value={pendingTranscript.text}
                  onChange={(e) =>
                    setPendingTranscript((p) => (p ? { ...p, text: e.target.value } : null))
                  }
                  className="w-full rounded-lg bg-white dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] px-3 py-2 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingTranscript(null)}
                    className="px-3 py-1.5 rounded-lg border border-[#E2DDD2] dark:border-[#332E28]"
                  >
                    {vs.discardTranscript}
                  </button>
                  <button
                    type="button"
                    disabled={!pendingTranscript.text.trim()}
                    onClick={() =>
                      void dispatchMessage(pendingTranscript.text, {
                        transcript: pendingTranscript.text,
                        confidenceScore: pendingTranscript.confidenceScore,
                        detectedLang: pendingTranscript.detectedLanguage,
                      })
                    }
                    className="px-4 py-1.5 rounded-lg bg-[#9A3412] dark:bg-[#D97706] text-white font-semibold"
                  >
                    {vs.confirmSend}
                  </button>
                </div>
              </div>
            )}

            {/* Message Bubbles */}
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const statusBadge =
                msg.verificationStatus === 'verified'
                  ? {
                      label: vs.verifiedBadge,
                      cls: 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300',
                    }
                  : msg.verificationStatus === 'uncertain'
                  ? {
                      label: vs.uncertainBadge,
                      cls: 'border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300',
                    }
                  : {
                      label: vs.partialBadge,
                      cls: 'border-[#E2DDD2] dark:border-[#332E28] bg-[#F4EFE6] dark:bg-[#26221E] text-[#57534E] dark:text-[#C7C1B8]',
                    };

              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <article
                    dir={detectTextDirection(msg.text)}
                    className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed space-y-2.5 ${
                      isUser
                        ? 'bg-[#9A3412] dark:bg-[#B45309] text-white'
                        : 'bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] text-[#1C1917] dark:text-[#F5F2EB] shadow-sm'
                    }`}
                  >
                    {!isUser && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#E2DDD2]/70 dark:border-[#332E28]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded border ${statusBadge.cls}`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            {statusBadge.label}
                          </span>
                          {msg.language && (
                            <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-[#F4EFE6] dark:bg-[#26221E] text-[#57534E] dark:text-[#C7C1B8]">
                              {LANG_LABELS[msg.language]}
                            </span>
                          )}
                        </div>

                        {!msg.translationBreakdown && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                void playSpeechForMessage(
                                  msg.id,
                                  msg.text,
                                  msg.language,
                                  false
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md border border-[#E2DDD2] dark:border-[#332E28] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
                            >
                              {playingMsgId === msg.id ? (
                                <VolumeX className="w-3 h-3 text-[#9A3412]" />
                              ) : (
                                <Volume2 className="w-3 h-3 text-[#9A3412] dark:text-[#D97706]" />
                              )}
                              <span>{playingMsgId === msg.id ? vs.stopVoice : vs.playVoice}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void playSpeechForMessage(
                                  `${msg.id}-slow`,
                                  msg.text,
                                  msg.language,
                                  true
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md border border-[#E2DDD2] dark:border-[#332E28] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
                            >
                              <RotateCcw className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                              <span>{vs.slowListen}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyText(msg.id, msg.text)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md border border-[#E2DDD2] dark:border-[#332E28] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]"
                            >
                              {copiedMsgId === msg.id ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {msg.translationBreakdown ? (
                      <TranslationResultPanel
                        message={msg}
                        dialectId={selectedDialect}
                        t={t}
                        onPlaySpeech={(id, txt, lng, slow) =>
                          playSpeechForMessage(id, txt, lng, Boolean(slow))
                        }
                      />
                    ) : (
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    )}

                    {msg.linguisticNotes && (
                      <p className="text-xs text-[#57534E] dark:text-[#C7C1B8] border-s-2 border-[#D97706] ps-2.5">
                        {msg.linguisticNotes}
                      </p>
                    )}

                    {msg.grammarCorrections && (
                      <p className="text-xs text-emerald-800 dark:text-emerald-300 border-s-2 border-emerald-500 ps-2.5">
                        {msg.grammarCorrections}
                      </p>
                    )}

                    {msg.uncertaintyDisclosure && (
                      <p className="text-xs text-amber-800 dark:text-amber-300 border-s-2 border-amber-500 ps-2.5">
                        {msg.uncertaintyDisclosure}
                      </p>
                    )}

                    {msg.clarificationQuestion && (
                      <p className="text-xs text-[#9A3412] dark:text-[#FBBF24]">
                        <strong>{vs.clarificationLabel}: </strong>
                        {msg.clarificationQuestion}
                      </p>
                    )}

                    {msg.matchedEntries && msg.matchedEntries.length > 0 && (
                      <div dir="ltr" className="flex flex-wrap gap-1.5 pt-1">
                        {msg.matchedEntries.slice(0, 4).map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] rounded bg-[#F4EFE6] dark:bg-[#26221E] border border-[#E2DDD2] dark:border-[#332E28]"
                          >
                            <strong className="font-mono text-[#9A3412] dark:text-[#FBBF24]">
                              {m.headword}
                            </strong>
                            <span className="text-[#78716C] dark:text-[#A8A29E]">
                              ({m.knowledgeStatus || m.sourceType || 'core'})
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                    {msg.learningCandidate && (
                      <LearningConfirmationCard
                        candidate={msg.learningCandidate}
                        t={t}
                        onConfirmSave={handleConfirmLearningCandidate}
                        onDismiss={(cid) =>
                          setMessages((prev) =>
                            prev.map((m) =>
                              m.learningCandidate?.candidateId === cid
                                ? {
                                    ...m,
                                    learningCandidate: {
                                      ...m.learningCandidate,
                                      dismissed: true,
                                    },
                                  }
                                : m
                            )
                          )
                        }
                      />
                    )}

                    {!isUser && msg.id !== 'welcome' && (
                      <div className="pt-1.5 border-t border-[#E2DDD2]/60 dark:border-[#332E28] flex flex-wrap items-center gap-2 text-[11px] text-[#78716C] dark:text-[#A8A29E]">
                        <button
                          type="button"
                          onClick={() => void handleFeedback(msg, 'accurate')}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                            msg.feedbackGiven === 'accurate'
                              ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300'
                              : 'border-transparent hover:border-[#E2DDD2]'
                          }`}
                        >
                          <ThumbsUp className="w-3 h-3" />
                          <span>{vs.feedbackAccurate}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFeedbackMsgId(
                              editingFeedbackMsgId === msg.id ? null : msg.id
                            );
                            setCorrectionDraft('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-transparent hover:border-[#E2DDD2]"
                        >
                          <ThumbsDown className="w-3 h-3" />
                          <span>{vs.feedbackFix}</span>
                        </button>
                      </div>
                    )}

                    {editingFeedbackMsgId === msg.id && (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={correctionDraft}
                          onChange={(e) => setCorrectionDraft(e.target.value)}
                          placeholder={vs.feedbackFix}
                          className="flex-1 px-2.5 py-1 rounded-lg bg-[#F8F5EE] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void handleFeedback(
                              msg,
                              'needs_correction',
                              correctionDraft.trim() || undefined
                            )
                          }
                          className="px-3 py-1 rounded-lg bg-[#9A3412] text-white text-xs font-medium"
                        >
                          {t.assistant.sendButton}
                        </button>
                      </div>
                    )}
                  </article>
                </div>
              );
            })}

            {feedbackNotice && (
              <p className="text-center text-xs text-emerald-700 dark:text-emerald-400">
                {feedbackNotice}
              </p>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-4 py-2.5 text-xs text-red-800 dark:text-red-200"
              >
                {errorMsg}
              </div>
            )}

            <div ref={endRef} />
          </div>
        </div>

        {/* Fixed Bottom Composer */}
        <div className="sticky bottom-0 z-20 border-t border-[#E2DDD2] dark:border-[#332E28] bg-white/95 dark:bg-[#1E1B18]/95 backdrop-blur-sm px-4 sm:px-6 py-3">
          <div className="max-w-3xl mx-auto space-y-2.5">
            {voiceState !== 'idle' && (
              <VoiceWaveform
                isRecording={
                  voiceState === 'recording' || voiceState === 'live_active'
                }
                isSpeaking={voiceState === 'speaking' || liveAiSpeaking}
                isThinking={isBusy}
                analyserNode={analyserNode}
                statusLabel={activeStatusLabel}
              />
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void dispatchMessage(input);
              }}
              className="flex items-center gap-2 rounded-2xl bg-[#F8F5EE] dark:bg-[#141210] border border-[#E2DDD2] dark:border-[#332E28] px-2.5 py-2 focus-within:border-[#9A3412] dark:focus-within:border-[#D97706]"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.csv,text/plain"
                onChange={(e) => void handleDocumentTranslateUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                aria-label={vs.uploadDocument}
                title={vs.uploadDocument}
                disabled={isBusy}
                onClick={() => fileInputRef.current?.click()}
                className="p-2 rounded-xl text-[#57534E] dark:text-[#C7C1B8] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E] disabled:opacity-40"
              >
                <FileUp className="w-4 h-4" />
              </button>

              <button
                type="button"
                aria-label={
                  voiceState === 'recording' ? vs.micStop : vs.micStart
                }
                title={voiceState === 'recording' ? vs.micStop : vs.micStart}
                disabled={isBusy || voiceState === 'live_active'}
                onClick={() => void toggleRecording()}
                className={`p-2 rounded-xl transition-colors disabled:opacity-40 ${
                  voiceState === 'recording'
                    ? 'bg-[#9A3412] text-white'
                    : voiceState === 'mic_denied'
                    ? 'text-red-600'
                    : 'text-[#57534E] dark:text-[#C7C1B8] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]'
                }`}
              >
                {voiceState === 'recording' ? (
                  <Square className="w-4 h-4 fill-current" />
                ) : voiceState === 'mic_denied' ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>

              <input
                ref={inputRef}
                type="text"
                dir="auto"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t.assistant.inputPlaceholder}
                disabled={voiceState === 'thinking' || voiceState === 'transcribing'}
                className="flex-1 min-w-0 bg-transparent px-2 py-1 text-sm text-[#1C1917] dark:text-[#F5F2EB] placeholder:text-[#78716C] focus:outline-none"
              />

              <button
                type="button"
                aria-label={
                  voiceState === 'live_active' || voiceState === 'live_connecting'
                    ? vs.liveStop
                    : vs.liveStart
                }
                title={
                  voiceState === 'live_active' || voiceState === 'live_connecting'
                    ? vs.liveStop
                    : vs.liveStart
                }
                disabled={
                  voiceState === 'recording' ||
                  voiceState === 'thinking' ||
                  voiceState === 'transcribing'
                }
                onClick={() => void toggleLiveVoice()}
                className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors disabled:opacity-40 ${
                  voiceState === 'live_active'
                    ? 'bg-emerald-600 text-white'
                    : voiceState === 'live_connecting'
                    ? 'bg-[#D97706] text-white'
                    : 'border border-[#E2DDD2] dark:border-[#332E28] text-[#1C1917] dark:text-[#F5F2EB] hover:bg-[#EFEAE0] dark:hover:bg-[#26221E]'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {voiceState === 'live_active' || voiceState === 'live_connecting'
                    ? vs.liveStop
                    : vs.liveStart}
                </span>
              </button>

              <button
                type="submit"
                aria-label={t.assistant.sendButton}
                disabled={
                  !input.trim() ||
                  voiceState === 'thinking' ||
                  voiceState === 'transcribing'
                }
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#9A3412] dark:bg-[#D97706] text-white text-xs font-semibold hover:bg-[#7C2D12] disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {voiceState === 'thinking'
                    ? t.assistant.sending
                    : t.assistant.sendButton}
                </span>
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Memory & Settings Modal */}
      <MemoryAndSettingsModal
        openTab={modalTab}
        onClose={() => setModalTab(null)}
        onSwitchTab={(tab) => setModalTab(tab)}
        t={t}
        selectedDialect={selectedDialect}
        onChangeDialect={setSelectedDialect}
        sourceLanguage={sourceLanguage}
        onChangeSourceLanguage={setSourceLanguage}
        targetLanguage={targetLanguage}
        onChangeTargetLanguage={setTargetLanguage}
        taskMode={taskMode}
        onChangeTaskMode={setTaskMode}
        autoSpeak={autoSpeak}
        onChangeAutoSpeak={setAutoSpeak}
        ttsVoice={ttsVoice}
        onChangeTtsVoice={setTtsVoice}
        capabilities={capabilities}
        lexiconEntries={lexiconEntries}
        trainedLexemes={trainedLexemes}
        learningSubmissions={learningSubmissions}
        dialectAnnotations={dialectAnnotations}
        onPlaySpeech={(id, txt, lng, slow) =>
          playSpeechForMessage(id, txt, lng, Boolean(slow))
        }
        onSearchLogged={(q) => void incrementSearchAnalytic(q)}
        onSaveSubmissionDirect={async (payload) => {
          const dialect = getDialectById(payload.dialectId);
          const validated = validateTrainedLexemeInput({
            ...payload,
            dialectName: dialect.name,
            trainingWeight: 1.5,
          });
          if (validated.valid) await handleSaveTrainedWordDirect(validated);
          if (user?.emailVerified) {
            const created = await createLearningSubmission({
              entryType: 'word',
              headword: payload.headword,
              sourceLanguage: 'ff',
              pronunciationGuide: payload.pronunciationGuide,
              ipa: payload.ipa,
              ajami: payload.ajami,
              partOfSpeech: payload.partOfSpeech,
              translations: payload.translations,
              exampleSentence: payload.exampleSentence,
              usageContext: payload.usageContext,
              dialectId: payload.dialectId,
              dialectName: dialect.name,
              sourceName: 'Memory Studio Contribution',
              initialStatus: 'proposed',
            });
            setLearningSubmissions((prev) => [created, ...prev]);
          }
        }}
        onCorrectSubmission={async (sub, patch) => {
          const updated = await updateProposedLearningSubmission(sub, patch);
          setLearningSubmissions((prev) => {
            const exists = prev.some((p) => p.id === updated.id);
            return exists
              ? prev.map((p) => (p.id === updated.id ? updated : p))
              : [updated, ...prev];
          });
        }}
        onBoostTrained={async (item) => {
          const updated = await reinforceTrainedLexeme(item, 0.4);
          setTrainedLexemes((prev) =>
            prev.map((p) => (p.id === updated.id ? updated : p))
          );
        }}
        onDeleteTrained={async (id) => {
          await deleteTrainedLexeme(id);
          setTrainedLexemes((prev) => prev.filter((p) => p.id !== id));
        }}
        onSaveAnnotation={async (term, note) => {
          await createDialectAnnotation({
            dialectId: selectedDialect,
            term,
            note,
            language: sourceLanguage === 'auto' ? 'ff' : sourceLanguage,
          });
        }}
      />
    </div>
  );
}
