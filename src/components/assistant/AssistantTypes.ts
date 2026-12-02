import type {
  FeedbackRating,
  LearningEntryType,
  LearningPartOfSpeech,
  VoiceLanguage,
} from '../../types/database';
import type { VerifiedLexemeRecord } from '../../lib/ai/languageEngine';

export interface LearningCandidateState {
  candidateId: string;
  isLearningIntent: boolean;
  intentType: 'explicit_teach' | 'implicit_correction' | 'question_only' | 'ambiguous_teach' | 'normal_chat';
  reason: string;
  requiresConfirmation: boolean;
  entryType: LearningEntryType;
  headword: string;
  sourceLanguage: VoiceLanguage;
  pronunciationGuide: string;
  ipa?: string;
  ajami?: string;
  partOfSpeech: LearningPartOfSpeech;
  translations: { ar: string; en: string; fr: string };
  exampleSentence?: string;
  usageContext?: string;
  dialectId: string;
  sourceName: string;
  confidenceScore: number;
  correctionOfId?: string;
  savedSubmissionId?: string;
  savedStatus?: string;
  dismissed?: boolean;
}

export interface TranslationBreakdownState {
  sourceLanguage: VoiceLanguage;
  targetLanguage: VoiceLanguage;
  meaningAndContext: string;
  alternatives: string[];
  dialectDifferences: string;
  unverifiedWords: string[];
}

export interface UiMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  originalText?: string;
  language?: VoiceLanguage;
  verificationStatus?: 'verified' | 'partial' | 'uncertain';
  linguisticNotes?: string;
  grammarCorrections?: string;
  uncertaintyDisclosure?: string;
  clarificationQuestion?: string;
  matchedEntries?: VerifiedLexemeRecord[];
  translationBreakdown?: TranslationBreakdownState;
  learningCandidate?: LearningCandidateState;
  feedbackGiven?: FeedbackRating;
  transcript?: string;
  confidenceScore?: number;
}

export interface PendingTranscript {
  text: string;
  detectedLanguage: VoiceLanguage;
  confidenceScore: number;
  verificationStatus: 'verified' | 'needs_review' | 'rejected';
  warning?: string;
  provider: string;
}

export type VoiceEngineState =
  | 'idle'
  | 'recording'
  | 'transcribing'
  | 'thinking'
  | 'speaking'
  | 'live_connecting'
  | 'live_active'
  | 'mic_denied';

export const LANG_LABELS: Record<VoiceLanguage, string> = {
  ff: 'Fulfulde / Pulaar',
  ar: 'العربية (Arabic)',
  en: 'English',
  fr: 'Français',
};

export function detectTextDirection(text: string): 'rtl' | 'ltr' {
  return /[\u0600-\u06FF]/.test(text) ? 'rtl' : 'ltr';
}

export function generateSessionId(): string {
  return `vs-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function base64ToAudioBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/wav' });
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export function pickSupportedRecorderMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return undefined;
}
