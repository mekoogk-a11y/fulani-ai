import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  KnowledgeStatus,
  LearningEntryType,
  LearningPartOfSpeech,
  VoiceLanguage,
} from '../../types/database.ts';
import type {
  AssistantLanguageOrAuto,
  AssistantTargetLanguage,
  AssistantTaskMode,
  HybridRelationLink,
  LearningIntentResult,
  VerifiedLexemeRecord,
} from './languageEngine.ts';
import {
  buildVoiceAssistantSystemPrompt,
  computeTextTrigramVector,
  detectLanguageHeuristics,
  detectLearningIntent,
  FULANI_DIALECTS,
  getDialectById,
  hybridKnowledgeSearch,
  isValidVoiceLanguage,
  retrieveVerifiedDictionaryMatches,
} from './languageEngine.ts';
import type { TtsVoiceName } from './speechAdapters.ts';
import {
  buildPhoneticSpeechDirective,
  buildSpeechSynthesisStyle,
  evaluateTranscriptionSafety,
} from './speechAdapters.ts';

export function createServerGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Check the Settings > Secrets panel.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withTransientRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      const msg = err instanceof Error ? err.message : '';
      const isDailyQuotaExhausted = status === 429 && /PerDay|FreeTier|exceeded your current quota/i.test(msg);
      if (!isDailyQuotaExhausted && (status === 503 || status === 429) && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 650 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function generateJsonWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: string;
    systemInstruction?: string;
    responseSchema: Record<string, unknown>;
    maxOutputTokens?: number;
  }
): Promise<{ text: string; modelUsed: string }> {
  const candidates = [
    { model: 'gemini-4-hydrogen', useThinking: true },
    { model: 'gemini-3.1-flash-lite', useThinking: false },
  ] as const;

  let lastErr: unknown;
  for (const candidate of candidates) {
    try {
      const response = await withTransientRetry(() =>
        ai.models.generateContent({
          model: candidate.model,
          contents: params.contents,
          config: {
            ...(params.systemInstruction ? { systemInstruction: params.systemInstruction } : {}),
            ...(candidate.useThinking
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            maxOutputTokens: params.maxOutputTokens ?? 1024,
            responseMimeType: 'application/json',
            responseSchema: params.responseSchema,
          },
        })
      );
      const raw = (response.text ?? '').trim();
      if (raw) {
        return { text: raw, modelUsed: candidate.model };
      }
    } catch (err: unknown) {
      lastErr = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      if (status === 429 || status === 503 || status === 404 || status === 400) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('All Gemini models are currently unavailable.');
}

export async function generateSemanticEmbedding(text: string): Promise<{
  vector: number[];
  provider: 'gemini-embedding-2' | 'local-trigram-768';
}> {
  const clean = text.trim();
  if (!clean) {
    return { vector: computeTextTrigramVector('', 768), provider: 'local-trigram-768' };
  }
  try {
    const ai = createServerGeminiClient();
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: [clean],
      config: {
        outputDimensionality: 768,
      },
    });
    const values = res.embeddings?.[0]?.values;
    if (Array.isArray(values) && values.length === 768) {
      return { vector: values, provider: 'gemini-embedding-2' };
    }
  } catch {
    // Graceful deterministic vector fallback when API quota or model unavailable
  }
  return { vector: computeTextTrigramVector(clean, 768), provider: 'local-trigram-768' };
}

export interface StructuredChatResult {
  reply: string;
  detectedInputLanguage: VoiceLanguage;
  responseLanguage: VoiceLanguage;
  verificationStatus: 'verified' | 'partial' | 'uncertain';
  dialectUsed: string;
  linguisticNotes: string;
  grammarCorrections: string;
  uncertaintyDisclosure: string;
  clarificationQuestion: string;
  matchedEntries: VerifiedLexemeRecord[];
  learningSignal?: LearningIntentResult;
  model: string;
}

export async function runFulaniVoiceChat(input: {
  message: string;
  dialectId: string;
  sourceLanguage: AssistantLanguageOrAuto;
  targetLanguage: AssistantTargetLanguage;
  mode: AssistantTaskMode;
  history: { role: 'user' | 'model'; text: string }[];
  extraEntries?: VerifiedLexemeRecord[];
  relations?: HybridRelationLink[];
}): Promise<StructuredChatResult> {
  const ai = createServerGeminiClient();
  const heuristic = detectLanguageHeuristics(input.message);
  const learningSignal = detectLearningIntent(input.message, input.history);
  const resolvedInputLang: VoiceLanguage =
    input.sourceLanguage === 'auto' ? heuristic.language : input.sourceLanguage;
  const resolvedTargetLang: VoiceLanguage =
    input.targetLanguage === 'same' ? resolvedInputLang : input.targetLanguage;

  const hybridHits = hybridKnowledgeSearch({
    queryText: input.message,
    extraEntries: input.extraEntries,
    relations: input.relations,
    preferredDialectId: input.dialectId,
    limit: 8,
    includeUnapproved: true,
  });
  const matchedEntries = hybridHits.map((h) => h.entry);

  const systemInstruction = buildVoiceAssistantSystemPrompt({
    dialectId: input.dialectId,
    sourceLanguage: input.sourceLanguage,
    targetLanguage: resolvedTargetLang,
    mode: input.mode,
    matchedEntries,
  });

  const historyContext = input.history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}`)
    .join('\n');

  const learningHint = learningSignal.isLearningIntent
    ? `\nNote: The user appears to be teaching or correcting a Fulfulde linguistic item (${learningSignal.kind}). Acknowledge warmly, summarize the proposed meaning/dialect clearly, distinguish verified vs user-proposed status, and invite them to confirm saving it.`
    : '';

  const promptBody = [
    historyContext ? `Conversation Context:\n${historyContext}\n` : '',
    `Current User Input (${resolvedInputLang}, requested response language: ${resolvedTargetLang}, mode: ${input.mode}):`,
    input.message,
    learningHint,
  ]
    .filter(Boolean)
    .join('\n');

  const { text: rawJson, modelUsed } = await generateJsonWithFallback(ai, {
    contents: promptBody,
    systemInstruction,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        reply: {
          type: Type.STRING,
          description:
            'Main assistant response in plain text (no markdown asterisks) in the target response language.',
        },
        detectedInputLanguage: {
          type: Type.STRING,
          enum: ['ff', 'ar', 'en', 'fr'],
        },
        responseLanguage: {
          type: Type.STRING,
          enum: ['ff', 'ar', 'en', 'fr'],
        },
        verificationStatus: {
          type: Type.STRING,
          enum: ['verified', 'partial', 'uncertain'],
          description:
            'verified if directly grounded in verified dictionary entries; partial if combines verified roots with standard grammar; uncertain if vocabulary is outside verified database.',
        },
        linguisticNotes: {
          type: Type.STRING,
          description: 'Short note on dialect differences, noun class, or usage context.',
        },
        grammarCorrections: {
          type: Type.STRING,
          description: 'Polite correction of user spelling/grammar if needed, otherwise empty.',
        },
        uncertaintyDisclosure: {
          type: Type.STRING,
          description:
            'Explicit note whenever any Fulfulde term is dialect-specific or not yet verified in the lexicon.',
        },
        clarificationQuestion: {
          type: Type.STRING,
          description:
            'Short polite clarification question if the user input is linguistically ambiguous across dialects or meanings; otherwise empty.',
        },
      },
      required: ['reply', 'detectedInputLanguage', 'responseLanguage', 'verificationStatus'],
    },
  });

  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  const reply = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
  if (!reply) {
    throw new Error('The AI model returned an empty reply.');
  }

  const statusCandidate = parsed.verificationStatus;
  const verificationStatus: 'verified' | 'partial' | 'uncertain' =
    statusCandidate === 'verified' || statusCandidate === 'partial' || statusCandidate === 'uncertain'
      ? statusCandidate
      : matchedEntries.length > 0
      ? 'partial'
      : 'uncertain';

  return {
    reply,
    detectedInputLanguage: isValidVoiceLanguage(parsed.detectedInputLanguage)
      ? parsed.detectedInputLanguage
      : resolvedInputLang,
    responseLanguage: isValidVoiceLanguage(parsed.responseLanguage)
      ? parsed.responseLanguage
      : resolvedTargetLang,
    verificationStatus,
    dialectUsed: getDialectById(input.dialectId).name,
    linguisticNotes: typeof parsed.linguisticNotes === 'string' ? parsed.linguisticNotes.trim() : '',
    grammarCorrections:
      typeof parsed.grammarCorrections === 'string' ? parsed.grammarCorrections.trim() : '',
    uncertaintyDisclosure:
      typeof parsed.uncertaintyDisclosure === 'string' ? parsed.uncertaintyDisclosure.trim() : '',
    clarificationQuestion:
      typeof parsed.clarificationQuestion === 'string' ? parsed.clarificationQuestion.trim() : '',
    matchedEntries,
    learningSignal,
    model: modelUsed,
  };
}

export interface TranslationResult {
  translation: string;
  sourceLanguage: VoiceLanguage;
  targetLanguage: VoiceLanguage;
  verificationStatus: 'verified' | 'partial' | 'uncertain';
  meaningAndContext: string;
  alternatives: string[];
  dialectDifferences: string;
  unverifiedWords: string[];
  usageNote: string;
  dialectNotes: string;
  matchedEntries: VerifiedLexemeRecord[];
  model: string;
}

export async function runMultilingualTranslation(input: {
  text: string;
  sourceLanguage: AssistantLanguageOrAuto;
  targetLanguage: VoiceLanguage;
  dialectId: string;
  extraEntries?: VerifiedLexemeRecord[];
  relations?: HybridRelationLink[];
}): Promise<TranslationResult> {
  const ai = createServerGeminiClient();
  const heuristic = detectLanguageHeuristics(input.text);
  const resolvedSource: VoiceLanguage =
    input.sourceLanguage === 'auto' ? heuristic.language : input.sourceLanguage;

  const matchedEntries = hybridKnowledgeSearch({
    queryText: input.text,
    extraEntries: input.extraEntries,
    relations: input.relations,
    preferredDialectId: input.dialectId,
    limit: 8,
    includeUnapproved: true,
  }).map((h) => h.entry);

  const systemInstruction = buildVoiceAssistantSystemPrompt({
    dialectId: input.dialectId,
    sourceLanguage: resolvedSource,
    targetLanguage: input.targetLanguage,
    mode: 'translate',
    matchedEntries,
  });

  const { text: raw, modelUsed } = await generateJsonWithFallback(ai, {
    contents: `Translate the following text from ${resolvedSource} to ${input.targetLanguage} (dialect focus: ${
      getDialectById(input.dialectId).name
    }). Provide:
1) translation: exact translation
2) meaningAndContext: clear explanation of meaning and cultural/situational usage
3) alternatives: up to 3 natural linguistic alternatives or synonyms (empty array if none)
4) dialectDifferences: regional Pulaar/Pular/Fulfulde dialect variations if applicable
5) unverifiedWords: array of any Fulfulde words or idioms that are uncertain or unverified in the lexicon (empty array if verified)
Do NOT invent Fulfulde vocabulary.\n\nText: ${input.text}`,
    systemInstruction,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        translation: { type: Type.STRING },
        sourceLanguage: { type: Type.STRING, enum: ['ff', 'ar', 'en', 'fr'] },
        verificationStatus: { type: Type.STRING, enum: ['verified', 'partial', 'uncertain'] },
        meaningAndContext: { type: Type.STRING },
        alternatives: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        dialectDifferences: { type: Type.STRING },
        unverifiedWords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        usageNote: { type: Type.STRING },
        dialectNotes: { type: Type.STRING },
      },
      required: ['translation', 'sourceLanguage', 'verificationStatus'],
    },
  });

  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const translation = typeof parsed.translation === 'string' ? parsed.translation.trim() : '';
  if (!translation) {
    throw new Error('Translation text was empty.');
  }

  const meaningAndContext =
    typeof parsed.meaningAndContext === 'string' && parsed.meaningAndContext.trim()
      ? parsed.meaningAndContext.trim()
      : typeof parsed.usageNote === 'string'
      ? parsed.usageNote.trim()
      : '';
  const dialectDifferences =
    typeof parsed.dialectDifferences === 'string' && parsed.dialectDifferences.trim()
      ? parsed.dialectDifferences.trim()
      : typeof parsed.dialectNotes === 'string'
      ? parsed.dialectNotes.trim()
      : '';

  const alternatives = Array.isArray(parsed.alternatives)
    ? parsed.alternatives.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 4)
    : [];
  const unverifiedWords = Array.isArray(parsed.unverifiedWords)
    ? parsed.unverifiedWords.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 6)
    : [];

  return {
    translation,
    sourceLanguage: isValidVoiceLanguage(parsed.sourceLanguage)
      ? parsed.sourceLanguage
      : resolvedSource,
    targetLanguage: input.targetLanguage,
    verificationStatus:
      parsed.verificationStatus === 'verified' ||
      parsed.verificationStatus === 'partial' ||
      parsed.verificationStatus === 'uncertain'
        ? parsed.verificationStatus
        : matchedEntries.length > 0
        ? 'partial'
        : 'uncertain',
    meaningAndContext,
    alternatives,
    dialectDifferences,
    unverifiedWords,
    usageNote:
      typeof parsed.usageNote === 'string' && parsed.usageNote.trim()
        ? parsed.usageNote.trim()
        : meaningAndContext,
    dialectNotes:
      typeof parsed.dialectNotes === 'string' && parsed.dialectNotes.trim()
        ? parsed.dialectNotes.trim()
        : dialectDifferences,
    matchedEntries,
    model: modelUsed,
  };
}

export interface ExtractedLearningCandidate {
  isLearningIntent: boolean;
  requiresConfirmation: boolean;
  confirmationPrompt: string;
  isCorrection: boolean;
  entryType: LearningEntryType;
  headword: string;
  sourceLanguage: VoiceLanguage;
  translations: { ar: string; en: string; fr: string };
  pronunciationGuide: string;
  ipa: string;
  ajami: string;
  partOfSpeech: LearningPartOfSpeech;
  usageContext: string;
  exampleSentence: string;
  dialectId: string;
  dialectName: string;
  region: string;
  sourceName: string;
  confidenceScore: number;
  initialStatus: Extract<KnowledgeStatus, 'proposed' | 'under_review'>;
  model: string;
}

export async function extractIntentionalLearning(input: {
  text: string;
  dialectId: string;
  sourceName?: string;
  forceTeach?: boolean;
  extraEntries?: VerifiedLexemeRecord[];
}): Promise<ExtractedLearningCandidate> {
  const intent = detectLearningIntent(input.text);
  const dialect = getDialectById(input.dialectId);
  const heuristic = detectLanguageHeuristics(input.text);

  if (!input.forceTeach && !intent.isLearningIntent) {
    return {
      isLearningIntent: false,
      requiresConfirmation: false,
      confirmationPrompt: '',
      isCorrection: false,
      entryType: 'word',
      headword: '',
      sourceLanguage: heuristic.language,
      translations: { ar: '', en: '', fr: '' },
      pronunciationGuide: '',
      ipa: '',
      ajami: '',
      partOfSpeech: 'noun',
      usageContext: '',
      exampleSentence: '',
      dialectId: dialect.id,
      dialectName: dialect.name,
      region: dialect.region,
      sourceName: input.sourceName?.trim() || 'User Conversation',
      confidenceScore: 0.4,
      initialStatus: 'proposed',
      model: 'intent-gate',
    };
  }

  try {
    const ai = createServerGeminiClient();
    const existingMatches = retrieveVerifiedDictionaryMatches(
      input.text,
      input.extraEntries,
      dialect.id,
      4
    );
    const contextStr =
      existingMatches.length > 0
        ? existingMatches
            .map(
              (m) =>
                `- ${m.headword} (${m.dialectName}): AR="${m.translations.ar}" EN="${m.translations.en}" FR="${m.translations.fr}"`
            )
            .join('\n')
        : 'None';

    const { text: raw, modelUsed } = await Promise.race([
      withTransientRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: `Analyze this user statement where they may be teaching or correcting a Fulfulde linguistic item.
Active dialect: ${dialect.name} (${dialect.region})
Statement: "${input.text}"
Related existing records:\n${contextStr}

Determine if the user genuinely intends to teach/correct Fulfulde knowledge (isLearningIntent). Do NOT mark plain greetings or casual questions as teaching unless forceTeach=${Boolean(input.forceTeach)}.
Extract ONLY the Fulfulde word/phrase/sentence (headword, without wrapper commands like "احفظ أن"), Arabic/English/French meanings, phonetic pronunciation guide, IPA, Ajami (optional), short usageContext (1 sentence, max 140 chars), short exampleSentence (max 120 chars), region, and a single-sentence confirmationPrompt (max 120 chars). Keep every field concise and never repeat text.`,
          config: {
            maxOutputTokens: 480,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                isLearningIntent: { type: Type.BOOLEAN },
                requiresConfirmation: { type: Type.BOOLEAN },
                confirmationPrompt: { type: Type.STRING },
                isCorrection: { type: Type.BOOLEAN },
                entryType: { type: Type.STRING, enum: ['word', 'phrase', 'sentence', 'grammar'] },
                headword: { type: Type.STRING },
                sourceLanguage: { type: Type.STRING, enum: ['ff', 'ar', 'en', 'fr'] },
                meaningAr: { type: Type.STRING },
                meaningEn: { type: Type.STRING },
                meaningFr: { type: Type.STRING },
                pronunciationGuide: { type: Type.STRING },
                ipa: { type: Type.STRING },
                ajami: { type: Type.STRING },
                partOfSpeech: {
                  type: Type.STRING,
                  enum: ['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'proverb', 'phrase', 'sentence', 'grammar'],
                },
                usageContext: { type: Type.STRING },
                exampleSentence: { type: Type.STRING },
                region: { type: Type.STRING },
                confidenceScore: { type: Type.NUMBER },
              },
              required: [
                'isLearningIntent',
                'headword',
                'meaningAr',
                'meaningEn',
                'meaningFr',
                'pronunciationGuide',
                'entryType',
              ],
            },
          },
        })
      ).then((r) => ({ text: (r.text ?? '').trim(), modelUsed: 'gemini-3.1-flash-lite' })),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Learning extraction timeout')), 8500)
      ),
    ]);

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const headword =
      typeof parsed.headword === 'string' && parsed.headword.trim()
        ? parsed.headword.trim().slice(0, 240)
        : intent.candidateHeadword || input.text.trim().slice(0, 120);
    const entryType: LearningEntryType =
      parsed.entryType === 'phrase' ||
      parsed.entryType === 'sentence' ||
      parsed.entryType === 'grammar' ||
      parsed.entryType === 'word'
        ? parsed.entryType
        : headword.split(/\s+/).length >= 4
        ? 'sentence'
        : headword.split(/\s+/).length >= 2
        ? 'phrase'
        : 'word';

    const validPos: LearningPartOfSpeech[] = [
      'noun',
      'verb',
      'adjective',
      'adverb',
      'pronoun',
      'proverb',
      'phrase',
      'sentence',
      'grammar',
    ];
    const partOfSpeech: LearningPartOfSpeech = validPos.includes(
      parsed.partOfSpeech as LearningPartOfSpeech
    )
      ? (parsed.partOfSpeech as LearningPartOfSpeech)
      : entryType === 'sentence'
      ? 'sentence'
      : entryType === 'phrase'
      ? 'phrase'
      : 'noun';

    return {
      isLearningIntent: Boolean(input.forceTeach || parsed.isLearningIntent),
      requiresConfirmation: parsed.requiresConfirmation !== false,
      confirmationPrompt:
        typeof parsed.confirmationPrompt === 'string' && parsed.confirmationPrompt.trim()
          ? parsed.confirmationPrompt.trim().slice(0, 200)
          : `Confirm saving "${headword}" as a proposed community lesson for ${dialect.name}?`,
      isCorrection: Boolean(parsed.isCorrection || intent.isCorrection),
      entryType,
      headword,
      sourceLanguage: isValidVoiceLanguage(parsed.sourceLanguage)
        ? parsed.sourceLanguage
        : heuristic.language,
      translations: {
        ar: typeof parsed.meaningAr === 'string' ? parsed.meaningAr.trim().slice(0, 220) : headword,
        en: typeof parsed.meaningEn === 'string' ? parsed.meaningEn.trim().slice(0, 220) : headword,
        fr: typeof parsed.meaningFr === 'string' ? parsed.meaningFr.trim().slice(0, 220) : headword,
      },
      pronunciationGuide:
        typeof parsed.pronunciationGuide === 'string' && parsed.pronunciationGuide.trim()
          ? parsed.pronunciationGuide.trim().slice(0, 140)
          : headword,
      ipa: typeof parsed.ipa === 'string' ? parsed.ipa.trim().slice(0, 100) : '',
      ajami: typeof parsed.ajami === 'string' ? parsed.ajami.trim().slice(0, 140) : '',
      partOfSpeech,
      usageContext: typeof parsed.usageContext === 'string' ? parsed.usageContext.trim().slice(0, 240) : '',
      exampleSentence:
        typeof parsed.exampleSentence === 'string' ? parsed.exampleSentence.trim().slice(0, 220) : '',
      dialectId: dialect.id,
      dialectName: dialect.name,
      region:
        typeof parsed.region === 'string' && parsed.region.trim()
          ? parsed.region.trim()
          : dialect.region,
      sourceName: input.sourceName?.trim() || 'User Conversation Lesson',
      confidenceScore:
        typeof parsed.confidenceScore === 'number'
          ? Math.max(0.2, Math.min(0.95, parsed.confidenceScore))
          : 0.72,
      initialStatus: 'proposed',
      model: modelUsed,
    };
  } catch {
    const clean = input.text
      .trim()
      .replace(
        /^(?:احفظ أن|تذكر أن|أضف أن|أضف كلمة|علمتك أن|هذه كلمة|save that|remember that|learn that|teach that|enregistre que)\s+/i,
        ''
      )
      .trim();
    const parts = clean.split(/=|معناها|معناه|يعني|تعني|means|signifie/i).map((s) => s.trim());
    const headword = (parts[0] || clean).slice(0, 180);
    const gloss = (parts[1] || clean).slice(0, 240);
    return {
      isLearningIntent: Boolean(input.forceTeach || intent.isLearningIntent),
      requiresConfirmation: true,
      confirmationPrompt: `Confirm saving "${headword}" as a proposed lesson for review?`,
      isCorrection: intent.isCorrection,
      entryType: headword.split(/\s+/).length >= 3 ? 'phrase' : 'word',
      headword,
      sourceLanguage: heuristic.language,
      translations: { ar: gloss, en: gloss, fr: gloss },
      pronunciationGuide: headword,
      ipa: '',
      ajami: '',
      partOfSpeech: 'phrase',
      usageContext: 'Submitted from conversation',
      exampleSentence: '',
      dialectId: dialect.id,
      dialectName: dialect.name,
      region: dialect.region,
      sourceName: input.sourceName?.trim() || 'User Conversation Lesson',
      confidenceScore: 0.55,
      initialStatus: 'proposed',
      model: 'heuristic-fallback',
    };
  }
}

export interface LanguageDetectResult {
  language: VoiceLanguage;
  confidence: number;
  dialectId?: string;
  dialectName?: string;
  explanation: string;
  method: 'heuristic+gemini' | 'heuristic';
}

export async function detectLanguageAndDialect(text: string): Promise<LanguageDetectResult> {
  const heuristic = detectLanguageHeuristics(text);
  if (heuristic.confidence >= 0.9 && !heuristic.dialectHint) {
    return {
      language: heuristic.language,
      confidence: heuristic.confidence,
      explanation: `Detected via script and lexical signals (${heuristic.signals.join(', ')}).`,
      method: 'heuristic',
    };
  }

  const ai = createServerGeminiClient();
  const dialectIds = FULANI_DIALECTS.map((d) => d.id).join(', ');
  let raw = '';
  try {
    const out = await generateJsonWithFallback(ai, {
      contents: `Identify the language (ff=Fulfulde/Pulaar/Pular, ar=Arabic, en=English, fr=French) and Fulfulde dialect if applicable (${dialectIds}).\n\nText: ${text}`,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          language: { type: Type.STRING, enum: ['ff', 'ar', 'en', 'fr'] },
          confidence: { type: Type.NUMBER },
          dialectId: { type: Type.STRING },
          explanation: { type: Type.STRING },
        },
        required: ['language', 'confidence', 'explanation'],
      },
    });
    raw = out.text;
  } catch {
    raw = '';
  }

  if (!raw) {
    return {
      language: heuristic.language,
      confidence: heuristic.confidence,
      dialectId: heuristic.dialectHint,
      explanation: 'Fallback to lexical heuristic detection.',
      method: 'heuristic',
    };
  }

  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const language = isValidVoiceLanguage(parsed.language) ? parsed.language : heuristic.language;
  const confidence =
    typeof parsed.confidence === 'number' && parsed.confidence >= 0 && parsed.confidence <= 1
      ? parsed.confidence
      : heuristic.confidence;
  const dialectId =
    typeof parsed.dialectId === 'string' && FULANI_DIALECTS.some((d) => d.id === parsed.dialectId)
      ? parsed.dialectId
      : heuristic.dialectHint;

  return {
    language,
    confidence,
    dialectId,
    dialectName: dialectId ? getDialectById(dialectId).name : undefined,
    explanation:
      typeof parsed.explanation === 'string'
        ? parsed.explanation.trim()
        : 'Language detected via Gemini linguistic classifier.',
    method: 'heuristic+gemini',
  };
}

export interface TranscribeAudioResult {
  transcript: string;
  detectedLanguage: VoiceLanguage;
  confidenceScore: number;
  verificationStatus: 'verified' | 'needs_review' | 'rejected';
  requiresUserConfirmation: boolean;
  uncertainSpeechWarning?: string;
  provider: string;
}

export async function transcribeVoiceAudio(input: {
  audioBase64: string;
  mimeType: string;
  languageHint: AssistantLanguageOrAuto;
  dialectId: string;
}): Promise<TranscribeAudioResult> {
  const ai = createServerGeminiClient();
  const dialect = getDialectById(input.dialectId);
  const hintNote =
    input.languageHint === 'auto'
      ? 'The speaker may be speaking Fulfulde/Pulaar, Arabic, English, or French.'
      : `The speaker indicated language '${input.languageHint}' (dialect focus: ${dialect.name}).`;

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: input.mimeType,
            data: input.audioBase64,
          },
        },
        {
          text: `${hintNote} Transcribe the spoken audio accurately in its original language (use UNESCO-1966 Latin script with ɓ, ɗ, ƴ, ŋ for Fulfulde; Arabic script for Arabic). Do NOT translate. Return ONLY a JSON object with keys: transcript (string), detectedLanguage ("ff"|"ar"|"en"|"fr"), confidence (number 0..1). If speech is unclear or unintelligible, return empty transcript and low confidence.`,
        },
      ],
    },
  });

  const rawText = (response.text ?? '').trim();
  let transcript = '';
  let detectedLanguage: VoiceLanguage =
    input.languageHint === 'auto' ? 'ff' : input.languageHint;
  let confidenceScore = 0.65;

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
      if (typeof parsed.transcript === 'string') transcript = parsed.transcript.trim();
      if (isValidVoiceLanguage(parsed.detectedLanguage)) {
        detectedLanguage = parsed.detectedLanguage;
      } else if (transcript) {
        detectedLanguage = detectLanguageHeuristics(transcript).language;
      }
      if (
        typeof parsed.confidence === 'number' &&
        parsed.confidence >= 0 &&
        parsed.confidence <= 1
      ) {
        confidenceScore = parsed.confidence;
      }
    } catch {
      transcript = rawText;
    }
  } else {
    transcript = rawText;
    if (transcript) {
      detectedLanguage = detectLanguageHeuristics(transcript).language;
    }
  }

  const safety = evaluateTranscriptionSafety({
    transcript,
    detectedLanguage,
    confidenceScore,
  });

  return {
    transcript,
    detectedLanguage,
    confidenceScore,
    verificationStatus: safety.verificationStatus,
    requiresUserConfirmation: safety.requiresUserConfirmation,
    uncertainSpeechWarning: safety.uncertainSpeechWarning,
    provider: 'gemini-3.5-transcribe',
  };
}

export interface SynthesizeSpeechResult {
  audioBase64: string;
  mimeType: string;
  voiceName: TtsVoiceName;
  language: VoiceLanguage;
  provider: string;
  fulfuldePhoneticNotice?: string;
}

export async function synthesizeVoiceSpeech(input: {
  text: string;
  language: VoiceLanguage;
  voiceName: TtsVoiceName;
  extraEntries?: VerifiedLexemeRecord[];
}): Promise<SynthesizeSpeechResult> {
  const ai = createServerGeminiClient();
  const ttsModel = 'gemini-3.8-flash-lite-tts';
  const phoneticDirective = buildPhoneticSpeechDirective({
    text: input.text,
    language: input.language,
    trainedAndVerifiedEntries: input.extraEntries,
  });
  const style = buildSpeechSynthesisStyle({
    language: input.language,
    voiceName: input.voiceName,
    phoneticDirective,
  });

  const response = await withTransientRetry(() =>
    ai.models.generateContent({
      model: ttsModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: input.text,
              speechMetadata: {
                style,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: input.voiceName,
            },
          },
        },
      },
    })
  );

  const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  const audioBase64 = inlineData?.data;
  if (!audioBase64) {
    throw new Error('The speech synthesis model did not return audio data.');
  }

  return {
    audioBase64,
    mimeType: inlineData?.mimeType || 'audio/wav',
    voiceName: input.voiceName,
    language: input.language,
    provider: ttsModel,
    fulfuldePhoneticNotice:
      input.language === 'ff'
        ? 'Guided Fulfulde phonetic synthesis — verify regional pronunciation (e.g. implosives ɓ, ɗ, ƴ) with native speaker recordings.'
        : undefined,
  };
}

export interface TrainedLexemeAnalysisResult {
  headword: string;
  ajami: string;
  ipa: string;
  pronunciationGuide: string;
  partOfSpeech: 'noun' | 'verb' | 'adjective' | 'adverb' | 'pronoun' | 'proverb' | 'phrase';
  nounClass: string;
  translations: {
    ar: string;
    en: string;
    fr: string;
  };
  exampleSentence: string;
  usageContext: string;
  model: string;
}

const VALID_ANALYZED_POS = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'proverb',
  'phrase',
] as const;

export async function analyzeTrainableFulaniWord(input: {
  rawInput: string;
  dialectId: string;
  extraEntries?: VerifiedLexemeRecord[];
}): Promise<TrainedLexemeAnalysisResult> {
  const ai = createServerGeminiClient();
  const dialect = getDialectById(input.dialectId);
  const existingMatches = retrieveVerifiedDictionaryMatches(
    input.rawInput,
    input.extraEntries,
    input.dialectId,
    4
  );
  const matchContext =
    existingMatches.length > 0
      ? `Related verified lexicon records:\n${existingMatches
          .map(
            (m) =>
              `- ${m.headword} (${m.ipa}): EN="${m.translations.en}" | AR="${m.translations.ar}" | FR="${m.translations.fr}"`
          )
          .join('\n')}`
      : 'No direct dictionary entry found yet; infer phonetic transcription and structure conservatively from the user-provided text without inventing unrelated words.';

  const { text: raw, modelUsed } = await generateJsonWithFallback(ai, {
    contents: `Analyze this Fulfulde/Pulaar training entry for ${dialect.name} (${dialect.region}) and structure it for voice pronunciation and comprehension memory.\n\nUser input: ${input.rawInput}\n\n${matchContext}`,
    systemInstruction:
      'You are a Fulfulde computational linguist helping users train a speech assistant with accurate orthography (UNESCO-1966 Latin script with ɓ, ɗ, ƴ, ŋ), optional Arabic Ajami spelling, IPA phonetics, clear syllable pronunciation guide for TTS, and Arabic/English/French glosses.',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        headword: { type: Type.STRING },
        ajami: { type: Type.STRING },
        ipa: { type: Type.STRING },
        pronunciationGuide: {
          type: Type.STRING,
          description:
            'Clear phonetic syllable guide (e.g. "wel-we-lo" or "suu-du") to help speech synthesis pronounce the Fulfulde word accurately.',
        },
        partOfSpeech: {
          type: Type.STRING,
          enum: ['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'proverb', 'phrase'],
        },
        nounClass: { type: Type.STRING },
        meaningAr: { type: Type.STRING },
        meaningEn: { type: Type.STRING },
        meaningFr: { type: Type.STRING },
        exampleSentence: { type: Type.STRING },
        usageContext: { type: Type.STRING },
      },
      required: [
        'headword',
        'pronunciationGuide',
        'partOfSpeech',
        'meaningAr',
        'meaningEn',
        'meaningFr',
      ],
    },
  });

  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const headword =
    typeof parsed.headword === 'string' && parsed.headword.trim()
      ? parsed.headword.trim().slice(0, 120)
      : input.rawInput.trim().slice(0, 120);
  const posCandidate = String(parsed.partOfSpeech ?? 'noun');
  const partOfSpeech = VALID_ANALYZED_POS.includes(
    posCandidate as (typeof VALID_ANALYZED_POS)[number]
  )
    ? (posCandidate as (typeof VALID_ANALYZED_POS)[number])
    : 'noun';

  return {
    headword,
    ajami: typeof parsed.ajami === 'string' ? parsed.ajami.trim().slice(0, 120) : '',
    ipa: typeof parsed.ipa === 'string' ? parsed.ipa.trim().slice(0, 120) : '',
    pronunciationGuide:
      typeof parsed.pronunciationGuide === 'string' && parsed.pronunciationGuide.trim()
        ? parsed.pronunciationGuide.trim().slice(0, 200)
        : headword,
    partOfSpeech,
    nounClass: typeof parsed.nounClass === 'string' ? parsed.nounClass.trim().slice(0, 32) : '',
    translations: {
      ar:
        typeof parsed.meaningAr === 'string' ? parsed.meaningAr.trim().slice(0, 300) : headword,
      en:
        typeof parsed.meaningEn === 'string' ? parsed.meaningEn.trim().slice(0, 300) : headword,
      fr:
        typeof parsed.meaningFr === 'string' ? parsed.meaningFr.trim().slice(0, 300) : headword,
    },
    exampleSentence:
      typeof parsed.exampleSentence === 'string'
        ? parsed.exampleSentence.trim().slice(0, 300)
        : '',
    usageContext:
      typeof parsed.usageContext === 'string'
        ? parsed.usageContext.trim().slice(0, 500)
        : '',
    model: modelUsed,
  };
}
