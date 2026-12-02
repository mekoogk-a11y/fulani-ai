import express from 'express';
import type { Express, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  buildFulaniSystemInstruction,
  validateAssistantRequest,
} from '../lib/ai/fulaniAssistantPrompt.ts';
import { validatePromoVoiceRequest } from '../lib/ai/promoVoice.ts';
import { createSlidingWindowRateLimiter } from '../lib/ai/rateLimiter.ts';
import {
  FULANI_DIALECTS,
  getDialectById,
  hybridKnowledgeSearch,
  normalizeFulaText,
  parseVerifiedLexemeArray,
  validateAiChatRequest,
  validateTrainAnalyzeRequest,
  validateTranslateRequest,
} from '../lib/ai/languageEngine.ts';
import {
  getSpeechProviderCapabilities,
  validateSynthesizeRequest,
  validateTranscribeRequest,
} from '../lib/ai/speechAdapters.ts';
import {
  validateFeedbackPayload,
  validateLearningReviewInput,
  validateLearningSubmissionInput,
  validatePronunciationRecordInput,
} from '../lib/validation/voiceValidation.ts';
import {
  analyzeTrainableFulaniWord,
  detectLanguageAndDialect,
  extractIntentionalLearning,
  generateSemanticEmbedding,
  runFulaniVoiceChat,
  runMultilingualTranslation,
  synthesizeVoiceSpeech,
  transcribeVoiceAudio,
} from '../lib/ai/aiService.ts';
import {
  getAdminAnalyticsFromSupabase,
  getSupabaseStatus,
  hybridSearchSupabase,
  recordSearchAnalyticToSupabase,
  reviewSubmissionInSupabase,
  upsertLearningSubmissionToSupabase,
} from '../lib/db/supabasePgStore.ts';
import {
  requireAdminAuth,
  requireVerifiedAuth,
  verifyOptionalBearerAuth,
  type AuthenticatedRequest,
} from './authMiddleware.ts';

function createGeminiClient(): GoogleGenAI {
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

function extractErrorStatus(err: unknown): { statusCode: number; message: string } {
  const statusCandidate =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : 500;
  const statusCode =
    Number.isInteger(statusCandidate) && statusCandidate >= 400 && statusCandidate < 600
      ? statusCandidate
      : 500;
  let message = err instanceof Error ? err.message : 'Unexpected upstream AI error.';
  if (message.startsWith('{')) {
    try {
      const parsed = JSON.parse(message) as { error?: { message?: string } };
      if (parsed?.error?.message) {
        message = parsed.error.message.split('\n')[0].trim();
      }
    } catch {
      // Keep raw message if not JSON
    }
  }
  return { statusCode, message };
}

export function createExpressApiApp(): Express {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use(verifyOptionalBearerAuth);

  const aiRateLimiter = createSlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 45,
  });

  function rateLimitMiddleware(req: Request, res: Response, next: () => void) {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'unknown';
    const decision = aiRateLimiter.check(`${clientIp}:${req.path}`);
    res.setHeader('X-RateLimit-Limit', String(decision.limit));
    res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      res.status(429).json({
        error: `Rate limit exceeded. Please wait ${decision.retryAfterSeconds}s before trying again.`,
      });
      return;
    }
    next();
  }

  app.get('/api/health', (_req: Request, res: Response) => {
    const dbStatus = getSupabaseStatus();
    res.json({
      ok: true,
      service: 'fulani-ai-platform',
      liveVoiceWebSocket: '/ws/gemini-live',
      database: dbStatus,
    });
  });

  app.get('/api/db/status', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      ...getSupabaseStatus(),
      firestoreActive: true,
    });
  });

  app.post('/api/fulani-assistant', async (req: Request, res: Response) => {
    const validated = validateAssistantRequest(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error ?? 'Invalid request.' });
      return;
    }

    try {
      const ai = createGeminiClient();
      const systemInstruction = buildFulaniSystemInstruction({
        dialect: validated.dialect,
        extraGlossary: validated.extraGlossary,
      });

      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        config: {
          systemInstruction,
        },
        history: validated.history.map((turn) => ({
          role: turn.role,
          parts: [{ text: turn.text }],
        })),
      });

      const response = await chat.sendMessage({
        message: validated.message,
      });

      const replyText = (response.text ?? '').trim();
      if (!replyText) {
        res.status(502).json({ error: 'The model returned an empty response. Please try again.' });
        return;
      }

      res.json({
        reply: replyText,
        dialect: validated.dialect,
        model: 'gemini-4-hydrogen',
      });
    } catch (err: unknown) {
      const { statusCode, message } = extractErrorStatus(err);
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/promo-voice', async (req: Request, res: Response) => {
    const validated = validatePromoVoiceRequest(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error ?? 'Invalid promo voice request.' });
      return;
    }

    try {
      const ai = createGeminiClient();
      const ttsModel = 'gemini-3.8-flash-tts';

      const response = await ai.models.generateContent({
        model: ttsModel,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: validated.script,
                speechMetadata: {
                  style: validated.style,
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
                voiceName: validated.voiceName,
              },
            },
          },
        },
      });

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const base64Audio = inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({
          error: 'The speech model did not return audio output. Please try again.',
        });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: inlineData?.mimeType || 'audio/wav',
        script: validated.script,
        voiceName: validated.voiceName,
        model: ttsModel,
      });
    } catch (err: unknown) {
      const { statusCode, message } = extractErrorStatus(err);
      res.status(statusCode).json({ error: message });
    }
  });

  app.get('/api/ai/speech-capabilities', (_req: Request, res: Response) => {
    res.json({
      capabilities: getSpeechProviderCapabilities(),
      liveModel: 'gemini-3.8-live',
      liveWebSocketPath: '/ws/gemini-live',
    });
  });

  app.post('/api/ai/chat', rateLimitMiddleware, async (req: Request, res: Response) => {
    const validated = validateAiChatRequest(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error ?? 'Invalid chat payload.' });
      return;
    }
    try {
      const result = await runFulaniVoiceChat({
        message: validated.message,
        dialectId: validated.dialectId,
        sourceLanguage: validated.sourceLanguage,
        targetLanguage: validated.targetLanguage,
        mode: validated.mode,
        history: validated.history,
        extraEntries: validated.extraEntries,
      });
      res.json(result);
    } catch (err: unknown) {
      const { statusCode, message } = extractErrorStatus(err);
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/ai/translate', rateLimitMiddleware, async (req: Request, res: Response) => {
    const validated = validateTranslateRequest(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error ?? 'Invalid translation payload.' });
      return;
    }
    try {
      const result = await runMultilingualTranslation({
        text: validated.text,
        sourceLanguage: validated.sourceLanguage,
        targetLanguage: validated.targetLanguage,
        dialectId: validated.dialectId,
        extraEntries: validated.extraEntries,
      });
      res.json(result);
    } catch (err: unknown) {
      const { statusCode, message } = extractErrorStatus(err);
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/ai/language-detect', rateLimitMiddleware, async (req: Request, res: Response) => {
    const rawText =
      req.body &&
      typeof req.body === 'object' &&
      typeof (req.body as Record<string, unknown>).text === 'string'
        ? ((req.body as Record<string, unknown>).text as string).trim()
        : '';
    if (!rawText || rawText.length > 2000) {
      res.status(400).json({ error: 'Text between 1 and 2000 characters is required.' });
      return;
    }
    try {
      const result = await detectLanguageAndDialect(rawText);
      res.json(result);
    } catch (err: unknown) {
      const { statusCode, message } = extractErrorStatus(err);
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/ai/voice/transcribe', rateLimitMiddleware, async (req: Request, res: Response) => {
    const validated = validateTranscribeRequest(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error ?? 'Invalid audio transcription payload.' });
      return;
    }
    try {
      const result = await transcribeVoiceAudio({
        audioBase64: validated.audioBase64,
        mimeType: validated.mimeType,
        languageHint: validated.languageHint,
        dialectId: validated.dialectId,
      });
      res.json(result);
    } catch (err: unknown) {
      const { statusCode, message } = extractErrorStatus(err);
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/ai/voice/synthesize', rateLimitMiddleware, async (req: Request, res: Response) => {
    const validated = validateSynthesizeRequest(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error ?? 'Invalid speech synthesis payload.' });
      return;
    }
    try {
      const result = await synthesizeVoiceSpeech({
        text: validated.text,
        language: validated.language,
        voiceName: validated.voiceName,
        extraEntries: validated.extraEntries,
      });
      res.json(result);
    } catch (err: unknown) {
      const { statusCode, message } = extractErrorStatus(err);
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/ai/train/analyze', rateLimitMiddleware, async (req: Request, res: Response) => {
    const validated = validateTrainAnalyzeRequest(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error ?? 'Invalid training analysis payload.' });
      return;
    }
    try {
      const result = await analyzeTrainableFulaniWord({
        rawInput: validated.rawInput,
        dialectId: validated.dialectId,
        extraEntries: validated.extraEntries,
      });
      res.json(result);
    } catch (err: unknown) {
      const { statusCode, message } = extractErrorStatus(err);
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/ai/learning/extract', rateLimitMiddleware, async (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > 1500) {
      res.status(400).json({ error: 'Learning statement text (1 to 1500 characters) is required.' });
      return;
    }
    const dialectId =
      typeof body.dialectId === 'string' && FULANI_DIALECTS.some((d) => d.id === body.dialectId)
        ? body.dialectId
        : FULANI_DIALECTS[0].id;
    const extraEntries = parseVerifiedLexemeArray(body.extraEntries, dialectId, false);
    try {
      const extracted = await extractIntentionalLearning({
        text,
        dialectId,
        sourceName: typeof body.sourceName === 'string' ? body.sourceName : undefined,
        forceTeach: Boolean(body.forceTeach),
        extraEntries,
      });
      res.json(extracted);
    } catch (err: unknown) {
      const { statusCode, message } = extractErrorStatus(err);
      res.status(statusCode).json({ error: message });
    }
  });

  app.post(
    '/api/ai/learning/submit',
    rateLimitMiddleware,
    requireVerifiedAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const validated = validateLearningSubmissionInput(req.body);
      if (!validated.valid) {
        res.status(400).json({ error: validated.error ?? 'Invalid learning submission.' });
        return;
      }
      const user = req.authUser!;
      const bodyObj = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const id =
        typeof bodyObj.id === 'string' && bodyObj.id.trim()
          ? bodyObj.id.trim().slice(0, 120)
          : `learn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

      const embedRes = await generateSemanticEmbedding(
        `${validated.headword} ${validated.translations.ar} ${validated.translations.en} ${validated.translations.fr}`
      );
      const syncResult = await upsertLearningSubmissionToSupabase({
        id,
        contributorUid: user.uid,
        contributorName: user.name || user.email || 'Community Contributor',
        entryType: validated.entryType,
        rawInput: validated.headword,
        headword: validated.headword,
        normalizedHeadword: normalizeFulaText(validated.headword) || validated.headword.toLowerCase(),
        sourceLanguage: validated.sourceLanguage,
        meaningAr: validated.translations.ar,
        meaningEn: validated.translations.en,
        meaningFr: validated.translations.fr,
        pronunciationGuide: validated.pronunciationGuide,
        ipa: validated.ipa,
        ajami: validated.ajami,
        usageContext: validated.usageContext,
        exampleSentence: validated.exampleSentence,
        dialectId: validated.dialectId,
        sourceName: validated.sourceName,
        status: 'proposed',
        confidenceScore: validated.confidenceScore,
        correctionOfId: validated.correctionOfId,
        embedding: embedRes.vector,
      });

      res.status(201).json({
        ok: true,
        id,
        status: 'proposed',
        embeddingProvider: embedRes.provider,
        supabaseSynced: syncResult.synced,
      });
    }
  );

  app.post(
    '/api/ai/learning/correct',
    rateLimitMiddleware,
    requireVerifiedAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const validated = validateLearningSubmissionInput(req.body);
      if (!validated.valid) {
        res.status(400).json({ error: validated.error ?? 'Invalid correction payload.' });
        return;
      }
      const user = req.authUser!;
      const bodyObj = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const id =
        typeof bodyObj.id === 'string' && bodyObj.id.trim()
          ? bodyObj.id.trim().slice(0, 120)
          : `corr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const embedRes = await generateSemanticEmbedding(
        `${validated.headword} ${validated.translations.ar} ${validated.translations.en}`
      );

      const syncResult = await upsertLearningSubmissionToSupabase({
        id,
        contributorUid: user.uid,
        contributorName: user.name || user.email || 'Community Contributor',
        entryType: validated.entryType,
        rawInput: validated.headword,
        headword: validated.headword,
        normalizedHeadword: normalizeFulaText(validated.headword) || validated.headword.toLowerCase(),
        sourceLanguage: validated.sourceLanguage,
        meaningAr: validated.translations.ar,
        meaningEn: validated.translations.en,
        meaningFr: validated.translations.fr,
        pronunciationGuide: validated.pronunciationGuide,
        ipa: validated.ipa,
        ajami: validated.ajami,
        usageContext: validated.usageContext,
        exampleSentence: validated.exampleSentence,
        dialectId: validated.dialectId,
        sourceName: validated.sourceName,
        status: 'proposed',
        confidenceScore: validated.confidenceScore,
        correctionOfId: validated.correctionOfId,
        embedding: embedRes.vector,
      });

      res.status(201).json({
        ok: true,
        id,
        status: 'proposed',
        supabaseSynced: syncResult.synced,
      });
    }
  );

  app.post('/api/ai/knowledge/search', rateLimitMiddleware, async (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const queryText = typeof body.query === 'string' ? body.query.trim() : '';
    if (!queryText || queryText.length > 500) {
      res.status(400).json({ error: 'Search query (1 to 500 characters) is required.' });
      return;
    }
    const dialectId =
      typeof body.dialectId === 'string' && FULANI_DIALECTS.some((d) => d.id === body.dialectId)
        ? body.dialectId
        : undefined;
    const limit =
      typeof body.limit === 'number' && Number.isFinite(body.limit)
        ? Math.max(1, Math.min(25, Math.round(body.limit)))
        : 10;

    const extraEntries = parseVerifiedLexemeArray(
      body.extraEntries,
      dialectId || FULANI_DIALECTS[0].id,
      false
    );
    const localHits = hybridKnowledgeSearch({
      queryText,
      extraEntries,
      preferredDialectId: dialectId,
      limit,
      includeUnapproved: Boolean(body.includeUnapproved),
    });

    const dbStatus = getSupabaseStatus();
    let supabaseHits: Awaited<ReturnType<typeof hybridSearchSupabase>> = [];
    if (dbStatus.configured) {
      const embedRes = await generateSemanticEmbedding(queryText);
      supabaseHits = await hybridSearchSupabase({
        queryText,
        queryEmbedding: embedRes.vector,
        dialectId,
        limit,
      });
      void recordSearchAnalyticToSupabase(queryText);
    }

    res.json({
      query: queryText,
      dialect: dialectId ? getDialectById(dialectId).name : 'All Dialects',
      hits: localHits,
      supabaseHits,
      database: dbStatus,
    });
  });

  app.post(
    '/api/ai/pronunciations',
    rateLimitMiddleware,
    requireVerifiedAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const validated = validatePronunciationRecordInput(req.body);
      if (!validated.valid) {
        res.status(400).json({ error: validated.error ?? 'Invalid pronunciation recording.' });
        return;
      }
      res.status(201).json({
        ok: true,
        pronunciation: {
          targetId: validated.targetId,
          headword: validated.headword,
          dialectId: validated.dialectId,
          mimeType: validated.mimeType,
          durationMs: validated.durationMs,
          status: 'proposed',
          userId: req.authUser!.uid,
          recordedAt: new Date().toISOString(),
        },
      });
    }
  );

  app.get('/api/admin/analytics', requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
    const supabaseAnalytics = await getAdminAnalyticsFromSupabase();
    res.json({
      ok: true,
      database: getSupabaseStatus(),
      supabaseAnalytics,
    });
  });

  app.post('/api/admin/review', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    const validated = validateLearningReviewInput(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error ?? 'Invalid moderation payload.' });
      return;
    }
    const bodyObj = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const embedRes =
      typeof bodyObj.headword === 'string'
        ? await generateSemanticEmbedding(
            `${bodyObj.headword} ${String(bodyObj.meaningAr ?? '')} ${String(bodyObj.meaningEn ?? '')}`
          )
        : undefined;

    const synced = await reviewSubmissionInSupabase({
      submissionId: validated.submissionId,
      reviewerUid: req.authUser!.uid,
      decision: validated.decision,
      reviewerNotes: validated.reviewerNotes,
      headword: typeof bodyObj.headword === 'string' ? bodyObj.headword : undefined,
      normalizedHeadword:
        typeof bodyObj.headword === 'string' ? normalizeFulaText(bodyObj.headword) : undefined,
      meaningAr: typeof bodyObj.meaningAr === 'string' ? bodyObj.meaningAr : undefined,
      meaningEn: typeof bodyObj.meaningEn === 'string' ? bodyObj.meaningEn : undefined,
      meaningFr: typeof bodyObj.meaningFr === 'string' ? bodyObj.meaningFr : undefined,
      pronunciationGuide:
        typeof bodyObj.pronunciationGuide === 'string' ? bodyObj.pronunciationGuide : undefined,
      ipa: typeof bodyObj.ipa === 'string' ? bodyObj.ipa : undefined,
      ajami: typeof bodyObj.ajami === 'string' ? bodyObj.ajami : undefined,
      dialectId: typeof bodyObj.dialectId === 'string' ? bodyObj.dialectId : undefined,
      usageContext: typeof bodyObj.usageContext === 'string' ? bodyObj.usageContext : undefined,
      embedding: embedRes?.vector,
    });

    res.json({
      ok: true,
      submissionId: validated.submissionId,
      decision: validated.decision,
      supabaseSynced: synced.synced,
    });
  });

  app.post('/api/admin/import', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0 || items.length > 250) {
      res.status(400).json({ error: 'Provide between 1 and 250 items for bulk import.' });
      return;
    }
    const validItems = [];
    const invalidCount = { count: 0 };
    for (const raw of items) {
      const checked = validateLearningSubmissionInput(raw);
      if (checked.valid) {
        validItems.push(checked);
      } else {
        invalidCount.count += 1;
      }
    }
    res.json({
      ok: true,
      acceptedCount: validItems.length,
      rejectedCount: invalidCount.count,
      items: validItems,
    });
  });

  app.post('/api/admin/export', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const format = body.format === 'csv' ? 'csv' : 'json';
    const items = Array.isArray(body.items) ? body.items : [];
    if (format === 'csv') {
      const header = 'headword,entryType,dialectId,meaningAr,meaningEn,meaningFr,pronunciationGuide,status,sourceName';
      const rows = items.slice(0, 1000).map((it: Record<string, unknown>) => {
        const tr = (it.translations && typeof it.translations === 'object'
          ? it.translations
          : {}) as Record<string, unknown>;
        return [
          it.headword,
          it.entryType,
          it.dialectId,
          tr.ar,
          tr.en,
          tr.fr,
          it.pronunciationGuide,
          it.status,
          it.sourceName,
        ]
          .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
          .join(',');
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.send([header, ...rows].join('\n'));
      return;
    }
    res.json({
      exportedAt: new Date().toISOString(),
      count: items.length,
      items,
    });
  });

  app.post('/api/ai/feedback', rateLimitMiddleware, (req: Request, res: Response) => {
    const validated = validateFeedbackPayload(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error ?? 'Invalid feedback payload.' });
      return;
    }
    res.status(201).json({
      ok: true,
      feedback: {
        sessionId: validated.sessionId,
        messageId: validated.messageId,
        language: validated.language,
        rating: validated.rating,
        suggestedCorrection: validated.suggestedCorrection ?? null,
        comment: validated.comment ?? null,
        dialectId: validated.dialectId,
        verificationStatus: 'pending',
        recordedAt: new Date().toISOString(),
      },
    });
  });

  return app;
}

