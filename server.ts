import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';
import { WebSocketServer, type WebSocket as WsSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  buildLiveVoiceSystemInstruction,
  FULANI_DIALECTS,
  getDialectById,
  parseVerifiedLexemeArray,
  retrieveVerifiedDictionaryMatches,
  type AssistantTargetLanguage,
  type VerifiedLexemeRecord,
} from './src/lib/ai/languageEngine.ts';
import {
  ALLOWED_TTS_VOICES,
  type TtsVoiceName,
} from './src/lib/ai/speechAdapters.ts';
import { validateTrainedLexemeInput } from './src/lib/validation/voiceValidation.ts';
import { createExpressApiApp } from './src/server/createExpressApp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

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

async function startServer() {
  const app = createExpressApiApp();

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);
  const liveWss = new WebSocketServer({ noServer: true });

  const lookupVocabTool: FunctionDeclaration = {
    name: 'lookup_fulani_vocabulary',
    description:
      'Look up Fulfulde, Arabic, English, or French meanings and pronunciation guides from the user-trained and verified dictionary.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Word or phrase in Fulfulde, Arabic, English, or French to look up.',
        },
      },
      required: ['query'],
    },
  };

  const saveTrainedWordTool: FunctionDeclaration = {
    name: 'save_trained_fulani_word',
    description:
      'Save a new Fulfulde word or expression that the speaker just taught or asked to remember for future comprehension and pronunciation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        headword: { type: Type.STRING },
        pronunciationGuide: { type: Type.STRING },
        meaningAr: { type: Type.STRING },
        meaningEn: { type: Type.STRING },
        meaningFr: { type: Type.STRING },
        partOfSpeech: {
          type: Type.STRING,
          enum: ['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'proverb', 'phrase'],
        },
        exampleSentence: { type: Type.STRING },
        usageContext: { type: Type.STRING },
      },
      required: ['headword', 'pronunciationGuide', 'meaningAr', 'meaningEn'],
    },
  };

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    if (reqUrl.pathname === '/ws/gemini-live') {
      liveWss.handleUpgrade(request, socket, head, (ws) => {
        liveWss.emit('connection', ws, request);
      });
    }
  });

  liveWss.on('connection', (clientWs: WsSocket, request) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    const dialectParam = reqUrl.searchParams.get('dialectId')?.trim() || '';
    const dialectId = FULANI_DIALECTS.some((d) => d.id === dialectParam)
      ? dialectParam
      : FULANI_DIALECTS[0].id;
    const targetParam = reqUrl.searchParams.get('targetLanguage')?.trim() || 'same';
    const targetLanguage: AssistantTargetLanguage =
      targetParam === 'ff' ||
      targetParam === 'ar' ||
      targetParam === 'en' ||
      targetParam === 'fr'
        ? targetParam
        : 'same';
    const voiceParam = reqUrl.searchParams.get('voiceName')?.trim() || 'Kore';
    const voiceName: TtsVoiceName = ALLOWED_TTS_VOICES.includes(voiceParam as TtsVoiceName)
      ? (voiceParam as TtsVoiceName)
      : 'Kore';

    let sessionLexicon: VerifiedLexemeRecord[] = [];
    let closedByClient = false;
    let resolveInitialLexicon: (() => void) | null = null;
    const waitForInitialLexicon = reqUrl.searchParams.get('hasTrainedInit') === '1';
    const initialLexiconPromise = waitForInitialLexicon
      ? new Promise<void>((resolve) => {
          resolveInitialLexicon = resolve;
          setTimeout(resolve, 400);
        })
      : Promise.resolve();

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const connectLiveSession = async () => {
      await initialLexiconPromise;
      const ai = createGeminiClient();
      const systemInstruction = buildLiveVoiceSystemInstruction({
        dialectId,
        targetLanguage,
        matchedOrTrainedEntries: sessionLexicon.slice(0, 35),
      });

      const session = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          systemInstruction,
          tools: [{ functionDeclarations: [lookupVocabTool, saveTrainedWordTool] }],
        },
        callbacks: {
          onopen: () => {
            sendSafe({
              type: 'ready',
              model: 'gemini-3.8-live',
              dialectId,
              voiceName,
            });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              const transcript = content.inputTranscription.text;
              sendSafe({ type: 'input_transcript', text: transcript });
              const matched = retrieveVerifiedDictionaryMatches(
                transcript,
                sessionLexicon,
                dialectId,
                5
              );
              if (matched.length > 0) {
                sendSafe({ type: 'matched_entries', entries: matched });
              }
            }
            if (content?.outputTranscription?.text) {
              sendSafe({ type: 'output_transcript', text: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendSafe({
                  type: 'audio',
                  data: part.inlineData.data,
                  mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                });
              }
            }
            if (content?.interrupted) {
              sendSafe({ type: 'interrupted' });
            }
            if (content?.turnComplete) {
              sendSafe({ type: 'turn_complete' });
            }
            for (const call of message.toolCall?.functionCalls ?? []) {
              if (call.name === 'lookup_fulani_vocabulary') {
                const args = (call.args ?? {}) as Record<string, unknown>;
                const q = typeof args.query === 'string' ? args.query.slice(0, 300) : '';
                const matches = retrieveVerifiedDictionaryMatches(
                  q,
                  sessionLexicon,
                  dialectId,
                  6
                );
                sendSafe({ type: 'matched_entries', entries: matches });
                session.sendToolResponse({
                  functionResponses: [
                    {
                      id: call.id,
                      name: call.name,
                      response: { matches },
                    },
                  ],
                });
              } else if (call.name === 'save_trained_fulani_word') {
                const args = (call.args ?? {}) as Record<string, unknown>;
                const dialect = getDialectById(dialectId);
                const validatedWord = validateTrainedLexemeInput({
                  headword: args.headword,
                  pronunciationGuide: args.pronunciationGuide,
                  partOfSpeech: args.partOfSpeech,
                  dialectId,
                  dialectName: dialect.name,
                  translations: {
                    ar: args.meaningAr,
                    en: args.meaningEn,
                    fr: args.meaningFr || args.meaningEn || args.meaningAr,
                  },
                  exampleSentence: args.exampleSentence,
                  usageContext: args.usageContext,
                  trainingWeight: 2.2,
                });

                if (validatedWord.valid) {
                  const newRecord: VerifiedLexemeRecord = {
                    id: `live-${Date.now().toString(36)}`,
                    headword: validatedWord.headword,
                    pronunciationGuide: validatedWord.pronunciationGuide,
                    ipa: validatedWord.ipa || '',
                    partOfSpeech: validatedWord.partOfSpeech,
                    dialectId: validatedWord.dialectId,
                    dialectName: validatedWord.dialectName,
                    translations: validatedWord.translations,
                    exampleFulfulde: validatedWord.exampleSentence,
                    usageContext: validatedWord.usageContext,
                    trainingWeight: validatedWord.trainingWeight,
                    isTrained: true,
                  };
                  sessionLexicon = [newRecord, ...sessionLexicon].slice(0, 80);
                  sendSafe({ type: 'proposed_trained_word', word: validatedWord });
                  session.sendToolResponse({
                    functionResponses: [
                      {
                        id: call.id,
                        name: call.name,
                        response: {
                          saved: true,
                          headword: validatedWord.headword,
                          pronunciationGuide: validatedWord.pronunciationGuide,
                        },
                      },
                    ],
                  });
                } else {
                  session.sendToolResponse({
                    functionResponses: [
                      {
                        id: call.id,
                        name: call.name,
                        response: { saved: false, error: validatedWord.error },
                      },
                    ],
                  });
                }
              }
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Gemini Live upstream error.';
            sendSafe({ type: 'error', message: msg });
          },
          onclose: () => {
            if (!closedByClient) {
              sendSafe({ type: 'closed' });
            }
          },
        },
      });
      return session;
    };

    const sessionPromise = connectLiveSession().catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Unable to connect to Gemini Live Voice API.';
      sendSafe({ type: 'error', message: msg });
      return null;
    });

    clientWs.on('message', async (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendSafe({ type: 'error', message: 'Invalid WebSocket JSON frame.' });
        return;
      }

      if (msg.type === 'update_lexicon') {
        const parsed = [
          ...parseVerifiedLexemeArray(msg.trainedLexemes, dialectId, true),
          ...parseVerifiedLexemeArray(msg.lexiconEntries, dialectId, false),
        ];
        sessionLexicon = parsed;
        if (resolveInitialLexicon) {
          resolveInitialLexicon();
          resolveInitialLexicon = null;
        }
        if (msg.announce === true) {
          const session = await sessionPromise;
          const topWords = parsed
            .filter((p) => p.isTrained)
            .slice(0, 12)
            .map(
              (p) =>
                `${p.headword} (pronounce: ${p.pronunciationGuide || p.headword}; AR=${p.translations.ar}; EN=${p.translations.en})`
            )
            .join('; ');
          if (session && topWords) {
            session.sendRealtimeInput({
              text: `[Vocabulary Memory Updated] Remember these user-trained Fulfulde words without speaking unless asked: ${topWords}`,
            });
          }
        }
        return;
      }

      const session = await sessionPromise;
      if (!session) return;

      const audioData =
        typeof msg.data === 'string'
          ? msg.data
          : typeof msg.audio === 'string'
          ? msg.audio
          : '';
      if ((msg.type === 'audio' || audioData) && audioData.length > 0 && audioData.length <= 512_000) {
        session.sendRealtimeInput({
          audio: { data: audioData, mimeType: 'audio/pcm;rate=16000' },
        });
        return;
      }

      if (msg.type === 'text' && typeof msg.text === 'string') {
        const clean = msg.text.trim().slice(0, 2000);
        if (clean) {
          const matched = retrieveVerifiedDictionaryMatches(clean, sessionLexicon, dialectId, 6);
          if (matched.length > 0) {
            sendSafe({ type: 'matched_entries', entries: matched });
          }
          session.sendRealtimeInput({ text: clean });
        }
      }
    });

    clientWs.on('close', async () => {
      closedByClient = true;
      const session = await sessionPromise;
      try {
        session?.close();
      } catch {
        // Ignore already-closed session
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`FULANI AI server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
