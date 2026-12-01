export type Locale = 'en' | 'ar' | 'fr' | 'ff';

export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'pronoun'
  | 'proverb'
  | 'phrase';

export type EntryStatus = 'published' | 'draft' | 'archived';
export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface LocalizedText {
  en: string;
  ar: string;
  fr: string;
}

export interface DictionaryEntry {
  id: string;
  slug: string;
  headword: string;
  ajami?: string;
  ipa: string;
  partOfSpeech: PartOfSpeech;
  nounClass?: string;
  dialectId: string;
  dialectName: string;
  translations: LocalizedText;
  definition: LocalizedText;
  exampleFulfulde: string;
  exampleTranslation: string;
  etymology?: string;
  tags?: string[];
  status: EntryStatus;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubmissionRecord {
  id: string;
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
  contributorUid: string;
  status: SubmissionStatus;
  reviewerNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DictionarySearchFilters {
  query: string;
  dialectId: string;
  partOfSpeech: string;
  scriptMode: 'all' | 'ajami' | 'latin';
}
