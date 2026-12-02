import type { FeedbackRating, VoiceLanguage } from '../../types/database.ts';
import { isValidVoiceLanguage } from '../ai/languageEngine.ts';

export const VOICE_BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  DIALECT_MAX: 64,
  TEXT_MAX: 3000,
  TRANSCRIPT_MAX: 2000,
  AUDIO_REF_MAX: 256,
  PROVIDER_MAX: 80,
  TITLE_MAX: 160,
  TERM_MAX: 120,
  NOTE_MAX: 800,
  CORRECTION_MAX: 600,
  COMMENT_MAX: 800,
};

export interface FeedbackValidationInput {
  sessionId?: unknown;
  messageId?: unknown;
  language?: unknown;
  rating?: unknown;
  suggestedCorrection?: unknown;
  comment?: unknown;
  dialectId?: unknown;
}

export interface ValidatedFeedbackPayload {
  valid: boolean;
  error?: string;
  sessionId: string;
  messageId: string;
  language: VoiceLanguage;
  rating: FeedbackRating;
  suggestedCorrection?: string;
  comment?: string;
  dialectId: string;
}

const VALID_RATINGS: FeedbackRating[] = ['accurate', 'needs_correction', 'uncertain'];

export function validateFeedbackPayload(body: unknown): ValidatedFeedbackPayload {
  const fallback: ValidatedFeedbackPayload = {
    valid: false,
    sessionId: '',
    messageId: '',
    language: 'ff',
    rating: 'uncertain',
    dialectId: 'pulaar-fuuta-tooro',
  };

  if (!body || typeof body !== 'object') {
    return { ...fallback, error: 'Feedback payload must be a JSON object.' };
  }

  const record = body as FeedbackValidationInput;
  const sessionId = typeof record.sessionId === 'string' ? record.sessionId.trim() : '';
  const messageId = typeof record.messageId === 'string' ? record.messageId.trim() : '';

  if (
    !sessionId ||
    sessionId.length > VOICE_BLUEPRINT_LIMITS.ID_MAX ||
    !VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(sessionId)
  ) {
    return { ...fallback, error: 'Valid sessionId is required.' };
  }

  if (
    !messageId ||
    messageId.length > VOICE_BLUEPRINT_LIMITS.ID_MAX ||
    !VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(messageId)
  ) {
    return { ...fallback, error: 'Valid messageId is required.' };
  }

  if (!VALID_RATINGS.includes(record.rating as FeedbackRating)) {
    return { ...fallback, error: 'Rating must be accurate, needs_correction, or uncertain.' };
  }

  const language: VoiceLanguage = isValidVoiceLanguage(record.language) ? record.language : 'ff';
  const dialectId =
    typeof record.dialectId === 'string' &&
    record.dialectId.trim() &&
    VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(record.dialectId.trim())
      ? record.dialectId.trim().slice(0, VOICE_BLUEPRINT_LIMITS.DIALECT_MAX)
      : 'pulaar-fuuta-tooro';

  const suggestedCorrection =
    typeof record.suggestedCorrection === 'string' && record.suggestedCorrection.trim()
      ? record.suggestedCorrection.trim().slice(0, VOICE_BLUEPRINT_LIMITS.CORRECTION_MAX)
      : undefined;

  const comment =
    typeof record.comment === 'string' && record.comment.trim()
      ? record.comment.trim().slice(0, VOICE_BLUEPRINT_LIMITS.COMMENT_MAX)
      : undefined;

  return {
    valid: true,
    sessionId,
    messageId,
    language,
    rating: record.rating as FeedbackRating,
    suggestedCorrection,
    comment,
    dialectId,
  };
}

export function validateDialectAnnotationInput(input: {
  dialectId: string;
  term: string;
  note: string;
  language: VoiceLanguage;
}): { valid: boolean; error?: string } {
  const dialectId = input.dialectId.trim();
  const term = input.term.trim();
  const note = input.note.trim();

  if (!dialectId || !VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(dialectId)) {
    return { valid: false, error: 'Valid dialectId is required.' };
  }
  if (!term || term.length > VOICE_BLUEPRINT_LIMITS.TERM_MAX) {
    return { valid: false, error: 'Term must be between 1 and 120 characters.' };
  }
  if (note.length < 3 || note.length > VOICE_BLUEPRINT_LIMITS.NOTE_MAX) {
    return { valid: false, error: 'Dialect note must be between 3 and 800 characters.' };
  }
  if (!isValidVoiceLanguage(input.language)) {
    return { valid: false, error: 'Unsupported annotation language.' };
  }
  return { valid: true };
}

export const TRAINED_LEXEME_LIMITS = {
  HEADWORD_MAX: 120,
  PRONUNCIATION_MAX: 200,
  TRANSLATION_MAX: 300,
  CONTEXT_MAX: 500,
  WEIGHT_MIN: 0.5,
  WEIGHT_MAX: 5.0,
} as const;

const VALID_POS = ['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'proverb', 'phrase'] as const;

export interface ValidatedTrainedLexeme {
  valid: boolean;
  error?: string;
  headword: string;
  ajami?: string;
  ipa?: string;
  pronunciationGuide: string;
  partOfSpeech: (typeof VALID_POS)[number];
  nounClass?: string;
  dialectId: string;
  dialectName: string;
  translations: { ar: string; en: string; fr: string };
  exampleSentence?: string;
  usageContext?: string;
  trainingWeight: number;
}

export function validateTrainedLexemeInput(body: unknown): ValidatedTrainedLexeme {
  const fallback: ValidatedTrainedLexeme = {
    valid: false,
    headword: '',
    pronunciationGuide: '',
    partOfSpeech: 'noun',
    dialectId: 'pulaar-fuuta-tooro',
    dialectName: 'Pulaar (Fuuta Tooro)',
    translations: { ar: '', en: '', fr: '' },
    trainingWeight: 1.5,
  };

  if (!body || typeof body !== 'object') {
    return { ...fallback, error: 'Trained word payload must be an object.' };
  }

  const r = body as Record<string, unknown>;
  const headword = typeof r.headword === 'string' ? r.headword.trim() : '';
  if (!headword || headword.length > TRAINED_LEXEME_LIMITS.HEADWORD_MAX) {
    return { ...fallback, error: 'Fulfulde word (headword) must be 1 to 120 characters.' };
  }

  const tr = (r.translations && typeof r.translations === 'object' ? r.translations : {}) as Record<
    string,
    unknown
  >;
  const ar = typeof tr.ar === 'string' ? tr.ar.trim() : '';
  const en = typeof tr.en === 'string' ? tr.en.trim() : '';
  const fr = typeof tr.fr === 'string' ? tr.fr.trim() : '';
  if (!ar && !en && !fr) {
    return { ...fallback, error: 'Provide at least one meaning in Arabic, English, or French.' };
  }

  const resolvedAr = (ar || en || fr).slice(0, TRAINED_LEXEME_LIMITS.TRANSLATION_MAX);
  const resolvedEn = (en || ar || fr).slice(0, TRAINED_LEXEME_LIMITS.TRANSLATION_MAX);
  const resolvedFr = (fr || en || ar).slice(0, TRAINED_LEXEME_LIMITS.TRANSLATION_MAX);

  const pronunciationGuide = (
    typeof r.pronunciationGuide === 'string' && r.pronunciationGuide.trim()
      ? r.pronunciationGuide.trim()
      : headword
  ).slice(0, TRAINED_LEXEME_LIMITS.PRONUNCIATION_MAX);

  const dialectId =
    typeof r.dialectId === 'string' &&
    r.dialectId.trim() &&
    VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(r.dialectId.trim())
      ? r.dialectId.trim().slice(0, VOICE_BLUEPRINT_LIMITS.DIALECT_MAX)
      : 'pulaar-fuuta-tooro';

  const dialectName =
    typeof r.dialectName === 'string' && r.dialectName.trim()
      ? r.dialectName.trim().slice(0, 80)
      : dialectId;

  const partOfSpeech = VALID_POS.includes(r.partOfSpeech as (typeof VALID_POS)[number])
    ? (r.partOfSpeech as (typeof VALID_POS)[number])
    : 'noun';

  const rawWeight = typeof r.trainingWeight === 'number' ? r.trainingWeight : 1.5;
  const trainingWeight = Math.max(
    TRAINED_LEXEME_LIMITS.WEIGHT_MIN,
    Math.min(TRAINED_LEXEME_LIMITS.WEIGHT_MAX, rawWeight)
  );

  return {
    valid: true,
    headword,
    ajami: typeof r.ajami === 'string' && r.ajami.trim() ? r.ajami.trim().slice(0, 120) : undefined,
    ipa: typeof r.ipa === 'string' && r.ipa.trim() ? r.ipa.trim().slice(0, 120) : undefined,
    pronunciationGuide,
    partOfSpeech,
    nounClass:
      typeof r.nounClass === 'string' && r.nounClass.trim()
        ? r.nounClass.trim().slice(0, 32)
        : undefined,
    dialectId,
    dialectName,
    translations: { ar: resolvedAr, en: resolvedEn, fr: resolvedFr },
    exampleSentence:
      typeof r.exampleSentence === 'string' && r.exampleSentence.trim()
        ? r.exampleSentence.trim().slice(0, 300)
        : undefined,
    usageContext:
      typeof r.usageContext === 'string' && r.usageContext.trim()
        ? r.usageContext.trim().slice(0, TRAINED_LEXEME_LIMITS.CONTEXT_MAX)
        : undefined,
    trainingWeight,
  };
}

export const LEARNING_BLUEPRINT_LIMITS = {
  HEADWORD_MAX: 240,
  PRONUNCIATION_MAX: 240,
  IPA_MAX: 160,
  AJAMI_MAX: 200,
  TRANSLATION_MAX: 300,
  EXAMPLE_MAX: 400,
  CONTEXT_MAX: 600,
  SOURCE_NAME_MAX: 140,
  REGION_MAX: 120,
  REVIEW_NOTES_MAX: 500,
  AUDIO_BASE64_MAX: 180000,
  DURATION_MS_MAX: 60000,
} as const;

const VALID_ENTRY_TYPES = ['word', 'phrase', 'sentence', 'grammar'] as const;
const VALID_LEARNING_POS = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'proverb',
  'phrase',
  'sentence',
  'grammar',
] as const;
const VALID_KNOWLEDGE_STATUS = [
  'proposed',
  'under_review',
  'approved',
  'disputed',
  'corrected',
  'dialect_specific',
] as const;
const VALID_SOURCE_TYPES = [
  'academic_lexicon',
  'field_recording',
  'community_elder',
  'manuscript',
  'user_contribution',
] as const;
const VALID_RELIABILITY_TIERS = ['scholarly', 'editorial', 'community', 'unverified'] as const;

export interface ValidatedLearningSubmission {
  valid: boolean;
  error?: string;
  entryType: (typeof VALID_ENTRY_TYPES)[number];
  headword: string;
  sourceLanguage: VoiceLanguage;
  pronunciationGuide: string;
  ipa?: string;
  ajami?: string;
  partOfSpeech: (typeof VALID_LEARNING_POS)[number];
  translations: { ar: string; en: string; fr: string };
  exampleSentence?: string;
  usageContext?: string;
  dialectId: string;
  dialectName: string;
  region?: string;
  sourceName: string;
  correctionOfId?: string;
  confidenceScore: number;
}

export function validateLearningSubmissionInput(body: unknown): ValidatedLearningSubmission {
  const fallback: ValidatedLearningSubmission = {
    valid: false,
    entryType: 'word',
    headword: '',
    sourceLanguage: 'ff',
    pronunciationGuide: '',
    partOfSpeech: 'noun',
    translations: { ar: '', en: '', fr: '' },
    dialectId: 'pulaar-fuuta-tooro',
    dialectName: 'Pulaar (Fuuta Tooro)',
    sourceName: 'Community Contribution',
    confidenceScore: 0.7,
  };

  if (!body || typeof body !== 'object') {
    return { ...fallback, error: 'Learning submission payload must be an object.' };
  }

  const r = body as Record<string, unknown>;
  const headword = typeof r.headword === 'string' ? r.headword.trim() : '';
  if (!headword || headword.length > LEARNING_BLUEPRINT_LIMITS.HEADWORD_MAX) {
    return { ...fallback, error: 'Headword or phrase must be between 1 and 240 characters.' };
  }

  const tr = (r.translations && typeof r.translations === 'object' ? r.translations : {}) as Record<
    string,
    unknown
  >;
  const ar = typeof tr.ar === 'string' ? tr.ar.trim() : '';
  const en = typeof tr.en === 'string' ? tr.en.trim() : '';
  const fr = typeof tr.fr === 'string' ? tr.fr.trim() : '';
  if (!ar && !en && !fr) {
    return { ...fallback, error: 'Provide at least one gloss in Arabic, English, or French.' };
  }

  const resolvedAr = (ar || en || fr).slice(0, LEARNING_BLUEPRINT_LIMITS.TRANSLATION_MAX);
  const resolvedEn = (en || ar || fr).slice(0, LEARNING_BLUEPRINT_LIMITS.TRANSLATION_MAX);
  const resolvedFr = (fr || en || ar).slice(0, LEARNING_BLUEPRINT_LIMITS.TRANSLATION_MAX);

  const entryType = VALID_ENTRY_TYPES.includes(r.entryType as (typeof VALID_ENTRY_TYPES)[number])
    ? (r.entryType as (typeof VALID_ENTRY_TYPES)[number])
    : headword.trim().split(/\s+/).length >= 4
    ? 'sentence'
    : headword.trim().split(/\s+/).length >= 2
    ? 'phrase'
    : 'word';

  const partOfSpeech = VALID_LEARNING_POS.includes(
    r.partOfSpeech as (typeof VALID_LEARNING_POS)[number]
  )
    ? (r.partOfSpeech as (typeof VALID_LEARNING_POS)[number])
    : entryType === 'sentence'
    ? 'sentence'
    : entryType === 'phrase'
    ? 'phrase'
    : entryType === 'grammar'
    ? 'grammar'
    : 'noun';

  const sourceLanguage: VoiceLanguage = isValidVoiceLanguage(r.sourceLanguage)
    ? r.sourceLanguage
    : 'ff';

  const dialectId =
    typeof r.dialectId === 'string' &&
    r.dialectId.trim() &&
    VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(r.dialectId.trim())
      ? r.dialectId.trim().slice(0, VOICE_BLUEPRINT_LIMITS.DIALECT_MAX)
      : 'pulaar-fuuta-tooro';

  const dialectName =
    typeof r.dialectName === 'string' && r.dialectName.trim()
      ? r.dialectName.trim().slice(0, 80)
      : dialectId;

  const sourceName =
    typeof r.sourceName === 'string' && r.sourceName.trim()
      ? r.sourceName.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.SOURCE_NAME_MAX)
      : 'Community Contribution';

  const pronunciationGuide = (
    typeof r.pronunciationGuide === 'string' && r.pronunciationGuide.trim()
      ? r.pronunciationGuide.trim()
      : headword
  ).slice(0, LEARNING_BLUEPRINT_LIMITS.PRONUNCIATION_MAX);

  const rawConf = typeof r.confidenceScore === 'number' ? r.confidenceScore : 0.72;
  const confidenceScore = Number(Math.max(0, Math.min(1, rawConf)).toFixed(2));

  const correctionOfId =
    typeof r.correctionOfId === 'string' &&
    r.correctionOfId.trim() &&
    VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(r.correctionOfId.trim())
      ? r.correctionOfId.trim().slice(0, VOICE_BLUEPRINT_LIMITS.ID_MAX)
      : undefined;

  return {
    valid: true,
    entryType,
    headword,
    sourceLanguage,
    pronunciationGuide,
    ipa:
      typeof r.ipa === 'string' && r.ipa.trim()
        ? r.ipa.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.IPA_MAX)
        : undefined,
    ajami:
      typeof r.ajami === 'string' && r.ajami.trim()
        ? r.ajami.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.AJAMI_MAX)
        : undefined,
    partOfSpeech,
    translations: { ar: resolvedAr, en: resolvedEn, fr: resolvedFr },
    exampleSentence:
      typeof r.exampleSentence === 'string' && r.exampleSentence.trim()
        ? r.exampleSentence.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.EXAMPLE_MAX)
        : undefined,
    usageContext:
      typeof r.usageContext === 'string' && r.usageContext.trim()
        ? r.usageContext.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.CONTEXT_MAX)
        : undefined,
    dialectId,
    dialectName,
    region:
      typeof r.region === 'string' && r.region.trim()
        ? r.region.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.REGION_MAX)
        : undefined,
    sourceName,
    correctionOfId,
    confidenceScore,
  };
}

export function validateLearningReviewInput(body: unknown): {
  valid: boolean;
  error?: string;
  submissionId: string;
  decision: (typeof VALID_KNOWLEDGE_STATUS)[number];
  reviewerNotes?: string;
} {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Review payload must be an object.', submissionId: '', decision: 'under_review' };
  }
  const r = body as Record<string, unknown>;
  const submissionId = typeof r.submissionId === 'string' ? r.submissionId.trim() : '';
  if (
    !submissionId ||
    submissionId.length > VOICE_BLUEPRINT_LIMITS.ID_MAX ||
    !VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(submissionId)
  ) {
    return { valid: false, error: 'Valid submissionId is required.', submissionId: '', decision: 'under_review' };
  }
  if (!VALID_KNOWLEDGE_STATUS.includes(r.decision as (typeof VALID_KNOWLEDGE_STATUS)[number])) {
    return { valid: false, error: 'Invalid review decision status.', submissionId, decision: 'under_review' };
  }
  const reviewerNotes =
    typeof r.reviewerNotes === 'string' && r.reviewerNotes.trim()
      ? r.reviewerNotes.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.REVIEW_NOTES_MAX)
      : undefined;
  return {
    valid: true,
    submissionId,
    decision: r.decision as (typeof VALID_KNOWLEDGE_STATUS)[number],
    reviewerNotes,
  };
}

export function validatePronunciationRecordInput(body: unknown): {
  valid: boolean;
  error?: string;
  targetId: string;
  headword: string;
  dialectId: string;
  mimeType: string;
  audioBase64?: string;
  durationMs: number;
} {
  const fallback = {
    valid: false,
    targetId: '',
    headword: '',
    dialectId: 'pulaar-fuuta-tooro',
    mimeType: 'audio/webm',
    durationMs: 0,
  };
  if (!body || typeof body !== 'object') {
    return { ...fallback, error: 'Pronunciation payload must be an object.' };
  }
  const r = body as Record<string, unknown>;
  const targetId = typeof r.targetId === 'string' ? r.targetId.trim() : '';
  const headword = typeof r.headword === 'string' ? r.headword.trim() : '';
  if (!targetId || !VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(targetId) || targetId.length > 128) {
    return { ...fallback, error: 'Valid targetId is required.' };
  }
  if (!headword || headword.length > 160) {
    return { ...fallback, error: 'Headword must be 1 to 160 characters.' };
  }
  const dialectId =
    typeof r.dialectId === 'string' && VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(r.dialectId.trim())
      ? r.dialectId.trim().slice(0, 64)
      : 'pulaar-fuuta-tooro';
  const mimeType =
    typeof r.mimeType === 'string' && r.mimeType.trim().length >= 3
      ? r.mimeType.split(';')[0].trim().slice(0, 64)
      : 'audio/webm';
  const audioBase64 = typeof r.audioBase64 === 'string' ? r.audioBase64.trim() : '';
  if (!audioBase64 || audioBase64.length > LEARNING_BLUEPRINT_LIMITS.AUDIO_BASE64_MAX) {
    return {
      ...fallback,
      error: 'Pronunciation clip must be under ~135KB base64 (short clear recording).',
    };
  }
  if (!/^[A-Za-z0-9+/=]+$/.test(audioBase64)) {
    return { ...fallback, error: 'Invalid base64 audio recording.' };
  }
  const durationMs =
    typeof r.durationMs === 'number' && Number.isFinite(r.durationMs)
      ? Math.max(200, Math.min(LEARNING_BLUEPRINT_LIMITS.DURATION_MS_MAX, Math.round(r.durationMs)))
      : 2000;
  return {
    valid: true,
    targetId,
    headword,
    dialectId,
    mimeType,
    audioBase64,
    durationMs,
  };
}

export function validateLanguageSourceInput(body: unknown): {
  valid: boolean;
  error?: string;
  title: string;
  author: string;
  sourceType: (typeof VALID_SOURCE_TYPES)[number];
  dialectId?: string;
  reliabilityTier: (typeof VALID_RELIABILITY_TIERS)[number];
  referenceUrl?: string;
  notes?: string;
} {
  const fallback = {
    valid: false,
    title: '',
    author: '',
    sourceType: 'community_elder' as const,
    reliabilityTier: 'community' as const,
  };
  if (!body || typeof body !== 'object') {
    return { ...fallback, error: 'Source payload must be an object.' };
  }
  const r = body as Record<string, unknown>;
  const title = typeof r.title === 'string' ? r.title.trim() : '';
  const author = typeof r.author === 'string' ? r.author.trim() : '';
  if (title.length < 2 || title.length > 160) {
    return { ...fallback, error: 'Source title must be 2 to 160 characters.' };
  }
  if (author.length < 2 || author.length > 120) {
    return { ...fallback, error: 'Author/institution must be 2 to 120 characters.' };
  }
  const sourceType = VALID_SOURCE_TYPES.includes(r.sourceType as (typeof VALID_SOURCE_TYPES)[number])
    ? (r.sourceType as (typeof VALID_SOURCE_TYPES)[number])
    : 'community_elder';
  const reliabilityTier = VALID_RELIABILITY_TIERS.includes(
    r.reliabilityTier as (typeof VALID_RELIABILITY_TIERS)[number]
  )
    ? (r.reliabilityTier as (typeof VALID_RELIABILITY_TIERS)[number])
    : 'community';
  return {
    valid: true,
    title,
    author,
    sourceType,
    dialectId:
      typeof r.dialectId === 'string' && r.dialectId.trim()
        ? r.dialectId.trim().slice(0, 64)
        : undefined,
    reliabilityTier,
    referenceUrl:
      typeof r.referenceUrl === 'string' && r.referenceUrl.trim()
        ? r.referenceUrl.trim().slice(0, 300)
        : undefined,
    notes:
      typeof r.notes === 'string' && r.notes.trim() ? r.notes.trim().slice(0, 500) : undefined,
  };
}

