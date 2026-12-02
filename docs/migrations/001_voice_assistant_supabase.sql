-- FULANI AI Voice Assistant v1.0
-- Optional PostgreSQL / Supabase Reference Migration (with Row Level Security)
-- Note: The active live deployment uses Firebase Firestore (see firebase-blueprint.json & firestore.rules).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.voice_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  language TEXT NOT NULL CHECK (language IN ('ff', 'ar', 'en', 'fr', 'auto')),
  target_language TEXT NOT NULL CHECK (target_language IN ('ff', 'ar', 'en', 'fr', 'same')),
  dialect_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  message_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.voice_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.voice_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  language TEXT NOT NULL CHECK (language IN ('ff', 'ar', 'en', 'fr')),
  target_language TEXT NOT NULL CHECK (target_language IN ('ff', 'ar', 'en', 'fr')),
  text TEXT NOT NULL,
  transcript TEXT,
  audio_storage_ref TEXT,
  confidence_score NUMERIC(4,3) CHECK (confidence_score >= 0 AND confidence_score <= 1),
  verification_status TEXT NOT NULL CHECK (verification_status IN ('verified', 'partial', 'uncertain', 'unverified')),
  dialect_id TEXT NOT NULL,
  matched_entry_ids TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.speech_transcriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.voice_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  language TEXT NOT NULL CHECK (language IN ('ff', 'ar', 'en', 'fr', 'auto')),
  transcript TEXT NOT NULL,
  audio_storage_ref TEXT,
  provider TEXT NOT NULL,
  confidence_score NUMERIC(4,3) NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),
  verification_status TEXT NOT NULL CHECK (verification_status IN ('verified', 'needs_review', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.voice_sessions(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  primary_language TEXT NOT NULL CHECK (primary_language IN ('ff', 'ar', 'en', 'fr')),
  dialect_id TEXT NOT NULL,
  turn_count INTEGER NOT NULL DEFAULT 0,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('verified', 'partial', 'uncertain')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ai_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.voice_sessions(id) ON DELETE CASCADE,
  message_id UUID NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('ff', 'ar', 'en', 'fr')),
  rating TEXT NOT NULL CHECK (rating IN ('accurate', 'needs_correction', 'uncertain')),
  suggested_correction TEXT,
  comment TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'reviewed', 'accepted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.dialect_annotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dialect_id TEXT NOT NULL,
  term TEXT NOT NULL,
  note TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('ff', 'ar', 'en', 'fr')),
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'disputed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.voice_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.speech_transcriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dialect_annotations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "voice_sessions_owner_all" ON public.voice_sessions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "voice_messages_owner_all" ON public.voice_messages
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "speech_transcriptions_owner_all" ON public.speech_transcriptions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "ai_conversations_owner_all" ON public.ai_conversations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "ai_feedback_owner_insert_select" ON public.ai_feedback
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "ai_feedback_owner_insert" ON public.ai_feedback
  FOR INSERT WITH CHECK (auth.uid() = user_id AND verification_status = 'pending');

CREATE POLICY "dialect_annotations_read_verified_or_owner" ON public.dialect_annotations
  FOR SELECT USING (verification_status = 'verified' OR auth.uid() = user_id);
CREATE POLICY "dialect_annotations_owner_insert" ON public.dialect_annotations
  FOR INSERT WITH CHECK (auth.uid() = user_id AND verification_status = 'pending');

CREATE TABLE IF NOT EXISTS public.trained_lexemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  headword TEXT NOT NULL,
  ajami TEXT,
  ipa TEXT,
  pronunciation_guide TEXT NOT NULL,
  part_of_speech TEXT NOT NULL CHECK (part_of_speech IN ('noun', 'verb', 'adjective', 'adverb', 'pronoun', 'proverb', 'phrase')),
  noun_class TEXT,
  dialect_id TEXT NOT NULL,
  dialect_name TEXT NOT NULL,
  translations JSONB NOT NULL,
  example_sentence TEXT,
  usage_context TEXT,
  training_weight NUMERIC(3,2) NOT NULL DEFAULT 1.50 CHECK (training_weight >= 0.50 AND training_weight <= 5.00),
  usage_count INTEGER NOT NULL DEFAULT 0,
  mastery_level TEXT NOT NULL DEFAULT 'new' CHECK (mastery_level IN ('new', 'practiced', 'verified')),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'shared')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.trained_lexemes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "trained_lexemes_select_owner_or_shared" ON public.trained_lexemes
  FOR SELECT USING (visibility = 'shared' OR auth.uid() = user_id);
CREATE POLICY "trained_lexemes_owner_insert" ON public.trained_lexemes
  FOR INSERT WITH CHECK (auth.uid() = user_id AND visibility = 'private');
CREATE POLICY "trained_lexemes_owner_update" ON public.trained_lexemes
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id AND visibility = 'private');
CREATE POLICY "trained_lexemes_owner_delete" ON public.trained_lexemes
  FOR DELETE USING (auth.uid() = user_id);

