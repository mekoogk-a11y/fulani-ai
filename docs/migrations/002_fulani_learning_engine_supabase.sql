-- FULANI AI Learning Engine & Long-Term Linguistic Memory (PostgreSQL + pgvector)
-- Execute in Supabase SQL Editor. Idempotent migration covering all 13 core knowledge,
-- learning, moderation, pronunciation, memory, translation, and audit tables.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS vector;

-- Common status taxonomy for knowledge entries
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fulani_knowledge_status') THEN
    CREATE TYPE fulani_knowledge_status AS ENUM (
      'proposed',
      'under_review',
      'approved',
      'disputed',
      'corrected',
      'dialect_specific'
    );
  END IF;
END $$;

-- 1. Dialects
CREATE TABLE IF NOT EXISTS public.fulani_dialects (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  native_name TEXT NOT NULL,
  region TEXT NOT NULL,
  countries TEXT[] NOT NULL DEFAULT '{}',
  orthography_notes TEXT NOT NULL DEFAULT '',
  speakers_estimate TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Language Sources (provenance & citations)
CREATE TABLE IF NOT EXISTS public.language_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  author_or_institution TEXT NOT NULL DEFAULT '',
  source_type TEXT NOT NULL CHECK (source_type IN ('academic_lexicon', 'field_recording', 'community_elder', 'manuscript', 'user_contribution')),
  dialect_id TEXT REFERENCES public.fulani_dialects(id) ON DELETE SET NULL,
  reference_url TEXT NOT NULL DEFAULT '',
  reliability_tier TEXT NOT NULL DEFAULT 'community' CHECK (reliability_tier IN ('scholarly', 'editorial', 'community', 'unverified')),
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Fulani Words (with pgvector embeddings)
CREATE TABLE IF NOT EXISTS public.fulani_words (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  headword TEXT NOT NULL,
  normalized_headword TEXT NOT NULL,
  ajami TEXT DEFAULT '',
  ipa TEXT DEFAULT '',
  pronunciation_guide TEXT NOT NULL DEFAULT '',
  part_of_speech TEXT NOT NULL DEFAULT 'noun',
  noun_class TEXT DEFAULT '',
  meaning_ar TEXT NOT NULL DEFAULT '',
  meaning_en TEXT NOT NULL DEFAULT '',
  meaning_fr TEXT NOT NULL DEFAULT '',
  usage_context TEXT DEFAULT '',
  dialect_id TEXT REFERENCES public.fulani_dialects(id) ON DELETE SET NULL,
  region TEXT DEFAULT '',
  source_id UUID REFERENCES public.language_sources(id) ON DELETE SET NULL,
  source_label TEXT NOT NULL DEFAULT 'FULANI AI Lexicon',
  status fulani_knowledge_status NOT NULL DEFAULT 'proposed',
  confidence_score DOUBLE PRECISION NOT NULL DEFAULT 0.75 CHECK (confidence_score >= 0 AND confidence_score <= 1),
  created_by TEXT NOT NULL,
  reviewed_by TEXT,
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Fulani Phrases
CREATE TABLE IF NOT EXISTS public.fulani_phrases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phrase TEXT NOT NULL,
  normalized_phrase TEXT NOT NULL,
  pronunciation_guide TEXT NOT NULL DEFAULT '',
  ipa TEXT DEFAULT '',
  meaning_ar TEXT NOT NULL DEFAULT '',
  meaning_en TEXT NOT NULL DEFAULT '',
  meaning_fr TEXT NOT NULL DEFAULT '',
  usage_context TEXT DEFAULT '',
  dialect_id TEXT REFERENCES public.fulani_dialects(id) ON DELETE SET NULL,
  region TEXT DEFAULT '',
  source_id UUID REFERENCES public.language_sources(id) ON DELETE SET NULL,
  status fulani_knowledge_status NOT NULL DEFAULT 'proposed',
  confidence_score DOUBLE PRECISION NOT NULL DEFAULT 0.75,
  created_by TEXT NOT NULL,
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Fulani Sentences (parallel examples)
CREATE TABLE IF NOT EXISTS public.fulani_sentences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sentence_ff TEXT NOT NULL,
  translation_ar TEXT NOT NULL DEFAULT '',
  translation_en TEXT NOT NULL DEFAULT '',
  translation_fr TEXT NOT NULL DEFAULT '',
  pronunciation_guide TEXT DEFAULT '',
  dialect_id TEXT REFERENCES public.fulani_dialects(id) ON DELETE SET NULL,
  word_id UUID REFERENCES public.fulani_words(id) ON DELETE SET NULL,
  source_id UUID REFERENCES public.language_sources(id) ON DELETE SET NULL,
  status fulani_knowledge_status NOT NULL DEFAULT 'proposed',
  created_by TEXT NOT NULL,
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Fulani Grammar Rules
CREATE TABLE IF NOT EXISTS public.fulani_grammar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('noun_class', 'consonant_gradation', 'verb_extension', 'pronoun', 'syntax', 'orthography')),
  rule_summary_ar TEXT NOT NULL DEFAULT '',
  rule_summary_en TEXT NOT NULL DEFAULT '',
  rule_summary_fr TEXT NOT NULL DEFAULT '',
  examples_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  dialect_id TEXT REFERENCES public.fulani_dialects(id) ON DELETE SET NULL,
  source_id UUID REFERENCES public.language_sources(id) ON DELETE SET NULL,
  status fulani_knowledge_status NOT NULL DEFAULT 'proposed',
  created_by TEXT NOT NULL,
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. User & Native Speaker Pronunciation Recordings
CREATE TABLE IF NOT EXISTS public.pronunciation_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type TEXT NOT NULL CHECK (target_type IN ('word', 'phrase', 'sentence')),
  target_id TEXT NOT NULL,
  headword TEXT NOT NULL,
  dialect_id TEXT REFERENCES public.fulani_dialects(id) ON DELETE SET NULL,
  speaker_region TEXT DEFAULT '',
  audio_storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'audio/webm',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  status fulani_knowledge_status NOT NULL DEFAULT 'proposed',
  user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Learning Submissions (intentional lessons & community corrections)
CREATE TABLE IF NOT EXISTS public.learning_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  contributor_name TEXT NOT NULL DEFAULT 'Community Contributor',
  entry_type TEXT NOT NULL CHECK (entry_type IN ('word', 'phrase', 'sentence', 'grammar')),
  headword TEXT NOT NULL,
  normalized_headword TEXT NOT NULL,
  source_language TEXT NOT NULL CHECK (source_language IN ('ff', 'ar', 'en', 'fr')),
  meaning_ar TEXT NOT NULL DEFAULT '',
  meaning_en TEXT NOT NULL DEFAULT '',
  meaning_fr TEXT NOT NULL DEFAULT '',
  pronunciation_guide TEXT NOT NULL DEFAULT '',
  ipa TEXT DEFAULT '',
  ajami TEXT DEFAULT '',
  usage_context TEXT DEFAULT '',
  example_sentence TEXT DEFAULT '',
  dialect_id TEXT REFERENCES public.fulani_dialects(id) ON DELETE SET NULL,
  region TEXT DEFAULT '',
  source_name TEXT NOT NULL DEFAULT 'User Lesson',
  correction_of_id UUID,
  status fulani_knowledge_status NOT NULL DEFAULT 'proposed',
  confidence_score DOUBLE PRECISION NOT NULL DEFAULT 0.70,
  reviewer_notes TEXT DEFAULT '',
  reviewed_by TEXT,
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Learning Reviews (moderation decisions)
CREATE TABLE IF NOT EXISTS public.learning_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.learning_submissions(id) ON DELETE CASCADE,
  reviewer_id TEXT NOT NULL,
  decision fulani_knowledge_status NOT NULL,
  reviewer_notes TEXT NOT NULL DEFAULT '',
  previous_snapshot JSONB,
  updated_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Conversation History
CREATE TABLE IF NOT EXISTS public.conversation_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Fulani AI Conversation',
  dialect_id TEXT REFERENCES public.fulani_dialects(id) ON DELETE SET NULL,
  primary_language TEXT NOT NULL DEFAULT 'ff',
  messages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, session_id)
);

-- 11. User Memory (personal preferences & unverified study notes)
CREATE TABLE IF NOT EXISTS public.user_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  memory_key TEXT NOT NULL,
  memory_value TEXT NOT NULL,
  dialect_id TEXT REFERENCES public.fulani_dialects(id) ON DELETE SET NULL,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, memory_key)
);

-- 12. Vocabulary Relations (synonyms, variants, roots)
CREATE TABLE IF NOT EXISTS public.vocabulary_relations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_headword TEXT NOT NULL,
  target_headword TEXT NOT NULL,
  relation_type TEXT NOT NULL CHECK (relation_type IN ('synonym', 'antonym', 'dialect_variant', 'derived_from', 'collocation')),
  dialect_id TEXT REFERENCES public.fulani_dialects(id) ON DELETE SET NULL,
  notes TEXT DEFAULT '',
  status fulani_knowledge_status NOT NULL DEFAULT 'approved',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Translation History (6-way translation archive)
CREATE TABLE IF NOT EXISTS public.translation_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  source_language TEXT NOT NULL CHECK (source_language IN ('ff', 'ar', 'en', 'fr')),
  target_language TEXT NOT NULL CHECK (target_language IN ('ff', 'ar', 'en', 'fr')),
  dialect_id TEXT REFERENCES public.fulani_dialects(id) ON DELETE SET NULL,
  source_text TEXT NOT NULL,
  translated_text TEXT NOT NULL,
  meaning_context TEXT DEFAULT '',
  alternatives_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  dialect_notes TEXT DEFAULT '',
  uncertain_words TEXT[] NOT NULL DEFAULT '{}',
  verification_status TEXT NOT NULL DEFAULT 'partial',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Immutable Audit Log
CREATE TABLE IF NOT EXISTS public.knowledge_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'edit', 'correct', 'approve', 'dispute', 'dialect_tag', 'import')),
  before_data JSONB,
  after_data JSONB,
  reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Top Search Analytics
CREATE TABLE IF NOT EXISTS public.search_analytics (
  term_slug TEXT PRIMARY KEY,
  query_text TEXT NOT NULL,
  dialect_id TEXT DEFAULT '',
  search_count BIGINT NOT NULL DEFAULT 1,
  last_searched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Vector & Lexical Indexes
CREATE INDEX IF NOT EXISTS idx_words_norm_trgm ON public.fulani_words USING gin (normalized_headword gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_words_ar_trgm ON public.fulani_words USING gin (meaning_ar gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_words_en_trgm ON public.fulani_words USING gin (meaning_en gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_words_embedding_hnsw ON public.fulani_words USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_phrases_embedding_hnsw ON public.fulani_phrases USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_sentences_embedding_hnsw ON public.fulani_sentences USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON public.learning_submissions (status, dialect_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_embedding_hnsw ON public.learning_submissions USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_vocab_rel_lookup ON public.vocabulary_relations (source_headword, target_headword);

-- Hybrid Semantic + Lexical + Dialect Search Function
CREATE OR REPLACE FUNCTION public.search_fulani_knowledge(
  query_text TEXT,
  query_embedding vector(768) DEFAULT NULL,
  filter_dialect_id TEXT DEFAULT NULL,
  requesting_user_id TEXT DEFAULT NULL,
  match_limit INTEGER DEFAULT 12
)
RETURNS TABLE (
  item_id TEXT,
  entry_kind TEXT,
  headword TEXT,
  pronunciation_guide TEXT,
  ipa TEXT,
  ajami TEXT,
  meaning_ar TEXT,
  meaning_en TEXT,
  meaning_fr TEXT,
  usage_context TEXT,
  dialect_id TEXT,
  source_label TEXT,
  status TEXT,
  similarity_score DOUBLE PRECISION
)
LANGUAGE sql
STABLE
AS $$
  WITH word_hits AS (
    SELECT
      w.id::text AS item_id,
      'word'::text AS entry_kind,
      w.headword,
      w.pronunciation_guide,
      w.ipa,
      w.ajami,
      w.meaning_ar,
      w.meaning_en,
      w.meaning_fr,
      w.usage_context,
      COALESCE(w.dialect_id, '') AS dialect_id,
      w.source_label,
      w.status::text AS status,
      (
        CASE WHEN LOWER(w.headword) = LOWER(query_text) THEN 1.0 ELSE 0.0 END * 0.45 +
        GREATEST(
          similarity(w.normalized_headword, LOWER(query_text)),
          similarity(w.meaning_ar, query_text),
          similarity(w.meaning_en, query_text),
          similarity(w.meaning_fr, query_text)
        ) * 0.30 +
        CASE
          WHEN query_embedding IS NOT NULL AND w.embedding IS NOT NULL
          THEN (1.0 - (w.embedding <=> query_embedding)) * 0.40
          ELSE 0.0
        END +
        CASE WHEN filter_dialect_id IS NOT NULL AND w.dialect_id = filter_dialect_id THEN 0.10 ELSE 0.0 END
      ) AS similarity_score
    FROM public.fulani_words w
    WHERE (
      w.status IN ('approved', 'corrected', 'dialect_specific')
      OR (requesting_user_id IS NOT NULL AND w.created_by = requesting_user_id)
    )
  ),
  submission_hits AS (
    SELECT
      s.id::text AS item_id,
      s.entry_type::text AS entry_kind,
      s.headword,
      s.pronunciation_guide,
      s.ipa,
      s.ajami,
      s.meaning_ar,
      s.meaning_en,
      s.meaning_fr,
      s.usage_context,
      COALESCE(s.dialect_id, '') AS dialect_id,
      s.source_name AS source_label,
      s.status::text AS status,
      (
        CASE WHEN LOWER(s.headword) = LOWER(query_text) THEN 1.0 ELSE 0.0 END * 0.42 +
        GREATEST(
          similarity(s.normalized_headword, LOWER(query_text)),
          similarity(s.meaning_ar, query_text),
          similarity(s.meaning_en, query_text)
        ) * 0.28 +
        CASE
          WHEN query_embedding IS NOT NULL AND s.embedding IS NOT NULL
          THEN (1.0 - (s.embedding <=> query_embedding)) * 0.38
          ELSE 0.0
        END
      ) AS similarity_score
    FROM public.learning_submissions s
    WHERE (
      s.status IN ('approved', 'corrected', 'dialect_specific')
      OR (requesting_user_id IS NOT NULL AND s.user_id = requesting_user_id)
    )
  )
  SELECT * FROM (
    SELECT * FROM word_hits
    UNION ALL
    SELECT * FROM submission_hits
  ) combined
  WHERE combined.similarity_score > 0.12
  ORDER BY combined.similarity_score DESC
  LIMIT LEAST(GREATEST(match_limit, 1), 40);
$$;

-- Enable Row Level Security across all tables
ALTER TABLE public.fulani_dialects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.language_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulani_words ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulani_phrases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulani_sentences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulani_grammar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pronunciation_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vocabulary_relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.translation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.search_analytics ENABLE ROW LEVEL SECURITY;

-- Public Read Policies for Approved Knowledge
CREATE POLICY "Public read dialects" ON public.fulani_dialects FOR SELECT USING (true);
CREATE POLICY "Public read sources" ON public.language_sources FOR SELECT USING (true);
CREATE POLICY "Public read approved words" ON public.fulani_words FOR SELECT
  USING (status IN ('approved', 'corrected', 'dialect_specific') OR created_by = COALESCE(auth.uid()::text, ''));
CREATE POLICY "Public read approved phrases" ON public.fulani_phrases FOR SELECT
  USING (status IN ('approved', 'corrected', 'dialect_specific') OR created_by = COALESCE(auth.uid()::text, ''));
CREATE POLICY "Public read approved sentences" ON public.fulani_sentences FOR SELECT
  USING (status IN ('approved', 'corrected', 'dialect_specific') OR created_by = COALESCE(auth.uid()::text, ''));
CREATE POLICY "Public read approved grammar" ON public.fulani_grammar FOR SELECT
  USING (status IN ('approved', 'corrected', 'dialect_specific') OR created_by = COALESCE(auth.uid()::text, ''));
CREATE POLICY "Public read approved relations" ON public.vocabulary_relations FOR SELECT
  USING (status = 'approved');
CREATE POLICY "Public read approved pronunciations" ON public.pronunciation_records FOR SELECT
  USING (status = 'approved' OR user_id = COALESCE(auth.uid()::text, ''));

-- Owner-scoped Policies for Submissions, Conversations, Memory & Translation History
CREATE POLICY "Owner read/write learning_submissions" ON public.learning_submissions
  FOR ALL USING (status IN ('approved', 'corrected', 'dialect_specific') OR user_id = COALESCE(auth.uid()::text, ''))
  WITH CHECK (user_id = COALESCE(auth.uid()::text, '') AND status IN ('proposed', 'under_review'));

CREATE POLICY "Owner read/write conversations" ON public.conversation_history
  FOR ALL USING (user_id = COALESCE(auth.uid()::text, ''))
  WITH CHECK (user_id = COALESCE(auth.uid()::text, ''));

CREATE POLICY "Owner read/write user_memory" ON public.user_memory
  FOR ALL USING (user_id = COALESCE(auth.uid()::text, ''))
  WITH CHECK (user_id = COALESCE(auth.uid()::text, ''));

CREATE POLICY "Owner read/write translation_history" ON public.translation_history
  FOR ALL USING (user_id = COALESCE(auth.uid()::text, ''))
  WITH CHECK (user_id = COALESCE(auth.uid()::text, ''));
