import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPhoneticSpeechDirective,
  buildSpeechSynthesisStyle,
  evaluateTranscriptionSafety,
  getCapabilityForLanguage,
  getSpeechProviderCapabilities,
  normalizeAudioMimeType,
  validateSynthesizeRequest,
  validateTranscribeRequest,
} from './speechAdapters.ts';

test('speech capabilities report Fulfulde as guided_experimental requiring transcript confirmation', () => {
  const caps = getSpeechProviderCapabilities();
  assert.equal(caps.length, 4);
  const ff = getCapabilityForLanguage('ff');
  assert.equal(ff.sttLevel, 'guided_experimental');
  assert.equal(ff.requiresTranscriptConfirmation, true);
  assert.equal(getCapabilityForLanguage('ar').sttLevel, 'native');
});

test('evaluateTranscriptionSafety never silently trusts Fulfulde or low-confidence speech', () => {
  const ffCheck = evaluateTranscriptionSafety({
    transcript: 'Jam tan',
    detectedLanguage: 'ff',
    confidenceScore: 0.9,
  });
  assert.equal(ffCheck.verificationStatus, 'needs_review');
  assert.equal(ffCheck.requiresUserConfirmation, true);

  const lowConf = evaluateTranscriptionSafety({
    transcript: 'Hello',
    detectedLanguage: 'en',
    confidenceScore: 0.45,
  });
  assert.equal(lowConf.verificationStatus, 'needs_review');
  assert.equal(lowConf.requiresUserConfirmation, true);

  const empty = evaluateTranscriptionSafety({
    transcript: '   ',
    detectedLanguage: 'ar',
    confidenceScore: 0.8,
  });
  assert.equal(empty.verificationStatus, 'rejected');
});

test('buildPhoneticSpeechDirective and buildSpeechSynthesisStyle embed trained phonetic hints', () => {
  const directive = buildPhoneticSpeechDirective({
    text: 'Njaaraama e Welwelo',
    language: 'ff',
    trainedAndVerifiedEntries: [
      {
        id: 't-welwelo',
        headword: 'Welwelo',
        ipa: '/wel.we.lo/',
        pronunciationGuide: 'wel-we-lo',
        partOfSpeech: 'noun',
        dialectId: 'fulfulde-sudan',
        dialectName: 'Sudan Fulfulde (Fellata)',
        translations: { ar: 'ترحاب', en: 'Joy', fr: 'Joie' },
        trainingWeight: 2.0,
        isTrained: true,
      },
    ],
  });
  assert.ok(directive.includes('Welwelo'));
  assert.ok(directive.includes('wel-we-lo'));
  assert.ok(directive.includes('/wel.we.lo/'));

  const style = buildSpeechSynthesisStyle({
    language: 'ff',
    voiceName: 'Kore',
    phoneticDirective: directive,
  });
  assert.ok(style.includes('Fulfulde/Pulaar'));
  assert.ok(style.includes('wel-we-lo'));
});

test('validateTranscribeRequest and validateSynthesizeRequest validate mime types, bounds, and trainedLexemes', () => {
  assert.equal(normalizeAudioMimeType('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(
    validateTranscribeRequest({ audioBase64: 'AAAA', mimeType: 'audio/webm;codecs=opus' }).valid,
    true
  );
  assert.equal(
    validateTranscribeRequest({ audioBase64: 'AAAA', mimeType: 'application/pdf' }).valid,
    false
  );

  const synthOk = validateSynthesizeRequest({
    text: 'Pulaaku ko teddungal',
    language: 'ff',
    voiceName: 'Kore',
    trainedLexemes: [
      {
        id: 't-teddungal',
        headword: 'Teddungal',
        pronunciationGuide: 'ted-dun-gal',
        translations: { ar: 'وقار', en: 'Dignity', fr: 'Dignité' },
      },
    ],
  });
  assert.equal(synthOk.valid, true);
  assert.equal(synthOk.extraEntries.length, 1);
  assert.equal(synthOk.extraEntries[0].isTrained, true);
  assert.equal(validateSynthesizeRequest({ text: '' }).valid, false);
});
