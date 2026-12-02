# FULANI AI — فولاني للذكاء الاصطناعي

> **معاً نحفظ لغتنا، ونبني مستقبلها، ونمنحها مكانتها في العالم الرقمي.**

A global, 4-language (Arabic RTL, English, French, Fulfulde) linguistic preservation platform, multilingual Fulfulde lexicon, dialect explorer, open corpus repository, financial transparency portal, editorial dashboard, and **FULANI AI Voice & Live Training Studio**.

## Features
- **Multilingual UI (AR / EN / FR / FF)** with full RTL & LTR support.
- **FULANI AI Voice & Live Training Studio (`/:locale/assistant`)**:
  - **Gemini Live Bidirectional Audio (`gemini-3.8-live` over `/ws/gemini-live`)**: Full-duplex 16kHz PCM microphone streaming and 24kHz gapless voice output with real-time input/output transcripts and tool calls.
  - **Trainable Fulfulde Vocabulary Studio (`trained_lexemes`)**: Teach the assistant custom Fulfulde words with phonetic syllable guides, IPA, Ajami, and usage contexts; AI auto-fill via `/api/ai/train/analyze`, weighted priority in consonant-gradation retrieval (`p/f`, `mb/b/w`, `nj/j/y`, `nd/d/r`, `ng/g`, `k/h`, `c/s`), and phonetic-guided speech synthesis.
  - **4-Way Translation & Document Support**: Side-by-side Original + Translated cards (`ff ↔ ar ↔ en ↔ fr`), one-click Copy, Play/Stop/**Replay** audio controls, linguistic clarification questions (`clarificationQuestion`), and `.txt` / `.md` / `.csv` document upload.
  - **Independent STT & TTS Turn-Based Fallback**: `gemini-3.5-transcribe` & `gemini-3.8-flash-lite-tts` with real-time Web Audio `AnalyserNode` waveform (`VoiceWaveform`), offline recovery banner, and mandatory user confirmation for Fulfulde or low-confidence transcriptions.
  - **Dialect Focus & Persistence**: 6 varieties (`Fuuta Tooro`, `Fuuta Jalon`, `Maasina`, `Adamawa`, `Sudan/Fellata`, `Borgu`) backed by Cloud Firestore (`voice_sessions`, `voice_messages`, `speech_transcriptions`, `ai_conversations`, `ai_feedback`, `dialect_annotations`, `trained_lexemes`).
- **Smart Fulfulde Dictionary**: Search across Latin UNESCO-1966 orthography, Ajami Arabic script, IPA phonology, and English/Arabic/French glosses.
- **Regional Dialect Continuum & Open Datasets**: JSON and CSV exports under CC BY-SA 4.0 / CC BY 4.0.
- **Community Support & Financial Transparency**: Bank of Khartoum account copy control, direct WhatsApp integration, and live admin-managed financial totals backed by Cloud Firestore.
- **Sudanese Arabic Promotional Voiceover**: Enthusiastic male radio-style campaign voiceover generator (`/api/promo-voice`) with `.wav` playback and download.
- **Editorial Admin Dashboard**: Manage dictionary entries, review community submissions, update bank/WhatsApp details, and publish transparency records.

## Environment Variables
See `.env.example`:
- `GEMINI_API_KEY`: Server-side Gemini API key (configured in Secrets / hosting environment; never exposed to client).
- `APP_URL`: Public application URL.

## Local Development, Testing & Deployment
1. Install dependencies: `npm install`
2. Configure `GEMINI_API_KEY` in `.env` or Secrets.
3. Run development server: `npm run dev` (Express API + `/ws/gemini-live` + Vite middleware on port 3000)
4. Run full test suite:
   `npx --yes tsx --test src/lib/search/dictionarySearch.test.ts src/lib/validation/entryValidation.test.ts src/lib/validation/voiceValidation.test.ts src/lib/ai/fulaniAssistantPrompt.test.ts src/lib/ai/promoVoice.test.ts src/lib/ai/rateLimiter.test.ts src/lib/ai/languageEngine.test.ts src/lib/ai/speechAdapters.test.ts`
5. Build & start production server: `npm run build && npm start`
6. Vercel serverless API compatibility is provided via `api/index.ts` and `vercel.json`.
7. Reference SQL migration for optional PostgreSQL/Supabase deployments: `docs/migrations/001_voice_assistant_supabase.sql`.
