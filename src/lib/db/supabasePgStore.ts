import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { KnowledgeStatus, VoiceLanguage } from '../../types/database.ts';

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

export function getSupabaseStatus(): {
  configured: boolean;
  provider: 'supabase-postgres-pgvector' | 'firestore-active';
  hasAnonKey: boolean;
} {
  return {
    configured: isSupabaseConfigured(),
    provider: isSupabaseConfigured() ? 'supabase-postgres-pgvector' : 'firestore-active',
    hasAnonKey: Boolean(process.env.SUPABASE_ANON_KEY?.trim()),
  };
}

function getClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(
      process.env.SUPABASE_URL!.trim(),
      process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );
  }
  return cachedClient;
}

export interface SupabaseHybridSearchRow {
  id: string;
  entry_kind: 'word' | 'phrase' | 'sentence';
  headword: string;
  pronunciation_guide: string | null;
  ipa: string | null;
  ajami: string | null;
  meaning_ar: string | null;
  meaning_en: string | null;
  meaning_fr: string | null;
  usage_context: string | null;
  dialect_id: string | null;
  status: KnowledgeStatus;
  confidence_score: number;
  combined_score: number;
}

export async function hybridSearchSupabase(params: {
  queryText: string;
  queryEmbedding?: number[];
  dialectId?: string;
  limit?: number;
}): Promise<SupabaseHybridSearchRow[]> {
  const client = getClient();
  if (!client) return [];

  try {
    const { data, error } = await client.rpc('search_fulani_knowledge', {
      p_query: params.queryText,
      p_query_embedding:
        params.queryEmbedding && params.queryEmbedding.length === 768
          ? params.queryEmbedding
          : null,
      p_dialect_id: params.dialectId ?? null,
      p_limit: params.limit ?? 12,
    });
    if (error || !Array.isArray(data)) {
      return [];
    }
    return data as SupabaseHybridSearchRow[];
  } catch {
    return [];
  }
}

export async function upsertLearningSubmissionToSupabase(input: {
  id: string;
  contributorUid: string;
  contributorName: string;
  entryType: 'word' | 'phrase' | 'sentence' | 'grammar';
  rawInput: string;
  headword: string;
  normalizedHeadword: string;
  sourceLanguage: VoiceLanguage;
  meaningAr: string;
  meaningEn: string;
  meaningFr: string;
  pronunciationGuide: string;
  ipa?: string;
  ajami?: string;
  usageContext?: string;
  exampleSentence?: string;
  dialectId?: string;
  sourceName: string;
  status: KnowledgeStatus;
  confidenceScore: number;
  correctionOfId?: string;
  embedding?: number[];
}): Promise<{ synced: boolean; error?: string }> {
  const client = getClient();
  if (!client) return { synced: false };

  try {
    const { error } = await client.from('learning_submissions').upsert(
      {
        id: input.id,
        contributor_uid: input.contributorUid,
        contributor_name: input.contributorName,
        entry_type: input.entryType,
        raw_input: input.rawInput,
        extracted_headword: input.headword,
        normalized_headword: input.normalizedHeadword,
        source_language: input.sourceLanguage,
        meaning_ar: input.meaningAr,
        meaning_en: input.meaningEn,
        meaning_fr: input.meaningFr,
        pronunciation_guide: input.pronunciationGuide,
        ipa: input.ipa ?? null,
        ajami: input.ajami ?? null,
        usage_context: input.usageContext ?? null,
        example_sentence: input.exampleSentence ?? null,
        dialect_id: input.dialectId ?? null,
        source_name: input.sourceName,
        status: input.status,
        confidence_score: input.confidenceScore,
        correction_of_id: input.correctionOfId ?? null,
        embedding:
          input.embedding && input.embedding.length === 768 ? input.embedding : null,
      },
      { onConflict: 'id' }
    );
    if (error) return { synced: false, error: error.message };
    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      error: err instanceof Error ? err.message : 'Supabase upsert failed',
    };
  }
}

export async function reviewSubmissionInSupabase(input: {
  submissionId: string;
  reviewerUid: string;
  decision: KnowledgeStatus;
  reviewerNotes?: string;
  headword?: string;
  normalizedHeadword?: string;
  meaningAr?: string;
  meaningEn?: string;
  meaningFr?: string;
  pronunciationGuide?: string;
  ipa?: string;
  ajami?: string;
  dialectId?: string;
  usageContext?: string;
  embedding?: number[];
}): Promise<{ synced: boolean; error?: string }> {
  const client = getClient();
  if (!client) return { synced: false };

  try {
    await client
      .from('learning_submissions')
      .update({
        status: input.decision,
        reviewer_notes: input.reviewerNotes ?? null,
        reviewed_by_uid: input.reviewerUid,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.submissionId);

    await client.from('learning_reviews').insert({
      submission_id: input.submissionId,
      reviewer_uid: input.reviewerUid,
      decision: input.decision,
      notes: input.reviewerNotes ?? null,
    });

    if (input.decision === 'approved' && input.headword) {
      await client.from('fulani_words').upsert({
        headword: input.headword,
        normalized_headword: input.normalizedHeadword ?? input.headword.toLowerCase(),
        pronunciation_guide: input.pronunciationGuide ?? input.headword,
        ipa: input.ipa ?? null,
        ajami: input.ajami ?? null,
        meaning_ar: input.meaningAr ?? null,
        meaning_en: input.meaningEn ?? null,
        meaning_fr: input.meaningFr ?? null,
        usage_context: input.usageContext ?? null,
        dialect_id: input.dialectId ?? null,
        status: 'approved',
        confidence_score: 0.96,
        created_by_uid: input.reviewerUid,
        embedding:
          input.embedding && input.embedding.length === 768 ? input.embedding : null,
      });
    }

    await client.from('knowledge_audit_logs').insert({
      actor_uid: input.reviewerUid,
      entity_table: 'learning_submissions',
      entity_id: input.submissionId,
      action: input.decision,
      summary: input.reviewerNotes ?? `Moderation decision: ${input.decision}`,
    });

    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      error: err instanceof Error ? err.message : 'Supabase review sync failed',
    };
  }
}

export async function recordSearchAnalyticToSupabase(queryText: string): Promise<void> {
  const client = getClient();
  if (!client) return;
  const clean = queryText.trim().slice(0, 120);
  if (!clean) return;
  try {
    const { data: existing } = await client
      .from('search_analytics')
      .select('id, search_count')
      .eq('query_text', clean)
      .maybeSingle();
    if (existing) {
      await client
        .from('search_analytics')
        .update({
          search_count: Number(existing.search_count || 0) + 1,
          last_searched_at: new Date().toISOString(),
        })
        .eq('id', existing.id);
    } else {
      await client.from('search_analytics').insert({
        query_text: clean,
        search_count: 1,
      });
    }
  } catch {
    // Non-blocking analytics
  }
}

export async function getAdminAnalyticsFromSupabase(): Promise<{
  configured: boolean;
  counts?: {
    words: number;
    phrases: number;
    sentences: number;
    pendingReview: number;
    approved: number;
    newSubmissions: number;
  };
  topSearches?: { queryText: string; searchCount: number }[];
}> {
  const client = getClient();
  if (!client) return { configured: false };
  try {
    const [wordsRes, phrasesRes, sentencesRes, pendingRes, approvedRes, totalSubRes, searchRes] =
      await Promise.all([
        client.from('fulani_words').select('id', { count: 'exact', head: true }),
        client.from('fulani_phrases').select('id', { count: 'exact', head: true }),
        client.from('fulani_sentences').select('id', { count: 'exact', head: true }),
        client
          .from('learning_submissions')
          .select('id', { count: 'exact', head: true })
          .in('status', ['proposed', 'under_review']),
        client
          .from('learning_submissions')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'approved'),
        client.from('learning_submissions').select('id', { count: 'exact', head: true }),
        client
          .from('search_analytics')
          .select('query_text, search_count')
          .order('search_count', { ascending: false })
          .limit(10),
      ]);

    return {
      configured: true,
      counts: {
        words: wordsRes.count ?? 0,
        phrases: phrasesRes.count ?? 0,
        sentences: sentencesRes.count ?? 0,
        pendingReview: pendingRes.count ?? 0,
        approved: approvedRes.count ?? 0,
        newSubmissions: totalSubRes.count ?? 0,
      },
      topSearches: Array.isArray(searchRes.data)
        ? searchRes.data.map((r) => ({
            queryText: String(r.query_text ?? ''),
            searchCount: Number(r.search_count ?? 0),
          }))
        : [],
    };
  } catch {
    return { configured: true };
  }
}
