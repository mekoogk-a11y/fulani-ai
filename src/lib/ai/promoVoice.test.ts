import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SUDANESE_PROMO_SCRIPT,
  PROMO_MALE_VOICES,
  getPromoVoiceStyle,
  validatePromoVoiceRequest,
} from './promoVoice.ts';

test('default Sudanese promotional script includes project name and bank account', () => {
  assert.ok(DEFAULT_SUDANESE_PROMO_SCRIPT.includes('FULANI AI'));
  assert.ok(DEFAULT_SUDANESE_PROMO_SCRIPT.includes('2813955'));
  assert.ok(DEFAULT_SUDANESE_PROMO_SCRIPT.includes('السودان'));
});

test('validatePromoVoiceRequest defaults to Fenrir and accepts valid Sudanese script', () => {
  const result = validatePromoVoiceRequest({
    script: 'يا أهلنا في السودان، ادعموا مشروع فولاني للذكاء الاصطناعي!',
    voiceName: 'Charon',
  });
  assert.equal(result.valid, true);
  assert.equal(result.voiceName, 'Charon');
  assert.ok(result.style.toLowerCase().includes('sudanese'));
});

test('validatePromoVoiceRequest falls back to Fenrir for unknown voiceName and rejects empty or oversized script', () => {
  const fallbackVoice = validatePromoVoiceRequest({
    script: DEFAULT_SUDANESE_PROMO_SCRIPT,
    voiceName: 'UnknownVoice',
  });
  assert.equal(fallbackVoice.valid, true);
  assert.equal(fallbackVoice.voiceName, 'Fenrir');

  const empty = validatePromoVoiceRequest({ script: '   ' });
  assert.equal(empty.valid, false);

  const tooLong = validatePromoVoiceRequest({ script: 'أ'.repeat(1501) });
  assert.equal(tooLong.valid, false);
});

test('all promo male voices resolve non-empty Sudanese announcer style prompts', () => {
  assert.equal(PROMO_MALE_VOICES.length, 3);
  for (const voice of PROMO_MALE_VOICES) {
    assert.ok(getPromoVoiceStyle(voice.id).includes('Sudanese'));
  }
});
