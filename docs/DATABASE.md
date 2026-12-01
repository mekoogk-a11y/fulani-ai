# Database & Firestore Schema Reference

Collections defined in `firebase-blueprint.json` and enforced in `firestore.rules`:
- `dictionary_entries`: Verified multilingual lexical entries (`headword`, `ajami`, `ipa`, `nounClass`, `translations`, `definition`, `status`).
- `dialects`: Regional Fulfulde varieties, countries, speaker estimates, and phonological notes.
- `datasets`: Versioned open corpora (`lexicon`, `parallel_corpus`, `audio_speech`, `orthography`).
- `submissions`: Community lexical contributions pending editorial approval.
- `researchers`: Verified academic and community linguists.
- `users` / `contact_messages`: Strictly owner- or admin-scoped collections.
