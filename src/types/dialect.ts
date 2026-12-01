export type DialectStatus = 'active' | 'documented' | 'priority';

export interface Dialect {
  id: string;
  code: string;
  name: string;
  nativeName: string;
  region: string;
  countries: string[];
  speakersEstimate: string;
  scriptSystems: string[];
  phonologicalNotes: string;
  entryCount: number;
  status: DialectStatus;
  updatedAt: string;
}

export type DatasetCategory =
  | 'lexicon'
  | 'parallel_corpus'
  | 'audio_speech'
  | 'orthography';

export interface DatasetRelease {
  id: string;
  title: string;
  slug: string;
  category: DatasetCategory;
  license: string;
  version: string;
  recordCount: number;
  sizeLabel: string;
  dialectsCovered: string[];
  description: string;
  sampleJson: string;
  updatedAt: string;
}

export interface ResearcherProfile {
  id: string;
  name: string;
  affiliation: string;
  focusArea: string;
  dialects: string[];
  publicationsCount: number;
  verified: boolean;
}
