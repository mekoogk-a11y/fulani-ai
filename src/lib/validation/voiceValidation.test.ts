import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validateDialectAnnotationInput,
  validateFeedbackPayload,
  validateTrainedLexemeInput,
} from './voiceValidation.ts';

test('validateFeedbackPayload validates IDs, rating enum, and optional comment', () => {
  const ok = validateFeedbackPayload({
    sessionId: 'vs-12345',
    messageId: 'msg-9876',
    language: 'ff',
    rating: 'needs_correction',
    suggestedCorrection: 'On njaaraama',
    comment: 'Plural respectful form fits better here.',
    dialectId: 'pulaar-fuuta-tooro',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.rating, 'needs_correction');

  assert.equal(validateFeedbackPayload({ sessionId: '../bad', messageId: 'm1', rating: 'accurate' }).valid, false);
  assert.equal(validateFeedbackPayload({ sessionId: 'vs-1', messageId: 'm1', rating: 'unknown' }).valid, false);
});

test('validateDialectAnnotationInput enforces term and note boundaries', () => {
  assert.equal(
    validateDialectAnnotationInput({
      dialectId: 'fulfulde-sudan',
      term: 'Welwelo',
      note: 'Used frequently in Blue Nile communities to mean warm hospitality.',
      language: 'en',
    }).valid,
    true
  );
  assert.equal(
    validateDialectAnnotationInput({
      dialectId: 'fulfulde-sudan',
      term: '',
      note: 'Too short',
      language: 'en',
    }).valid,
    false
  );
});

test('validateTrainedLexemeInput validates fields, fills missing translation fallbacks, and clamps weight', () => {
  const validEntry = validateTrainedLexemeInput({
    headword: 'Njaaraama',
    pronunciationGuide: 'njaa-raa-ma',
    ipa: '/ɲdʒaː.raː.ma/',
    partOfSpeech: 'phrase',
    dialectId: 'fulfulde-sudan',
    dialectName: 'Sudan Fulfulde (Fellata)',
    translations: {
      ar: 'شكراً جزيلاً',
      en: 'Thank you very much',
      fr: '',
    },
    trainingWeight: 99,
  });

  assert.equal(validEntry.valid, true);
  assert.equal(validEntry.headword, 'Njaaraama');
  assert.equal(validEntry.trainingWeight, 5.0);
  assert.equal(validEntry.translations.fr, 'Thank you very much');

  const invalidHeadword = validateTrainedLexemeInput({
    headword: '   ',
    translations: { ar: 'معنى' },
  });
  assert.equal(invalidHeadword.valid, false);

  const missingMeanings = validateTrainedLexemeInput({
    headword: 'Jam tan',
    translations: { ar: '', en: '', fr: '' },
  });
  assert.equal(missingMeanings.valid, false);
});

import {
  validateLanguageSourceInput,
  validateLearningReviewInput,
  validateLearningSubmissionInput,
  validatePronunciationRecordInput,
} from './voiceValidation.ts';

test('validateLearningSubmissionInput enforces required glosses, headword bounds, and does not expose approval status', () => {
  const ok = validateLearningSubmissionInput({
    entryType: 'word',
    headword: 'Ndiyam',
    sourceLanguage: 'ff',
    pronunciationGuide: 'n-di-yam',
    partOfSpeech: 'noun',
    translations: { ar: 'ماء', en: 'Water', fr: 'Eau' },
    dialectId: 'pulaar-fuuta-tooro',
    dialectName: 'Pulaar (Fuuta Tooro)',
    sourceName: 'Elder Speaker',
    initialStatus: 'approved',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.headword, 'Ndiyam');
  assert.equal('initialStatus' in ok, false);

  const emptyHeadword = validateLearningSubmissionInput({
    headword: '',
    translations: { ar: 'ماء' },
  });
  assert.equal(emptyHeadword.valid, false);
});

test('validateLearningReviewInput, validatePronunciationRecordInput, and validateLanguageSourceInput validate schemas', () => {
  assert.equal(
    validateLearningReviewInput({
      submissionId: 'learn-123',
      decision: 'approved',
      reviewerNotes: 'Verified with Fuuta Tooro elders.',
    }).valid,
    true
  );
  assert.equal(
    validateLearningReviewInput({
      submissionId: '../bad',
      decision: 'approved',
    }).valid,
    false
  );

  assert.equal(
    validatePronunciationRecordInput({
      targetId: 'entry-ndiyam',
      headword: 'Ndiyam',
      dialectId: 'pulaar-fuuta-tooro',
      mimeType: 'audio/webm',
      audioBase64: 'UklGRg==',
      durationMs: 1400,
    }).valid,
    true
  );
  assert.equal(
    validatePronunciationRecordInput({
      targetId: 'entry-ndiyam',
      headword: 'Ndiyam',
      audioBase64: '',
      durationMs: 1400,
    }).valid,
    false
  );

  assert.equal(
    validateLanguageSourceInput({
      title: 'Dictionnaire Pulaar-Français',
      author: 'Yéro Sylla',
      sourceType: 'academic_lexicon',
      reliabilityTier: 'scholarly',
    }).valid,
    true
  );
  assert.equal(
    validateLanguageSourceInput({
      title: '',
      author: 'Unknown',
    }).valid,
    false
  );
});
