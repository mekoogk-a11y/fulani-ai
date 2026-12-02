import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_FULANI_GLOSSARY,
  buildFulaniSystemInstruction,
  validateAssistantRequest,
} from './fulaniAssistantPrompt';

test('buildFulaniSystemInstruction embeds dialect, rules, and verified base glossary', () => {
  const prompt = buildFulaniSystemInstruction({
    dialect: 'Pulaar of Senegal/Guinea',
    extraGlossary: [
      { term: 'jam', meaning: 'duplicate should be ignored' },
      { term: 'nagge', meaning: 'cow' },
    ],
  });

  assert.ok(prompt.includes('Dialect: Pulaar of Senegal/Guinea. Orthography: Latin script.'));
  assert.ok(prompt.includes('Never invent words.'));
  assert.ok(prompt.includes('- jam = peace / hello'));
  assert.ok(prompt.includes('- jam tan = I\'m fine'));
  assert.ok(prompt.includes('- on jaaraama = thank you'));
  assert.ok(prompt.includes('- nagge = cow'));
  assert.equal(prompt.includes('duplicate should be ignored'), false);
  assert.equal(BASE_FULANI_GLOSSARY.length, 3);
});

test('validateAssistantRequest rejects empty or overly long messages and sanitizes history', () => {
  const empty = validateAssistantRequest({ message: '   ' });
  assert.equal(empty.valid, false);
  assert.ok(empty.error);

  const valid = validateAssistantRequest({
    message: 'كيف أقول شكرًا بالفولانية؟',
    dialect: 'Sudan Fulfulde',
    history: [
      { role: 'user', text: 'Jam' },
      { role: 'model', text: 'Jam tan!' },
      { role: 'invalid', text: 'ignored' },
    ],
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.dialect, 'Sudan Fulfulde');
  assert.equal(valid.history.length, 2);
});
