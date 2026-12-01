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
  updateDoc,
  where,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './client';
import {
  DictionaryEntry,
  PartOfSpeech,
  SubmissionRecord,
  SubmissionStatus,
} from '../../types/dictionary';
import { DatasetRelease, Dialect, ResearcherProfile } from '../../types/dialect';
import {
  PlatformSupportSettings,
  TransparencyRecord,
  TransparencyRecordType,
  TransparencySummary,
  UserProfile,
} from '../../types/database';
import {
  DEFAULT_SUPPORT_SETTINGS,
  DEFAULT_TRANSPARENCY_SUMMARY,
} from '../validation/entryValidation';
import {
  SEED_DATASETS,
  SEED_DIALECTS,
  SEED_DICTIONARY_ENTRIES,
  SEED_RESEARCHERS,
} from '../seed/catalog';
import { toEntrySlug } from '../search/dictionarySearch';

function toIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function fetchPublishedEntries(): Promise<DictionaryEntry[]> {
  const path = 'dictionary_entries';
  try {
    const q = query(collection(db, path), where('status', '==', 'published'));
    const snap = await getDocs(q);
    if (snap.empty) {
      return SEED_DICTIONARY_ENTRIES;
    }
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        slug: String(data.slug ?? d.id),
        headword: String(data.headword ?? ''),
        ajami: data.ajami ? String(data.ajami) : undefined,
        ipa: String(data.ipa ?? ''),
        partOfSpeech: (data.partOfSpeech as PartOfSpeech) ?? 'noun',
        nounClass: data.nounClass ? String(data.nounClass) : undefined,
        dialectId: String(data.dialectId ?? ''),
        dialectName: String(data.dialectName ?? ''),
        translations: data.translations ?? { en: '', ar: '', fr: '' },
        definition: data.definition ?? { en: '', ar: '', fr: '' },
        exampleFulfulde: String(data.exampleFulfulde ?? ''),
        exampleTranslation: String(data.exampleTranslation ?? ''),
        etymology: data.etymology ? String(data.etymology) : undefined,
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        status: (data.status as DictionaryEntry['status']) ?? 'published',
        createdByUid: String(data.createdByUid ?? ''),
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    console.warn('Falling back to local lexicon catalog:', error);
    return SEED_DICTIONARY_ENTRIES;
  }
}

export async function fetchDialects(): Promise<Dialect[]> {
  try {
    const q = query(
      collection(db, 'dialects'),
      where('status', 'in', ['active', 'documented', 'priority'])
    );
    const snap = await getDocs(q);
    if (snap.empty) return SEED_DIALECTS;
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        code: String(data.code ?? d.id),
        name: String(data.name ?? ''),
        nativeName: String(data.nativeName ?? ''),
        region: String(data.region ?? ''),
        countries: Array.isArray(data.countries) ? data.countries.map(String) : [],
        speakersEstimate: String(data.speakersEstimate ?? ''),
        scriptSystems: Array.isArray(data.scriptSystems) ? data.scriptSystems.map(String) : [],
        phonologicalNotes: String(data.phonologicalNotes ?? ''),
        entryCount: Number(data.entryCount ?? 0),
        status: (data.status as Dialect['status']) ?? 'active',
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch {
    return SEED_DIALECTS;
  }
}

export async function fetchDatasets(): Promise<DatasetRelease[]> {
  try {
    const q = query(collection(db, 'datasets'), where('recordCount', '>=', 0));
    const snap = await getDocs(q);
    if (snap.empty) return SEED_DATASETS;
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title ?? ''),
        slug: String(data.slug ?? d.id),
        category: data.category ?? 'lexicon',
        license: String(data.license ?? ''),
        version: String(data.version ?? 'v1.0.0'),
        recordCount: Number(data.recordCount ?? 0),
        sizeLabel: String(data.sizeLabel ?? ''),
        dialectsCovered: Array.isArray(data.dialectsCovered) ? data.dialectsCovered.map(String) : [],
        description: String(data.description ?? ''),
        sampleJson: String(data.sampleJson ?? '{}'),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch {
    return SEED_DATASETS;
  }
}

export async function fetchResearchers(): Promise<ResearcherProfile[]> {
  try {
    const q = query(collection(db, 'researchers'), where('verified', '==', true));
    const snap = await getDocs(q);
    if (snap.empty) return SEED_RESEARCHERS;
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        affiliation: String(data.affiliation ?? ''),
        focusArea: String(data.focusArea ?? ''),
        dialects: Array.isArray(data.dialects) ? data.dialects.map(String) : [],
        publicationsCount: Number(data.publicationsCount ?? 0),
        verified: Boolean(data.verified),
      };
    });
  } catch {
    return SEED_RESEARCHERS;
  }
}

export async function fetchSubmissions(isAdmin: boolean, uid?: string): Promise<SubmissionRecord[]> {
  if (!uid) return [];
  const path = 'submissions';
  try {
    const q = isAdmin
      ? query(collection(db, path), orderBy('createdAt', 'desc'))
      : query(collection(db, path), where('contributorUid', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        headword: String(data.headword ?? ''),
        ajami: data.ajami ? String(data.ajami) : undefined,
        ipa: data.ipa ? String(data.ipa) : undefined,
        partOfSpeech: (data.partOfSpeech as PartOfSpeech) ?? 'noun',
        dialectId: String(data.dialectId ?? ''),
        meaningEn: String(data.meaningEn ?? ''),
        meaningAr: data.meaningAr ? String(data.meaningAr) : undefined,
        meaningFr: data.meaningFr ? String(data.meaningFr) : undefined,
        exampleSentence: data.exampleSentence ? String(data.exampleSentence) : undefined,
        contributorName: String(data.contributorName ?? ''),
        contributorUid: String(data.contributorUid ?? ''),
        status: (data.status as SubmissionStatus) ?? 'pending',
        reviewerNotes: data.reviewerNotes ? String(data.reviewerNotes) : undefined,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSubmission(input: {
  headword: string;
  ajami?: string;
  ipa?: string;
  partOfSpeech: PartOfSpeech;
  dialectId: string;
  meaningEn: string;
  meaningAr?: string;
  meaningFr?: string;
  exampleSentence?: string;
  contributorName: string;
}): Promise<SubmissionRecord> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required to submit to Firestore.');
  }
  const id = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `submissions/${id}`;
  const payload: Record<string, unknown> = {
    headword: input.headword.trim().slice(0, 120),
    partOfSpeech: input.partOfSpeech,
    dialectId: input.dialectId.trim().slice(0, 64),
    meaningEn: input.meaningEn.trim().slice(0, 300),
    contributorName: input.contributorName.trim().slice(0, 100),
    contributorUid: user.uid,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.ajami?.trim()) payload.ajami = input.ajami.trim().slice(0, 120);
  if (input.ipa?.trim()) payload.ipa = input.ipa.trim().slice(0, 120);
  if (input.meaningAr?.trim()) payload.meaningAr = input.meaningAr.trim().slice(0, 300);
  if (input.meaningFr?.trim()) payload.meaningFr = input.meaningFr.trim().slice(0, 300);
  if (input.exampleSentence?.trim()) {
    payload.exampleSentence = input.exampleSentence.trim().slice(0, 300);
  }

  try {
    await setDoc(doc(db, 'submissions', id), payload);
    const nowIso = new Date().toISOString();
    return {
      id,
      headword: String(payload.headword),
      ajami: payload.ajami ? String(payload.ajami) : undefined,
      ipa: payload.ipa ? String(payload.ipa) : undefined,
      partOfSpeech: input.partOfSpeech,
      dialectId: String(payload.dialectId),
      meaningEn: String(payload.meaningEn),
      meaningAr: payload.meaningAr ? String(payload.meaningAr) : undefined,
      meaningFr: payload.meaningFr ? String(payload.meaningFr) : undefined,
      exampleSentence: payload.exampleSentence ? String(payload.exampleSentence) : undefined,
      contributorName: String(payload.contributorName),
      contributorUid: user.uid,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reviewSubmission(
  submissionId: string,
  status: 'approved' | 'rejected',
  reviewerNotes?: string
): Promise<void> {
  const path = `submissions/${submissionId}`;
  try {
    const updatePayload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (reviewerNotes?.trim()) {
      updatePayload.reviewerNotes = reviewerNotes.trim().slice(0, 400);
    }
    await updateDoc(doc(db, 'submissions', submissionId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function publishEntryFromDashboard(input: {
  headword: string;
  ajami?: string;
  ipa: string;
  partOfSpeech: PartOfSpeech;
  nounClass?: string;
  dialectId: string;
  dialectName: string;
  meaningEn: string;
  meaningAr: string;
  meaningFr: string;
  exampleFulfulde: string;
  exampleTranslation: string;
  etymology?: string;
}): Promise<DictionaryEntry> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const slug = `${toEntrySlug(input.headword)}-${Date.now().toString(36).slice(-4)}`;
  const path = `dictionary_entries/${slug}`;
  const payload: Record<string, unknown> = {
    slug,
    headword: input.headword.trim().slice(0, 120),
    ipa: input.ipa.trim().slice(0, 120) || `/${toEntrySlug(input.headword)}/`,
    partOfSpeech: input.partOfSpeech,
    dialectId: input.dialectId,
    dialectName: input.dialectName,
    translations: {
      en: input.meaningEn.trim().slice(0, 300),
      ar: (input.meaningAr.trim() || input.meaningEn.trim()).slice(0, 300),
      fr: (input.meaningFr.trim() || input.meaningEn.trim()).slice(0, 300),
    },
    definition: {
      en: input.meaningEn.trim().slice(0, 800),
      ar: (input.meaningAr.trim() || input.meaningEn.trim()).slice(0, 800),
      fr: (input.meaningFr.trim() || input.meaningEn.trim()).slice(0, 800),
    },
    exampleFulfulde: (input.exampleFulfulde.trim() || input.headword.trim()).slice(0, 300),
    exampleTranslation: (input.exampleTranslation.trim() || input.meaningEn.trim()).slice(0, 300),
    tags: ['community-verified'],
    status: 'published',
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.ajami?.trim()) payload.ajami = input.ajami.trim().slice(0, 120);
  if (input.nounClass?.trim()) payload.nounClass = input.nounClass.trim().slice(0, 32);
  if (input.etymology?.trim()) payload.etymology = input.etymology.trim().slice(0, 500);

  try {
    await setDoc(doc(db, 'dictionary_entries', slug), payload);
    const nowIso = new Date().toISOString();
    return {
      id: slug,
      slug,
      headword: String(payload.headword),
      ajami: payload.ajami ? String(payload.ajami) : undefined,
      ipa: String(payload.ipa),
      partOfSpeech: input.partOfSpeech,
      nounClass: payload.nounClass ? String(payload.nounClass) : undefined,
      dialectId: input.dialectId,
      dialectName: input.dialectName,
      translations: payload.translations as DictionaryEntry['translations'],
      definition: payload.definition as DictionaryEntry['definition'],
      exampleFulfulde: String(payload.exampleFulfulde),
      exampleTranslation: String(payload.exampleTranslation),
      etymology: payload.etymology ? String(payload.etymology) : undefined,
      tags: ['community-verified'],
      status: 'published',
      createdByUid: user.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeDictionaryEntry(entryId: string): Promise<void> {
  const path = `dictionary_entries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'dictionary_entries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function sendContactMessage(input: {
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to send a verified inquiry.');
  const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `contact_messages/${id}`;
  try {
    await setDoc(doc(db, 'contact_messages', id), {
      senderName: input.senderName.trim().slice(0, 100),
      senderEmail: input.senderEmail.trim().slice(0, 160),
      subject: input.subject.trim().slice(0, 160),
      message: input.message.trim().slice(0, 1500),
      senderUid: user.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function ensureUserProfile(preferredLocale: UserProfile['preferredLocale']): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const path = `users/${user.uid}`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'users'), where('uid', '==', user.uid))
    );
    if (existingSnap.empty) {
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        displayName: (user.displayName ?? user.email ?? 'Contributor').slice(0, 120),
        email: (user.email ?? 'unknown@example.com').slice(0, 160),
        role: 'contributor',
        preferredLocale,
        contributionsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking profile sync
    console.debug('User profile sync skipped for', path);
  }
}

export async function seedFirestoreCatalogIfAdmin(): Promise<number> {
  const user = auth.currentUser;
  if (!user) return 0;
  let count = 0;
  try {
    for (const d of SEED_DIALECTS) {
      await setDoc(doc(db, 'dialects', d.id), {
        code: d.code,
        name: d.name,
        nativeName: d.nativeName,
        region: d.region,
        countries: d.countries,
        speakersEstimate: d.speakersEstimate,
        scriptSystems: d.scriptSystems,
        phonologicalNotes: d.phonologicalNotes,
        entryCount: d.entryCount,
        status: d.status,
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }
    for (const e of SEED_DICTIONARY_ENTRIES) {
      const payload: Record<string, unknown> = {
        slug: e.slug,
        headword: e.headword,
        ipa: e.ipa,
        partOfSpeech: e.partOfSpeech,
        dialectId: e.dialectId,
        dialectName: e.dialectName,
        translations: e.translations,
        definition: e.definition,
        exampleFulfulde: e.exampleFulfulde,
        exampleTranslation: e.exampleTranslation,
        tags: e.tags ?? [],
        status: e.status,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (e.ajami) payload.ajami = e.ajami;
      if (e.nounClass) payload.nounClass = e.nounClass;
      if (e.etymology) payload.etymology = e.etymology;
      await setDoc(doc(db, 'dictionary_entries', e.id), payload);
      count += 1;
    }
    for (const ds of SEED_DATASETS) {
      await setDoc(doc(db, 'datasets', ds.id), {
        title: ds.title,
        slug: ds.slug,
        category: ds.category,
        license: ds.license,
        version: ds.version,
        recordCount: ds.recordCount,
        sizeLabel: ds.sizeLabel,
        dialectsCovered: ds.dialectsCovered,
        description: ds.description,
        sampleJson: ds.sampleJson,
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }
    for (const r of SEED_RESEARCHERS) {
      await setDoc(doc(db, 'researchers', r.id), {
        name: r.name,
        affiliation: r.affiliation,
        focusArea: r.focusArea,
        dialects: r.dialects,
        publicationsCount: r.publicationsCount,
        verified: r.verified,
      });
      count += 1;
    }
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_catalog');
  }
}

export async function fetchPlatformSupportSettings(): Promise<PlatformSupportSettings> {
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'support'));
    if (!snap.exists()) {
      return DEFAULT_SUPPORT_SETTINGS;
    }
    const data = snap.data();
    return {
      bankName: String(data.bankName ?? DEFAULT_SUPPORT_SETTINGS.bankName),
      accountNumber: String(data.accountNumber ?? DEFAULT_SUPPORT_SETTINGS.accountNumber),
      whatsappNumber: String(data.whatsappNumber ?? DEFAULT_SUPPORT_SETTINGS.whatsappNumber),
      updatedAt: toIso(data.updatedAt),
    };
  } catch {
    return DEFAULT_SUPPORT_SETTINGS;
  }
}

export async function savePlatformSupportSettings(input: {
  bankName: string;
  accountNumber: string;
  whatsappNumber: string;
}): Promise<PlatformSupportSettings> {
  const path = 'platform_settings/support';
  const payload = {
    bankName: input.bankName.trim().slice(0, 120),
    accountNumber: input.accountNumber.trim().slice(0, 64),
    whatsappNumber: input.whatsappNumber.trim().slice(0, 32),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'platform_settings', 'support'), payload);
    return {
      bankName: payload.bankName,
      accountNumber: payload.accountNumber,
      whatsappNumber: payload.whatsappNumber,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchTransparencySummary(): Promise<TransparencySummary> {
  try {
    const snap = await getDoc(doc(db, 'transparency_summary', 'main'));
    if (!snap.exists()) {
      return DEFAULT_TRANSPARENCY_SUMMARY;
    }
    const data = snap.data();
    return {
      hasPublishedTotal: Boolean(data.hasPublishedTotal),
      totalAmount: Number(data.totalAmount ?? 0),
      currency: String(data.currency ?? 'SDG'),
      notes: data.notes ? String(data.notes) : '',
      updatedAt: toIso(data.updatedAt),
    };
  } catch {
    return DEFAULT_TRANSPARENCY_SUMMARY;
  }
}

export async function saveTransparencySummary(input: {
  hasPublishedTotal: boolean;
  totalAmount: number;
  currency: string;
  notes?: string;
}): Promise<TransparencySummary> {
  const path = 'transparency_summary/main';
  const payload: Record<string, unknown> = {
    hasPublishedTotal: Boolean(input.hasPublishedTotal),
    totalAmount: Math.max(0, Number(input.totalAmount) || 0),
    currency: (input.currency.trim() || 'SDG').slice(0, 24),
    updatedAt: serverTimestamp(),
  };
  const trimmedNotes = input.notes?.trim();
  if (trimmedNotes) {
    payload.notes = trimmedNotes.slice(0, 400);
  }
  try {
    await setDoc(doc(db, 'transparency_summary', 'main'), payload);
    return {
      hasPublishedTotal: Boolean(payload.hasPublishedTotal),
      totalAmount: Number(payload.totalAmount),
      currency: String(payload.currency),
      notes: trimmedNotes ? trimmedNotes.slice(0, 400) : '',
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchTransparencyRecords(isAdmin: boolean): Promise<TransparencyRecord[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'transparency_records'))
      : query(collection(db, 'transparency_records'), where('published', '==', true));
    const snap = await getDocs(q);
    const items: TransparencyRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        recordType: (data.recordType as TransparencyRecordType) ?? 'milestone',
        title: String(data.title ?? ''),
        categoryOrPhase: String(data.categoryOrPhase ?? ''),
        amountLabel: data.amountLabel ? String(data.amountLabel) : undefined,
        statusLabel: String(data.statusLabel ?? ''),
        summary: String(data.summary ?? ''),
        published: Boolean(data.published),
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function createTransparencyRecord(input: {
  recordType: TransparencyRecordType;
  title: string;
  categoryOrPhase: string;
  amountLabel?: string;
  statusLabel: string;
  summary: string;
  published: boolean;
}): Promise<TransparencyRecord> {
  const id = `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `transparency_records/${id}`;
  const payload: Record<string, unknown> = {
    recordType: input.recordType,
    title: input.title.trim().slice(0, 160),
    categoryOrPhase: input.categoryOrPhase.trim().slice(0, 80),
    statusLabel: input.statusLabel.trim().slice(0, 40),
    summary: input.summary.trim().slice(0, 800),
    published: Boolean(input.published),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.amountLabel?.trim()) {
    payload.amountLabel = input.amountLabel.trim().slice(0, 64);
  }
  try {
    await setDoc(doc(db, 'transparency_records', id), payload);
    const nowIso = new Date().toISOString();
    return {
      id,
      recordType: input.recordType,
      title: String(payload.title),
      categoryOrPhase: String(payload.categoryOrPhase),
      amountLabel: payload.amountLabel ? String(payload.amountLabel) : undefined,
      statusLabel: String(payload.statusLabel),
      summary: String(payload.summary),
      published: Boolean(payload.published),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTransparencyRecord(recordId: string): Promise<void> {
  const path = `transparency_records/${recordId}`;
  try {
    await deleteDoc(doc(db, 'transparency_records', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
