# FULANI AI Voice Assistant v1.0 — API Reference

All `/api/ai/*` endpoints are served by `src/server/createExpressApp.ts` (mounted in both `server.ts` for Node/WebSocket hosting and `api/index.ts` for Vercel serverless deployments) and enforce IP+route sliding-window rate limiting (`45 requests / 60s` with `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `429 Retry-After` headers). All Gemini API keys remain strictly server-side via `process.env.GEMINI_API_KEY`.

## HTTP Endpoints

### `GET /api/health`
Returns service readiness (`{ ok: true, service: 'fulani-ai-platform' }`).

### `GET /api/ai/speech-capabilities`
Returns independent STT/TTS readiness per language (`ff`, `ar`, `en`, `fr`), indicating whether transcript confirmation is required (`true` for Fulfulde `'ff'`).

### `POST /api/ai/chat`
Grounds conversation in verified Fulfulde dictionary entries and user-trained vocabulary (`trainedLexemes`) using consonant-gradation & suffix normalization, returning structured JSON.
- **Body**: `{ message, dialectId?, sourceLanguage?, targetLanguage?, mode?, history?, lexiconEntries?, trainedLexemes? }`
- **Modes**: `'chat' | 'translate' | 'grammar' | 'dialect'`
- **Response**: `{ reply, detectedInputLanguage, responseLanguage, verificationStatus, dialectUsed, linguisticNotes, grammarCorrections, uncertaintyDisclosure, clarificationQuestion, matchedEntries, model }`

### `POST /api/ai/translate`
Dedicated 4-way translation (`ff`, `ar`, `en`, `fr`) prioritizing user-trained and verified lexicon matches without inventing Fulfulde words.
- **Body**: `{ text, sourceLanguage?, targetLanguage, dialectId?, lexiconEntries?, trainedLexemes? }`
- **Response**: `{ translation, sourceLanguage, targetLanguage, verificationStatus, usageNote, dialectNotes, matchedEntries, model }`

### `POST /api/ai/language-detect`
Hybrid lexical-heuristic + Gemini classifier returning language (`ff|ar|en|fr`), confidence, and optional Fulfulde dialect ID.
- **Body**: `{ text }`

### `POST /api/ai/voice/transcribe`
Server-side STT via `gemini-3.5-transcribe` with automatic uncertainty gating (`requiresUserConfirmation: true` for Fulfulde `'ff'` or `< 0.72` confidence; never silently translates uncertain speech).
- **Body**: `{ audioBase64, mimeType, languageHint?, dialectId? }`

### `POST /api/ai/voice/synthesize`
Server-side TTS via `gemini-3.8-flash-lite-tts` returning complete `audio/wav` base64 audio, enriched with phonetic `pronunciationGuide` and `ipa` directives for user-trained and verified Fulfulde words.
- **Body**: `{ text, language?, voiceName?, dialectId?, trainedLexemes?, lexiconEntries? }` (`voiceName`: `Kore | Fenrir | Charon | Puck | Zephyr`)

### `POST /api/ai/train/analyze`
Analyzes a Fulfulde word or expression using `gemini-4-hydrogen` to propose structured `headword`, `ajami`, `ipa`, `pronunciationGuide`, `partOfSpeech`, `translations` (`ar`, `en`, `fr`), `exampleSentence`, and `usageContext` before saving to `trained_lexemes`.
- **Body**: `{ rawInput, dialectId?, lexiconEntries?, trainedLexemes? }`

### `POST /api/ai/feedback`
Validates and records linguistic accuracy feedback (`accurate | needs_correction | uncertain`).
- **Body**: `{ sessionId, messageId, language, rating, suggestedCorrection?, comment?, dialectId? }`

## Real-Time WebSocket Endpoint (Node Server)

### `WS /ws/gemini-live`
Served by `server.ts` using `ws` (`WebSocketServer({ noServer: true })`), bridging 16kHz PCM microphone audio and 24kHz PCM spoken responses directly to `gemini-3.8-live` (`ai.live.connect`).
- **Query Params**: `?dialectId=...&targetLanguage=...&voiceName=...&hasTrainedInit=1`
- **Client Frames**:
  - `{ type: 'audio', data: base64Pcm16k }`
  - `{ type: 'text', text: string }`
  - `{ type: 'update_lexicon', trainedLexemes, lexiconEntries, initial?: boolean }`
  - `{ type: 'stop' }`
- **Server Frames**: `{ type: 'ready' | 'audio' | 'input_transcript' | 'output_transcript' | 'matched_entries' | 'trained_word_proposed' | 'turn_complete' | 'interrupted' | 'error' }`
- **Live Tools**: `lookup_fulani_vocabulary` and `save_trained_fulani_word`.
- **Serverless Fallback**: On Vercel serverless (`api/index.ts`), persistent WebSockets are unavailable; the UI automatically notifies users to use turn-based mic recording or text input.

## Legacy Preserved Endpoints
- `POST /api/fulani-assistant`: Text chat route retained for backward compatibility.
- `POST /api/promo-voice`: Sudanese Arabic promotional radio voiceover route retained untouched.
