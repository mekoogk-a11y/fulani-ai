# Database & Firestore Schema Reference

Active production storage uses Cloud Firestore (`firebase-blueprint.json` + `firestore.rules`), with an optional PostgreSQL/Supabase RLS reference migration at `docs/migrations/001_voice_assistant_supabase.sql`.

## Core Platform Collections
- `dictionary_entries`: Verified multilingual lexical entries (`headword`, `ajami`, `ipa`, `nounClass`, `translations`, `definition`, `status`).
- `dialects`: Regional Fulfulde varieties, countries, speaker estimates, and phonological notes.
- `datasets`: Versioned open corpora (`lexicon`, `parallel_corpus`, `audio_speech`, `orthography`).
- `submissions`: Community lexical contributions pending editorial approval.
- `researchers`: Verified academic and community linguists.
- `users` / `contact_messages` / `platform_settings` / `transparency_summary` / `transparency_records`: Role- and owner-scoped platform administration & transparency records.

## Voice Assistant & Trainable Vocabulary Collections
All user-scoped collections enforce strict owner-isolation (`userId == request.auth.uid || isAdmin()`):
- `voice_sessions`: Voice and multilingual chat sessions (`userId`, `language`, `targetLanguage`, `dialectId`, `status`, `messageCount`).
- `voice_messages`: Individual user/assistant turns referencing parent `voice_sessions` ownership (`sessionId`, `role`, `language`, `targetLanguage`, `text`, `transcript`, `confidenceScore`, `verificationStatus`, `matchedEntryIds`).
- `speech_transcriptions`: Auditable STT records (`provider`, `confidenceScore`, `verificationStatus`).
- `ai_conversations`: Conversation summaries (`sessionId`, `title`, `primaryLanguage`, `dialectId`, `turnCount`, `verificationStatus`).
- `ai_feedback`: User linguistic ratings and suggested corrections (`verificationStatus: 'pending'` on create, admin-moderated).
- `dialect_annotations`: Regional Fulfulde usage notes (`verificationStatus: 'pending'` on create; public read limited to `verified`).
- `trained_lexemes`: User-taught Fulfulde words and expressions (`headword`, `ajami`, `ipa`, `pronunciationGuide`, `partOfSpeech`, `dialectId`, `dialectName`, `translations`, `exampleSentence`, `usageContext`, `trainingWeight`, `usageCount`, `masteryLevel`, `visibility`). Owners read/write their own `private` words; only admins can promote words to `visibility: 'shared'`.
