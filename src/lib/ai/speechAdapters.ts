import type { VoiceLanguage } from '../../types/database.ts';
import type { AssistantLanguageOrAuto, VerifiedLexemeRecord } from './languageEngine.ts';
import {
  isValidVoiceLanguage,
  parseVerifiedLexemeArray,
  retrieveVerifiedDictionaryMatches,
} from './languageEngine.ts';

export type SpeechSupportLevel = 'native' | 'guided_experimental' | 'unsupported';

export interface SpeechLanguageCapability {
  language: VoiceLanguage;
  label: string;
  sttProvider: string;
  sttLevel: SpeechSupportLevel;
  ttsProvider: string;
  ttsLevel: SpeechSupportLevel;
  requiresTranscriptConfirmation: boolean;
  notes: string;
}

export const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/webm',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
] as const;

export const ALLOWED_TTS_VOICES = ['Kore', 'Fenrir', 'Charon', 'Puck', 'Zephyr'] as const;
export type TtsVoiceName = (typeof ALLOWED_TTS_VOICES)[number];

export function getSpeechProviderCapabilities(): SpeechLanguageCapability[] {
  return [
    {
      language: 'ff',
      label: 'Fulfulde / Pulaar',
      sttProvider: 'Gemini 3.5 Transcribe (Guided Experimental) + Text Fallback',
      sttLevel: 'guided_experimental',
      ttsProvider: 'Gemini 3.8 Flash Lite TTS (Phonetic-Guided)',
      ttsLevel: 'guided_experimental',
      requiresTranscriptConfirmation: true,
      notes:
        'Fulfulde speech recognition is tested independently per utterance. Always verify the recognized transcript or use text input fallback before translating.',
    },
    {
      language: 'ar',
      label: 'Arabic (العربية)',
      sttProvider: 'Gemini 3.5 Transcribe',
      sttLevel: 'native',
      ttsProvider: 'Gemini 3.8 Flash Lite TTS',
      ttsLevel: 'native',
      requiresTranscriptConfirmation: false,
      notes: 'Full speech-to-text and natural Arabic WAV synthesis supported.',
    },
    {
      language: 'en',
      label: 'English',
      sttProvider: 'Gemini 3.5 Transcribe',
      sttLevel: 'native',
      ttsProvider: 'Gemini 3.8 Flash Lite TTS',
      ttsLevel: 'native',
      requiresTranscriptConfirmation: false,
      notes: 'Full speech-to-text and English WAV synthesis supported.',
    },
    {
      language: 'fr',
      label: 'French (Français)',
      sttProvider: 'Gemini 3.5 Transcribe',
      sttLevel: 'native',
      ttsProvider: 'Gemini 3.8 Flash Lite TTS',
      ttsLevel: 'native',
      requiresTranscriptConfirmation: false,
      notes: 'Full speech-to-text and French WAV synthesis supported.',
    },
  ];
}

export function getCapabilityForLanguage(lang: VoiceLanguage): SpeechLanguageCapability {
  const all = getSpeechProviderCapabilities();
  return all.find((c) => c.language === lang) ?? all[0];
}

export interface TranscriptionSafetyEvaluation {
  verificationStatus: 'verified' | 'needs_review' | 'rejected';
  requiresUserConfirmation: boolean;
  uncertainSpeechWarning?: string;
}

export function evaluateTranscriptionSafety(options: {
  transcript: string;
  detectedLanguage: VoiceLanguage;
  confidenceScore: number;
}): TranscriptionSafetyEvaluation {
  const clean = options.transcript.trim();
  const confidence = Math.max(0, Math.min(1, options.confidenceScore));

  if (!clean) {
    return {
      verificationStatus: 'rejected',
      requiresUserConfirmation: true,
      uncertainSpeechWarning:
        'No clear speech was detected. Please try recording again or type your message using the text fallback.',
    };
  }

  if (options.detectedLanguage === 'ff') {
    return {
      verificationStatus: 'needs_review',
      requiresUserConfirmation: true,
      uncertainSpeechWarning:
        confidence < 0.75
          ? 'Fulfulde speech recognition has low confidence. Review and confirm the transcript before translating.'
          : 'Fulfulde transcription is guided-experimental; confirm spelling (especially ɓ, ɗ, ƴ, ŋ) before sending.',
    };
  }

  if (confidence < 0.72) {
    return {
      verificationStatus: 'needs_review',
      requiresUserConfirmation: true,
      uncertainSpeechWarning:
        'Audio clarity was low. Please review and confirm the transcript before translating.',
    };
  }

  return {
    verificationStatus: 'verified',
    requiresUserConfirmation: false,
  };
}

export function buildPhoneticSpeechDirective(options: {
  text: string;
  language: VoiceLanguage;
  trainedAndVerifiedEntries?: VerifiedLexemeRecord[];
}): string {
  const entries = options.trainedAndVerifiedEntries;
  if (!entries || entries.length === 0) return '';
  const matches = retrieveVerifiedDictionaryMatches(options.text, entries, undefined, 5);
  const hints = matches
    .filter((m) => m.pronunciationGuide || m.ipa)
    .map((m) => {
      const guide = m.pronunciationGuide ? `pronounce "${m.pronunciationGuide}"` : '';
      const ipa = m.ipa ? `IPA ${m.ipa}` : '';
      return `${m.headword} (${[guide, ipa].filter(Boolean).join(', ')})`;
    });
  if (hints.length === 0) return '';
  return ` Phonetic pronunciation guidance for Fulfulde terms: ${hints.join('; ')}.`;
}

export function buildSpeechSynthesisStyle(options: {
  language: VoiceLanguage;
  voiceName: TtsVoiceName;
  phoneticDirective?: string;
}): string {
  const base =
    options.language === 'ff'
      ? 'Warm, clear, measured educational pronunciation reading Fulfulde/Pulaar syllables slowly and articulately with careful distinction of vowels and consonants.'
      : options.language === 'ar'
      ? 'Clear, articulate, warm Modern Standard and Sudanese-friendly Arabic voice assistant.'
      : options.language === 'fr'
      ? 'Clear, warm, natural French linguistic assistant pronunciation.'
      : 'Clear, calm, helpful English linguistic assistant pronunciation.';
  return options.phoneticDirective ? `${base}${options.phoneticDirective}` : base;
}

export interface ValidatedTranscribeRequest {
  valid: boolean;
  error?: string;
  audioBase64: string;
  mimeType: string;
  languageHint: AssistantLanguageOrAuto;
  dialectId: string;
}

export function normalizeAudioMimeType(raw: string): string {
  const base = raw.split(';')[0].trim().toLowerCase();
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  return base;
}

export function validateTranscribeRequest(body: unknown): ValidatedTranscribeRequest {
  const fallback: ValidatedTranscribeRequest = {
    valid: false,
    audioBase64: '',
    mimeType: 'audio/webm',
    languageHint: 'auto',
    dialectId: 'pulaar-fuuta-tooro',
  };

  if (!body || typeof body !== 'object') {
    return { ...fallback, error: 'Request payload must be a JSON object.' };
  }

  const record = body as Record<string, unknown>;
  const audioBase64 = typeof record.audioBase64 === 'string' ? record.audioBase64.trim() : '';
  if (!audioBase64) {
    return { ...fallback, error: 'Recorded audio data (audioBase64) is required.' };
  }
  if (audioBase64.length > 8_000_000) {
    return { ...fallback, error: 'Audio recording exceeds the 6 MB maximum upload limit.' };
  }
  if (!/^[A-Za-z0-9+/=]+$/.test(audioBase64)) {
    return { ...fallback, error: 'Invalid base64 audio encoding.' };
  }

  const rawMime = typeof record.mimeType === 'string' ? record.mimeType : 'audio/webm';
  const mimeType = normalizeAudioMimeType(rawMime);
  if (!ALLOWED_AUDIO_MIME_TYPES.includes(mimeType as (typeof ALLOWED_AUDIO_MIME_TYPES)[number])) {
    return { ...fallback, error: `Unsupported audio MIME type: ${mimeType}` };
  }

  const languageHint: AssistantLanguageOrAuto =
    record.languageHint === 'auto' || isValidVoiceLanguage(record.languageHint)
      ? record.languageHint
      : 'auto';

  const dialectId =
    typeof record.dialectId === 'string' && record.dialectId.trim()
      ? record.dialectId.trim().slice(0, 64)
      : 'pulaar-fuuta-tooro';

  return {
    valid: true,
    audioBase64,
    mimeType,
    languageHint,
    dialectId,
  };
}

export interface ValidatedSynthesizeRequest {
  valid: boolean;
  error?: string;
  text: string;
  language: VoiceLanguage;
  voiceName: TtsVoiceName;
  extraEntries: VerifiedLexemeRecord[];
}

export function validateSynthesizeRequest(body: unknown): ValidatedSynthesizeRequest {
  const fallback: ValidatedSynthesizeRequest = {
    valid: false,
    text: '',
    language: 'ff',
    voiceName: 'Kore',
    extraEntries: [],
  };

  if (!body || typeof body !== 'object') {
    return { ...fallback, error: 'Request payload must be a JSON object.' };
  }

  const record = body as Record<string, unknown>;
  const text = typeof record.text === 'string' ? record.text.trim() : '';
  if (!text) {
    return { ...fallback, error: 'Text to synthesize is required.' };
  }
  if (text.length > 1500) {
    return { ...fallback, error: 'Text for speech synthesis must be 1500 characters or fewer.' };
  }

  const language: VoiceLanguage = isValidVoiceLanguage(record.language) ? record.language : 'ff';
  const voiceCandidate = typeof record.voiceName === 'string' ? record.voiceName.trim() : '';
  const voiceName: TtsVoiceName = ALLOWED_TTS_VOICES.includes(voiceCandidate as TtsVoiceName)
    ? (voiceCandidate as TtsVoiceName)
    : language === 'ar'
    ? 'Fenrir'
    : 'Kore';

  const dialectId =
    typeof record.dialectId === 'string' && record.dialectId.trim()
      ? record.dialectId.trim().slice(0, 64)
      : 'pulaar-fuuta-tooro';

  const extraEntries = [
    ...parseVerifiedLexemeArray(record.lexiconEntries, dialectId, false),
    ...parseVerifiedLexemeArray(record.trainedLexemes, dialectId, true),
  ];

  return {
    valid: true,
    text,
    language,
    voiceName,
    extraEntries,
  };
}
