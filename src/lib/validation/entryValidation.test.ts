import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SUPPORT_SETTINGS,
  DEFAULT_TRANSPARENCY_SUMMARY,
  formatWhatsAppUrl,
  validateContactInput,
  validateSubmissionInput,
  validateSupportSettings,
  validateTransparencyRecord,
  validateTransparencySummary,
} from './entryValidation';

test('validateSubmissionInput rejects empty required fields and invalid dialectId', () => {
  const res = validateSubmissionInput({
    headword: '   ',
    partOfSpeech: 'invalid_pos',
    dialectId: '../bad',
    meaningEn: '',
    contributorName: '',
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.headword);
  assert.ok(res.errors.partOfSpeech);
  assert.ok(res.errors.dialectId);
  assert.ok(res.errors.meaningEn);
  assert.ok(res.errors.contributorName);
});

test('validateSubmissionInput accepts well-formed Fulfulde contribution', () => {
  const res = validateSubmissionInput({
    headword: 'Jaaraama',
    ajami: 'جَارَامَا',
    ipa: '/dʒaːraːma/',
    partOfSpeech: 'phrase',
    dialectId: 'pulaar-fuuta-tooro',
    meaningEn: 'Thank you',
    meaningAr: 'شكراً لك',
    meaningFr: 'Merci',
    exampleSentence: 'Jaaraama no feewi.',
    contributorName: 'Amina Ba',
  });
  assert.equal(res.valid, true);
  assert.deepEqual(res.errors, {});
});

test('validateContactInput validates email and message bounds', () => {
  const invalid = validateContactInput({
    senderName: 'Moussa',
    senderEmail: 'not-an-email',
    subject: 'A',
    message: 'Hi',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.senderEmail);
  assert.ok(invalid.errors.subject);
  assert.ok(invalid.errors.message);
});

test('default transparency summary publishes no fabricated figures and default support matches Khartoum bank & WhatsApp', () => {
  assert.equal(DEFAULT_TRANSPARENCY_SUMMARY.hasPublishedTotal, false);
  assert.equal(DEFAULT_TRANSPARENCY_SUMMARY.totalAmount, 0);
  assert.equal(DEFAULT_SUPPORT_SETTINGS.bankName, 'بنك الخرطوم');
  assert.equal(DEFAULT_SUPPORT_SETTINGS.accountNumber, '2813955');
  assert.equal(formatWhatsAppUrl(DEFAULT_SUPPORT_SETTINGS.whatsappNumber), 'https://wa.me/249919980435');
});

test('validateSupportSettings, validateTransparencySummary, and validateTransparencyRecord enforce blueprint constraints', () => {
  const validSupport = validateSupportSettings({
    bankName: 'بنك الخرطوم',
    accountNumber: '2813955',
    whatsappNumber: '+249919980435',
  });
  assert.equal(validSupport.valid, true);

  const badSupport = validateSupportSettings({
    bankName: 'A',
    accountNumber: '1',
    whatsappNumber: '12',
  });
  assert.equal(badSupport.valid, false);
  assert.ok(badSupport.errors.bankName);
  assert.ok(badSupport.errors.accountNumber);
  assert.ok(badSupport.errors.whatsappNumber);

  const badSummary = validateTransparencySummary({
    hasPublishedTotal: true,
    totalAmount: -10,
    currency: '',
  });
  assert.equal(badSummary.valid, false);
  assert.ok(badSummary.errors.totalAmount);
  assert.ok(badSummary.errors.currency);

  const validRecord = validateTransparencyRecord({
    recordType: 'milestone',
    title: 'Phase 1 Core Lexicon Release',
    categoryOrPhase: 'Phase 1',
    statusLabel: 'In Progress',
    summary: 'Structuring initial verified Fulfulde entries and dialect metadata.',
  });
  assert.equal(validRecord.valid, true);

  const badRecord = validateTransparencyRecord({
    recordType: 'unknown',
    title: 'A',
    categoryOrPhase: '',
    statusLabel: '',
    summary: 'X',
  });
  assert.equal(badRecord.valid, false);
  assert.ok(badRecord.errors.recordType);
  assert.ok(badRecord.errors.title);
  assert.ok(badRecord.errors.categoryOrPhase);
  assert.ok(badRecord.errors.statusLabel);
  assert.ok(badRecord.errors.summary);
});
