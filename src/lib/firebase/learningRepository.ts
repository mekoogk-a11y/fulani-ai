import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './client';
import type {
  AuditActionType,
  KnowledgeAuditLog,
  KnowledgeStatus,
  LanguageSource,
  LearningEntryType,
  LearningPartOfSpeech,
  LearningReview,
  LearningSubmission,
  PronunciationRecord,
  SearchAnalytic,
  TranslationHistory,
  UserMemory,
  VocabularyRelation,
  VoiceLanguage,
} from '../../types/database';
import { LEARNING_BLUEPRINT_LIMITS, VOICE_BLUEPRINT_LIMITS } from '../validation/voiceValidation';
import { normalizeFulaText } from '../ai/languageEngine';

function toIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function safeId(prefix: string, seed = ''): string {
  const slug = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${slug ? `${slug}-` : ''}${Date.now().toString(36)}-${rand}`.slice(0, 120);
}

function mapLearningSubmission(id: string, data: Record<string, unknown>): LearningSubmission {
  const tr = (data.translations && typeof data.translations === 'object'
    ? data.translations
    : {}) as Record<string, unknown>;
  return {
    id,
    userId: String(data.userId ?? ''),
    contributorName: String(data.contributorName ?? 'Community Member'),
    entryType: (data.entryType as LearningEntryType) ?? 'word',
    headword: String(data.headword ?? ''),
    normalizedHeadword: String(data.normalizedHeadword ?? normalizeFulaText(String(data.headword ?? ''))),
    sourceLanguage: (data.sourceLanguage as VoiceLanguage) ?? 'ff',
    pronunciationGuide: String(data.pronunciationGuide ?? data.headword ?? ''),
    ipa: data.ipa ? String(data.ipa) : undefined,
    ajami: data.ajami ? String(data.ajami) : undefined,
    partOfSpeech: (data.partOfSpeech as LearningPartOfSpeech) ?? 'noun',
    translations: {
      ar: String(tr.ar ?? ''),
      en: String(tr.en ?? ''),
      fr: String(tr.fr ?? ''),
    },
    exampleSentence: data.exampleSentence ? String(data.exampleSentence) : undefined,
    usageContext: data.usageContext ? String(data.usageContext) : undefined,
    dialectId: String(data.dialectId ?? 'pulaar-fuuta-tooro'),
    dialectName: String(data.dialectName ?? 'Pulaar (Fuuta Tooro)'),
    region: data.region ? String(data.region) : undefined,
    sourceName: String(data.sourceName ?? 'Community Contribution'),
    status: (data.status as KnowledgeStatus) ?? 'proposed',
    confidenceScore: typeof data.confidenceScore === 'number' ? data.confidenceScore : 0.72,
    correctionOfId: data.correctionOfId ? String(data.correctionOfId) : undefined,
    reviewerNotes: data.reviewerNotes ? String(data.reviewerNotes) : undefined,
    reviewedByUid: data.reviewedByUid ? String(data.reviewedByUid) : undefined,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

export async function fetchLearningKnowledgeForContext(
  isAdmin: boolean,
  uid?: string
): Promise<LearningSubmission[]> {
  const path = 'learning_submissions';
  try {
    if (isAdmin) {
      const snap = await getDocs(query(collection(db, path), orderBy('updatedAt', 'desc')));
      return snap.docs.map((d) => mapLearningSubmission(d.id, d.data()));
    }

    const publicQuery = query(
      collection(db, path),
      where('status', 'in', ['approved', 'corrected', 'dialect_specific'])
    );
    const publicSnap = await getDocs(publicQuery);
    const merged = new Map<string, LearningSubmission>();
    for (const d of publicSnap.docs) {
      merged.set(d.id, mapLearningSubmission(d.id, d.data()));
    }
    if (uid) {
      const ownQuery = query(collection(db, path), where('userId', '==', uid));
      const ownSnap = await getDocs(ownQuery);
      for (const d of ownSnap.docs) {
        merged.set(d.id, mapLearningSubmission(d.id, d.data()));
      }
    }
    return Array.from(merged.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    console.warn('Learning knowledge fetch fallback:', error);
    return [];
  }
}

export async function createLearningSubmission(input: {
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
  dialectName: string;
  region?: string;
  sourceName: string;
  confidenceScore?: number;
  correctionOfId?: string;
  initialStatus?: 'proposed' | 'under_review';
}): Promise<LearningSubmission> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to submit Fulfulde lessons.');
  }

  const id = safeId('learn', input.headword);
  const path = `learning_submissions/${id}`;
  const headword = input.headword.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.HEADWORD_MAX);
  const normalizedHeadword = (normalizeFulaText(headword) || headword.toLowerCase()).slice(
    0,
    LEARNING_BLUEPRINT_LIMITS.HEADWORD_MAX
  );

  const resolvedAr = (input.translations.ar || input.translations.en || input.translations.fr)
    .trim()
    .slice(0, LEARNING_BLUEPRINT_LIMITS.TRANSLATION_MAX);
  const resolvedEn = (input.translations.en || input.translations.ar || input.translations.fr)
    .trim()
    .slice(0, LEARNING_BLUEPRINT_LIMITS.TRANSLATION_MAX);
  const resolvedFr = (input.translations.fr || input.translations.en || input.translations.ar)
    .trim()
    .slice(0, LEARNING_BLUEPRINT_LIMITS.TRANSLATION_MAX);

  const status: 'proposed' | 'under_review' =
    input.initialStatus === 'under_review' ? 'under_review' : 'proposed';
  const confidenceScore = Number(
    Math.max(0, Math.min(1, input.confidenceScore ?? 0.72)).toFixed(2)
  );
  const contributorName = (user.displayName || user.email || 'Community Member')
    .trim()
    .slice(0, 100);

  const payload: Record<string, unknown> = {
    userId: user.uid,
    contributorName,
    entryType: input.entryType,
    headword,
    normalizedHeadword,
    sourceLanguage: input.sourceLanguage,
    pronunciationGuide: (input.pronunciationGuide.trim() || headword).slice(
      0,
      LEARNING_BLUEPRINT_LIMITS.PRONUNCIATION_MAX
    ),
    partOfSpeech: input.partOfSpeech,
    translations: { ar: resolvedAr, en: resolvedEn, fr: resolvedFr },
    dialectId: input.dialectId.trim().slice(0, VOICE_BLUEPRINT_LIMITS.DIALECT_MAX),
    dialectName: input.dialectName.trim().slice(0, 80) || input.dialectId,
    sourceName: (input.sourceName.trim() || 'Community Contribution').slice(
      0,
      LEARNING_BLUEPRINT_LIMITS.SOURCE_NAME_MAX
    ),
    status,
    confidenceScore,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.ipa?.trim()) payload.ipa = input.ipa.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.IPA_MAX);
  if (input.ajami?.trim()) {
    payload.ajami = input.ajami.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.AJAMI_MAX);
  }
  if (input.exampleSentence?.trim()) {
    payload.exampleSentence = input.exampleSentence
      .trim()
      .slice(0, LEARNING_BLUEPRINT_LIMITS.EXAMPLE_MAX);
  }
  if (input.usageContext?.trim()) {
    payload.usageContext = input.usageContext
      .trim()
      .slice(0, LEARNING_BLUEPRINT_LIMITS.CONTEXT_MAX);
  }
  if (input.region?.trim()) {
    payload.region = input.region.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.REGION_MAX);
  }
  if (input.correctionOfId?.trim()) {
    payload.correctionOfId = input.correctionOfId.trim().slice(0, VOICE_BLUEPRINT_LIMITS.ID_MAX);
  }

  try {
    await setDoc(doc(db, 'learning_submissions', id), payload);
    await appendAuditLog({
      entityType: 'learning_submission',
      entityId: id,
      action: input.correctionOfId ? 'correct' : 'create',
      summary: `${input.correctionOfId ? 'Proposed correction' : 'Proposed lesson'}: ${headword} (${resolvedAr} / ${resolvedEn})`,
    });

    const nowIso = new Date().toISOString();
    return {
      id,
      userId: user.uid,
      contributorName,
      entryType: input.entryType,
      headword,
      normalizedHeadword,
      sourceLanguage: input.sourceLanguage,
      pronunciationGuide: String(payload.pronunciationGuide),
      ipa: payload.ipa ? String(payload.ipa) : undefined,
      ajami: payload.ajami ? String(payload.ajami) : undefined,
      partOfSpeech: input.partOfSpeech,
      translations: { ar: resolvedAr, en: resolvedEn, fr: resolvedFr },
      exampleSentence: payload.exampleSentence ? String(payload.exampleSentence) : undefined,
      usageContext: payload.usageContext ? String(payload.usageContext) : undefined,
      dialectId: String(payload.dialectId),
      dialectName: String(payload.dialectName),
      region: payload.region ? String(payload.region) : undefined,
      sourceName: String(payload.sourceName),
      status,
      confidenceScore,
      correctionOfId: payload.correctionOfId ? String(payload.correctionOfId) : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProposedLearningSubmission(
  submission: LearningSubmission,
  patch: {
    headword?: string;
    pronunciationGuide?: string;
    ipa?: string;
    ajami?: string;
    translations?: { ar: string; en: string; fr: string };
    exampleSentence?: string;
    usageContext?: string;
    dialectId?: string;
    dialectName?: string;
    region?: string;
    sourceName?: string;
  }
): Promise<LearningSubmission> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Authentication required.');
  }

  if (submission.status !== 'proposed' && submission.status !== 'under_review') {
    // Create a linked correction submission rather than overwriting approved truth directly
    return createLearningSubmission({
      entryType: submission.entryType,
      headword: patch.headword ?? submission.headword,
      sourceLanguage: submission.sourceLanguage,
      pronunciationGuide: patch.pronunciationGuide ?? submission.pronunciationGuide,
      ipa: patch.ipa ?? submission.ipa,
      ajami: patch.ajami ?? submission.ajami,
      partOfSpeech: submission.partOfSpeech,
      translations: patch.translations ?? submission.translations,
      exampleSentence: patch.exampleSentence ?? submission.exampleSentence,
      usageContext: patch.usageContext ?? submission.usageContext,
      dialectId: patch.dialectId ?? submission.dialectId,
      dialectName: patch.dialectName ?? submission.dialectName,
      region: patch.region ?? submission.region,
      sourceName: patch.sourceName ?? submission.sourceName,
      correctionOfId: submission.id,
      initialStatus: 'proposed',
    });
  }

  const nextHeadword = (patch.headword ?? submission.headword)
    .trim()
    .slice(0, LEARNING_BLUEPRINT_LIMITS.HEADWORD_MAX);
  const nextNormalized = (
    normalizeFulaText(nextHeadword) || nextHeadword.toLowerCase()
  ).slice(0, LEARNING_BLUEPRINT_LIMITS.HEADWORD_MAX);
  const nextTranslations = patch.translations ?? submission.translations;
  const resolvedTranslations = {
    ar: (nextTranslations.ar || nextTranslations.en || nextTranslations.fr)
      .trim()
      .slice(0, LEARNING_BLUEPRINT_LIMITS.TRANSLATION_MAX),
    en: (nextTranslations.en || nextTranslations.ar || nextTranslations.fr)
      .trim()
      .slice(0, LEARNING_BLUEPRINT_LIMITS.TRANSLATION_MAX),
    fr: (nextTranslations.fr || nextTranslations.en || nextTranslations.ar)
      .trim()
      .slice(0, LEARNING_BLUEPRINT_LIMITS.TRANSLATION_MAX),
  };

  const updatePayload: Record<string, unknown> = {
    headword: nextHeadword,
    normalizedHeadword: nextNormalized,
    pronunciationGuide: (patch.pronunciationGuide ?? submission.pronunciationGuide)
      .trim()
      .slice(0, LEARNING_BLUEPRINT_LIMITS.PRONUNCIATION_MAX),
    translations: resolvedTranslations,
    dialectId: (patch.dialectId ?? submission.dialectId)
      .trim()
      .slice(0, VOICE_BLUEPRINT_LIMITS.DIALECT_MAX),
    dialectName: (patch.dialectName ?? submission.dialectName).trim().slice(0, 80),
    sourceName: (patch.sourceName ?? submission.sourceName)
      .trim()
      .slice(0, LEARNING_BLUEPRINT_LIMITS.SOURCE_NAME_MAX),
    updatedAt: serverTimestamp(),
  };

  const nextIpa = patch.ipa ?? submission.ipa;
  if (nextIpa?.trim()) updatePayload.ipa = nextIpa.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.IPA_MAX);
  const nextAjami = patch.ajami ?? submission.ajami;
  if (nextAjami?.trim()) {
    updatePayload.ajami = nextAjami.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.AJAMI_MAX);
  }
  const nextEx = patch.exampleSentence ?? submission.exampleSentence;
  if (nextEx?.trim()) {
    updatePayload.exampleSentence = nextEx.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.EXAMPLE_MAX);
  }
  const nextCtx = patch.usageContext ?? submission.usageContext;
  if (nextCtx?.trim()) {
    updatePayload.usageContext = nextCtx.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.CONTEXT_MAX);
  }
  const nextRegion = patch.region ?? submission.region;
  if (nextRegion?.trim()) {
    updatePayload.region = nextRegion.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.REGION_MAX);
  }

  const path = `learning_submissions/${submission.id}`;
  try {
    await updateDoc(doc(db, 'learning_submissions', submission.id), updatePayload);
    await appendAuditLog({
      entityType: 'learning_submission',
      entityId: submission.id,
      action: 'edit',
      summary: `Corrected proposed submission: ${nextHeadword} (${resolvedTranslations.ar})`,
    });
    return {
      ...submission,
      headword: nextHeadword,
      normalizedHeadword: nextNormalized,
      pronunciationGuide: String(updatePayload.pronunciationGuide),
      ipa: updatePayload.ipa ? String(updatePayload.ipa) : submission.ipa,
      ajami: updatePayload.ajami ? String(updatePayload.ajami) : submission.ajami,
      translations: resolvedTranslations,
      exampleSentence: updatePayload.exampleSentence
        ? String(updatePayload.exampleSentence)
        : submission.exampleSentence,
      usageContext: updatePayload.usageContext
        ? String(updatePayload.usageContext)
        : submission.usageContext,
      dialectId: String(updatePayload.dialectId),
      dialectName: String(updatePayload.dialectName),
      region: updatePayload.region ? String(updatePayload.region) : submission.region,
      sourceName: String(updatePayload.sourceName),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moderateLearningSubmission(input: {
  submission: LearningSubmission;
  decision: KnowledgeStatus;
  reviewerNotes?: string;
}): Promise<LearningSubmission> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Admin authentication required.');
  }

  const path = `learning_submissions/${input.submission.id}`;
  const notes = input.reviewerNotes?.trim().slice(0, LEARNING_BLUEPRINT_LIMITS.REVIEW_NOTES_MAX);
  try {
    const updatePayload: Record<string, unknown> = {
      status: input.decision,
      reviewedByUid: user.uid,
      updatedAt: serverTimestamp(),
    };
    if (notes) updatePayload.reviewerNotes = notes;

    await updateDoc(doc(db, 'learning_submissions', input.submission.id), updatePayload);

    const reviewId = safeId('rev', input.submission.id);
    const reviewPayload: Record<string, unknown> = {
      submissionId: input.submission.id,
      contributorUid: input.submission.userId,
      reviewerUid: user.uid,
      decision: input.decision,
      createdAt: serverTimestamp(),
    };
    if (notes) reviewPayload.reviewerNotes = notes;
    await setDoc(doc(db, 'learning_reviews', reviewId), reviewPayload);

    const auditAction: AuditActionType =
      input.decision === 'approved'
        ? 'approve'
        : input.decision === 'disputed'
        ? 'dispute'
        : input.decision === 'dialect_specific'
        ? 'dialect_tag'
        : 'correct';

    await appendAuditLog({
      entityType: 'learning_submission',
      entityId: input.submission.id,
      action: auditAction,
      summary: `${input.decision}: ${input.submission.headword}${notes ? ` — ${notes}` : ''}`,
    });

    return {
      ...input.submission,
      status: input.decision,
      reviewedByUid: user.uid,
      reviewerNotes: notes ?? input.submission.reviewerNotes,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchLearningReviewsForAdmin(isAdmin: boolean): Promise<LearningReview[]> {
  if (!isAdmin) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'learning_reviews'), orderBy('createdAt', 'desc'))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        submissionId: String(data.submissionId ?? ''),
        contributorUid: String(data.contributorUid ?? ''),
        reviewerUid: String(data.reviewerUid ?? ''),
        decision: (data.decision as KnowledgeStatus) ?? 'under_review',
        reviewerNotes: data.reviewerNotes ? String(data.reviewerNotes) : undefined,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function fetchPronunciationRecords(
  isAdmin: boolean,
  uid?: string,
  targetId?: string
): Promise<PronunciationRecord[]> {
  try {
    const path = 'pronunciation_records';
    const merged = new Map<string, PronunciationRecord>();
    if (isAdmin) {
      const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc')));
      for (const d of snap.docs) {
        merged.set(d.id, mapPronunciationDoc(d.id, d.data()));
      }
    } else {
      const approvedSnap = await getDocs(
        query(collection(db, path), where('status', '==', 'approved'))
      );
      for (const d of approvedSnap.docs) {
        merged.set(d.id, mapPronunciationDoc(d.id, d.data()));
      }
      if (uid) {
        const ownSnap = await getDocs(query(collection(db, path), where('userId', '==', uid)));
        for (const d of ownSnap.docs) {
          merged.set(d.id, mapPronunciationDoc(d.id, d.data()));
        }
      }
    }
    let rows = Array.from(merged.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (targetId) {
      rows = rows.filter((r) => r.targetId === targetId);
    }
    return rows;
  } catch {
    return [];
  }
}

function mapPronunciationDoc(id: string, data: Record<string, unknown>): PronunciationRecord {
  return {
    id,
    userId: String(data.userId ?? ''),
    speakerName: String(data.speakerName ?? 'Speaker'),
    targetId: String(data.targetId ?? ''),
    headword: String(data.headword ?? ''),
    dialectId: String(data.dialectId ?? 'pulaar-fuuta-tooro'),
    mimeType: String(data.mimeType ?? 'audio/webm'),
    audioBase64: data.audioBase64 ? String(data.audioBase64) : undefined,
    audioStorageRef: data.audioStorageRef ? String(data.audioStorageRef) : undefined,
    durationMs: Number(data.durationMs ?? 0),
    status: (data.status as KnowledgeStatus) ?? 'proposed',
    createdAt: toIso(data.createdAt),
  };
}

export async function createPronunciationRecord(input: {
  targetId: string;
  headword: string;
  dialectId: string;
  mimeType: string;
  audioBase64: string;
  durationMs: number;
}): Promise<PronunciationRecord> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to record Fulfulde pronunciation.');
  }
  const id = safeId('pron', input.headword);
  const path = `pronunciation_records/${id}`;
  const speakerName = (user.displayName || user.email || 'Community Speaker').slice(0, 100);
  const payload = {
    userId: user.uid,
    speakerName,
    targetId: input.targetId.trim().slice(0, 128),
    headword: input.headword.trim().slice(0, 160),
    dialectId: input.dialectId.trim().slice(0, 64),
    mimeType: input.mimeType.split(';')[0].trim().slice(0, 64),
    audioBase64: input.audioBase64.slice(0, LEARNING_BLUEPRINT_LIMITS.AUDIO_BASE64_MAX),
    durationMs: Math.max(200, Math.min(60000, Math.round(input.durationMs))),
    status: 'proposed' as KnowledgeStatus,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'pronunciation_records', id), payload);
    return {
      id,
      userId: user.uid,
      speakerName,
      targetId: payload.targetId,
      headword: payload.headword,
      dialectId: payload.dialectId,
      mimeType: payload.mimeType,
      audioBase64: payload.audioBase64,
      durationMs: payload.durationMs,
      status: 'proposed',
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function moderatePronunciationRecord(
  record: PronunciationRecord,
  status: KnowledgeStatus
): Promise<void> {
  const path = `pronunciation_records/${record.id}`;
  try {
    await updateDoc(doc(db, 'pronunciation_records', record.id), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchLanguageSources(): Promise<LanguageSource[]> {
  try {
    const snap = await getDocs(collection(db, 'language_sources'));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          author: String(data.author ?? ''),
          sourceType: (data.sourceType as LanguageSource['sourceType']) ?? 'community_elder',
          dialectId: data.dialectId ? String(data.dialectId) : undefined,
          reliabilityTier:
            (data.reliabilityTier as LanguageSource['reliabilityTier']) ?? 'community',
          referenceUrl: data.referenceUrl ? String(data.referenceUrl) : undefined,
          notes: data.notes ? String(data.notes) : undefined,
          createdAt: toIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function createLanguageSource(input: {
  title: string;
  author: string;
  sourceType: LanguageSource['sourceType'];
  dialectId?: string;
  reliabilityTier: LanguageSource['reliabilityTier'];
  referenceUrl?: string;
  notes?: string;
}): Promise<LanguageSource> {
  const id = safeId('src', input.title);
  const path = `language_sources/${id}`;
  const payload: Record<string, unknown> = {
    title: input.title.trim().slice(0, 160),
    author: input.author.trim().slice(0, 120),
    sourceType: input.sourceType,
    reliabilityTier: input.reliabilityTier,
    createdAt: serverTimestamp(),
  };
  if (input.dialectId?.trim()) payload.dialectId = input.dialectId.trim().slice(0, 64);
  if (input.referenceUrl?.trim()) payload.referenceUrl = input.referenceUrl.trim().slice(0, 300);
  if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 500);

  try {
    await setDoc(doc(db, 'language_sources', id), payload);
    return {
      id,
      title: String(payload.title),
      author: String(payload.author),
      sourceType: input.sourceType,
      dialectId: payload.dialectId ? String(payload.dialectId) : undefined,
      reliabilityTier: input.reliabilityTier,
      referenceUrl: payload.referenceUrl ? String(payload.referenceUrl) : undefined,
      notes: payload.notes ? String(payload.notes) : undefined,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteLanguageSource(sourceId: string): Promise<void> {
  const path = `language_sources/${sourceId}`;
  try {
    await deleteDoc(doc(db, 'language_sources', sourceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserMemoryItems(userId: string): Promise<UserMemory[]> {
  if (!userId) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'user_memory'), where('userId', '==', userId))
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId ?? userId),
          memoryKey: String(data.memoryKey ?? ''),
          memoryValue: String(data.memoryValue ?? ''),
          dialectId: data.dialectId ? String(data.dialectId) : undefined,
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function upsertUserMemoryItem(input: {
  id?: string;
  memoryKey: string;
  memoryValue: string;
  dialectId?: string;
}): Promise<UserMemory | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  const id = input.id || safeId('mem', input.memoryKey);
  const path = `user_memory/${id}`;
  const payload: Record<string, unknown> = {
    userId: user.uid,
    memoryKey: input.memoryKey.trim().slice(0, 100),
    memoryValue: input.memoryValue.trim().slice(0, 800),
    updatedAt: serverTimestamp(),
  };
  if (input.dialectId?.trim()) payload.dialectId = input.dialectId.trim().slice(0, 64);

  try {
    await setDoc(doc(db, 'user_memory', id), payload, { merge: true });
    return {
      id,
      userId: user.uid,
      memoryKey: String(payload.memoryKey),
      memoryValue: String(payload.memoryValue),
      dialectId: payload.dialectId ? String(payload.dialectId) : undefined,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchVocabularyRelations(isAdmin = false): Promise<VocabularyRelation[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'vocabulary_relations'))
      : query(collection(db, 'vocabulary_relations'), where('status', '==', 'approved'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        sourceHeadword: String(data.sourceHeadword ?? ''),
        targetHeadword: String(data.targetHeadword ?? ''),
        relationType: (data.relationType as VocabularyRelation['relationType']) ?? 'synonym',
        dialectId: data.dialectId ? String(data.dialectId) : undefined,
        status: (data.status as VocabularyRelation['status']) ?? 'approved',
        createdByUid: String(data.createdByUid ?? ''),
        createdAt: toIso(data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function createVocabularyRelation(input: {
  sourceHeadword: string;
  targetHeadword: string;
  relationType: VocabularyRelation['relationType'];
  dialectId?: string;
}): Promise<VocabularyRelation> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Admin authentication required.');
  }
  const id = safeId('rel', `${input.sourceHeadword}-${input.targetHeadword}`);
  const path = `vocabulary_relations/${id}`;
  const payload: Record<string, unknown> = {
    sourceHeadword: input.sourceHeadword.trim().slice(0, 120),
    targetHeadword: input.targetHeadword.trim().slice(0, 120),
    relationType: input.relationType,
    status: 'approved',
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
  };
  if (input.dialectId?.trim()) payload.dialectId = input.dialectId.trim().slice(0, 64);
  try {
    await setDoc(doc(db, 'vocabulary_relations', id), payload);
    return {
      id,
      sourceHeadword: String(payload.sourceHeadword),
      targetHeadword: String(payload.targetHeadword),
      relationType: input.relationType,
      dialectId: payload.dialectId ? String(payload.dialectId) : undefined,
      status: 'approved',
      createdByUid: user.uid,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistTranslationHistory(input: {
  sourceLanguage: VoiceLanguage;
  targetLanguage: VoiceLanguage;
  dialectId: string;
  sourceText: string;
  translatedText: string;
  verificationStatus: TranslationHistory['verificationStatus'];
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const id = safeId('trh', input.sourceLanguage + '-' + input.targetLanguage);
  const path = `translation_history/${id}`;
  try {
    await setDoc(doc(db, 'translation_history', id), {
      userId: user.uid,
      sourceLanguage: input.sourceLanguage,
      targetLanguage: input.targetLanguage,
      dialectId: input.dialectId.slice(0, 64),
      sourceText: input.sourceText.trim().slice(0, 2000),
      translatedText: input.translatedText.trim().slice(0, 2500),
      verificationStatus: input.verificationStatus,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserTranslationHistory(userId: string): Promise<TranslationHistory[]> {
  if (!userId) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'translation_history'), where('userId', '==', userId))
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId ?? userId),
          sourceLanguage: (data.sourceLanguage as VoiceLanguage) ?? 'ar',
          targetLanguage: (data.targetLanguage as VoiceLanguage) ?? 'ff',
          dialectId: String(data.dialectId ?? 'pulaar-fuuta-tooro'),
          sourceText: String(data.sourceText ?? ''),
          translatedText: String(data.translatedText ?? ''),
          verificationStatus:
            (data.verificationStatus as TranslationHistory['verificationStatus']) ?? 'partial',
          createdAt: toIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function appendAuditLog(input: {
  entityType: string;
  entityId: string;
  action: AuditActionType;
  summary: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const id = safeId('log', input.action);
  const actorName = (user.displayName || user.email || 'Member').trim().slice(0, 120);
  try {
    await setDoc(doc(db, 'knowledge_audit_logs', id), {
      actorUid: user.uid,
      actorName,
      entityType: input.entityType.trim().slice(0, 60),
      entityId: input.entityId.trim().slice(0, 128),
      action: input.action,
      summary: input.summary.trim().slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Audit logging should never block primary flow if rules reject edge inputs
  }
}

export async function fetchKnowledgeAuditLogs(
  isAdmin: boolean,
  uid?: string
): Promise<KnowledgeAuditLog[]> {
  if (!uid) return [];
  try {
    const q = isAdmin
      ? query(collection(db, 'knowledge_audit_logs'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'knowledge_audit_logs'), where('actorUid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          actorUid: String(data.actorUid ?? ''),
          actorName: String(data.actorName ?? ''),
          entityType: String(data.entityType ?? ''),
          entityId: String(data.entityId ?? ''),
          action: (data.action as AuditActionType) ?? 'edit',
          summary: String(data.summary ?? ''),
          createdAt: toIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function incrementSearchAnalytic(queryText: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const clean = queryText.trim().slice(0, 120);
  if (clean.length < 2) return;

  const normSlug = (normalizeFulaText(clean) || clean.toLowerCase())
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/[^\x00-\x7F]/g, '')
    .slice(0, 48);
  const docId = normSlug && VOICE_BLUEPRINT_LIMITS.ID_PATTERN.test(normSlug) ? `q-${normSlug}` : '';
  if (!docId) return;

  const ref = doc(db, 'search_analytics', docId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        queryText: clean,
        searchCount: 1,
        updatedAt: serverTimestamp(),
      });
    } else {
      const current = Number(snap.data().searchCount ?? 0);
      await updateDoc(ref, {
        searchCount: current + 1,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking search analytics
  }
}

export async function fetchTopSearchAnalytics(): Promise<SearchAnalytic[]> {
  try {
    const snap = await getDocs(collection(db, 'search_analytics'));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          queryText: String(data.queryText ?? ''),
          searchCount: Number(data.searchCount ?? 0),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.searchCount - a.searchCount)
      .slice(0, 15);
  } catch {
    return [];
  }
}
