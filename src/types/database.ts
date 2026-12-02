import type { Locale } from './dictionary';

export type UserRole = 'contributor' | 'reviewer' | 'admin';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  preferredLocale: Locale;
  contributionsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContactMessage {
  id: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
  senderUid: string;
  createdAt: string;
}

export interface PlatformSupportSettings {
  bankName: string;
  accountNumber: string;
  whatsappNumber: string;
  updatedAt: string;
}

export interface TransparencySummary {
  hasPublishedTotal: boolean;
  totalAmount: number;
  currency: string;
  notes?: string;
  updatedAt: string;
}

export type TransparencyRecordType = 'allocation' | 'milestone' | 'report';

export interface TransparencyRecord {
  id: string;
  recordType: TransparencyRecordType;
  title: string;
  categoryOrPhase: string;
  amountLabel?: string;
  statusLabel: string;
  summary: string;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export type VoiceLanguage = 'ff' | 'ar' | 'en' | 'fr';
export type VerificationStatus = 'verified' | 'partial' | 'uncertain' | 'needs_review' | 'pending' | 'reviewed' | 'accepted' | 'disputed' | 'rejected';

export interface VoiceSession {
  id: string;
  userId: string;
  language: VoiceLanguage | 'auto';
  targetLanguage: VoiceLanguage | 'same';
  dialectId: string;
  status: 'active' | 'archived';
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface VoiceMessage {
  id: string;
  sessionId: string;
  userId: string;
  role: 'user' | 'assistant';
  language: VoiceLanguage;
  targetLanguage: VoiceLanguage;
  text: string;
  transcript?: string;
  audioStorageRef?: string;
  confidenceScore?: number;
  verificationStatus: 'verified' | 'partial' | 'uncertain' | 'unverified';
  dialectId: string;
  matchedEntryIds?: string[];
  createdAt: string;
}

export interface SpeechTranscription {
  id: string;
  sessionId: string;
  userId: string;
  language: VoiceLanguage | 'auto';
  transcript: string;
  audioStorageRef?: string;
  provider: string;
  confidenceScore: number;
  verificationStatus: 'verified' | 'needs_review' | 'rejected';
  createdAt: string;
}

export interface AiConversation {
  id: string;
  userId: string;
  sessionId: string;
  title: string;
  primaryLanguage: VoiceLanguage;
  dialectId: string;
  turnCount: number;
  verificationStatus: 'verified' | 'partial' | 'uncertain';
  createdAt: string;
  updatedAt: string;
}

export type FeedbackRating = 'accurate' | 'needs_correction' | 'uncertain';

export interface AiFeedbackRecord {
  id: string;
  userId: string;
  sessionId: string;
  messageId: string;
  language: VoiceLanguage;
  rating: FeedbackRating;
  suggestedCorrection?: string;
  comment?: string;
  verificationStatus: 'pending' | 'reviewed' | 'accepted';
  createdAt: string;
}

export interface DialectAnnotation {
  id: string;
  userId: string;
  dialectId: string;
  term: string;
  note: string;
  language: VoiceLanguage;
  verificationStatus: 'pending' | 'verified' | 'disputed';
  createdAt: string;
  updatedAt: string;
}

export type TrainedMasteryLevel = 'new' | 'practiced' | 'verified';

export interface TrainedLexeme {
  id: string;
  userId: string;
  headword: string;
  ajami?: string;
  ipa?: string;
  pronunciationGuide: string;
  partOfSpeech: 'noun' | 'verb' | 'adjective' | 'adverb' | 'pronoun' | 'proverb' | 'phrase';
  nounClass?: string;
  dialectId: string;
  dialectName: string;
  translations: {
    ar: string;
    en: string;
    fr: string;
  };
  exampleSentence?: string;
  usageContext?: string;
  trainingWeight: number;
  usageCount: number;
  masteryLevel: TrainedMasteryLevel;
  visibility: 'private' | 'shared';
  createdAt: string;
  updatedAt: string;
}

export type KnowledgeStatus =
  | 'proposed'
  | 'under_review'
  | 'approved'
  | 'disputed'
  | 'corrected'
  | 'dialect_specific';

export type LearningEntryType = 'word' | 'phrase' | 'sentence' | 'grammar';

export type LearningPartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'pronoun'
  | 'proverb'
  | 'phrase'
  | 'sentence'
  | 'grammar';

export interface LearningSubmission {
  id: string;
  userId: string;
  contributorName: string;
  entryType: LearningEntryType;
  headword: string;
  normalizedHeadword: string;
  sourceLanguage: VoiceLanguage;
  pronunciationGuide: string;
  ipa?: string;
  ajami?: string;
  partOfSpeech: LearningPartOfSpeech;
  translations: {
    ar: string;
    en: string;
    fr: string;
  };
  exampleSentence?: string;
  usageContext?: string;
  dialectId: string;
  dialectName: string;
  region?: string;
  sourceName: string;
  status: KnowledgeStatus;
  confidenceScore: number;
  correctionOfId?: string;
  reviewerNotes?: string;
  reviewedByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LearningReview {
  id: string;
  submissionId: string;
  contributorUid: string;
  reviewerUid: string;
  decision: KnowledgeStatus;
  reviewerNotes?: string;
  createdAt: string;
}

export interface PronunciationRecord {
  id: string;
  userId: string;
  speakerName: string;
  targetId: string;
  headword: string;
  dialectId: string;
  mimeType: string;
  audioBase64?: string;
  audioStorageRef?: string;
  durationMs: number;
  status: KnowledgeStatus;
  createdAt: string;
}

export type LanguageSourceType =
  | 'academic_lexicon'
  | 'field_recording'
  | 'community_elder'
  | 'manuscript'
  | 'user_contribution';

export type SourceReliabilityTier = 'scholarly' | 'editorial' | 'community' | 'unverified';

export interface LanguageSource {
  id: string;
  title: string;
  author: string;
  sourceType: LanguageSourceType;
  dialectId?: string;
  reliabilityTier: SourceReliabilityTier;
  referenceUrl?: string;
  notes?: string;
  createdAt: string;
}

export interface UserMemory {
  id: string;
  userId: string;
  memoryKey: string;
  memoryValue: string;
  dialectId?: string;
  updatedAt: string;
}

export type VocabularyRelationType =
  | 'synonym'
  | 'antonym'
  | 'dialect_variant'
  | 'derived_from'
  | 'collocation';

export interface VocabularyRelation {
  id: string;
  sourceHeadword: string;
  targetHeadword: string;
  relationType: VocabularyRelationType;
  dialectId?: string;
  status: 'proposed' | 'approved';
  createdByUid: string;
  createdAt: string;
}

export interface TranslationHistory {
  id: string;
  userId: string;
  sourceLanguage: VoiceLanguage;
  targetLanguage: VoiceLanguage;
  dialectId: string;
  sourceText: string;
  translatedText: string;
  verificationStatus: 'verified' | 'partial' | 'uncertain';
  createdAt: string;
}

export type AuditActionType =
  | 'create'
  | 'edit'
  | 'correct'
  | 'approve'
  | 'dispute'
  | 'dialect_tag'
  | 'import';

export interface KnowledgeAuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  entityType: string;
  entityId: string;
  action: AuditActionType;
  summary: string;
  createdAt: string;
}

export interface SearchAnalytic {
  id: string;
  queryText: string;
  searchCount: number;
  updatedAt: string;
}

