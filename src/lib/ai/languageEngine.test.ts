import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLiveVoiceSystemInstruction,
  buildVoiceAssistantSystemPrompt,
  detectLanguageHeuristics,
  diceSimilarity,
  expandFulfuldeStemVariants,
  retrieveVerifiedDictionaryMatches,
  validateAiChatRequest,
  validateTrainAnalyzeRequest,
  validateTranslateRequest,
  type VerifiedLexemeRecord,
} from './languageEngine.ts';

test('retrieveVerifiedDictionaryMatches normalizes Fulfulde implosives and ranks exact matches first', () => {
  const biddoMatches = retrieveVerifiedDictionaryMatches('biddo');
  assert.ok(biddoMatches.length > 0);
  assert.equal(biddoMatches[0].headword, 'Ɓiɗɗo');

  const arabicMatches = retrieveVerifiedDictionaryMatches('ماء');
  assert.ok(arabicMatches.some((m) => m.headword === 'Ndiyam'));

  const thanksMatches = retrieveVerifiedDictionaryMatches('كيف أقول شكرًا بالفولانية؟');
  assert.ok(thanksMatches.some((m) => m.headword === 'Jaaraama' || m.headword === 'On jaaraama'));
});

test('Fulfulde morphological consonant gradation & suffix stripping match inflected variants', () => {
  const njVariants = expandFulfuldeStemVariants('njaaraama');
  assert.ok(njVariants.includes('jaaraama'));
  assert.ok(njVariants.includes('yaaraama'));

  const gradMatches = retrieveVerifiedDictionaryMatches('njaaraama');
  assert.ok(gradMatches.some((m) => m.headword === 'Jaaraama'));

  const suuduVariants = expandFulfuldeStemVariants('cuudi');
  assert.ok(suuduVariants.includes('suudi') || suuduVariants.includes('cuu'));
  assert.ok(diceSimilarity('suudu', 'suudi') > 0.7);
});

test('User-trained lexemes outrank core lexicon and preserve phonetic/context metadata', () => {
  const trained: VerifiedLexemeRecord[] = [
    {
      id: 'trained-barka',
      headword: 'Barka',
      ipa: '/bar.ka/',
      pronunciationGuide: 'bar-kaa',
      usageContext: 'Sudan Fulfulde blessing expression',
      partOfSpeech: 'noun',
      dialectId: 'fulfulde-sudan',
      dialectName: 'Sudan Fulfulde (Fellata)',
      translations: { en: 'Blessing, thank you', ar: 'بركة، شكراً', fr: 'Bénédiction, merci' },
      trainingWeight: 3.0,
      isTrained: true,
    },
  ];

  const matches = retrieveVerifiedDictionaryMatches('شكراً', trained, 'fulfulde-sudan', 5);
  assert.ok(matches.length > 0);
  assert.equal(matches[0].headword, 'Barka');
  assert.equal(matches[0].isTrained, true);
  assert.equal(matches[0].pronunciationGuide, 'bar-kaa');
});

test('detectLanguageHeuristics accurately distinguishes Fulfulde, Arabic, French, and English', () => {
  assert.equal(detectLanguageHeuristics('Jam tan, no mbadda? Miɗo jaaraama.').language, 'ff');
  assert.equal(detectLanguageHeuristics('كيف أقول شكراً باللغة الفولانية؟').language, 'ar');
  assert.equal(detectLanguageHeuristics('Bonjour, comment traduire merci en peul ?').language, 'fr');
  assert.equal(detectLanguageHeuristics('Hello, what is the meaning of Pulaaku?').language, 'en');
});

test('buildVoiceAssistantSystemPrompt & buildLiveVoiceSystemInstruction embed verified/trained records and rules', () => {
  const matches = retrieveVerifiedDictionaryMatches('Pulaaku');
  const prompt = buildVoiceAssistantSystemPrompt({
    dialectId: 'pulaar-fuuta-tooro',
    sourceLanguage: 'en',
    targetLanguage: 'ff',
    mode: 'translate',
    matchedEntries: matches,
  });
  assert.ok(prompt.includes('Pulaaku'));
  assert.ok(prompt.includes('NEVER invent Fulfulde vocabulary'));
  assert.ok(prompt.includes('clarificationQuestion'));
  assert.ok(prompt.includes('Fuuta Tooro'));

  const livePrompt = buildLiveVoiceSystemInstruction({
    dialectId: 'fulfulde-sudan',
    targetLanguage: 'ar',
    matchedOrTrainedEntries: [
      {
        id: 'trained-welwelo',
        headword: 'Welwelo',
        ipa: '/wel.we.lo/',
        pronunciationGuide: 'wel-we-lo',
        partOfSpeech: 'noun',
        dialectId: 'fulfulde-sudan',
        dialectName: 'Sudan Fulfulde (Fellata)',
        translations: { en: 'Joy', ar: 'بهجة', fr: 'Joie' },
        trainingWeight: 2.2,
        isTrained: true,
      },
    ],
  });
  assert.ok(livePrompt.includes('USER-TRAINED'));
  assert.ok(livePrompt.includes('wel-we-lo'));
  assert.ok(livePrompt.includes('Sudan'));
});

test('validateAiChatRequest, validateTranslateRequest, and validateTrainAnalyzeRequest validate payloads', () => {
  assert.equal(validateAiChatRequest({ message: '   ' }).valid, false);
  assert.equal(validateAiChatRequest({ message: 'x'.repeat(2001) }).valid, false);

  const okChat = validateAiChatRequest({
    message: 'Jam tan',
    dialectId: 'fulfulde-sudan',
    sourceLanguage: 'ff',
    targetLanguage: 'ar',
    mode: 'grammar',
    trainedLexemes: [
      {
        id: 't1',
        headword: 'Jam tan',
        pronunciationGuide: 'jam tan',
        translations: { ar: 'بخير', en: 'Fine', fr: 'Bien' },
        trainingWeight: 2.0,
      },
    ],
  });
  assert.equal(okChat.valid, true);
  assert.equal(okChat.dialectId, 'fulfulde-sudan');
  assert.equal(okChat.mode, 'grammar');
  assert.equal(okChat.extraEntries.length, 1);
  assert.equal(okChat.extraEntries[0].isTrained, true);

  assert.equal(validateTranslateRequest({ text: '' }).valid, false);
  assert.equal(validateTrainAnalyzeRequest({ rawInput: '' }).valid, false);
  const okTrainAnalyze = validateTrainAnalyzeRequest({
    rawInput: 'Njaaraama',
    dialectId: 'pulaar-fuuta-tooro',
  });
  assert.equal(okTrainAnalyze.valid, true);
  assert.equal(okTrainAnalyze.rawInput, 'Njaaraama');
});

import {
  SUPPORTED_TRANSLATION_DIRECTIONS,
  computeTextTrigramVector,
  cosineSimilarity,
  detectLearningIntent,
  hybridKnowledgeSearch,
} from './languageEngine.ts';

test('detectLearningIntent distinguishes normal chat from explicit teaching and corrections', () => {
  const normalGreeting = detectLearningIntent('السلام عليكم أهلاً بك يا صديقي');
  assert.equal(normalGreeting.isLearningIntent, false);
  assert.equal(normalGreeting.kind, 'normal_chat');

  const questionOnly = detectLearningIntent('كيف أقول شكرًا بالفولانية؟');
  assert.equal(questionOnly.isLearningIntent, false);

  const explicitTeach = detectLearningIntent('احفظ أن Ndiyam معناها ماء');
  assert.equal(explicitTeach.isLearningIntent, true);
  assert.equal(explicitTeach.kind, 'explicit_teach');

  const correction = detectLearningIntent('تصحيح: كلمة Kosam معناها حليب طازج');
  assert.equal(correction.isLearningIntent, true);
  assert.equal(correction.kind, 'implicit_correction');
});

test('hybridKnowledgeSearch combines normalized Fulfulde, semantic vectors, synonym relations, and dialect weighting', () => {
  const vecA = computeTextTrigramVector('Ndiyam water');
  const vecB = computeTextTrigramVector('ndiyam water fresh');
  assert.ok(cosineSimilarity(vecA, vecB) > 0.5);

  const matches = hybridKnowledgeSearch({
    queryText: 'milk',
    preferredDialectId: 'fulfulde-sudan',
    relations: [
      {
        sourceHeadword: 'Kosam',
        targetHeadword: 'Ɓiraaɗam',
        relationType: 'synonym',
      },
    ],
    extraEntries: [
      {
        id: 'c1',
        headword: 'Kosam',
        ipa: '/ko.sam/',
        partOfSpeech: 'noun',
        dialectId: 'fulfulde-sudan',
        dialectName: 'Sudan Fulfulde',
        translations: { en: 'Milk', ar: 'حليب', fr: 'Lait' },
        knowledgeStatus: 'approved',
      },
      {
        id: 'c2',
        headword: 'Ɓiraaɗam',
        ipa: '/ɓi.raː.ɗam/',
        partOfSpeech: 'noun',
        dialectId: 'pulaar-fuuta-tooro',
        dialectName: 'Fuuta Tooro',
        translations: { en: 'Fresh milk', ar: 'حليب طازج', fr: 'Lait frais' },
        knowledgeStatus: 'approved',
      },
    ],
    limit: 5,
  });

  assert.ok(matches.length >= 2);
  assert.equal(matches[0].entry.headword, 'Kosam');
});

test('SUPPORTED_TRANSLATION_DIRECTIONS covers all 6 bidirectional language pairs', () => {
  assert.equal(SUPPORTED_TRANSLATION_DIRECTIONS.length, 12);
  const hasPair = (src: string, tgt: string) =>
    SUPPORTED_TRANSLATION_DIRECTIONS.some((p) => p.source === src && p.target === tgt);
  for (const [a, b] of [
    ['ff', 'ar'],
    ['ff', 'en'],
    ['ff', 'fr'],
    ['ar', 'en'],
    ['ar', 'fr'],
    ['en', 'fr'],
  ]) {
    assert.ok(hasPair(a, b), `Missing ${a}->${b}`);
    assert.ok(hasPair(b, a), `Missing ${b}->${a}`);
  }
});
