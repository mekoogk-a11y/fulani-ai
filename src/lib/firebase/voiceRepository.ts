import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './client';
import type {
  AiConversation,
  AiFeedbackRecord,
  DialectAnnotation,
  FeedbackRating,
  SpeechTranscription,
  TrainedLexeme,
  TrainedMasteryLevel,
  VoiceLanguage,
  VoiceMessage,
  VoiceSession,
} from '../../types/database';
import {
  TRAINED_LEXEME_LIMITS,
  VOICE_BLUEPRINT_LIMITS,
} from '../validation/voiceValidation';

function toIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function fetchUserVoiceSessions(userId: string): Promise<VoiceSession[]> {
  if (!userId) return [];
  const path = 'voice_sessions';
  try {
    const q = query(collection(db, path), where('userId', '==', userId));
    const snap = await getDocs(q);
    const rows: VoiceSession[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId ?? userId),
        language: (data.language as VoiceSession['language']) ?? 'auto',
        targetLanguage: (data.targetLanguage as VoiceSession['targetLanguage']) ?? 'same',
        dialectId: String(data.dialectId ?? 'pulaar-fuuta-tooro'),
        status: (data.status as VoiceSession['status']) ?? 'active',
        messageCount: Number(data.messageCount ?? 0),
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserConversations(userId: string): Promise<AiConversation[]> {
  if (!userId) return [];
  const path = 'ai_conversations';
  try {
    const q = query(collection(db, path), where('userId', '==', userId));
    const snap = await getDocs(q);
    const rows: AiConversation[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId ?? userId),
        sessionId: String(data.sessionId ?? d.id),
        title: String(data.title ?? ''),
        primaryLanguage: (data.primaryLanguage as VoiceLanguage) ?? 'ff',
        dialectId: String(data.dialectId ?? 'pulaar-fuuta-tooro'),
        turnCount: Number(data.turnCount ?? 0),
        verificationStatus: (data.verificationStatus as AiConversation['verificationStatus']) ?? 'partial',
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSessionVoiceMessages(
  userId: string,
  sessionId: string
): Promise<VoiceMessage[]> {
  if (!userId || !sessionId) return [];
  const path = 'voice_messages';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', userId),
      where('sessionId', '==', sessionId)
    );
    const snap = await getDocs(q);
    const rows: VoiceMessage[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        sessionId: String(data.sessionId ?? sessionId),
        userId: String(data.userId ?? userId),
        role: (data.role as VoiceMessage['role']) ?? 'user',
        language: (data.language as VoiceLanguage) ?? 'ff',
        targetLanguage: (data.targetLanguage as VoiceLanguage) ?? 'ff',
        text: String(data.text ?? ''),
        transcript: data.transcript ? String(data.transcript) : undefined,
        audioStorageRef: data.audioStorageRef ? String(data.audioStorageRef) : undefined,
        confidenceScore:
          typeof data.confidenceScore === 'number' ? data.confidenceScore : undefined,
        verificationStatus:
          (data.verificationStatus as VoiceMessage['verificationStatus']) ?? 'partial',
        dialectId: String(data.dialectId ?? 'pulaar-fuuta-tooro'),
        matchedEntryIds: Array.isArray(data.matchedEntryIds)
          ? data.matchedEntryIds.map(String)
          : undefined,
        createdAt: toIso(data.createdAt),
      };
    });
    return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createVoiceSessionRecord(input: {
  sessionId: string;
  language: VoiceSession['language'];
  targetLanguage: VoiceSession['targetLanguage'];
  dialectId: string;
  title?: string;
  primaryLanguage?: VoiceLanguage;
}): Promise<VoiceSession | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const sessionPath = `voice_sessions/${input.sessionId}`;
  const convPath = `ai_conversations/${input.sessionId}`;
  try {
    await setDoc(doc(db, 'voice_sessions', input.sessionId), {
      userId: user.uid,
      language: input.language,
      targetLanguage: input.targetLanguage,
      dialectId: input.dialectId.slice(0, VOICE_BLUEPRINT_LIMITS.DIALECT_MAX),
      status: 'active',
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'ai_conversations', input.sessionId), {
      userId: user.uid,
      sessionId: input.sessionId,
      title: (input.title || 'Fulani Voice Session').slice(0, VOICE_BLUEPRINT_LIMITS.TITLE_MAX),
      primaryLanguage: input.primaryLanguage || 'ff',
      dialectId: input.dialectId.slice(0, VOICE_BLUEPRINT_LIMITS.DIALECT_MAX),
      turnCount: 0,
      verificationStatus: 'partial',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const nowIso = new Date().toISOString();
    return {
      id: input.sessionId,
      userId: user.uid,
      language: input.language,
      targetLanguage: input.targetLanguage,
      dialectId: input.dialectId,
      status: 'active',
      messageCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${sessionPath} | ${convPath}`);
  }
}

export async function persistVoiceTurnMessage(input: {
  messageId: string;
  sessionId: string;
  role: 'user' | 'assistant';
  language: VoiceLanguage;
  targetLanguage: VoiceLanguage;
  text: string;
  transcript?: string;
  audioStorageRef?: string;
  confidenceScore?: number;
  verificationStatus: VoiceMessage['verificationStatus'];
  dialectId: string;
  matchedEntryIds?: string[];
  nextMessageCount: number;
  conversationTitle?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const msgPath = `voice_messages/${input.messageId}`;
  const payload: Record<string, unknown> = {
    sessionId: input.sessionId,
    userId: user.uid,
    role: input.role,
    language: input.language,
    targetLanguage: input.targetLanguage,
    text: input.text.trim().slice(0, VOICE_BLUEPRINT_LIMITS.TEXT_MAX),
    verificationStatus: input.verificationStatus,
    dialectId: input.dialectId.slice(0, VOICE_BLUEPRINT_LIMITS.DIALECT_MAX),
    createdAt: serverTimestamp(),
  };
  if (input.transcript?.trim()) {
    payload.transcript = input.transcript.trim().slice(0, VOICE_BLUEPRINT_LIMITS.TRANSCRIPT_MAX);
  }
  if (input.audioStorageRef?.trim()) {
    payload.audioStorageRef = input.audioStorageRef
      .trim()
      .slice(0, VOICE_BLUEPRINT_LIMITS.AUDIO_REF_MAX);
  }
  if (
    typeof input.confidenceScore === 'number' &&
    input.confidenceScore >= 0 &&
    input.confidenceScore <= 1
  ) {
    payload.confidenceScore = input.confidenceScore;
  }
  if (input.matchedEntryIds && input.matchedEntryIds.length > 0) {
    payload.matchedEntryIds = input.matchedEntryIds.slice(0, 12).map((id) => id.slice(0, 40));
  }

  try {
    await setDoc(doc(db, 'voice_messages', input.messageId), payload);
    await updateDoc(doc(db, 'voice_sessions', input.sessionId), {
      messageCount: Math.min(5000, Math.max(0, input.nextMessageCount)),
      updatedAt: serverTimestamp(),
    });
    const convUpdate: Record<string, unknown> = {
      turnCount: Math.min(5000, Math.max(0, input.nextMessageCount)),
      updatedAt: serverTimestamp(),
    };
    if (input.conversationTitle?.trim()) {
      convUpdate.title = input.conversationTitle.trim().slice(0, VOICE_BLUEPRINT_LIMITS.TITLE_MAX);
    }
    if (
      input.verificationStatus === 'verified' ||
      input.verificationStatus === 'partial' ||
      input.verificationStatus === 'uncertain'
    ) {
      convUpdate.verificationStatus = input.verificationStatus;
    }
    await updateDoc(doc(db, 'ai_conversations', input.sessionId), convUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, msgPath);
  }
}

export async function persistSpeechTranscription(input: {
  sessionId: string;
  language: SpeechTranscription['language'];
  transcript: string;
  audioStorageRef?: string;
  provider: string;
  confidenceScore: number;
  verificationStatus: SpeechTranscription['verificationStatus'];
}): Promise<string | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const id = `stt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `speech_transcriptions/${id}`;
  const payload: Record<string, unknown> = {
    sessionId: input.sessionId,
    userId: user.uid,
    language: input.language,
    transcript: input.transcript.trim().slice(0, VOICE_BLUEPRINT_LIMITS.TRANSCRIPT_MAX),
    provider: input.provider.trim().slice(0, VOICE_BLUEPRINT_LIMITS.PROVIDER_MAX),
    confidenceScore: Math.max(0, Math.min(1, input.confidenceScore)),
    verificationStatus: input.verificationStatus,
    createdAt: serverTimestamp(),
  };
  if (input.audioStorageRef?.trim()) {
    payload.audioStorageRef = input.audioStorageRef
      .trim()
      .slice(0, VOICE_BLUEPRINT_LIMITS.AUDIO_REF_MAX);
  }

  try {
    await setDoc(doc(db, 'speech_transcriptions', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistAiFeedback(input: {
  sessionId: string;
  messageId: string;
  language: VoiceLanguage;
  rating: FeedbackRating;
  suggestedCorrection?: string;
  comment?: string;
}): Promise<AiFeedbackRecord | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const id = `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `ai_feedback/${id}`;
  const payload: Record<string, unknown> = {
    userId: user.uid,
    sessionId: input.sessionId,
    messageId: input.messageId,
    language: input.language,
    rating: input.rating,
    verificationStatus: 'pending',
    createdAt: serverTimestamp(),
  };
  if (input.suggestedCorrection?.trim()) {
    payload.suggestedCorrection = input.suggestedCorrection
      .trim()
      .slice(0, VOICE_BLUEPRINT_LIMITS.CORRECTION_MAX);
  }
  if (input.comment?.trim()) {
    payload.comment = input.comment.trim().slice(0, VOICE_BLUEPRINT_LIMITS.COMMENT_MAX);
  }

  try {
    await setDoc(doc(db, 'ai_feedback', id), payload);
    return {
      id,
      userId: user.uid,
      sessionId: input.sessionId,
      messageId: input.messageId,
      language: input.language,
      rating: input.rating,
      suggestedCorrection: input.suggestedCorrection?.trim() || undefined,
      comment: input.comment?.trim() || undefined,
      verificationStatus: 'pending',
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchDialectAnnotations(dialectId?: string): Promise<DialectAnnotation[]> {
  const path = 'dialect_annotations';
  try {
    const q = dialectId
      ? query(
          collection(db, path),
          where('verificationStatus', '==', 'verified'),
          where('dialectId', '==', dialectId)
        )
      : query(collection(db, path), where('verificationStatus', '==', 'verified'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId ?? ''),
        dialectId: String(data.dialectId ?? ''),
        term: String(data.term ?? ''),
        note: String(data.note ?? ''),
        language: (data.language as VoiceLanguage) ?? 'ff',
        verificationStatus:
          (data.verificationStatus as DialectAnnotation['verificationStatus']) ?? 'verified',
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch {
    return [];
  }
}

export async function createDialectAnnotation(input: {
  dialectId: string;
  term: string;
  note: string;
  language: VoiceLanguage;
}): Promise<DialectAnnotation> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to submit a dialect annotation.');
  }
  const id = `da-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `dialect_annotations/${id}`;
  const payload = {
    userId: user.uid,
    dialectId: input.dialectId.trim().slice(0, VOICE_BLUEPRINT_LIMITS.DIALECT_MAX),
    term: input.term.trim().slice(0, VOICE_BLUEPRINT_LIMITS.TERM_MAX),
    note: input.note.trim().slice(0, VOICE_BLUEPRINT_LIMITS.NOTE_MAX),
    language: input.language,
    verificationStatus: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'dialect_annotations', id), payload);
    const nowIso = new Date().toISOString();
    return {
      id,
      userId: user.uid,
      dialectId: payload.dialectId,
      term: payload.term,
      note: payload.note,
      language: input.language,
      verificationStatus: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function mapTrainedLexemeDoc(id: string, data: Record<string, unknown>): TrainedLexeme {
  const tr = (data.translations && typeof data.translations === 'object'
    ? data.translations
    : {}) as Record<string, unknown>;
  return {
    id,
    userId: String(data.userId ?? ''),
    headword: String(data.headword ?? ''),
    ajami: data.ajami ? String(data.ajami) : undefined,
    ipa: data.ipa ? String(data.ipa) : undefined,
    pronunciationGuide: String(data.pronunciationGuide ?? data.headword ?? ''),
    partOfSpeech: (data.partOfSpeech as TrainedLexeme['partOfSpeech']) ?? 'noun',
    nounClass: data.nounClass ? String(data.nounClass) : undefined,
    dialectId: String(data.dialectId ?? 'pulaar-fuuta-tooro'),
    dialectName: String(data.dialectName ?? 'Pulaar (Fuuta Tooro)'),
    translations: {
      ar: String(tr.ar ?? ''),
      en: String(tr.en ?? ''),
      fr: String(tr.fr ?? ''),
    },
    exampleSentence: data.exampleSentence ? String(data.exampleSentence) : undefined,
    usageContext: data.usageContext ? String(data.usageContext) : undefined,
    trainingWeight:
      typeof data.trainingWeight === 'number' ? data.trainingWeight : 1.5,
    usageCount: typeof data.usageCount === 'number' ? data.usageCount : 0,
    masteryLevel: (data.masteryLevel as TrainedMasteryLevel) ?? 'new',
    visibility: (data.visibility as TrainedLexeme['visibility']) ?? 'private',
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

export async function fetchUserTrainedLexemes(userId: string): Promise<TrainedLexeme[]> {
  if (!userId) return [];
  const path = 'trained_lexemes';
  try {
    const q = query(collection(db, path), where('userId', '==', userId));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => mapTrainedLexemeDoc(d.id, d.data()));
    return rows.sort((a, b) => b.trainingWeight - a.trainingWeight || b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSharedTrainedLexemes(): Promise<TrainedLexeme[]> {
  const path = 'trained_lexemes';
  try {
    const q = query(collection(db, path), where('visibility', '==', 'shared'));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => mapTrainedLexemeDoc(d.id, d.data()));
    return rows.sort((a, b) => b.trainingWeight - a.trainingWeight);
  } catch {
    return [];
  }
}

export async function saveTrainedLexeme(input: {
  id?: string;
  headword: string;
  ajami?: string;
  ipa?: string;
  pronunciationGuide: string;
  partOfSpeech: TrainedLexeme['partOfSpeech'];
  nounClass?: string;
  dialectId: string;
  dialectName: string;
  translations: { ar: string; en: string; fr: string };
  exampleSentence?: string;
  usageContext?: string;
  trainingWeight?: number;
}): Promise<TrainedLexeme> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to permanently store trained Fulfulde words.');
  }

  const cleanSlug = input.headword
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const id =
    input.id && VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(input.id)
      ? input.id
      : `tl-${cleanSlug || 'word'}-${Date.now().toString(36)}`;
  const path = `trained_lexemes/${id}`;

  const weight = Math.max(
    TRAINED_LEXEME_LIMITS.WEIGHT_MIN,
    Math.min(TRAINED_LEXEME_LIMITS.WEIGHT_MAX, input.trainingWeight ?? 1.8)
  );
  const resolvedAr = (input.translations.ar || input.translations.en || input.translations.fr)
    .trim()
    .slice(0, TRAINED_LEXEME_LIMITS.TRANSLATION_MAX);
  const resolvedEn = (input.translations.en || input.translations.ar || input.translations.fr)
    .trim()
    .slice(0, TRAINED_LEXEME_LIMITS.TRANSLATION_MAX);
  const resolvedFr = (input.translations.fr || input.translations.en || input.translations.ar)
    .trim()
    .slice(0, TRAINED_LEXEME_LIMITS.TRANSLATION_MAX);

  const payload: Record<string, unknown> = {
    userId: user.uid,
    headword: input.headword.trim().slice(0, TRAINED_LEXEME_LIMITS.HEADWORD_MAX),
    pronunciationGuide: (input.pronunciationGuide.trim() || input.headword.trim()).slice(
      0,
      TRAINED_LEXEME_LIMITS.PRONUNCIATION_MAX
    ),
    partOfSpeech: input.partOfSpeech,
    dialectId: input.dialectId.trim().slice(0, VOICE_BLUEPRINT_LIMITS.DIALECT_MAX),
    dialectName: input.dialectName.trim().slice(0, 80) || input.dialectId,
    translations: {
      ar: resolvedAr,
      en: resolvedEn,
      fr: resolvedFr,
    },
    trainingWeight: Number(weight.toFixed(2)),
    usageCount: 0,
    masteryLevel: 'new',
    visibility: 'private',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.ajami?.trim()) payload.ajami = input.ajami.trim().slice(0, 120);
  if (input.ipa?.trim()) payload.ipa = input.ipa.trim().slice(0, 120);
  if (input.nounClass?.trim()) payload.nounClass = input.nounClass.trim().slice(0, 32);
  if (input.exampleSentence?.trim()) {
    payload.exampleSentence = input.exampleSentence.trim().slice(0, 300);
  }
  if (input.usageContext?.trim()) {
    payload.usageContext = input.usageContext.trim().slice(0, TRAINED_LEXEME_LIMITS.CONTEXT_MAX);
  }

  try {
    await setDoc(doc(db, 'trained_lexemes', id), payload);
    const nowIso = new Date().toISOString();
    return {
      id,
      userId: user.uid,
      headword: String(payload.headword),
      ajami: payload.ajami ? String(payload.ajami) : undefined,
      ipa: payload.ipa ? String(payload.ipa) : undefined,
      pronunciationGuide: String(payload.pronunciationGuide),
      partOfSpeech: input.partOfSpeech,
      nounClass: payload.nounClass ? String(payload.nounClass) : undefined,
      dialectId: String(payload.dialectId),
      dialectName: String(payload.dialectName),
      translations: { ar: resolvedAr, en: resolvedEn, fr: resolvedFr },
      exampleSentence: payload.exampleSentence ? String(payload.exampleSentence) : undefined,
      usageContext: payload.usageContext ? String(payload.usageContext) : undefined,
      trainingWeight: Number(payload.trainingWeight),
      usageCount: 0,
      masteryLevel: 'new',
      visibility: 'private',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reinforceTrainedLexeme(
  lexeme: TrainedLexeme,
  weightDelta = 0.4
): Promise<TrainedLexeme> {
  const user = auth.currentUser;
  const nextUsageCount = Math.min(100000, (lexeme.usageCount || 0) + 1);
  const nextWeight = Number(
    Math.max(
      TRAINED_LEXEME_LIMITS.WEIGHT_MIN,
      Math.min(TRAINED_LEXEME_LIMITS.WEIGHT_MAX, (lexeme.trainingWeight || 1.5) + weightDelta)
    ).toFixed(2)
  );
  const nextMastery: TrainedMasteryLevel =
    lexeme.masteryLevel === 'verified'
      ? 'verified'
      : nextUsageCount >= 2 || nextWeight >= 2.4
      ? 'practiced'
      : 'new';

  const nowIso = new Date().toISOString();

  if (!user || !user.emailVerified || lexeme.userId !== user.uid) {
    return {
      ...lexeme,
      usageCount: nextUsageCount,
      trainingWeight: nextWeight,
      masteryLevel: nextMastery,
      updatedAt: nowIso,
    };
  }

  const path = `trained_lexemes/${lexeme.id}`;
  try {
    await updateDoc(doc(db, 'trained_lexemes', lexeme.id), {
      usageCount: nextUsageCount,
      trainingWeight: nextWeight,
      masteryLevel: nextMastery,
      updatedAt: serverTimestamp(),
    });
    return {
      ...lexeme,
      usageCount: nextUsageCount,
      trainingWeight: nextWeight,
      masteryLevel: nextMastery,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTrainedLexeme(lexemeId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const path = `trained_lexemes/${lexemeId}`;
  try {
    await deleteDoc(doc(db, 'trained_lexemes', lexemeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

