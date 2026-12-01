import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterDictionaryEntries,
  formatEntriesAsCsv,
  normalizeLexicalText,
  toEntrySlug,
} from './dictionarySearch';
import { DictionaryEntry } from '../../types/dictionary';

const sampleEntries: DictionaryEntry[] = [
  {
    id: 'nagge',
    slug: 'nagge',
    headword: 'Nagge',
    ajami: 'نَغّي',
    ipa: '/naɡːe/',
    partOfSpeech: 'noun',
    nounClass: 'nge',
    dialectId: 'pulaar-fuuta-tooro',
    dialectName: 'Pulaar (Fuuta Tooro)',
    translations: { en: 'Cow, cattle', ar: 'بقرة', fr: 'Vache' },
    definition: {
      en: 'Adult female bovine central to pastoral heritage.',
      ar: 'أنثى البقر البالغة.',
      fr: 'Bovin femelle adulte.',
    },
    exampleFulfulde: 'Nagge ngee ina woodi kosam.',
    exampleTranslation: 'This cow produces rich milk.',
    tags: ['pastoral', 'livestock'],
    status: 'published',
    createdByUid: 'seed',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'biddo',
    slug: 'biddo',
    headword: 'Ɓiɗɗo',
    ajami: 'بِضّو',
    ipa: '/ɓiɗːo/',
    partOfSpeech: 'noun',
    nounClass: 'o',
    dialectId: 'fulfulde-sudan',
    dialectName: 'Fulfulde (Sudan / Blue Nile)',
    translations: { en: 'Child, offspring', ar: 'طفل، ابن', fr: 'Enfant' },
    definition: {
      en: 'Son, daughter, or young person in the community.',
      ar: 'الابن أو البنت.',
      fr: 'Enfant ou descendant.',
    },
    exampleFulfulde: 'Ɓiɗɗo oo ina jannga e duɗal.',
    exampleTranslation: 'The child is studying at school.',
    tags: ['kinship'],
    status: 'published',
    createdByUid: 'seed',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'draft-secret',
    slug: 'draft-secret',
    headword: 'Suuɗaande',
    ipa: '/suːɗaːnde/',
    partOfSpeech: 'noun',
    dialectId: 'pulaar-fuuta-tooro',
    dialectName: 'Pulaar (Fuuta Tooro)',
    translations: { en: 'Hidden draft', ar: 'مسودة', fr: 'Brouillon' },
    definition: { en: 'Draft only.', ar: 'مسودة.', fr: 'Brouillon.' },
    exampleFulfulde: 'Test',
    exampleTranslation: 'Test',
    status: 'draft',
    createdByUid: 'seed',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

test('normalizeLexicalText maps Fulfulde implosive letters to ASCII search equivalents', () => {
  assert.equal(normalizeLexicalText('Ɓiɗɗo'), 'biddo');
  assert.equal(normalizeLexicalText('Ƴiiƴam'), 'yiiyam');
  assert.equal(toEntrySlug('Ɓiɗɗo debbo'), 'biddo-debbo');
});

test('filterDictionaryEntries excludes drafts and matches implosives + Arabic glosses', () => {
  const byAscii = filterDictionaryEntries(sampleEntries, {
    query: 'biddo',
    dialectId: 'all',
    partOfSpeech: 'all',
    scriptMode: 'all',
  });
  assert.equal(byAscii.length, 1);
  assert.equal(byAscii[0].id, 'biddo');

  const byArabic = filterDictionaryEntries(sampleEntries, {
    query: 'بقرة',
    dialectId: 'all',
    partOfSpeech: 'all',
    scriptMode: 'all',
  });
  assert.equal(byArabic.length, 1);
  assert.equal(byArabic[0].id, 'nagge');
});

test('formatEntriesAsCsv outputs header and escaped CSV rows', () => {
  const csv = formatEntriesAsCsv([sampleEntries[0]]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('slug,headword,ajami'));
  assert.ok(lines[1].includes('"Nagge"'));
});
