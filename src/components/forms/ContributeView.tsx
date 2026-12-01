import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Dialect } from '../../types/dialect';
import { PartOfSpeech, SubmissionRecord } from '../../types/dictionary';
import { TranslationBundle } from '../../i18n';
import { useAuth } from '../../lib/auth/AuthContext';
import { BLUEPRINT_LIMITS, validateSubmissionInput } from '../../lib/validation/entryValidation';
import { createSubmission } from '../../lib/firebase/repository';

interface ContributeViewProps {
  t: TranslationBundle;
  dialects: Dialect[];
  mySubmissions: SubmissionRecord[];
  onSubmissionCreated: (record: SubmissionRecord) => void;
}

export function ContributeView({
  t,
  dialects,
  mySubmissions,
  onSubmissionCreated,
}: ContributeViewProps) {
  const { user, signInWithGoogle } = useAuth();
  const [headword, setHeadword] = useState('');
  const [ajami, setAjami] = useState('');
  const [ipa, setIpa] = useState('');
  const [partOfSpeech, setPartOfSpeech] = useState<PartOfSpeech>('noun');
  const [dialectId, setDialectId] = useState(dialects[0]?.id ?? 'pulaar-fuuta-tooro');
  const [meaningEn, setMeaningEn] = useState('');
  const [meaningAr, setMeaningAr] = useState('');
  const [meaningFr, setMeaningFr] = useState('');
  const [exampleSentence, setExampleSentence] = useState('');
  const [contributorName, setContributorName] = useState(user?.displayName ?? '');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedSuccess(false);
    setSubmitError(null);

    const validation = validateSubmissionInput({
      headword,
      ajami,
      ipa,
      partOfSpeech,
      dialectId,
      meaningEn,
      meaningAr,
      meaningFr,
      exampleSentence,
      contributorName: contributorName || user?.displayName || '',
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});

    if (!user) {
      setSubmitError('Please sign in with Google before submitting to the archive.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createSubmission({
        headword,
        ajami,
        ipa,
        partOfSpeech,
        dialectId,
        meaningEn,
        meaningAr,
        meaningFr,
        exampleSentence,
        contributorName: contributorName || user.displayName || 'Community Contributor',
      });
      onSubmissionCreated(created);
      setHeadword('');
      setAjami('');
      setIpa('');
      setMeaningEn('');
      setMeaningAr('');
      setMeaningFr('');
      setExampleSentence('');
      setSubmittedSuccess(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save submission. Please verify fields.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1000px] mx-auto px-6 py-12 space-y-12">
      <div className="space-y-2 max-w-2xl border-b border-[#E2DDD2] dark:border-[#332E28] pb-6">
        <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
          Community Field Submission
        </p>
        <h1 className="font-serif text-3xl lg:text-4xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
          {t.contribute.title}
        </h1>
        <p className="text-sm text-[#57534E] dark:text-[#C7C1B8] leading-relaxed">
          {t.contribute.subtitle}
        </p>
      </div>

      {!user && (
        <div className="bg-[#EFEAE0] dark:bg-[#26221E] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-[#1C1917] dark:text-[#F5F2EB]">
            {t.contribute.signInPrompt}
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-4 py-2 text-xs font-medium rounded-md bg-[#9A3412] text-white hover:bg-[#7C2D12] whitespace-nowrap"
          >
            {t.auth.signIn}
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
        className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-8 space-y-6"
      >
        {submittedSuccess && (
          <div
            role="status"
            className="p-4 rounded-md bg-[#F0FDF4] dark:bg-[#14532D]/30 border border-[#BBF7D0] dark:border-[#166534] flex items-center gap-3 text-sm text-[#166534] dark:text-[#BBF7D0]"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{t.contribute.successMessage}</span>
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="p-4 rounded-md bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 border border-[#FECACA] dark:border-[#991B1B] text-sm text-[#991B1B] dark:text-[#FECACA]"
          >
            {submitError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-1.5">
            <label htmlFor="sub-headword" className="block text-xs font-medium">
              Fulfulde Headword (Latin) *
            </label>
            <input
              id="sub-headword"
              type="text"
              maxLength={BLUEPRINT_LIMITS.HEADWORD_MAX}
              value={headword}
              onChange={(e) => setHeadword(e.target.value)}
              placeholder="e.g. Ndimaagu"
              className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
            />
            {errors.headword && <p className="text-xs text-[#DC2626]">{errors.headword}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sub-ajami" className="block text-xs font-medium">
              Ajami Script (Optional)
            </label>
            <input
              id="sub-ajami"
              type="text"
              dir="rtl"
              maxLength={BLUEPRINT_LIMITS.AJAMI_MAX}
              value={ajami}
              onChange={(e) => setAjami(e.target.value)}
              placeholder="نْدِمَاغُ"
              className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sub-dialect" className="block text-xs font-medium">
              Regional Dialect *
            </label>
            <select
              id="sub-dialect"
              value={dialectId}
              onChange={(e) => setDialectId(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
            >
              {dialects.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            {errors.dialectId && <p className="text-xs text-[#DC2626]">{errors.dialectId}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sub-pos" className="block text-xs font-medium">
              Part of Speech *
            </label>
            <select
              id="sub-pos"
              value={partOfSpeech}
              onChange={(e) => setPartOfSpeech(e.target.value as PartOfSpeech)}
              className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
            >
              {BLUEPRINT_LIMITS.VALID_POS.map((pos) => (
                <option key={pos} value={pos}>
                  {pos}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sub-ipa" className="block text-xs font-medium">
              IPA Transcription (Optional)
            </label>
            <input
              id="sub-ipa"
              type="text"
              maxLength={BLUEPRINT_LIMITS.IPA_MAX}
              value={ipa}
              onChange={(e) => setIpa(e.target.value)}
              placeholder="/ⁿdimaːɡu/"
              className="w-full px-3.5 py-2 text-sm font-mono rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sub-contributor" className="block text-xs font-medium">
              Contributor Attribution Name *
            </label>
            <input
              id="sub-contributor"
              type="text"
              maxLength={BLUEPRINT_LIMITS.CONTRIBUTOR_NAME_MAX}
              value={contributorName}
              onChange={(e) => setContributorName(e.target.value)}
              placeholder="Your name or community affiliation"
              className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
            />
            {errors.contributorName && (
              <p className="text-xs text-[#DC2626]">{errors.contributorName}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-1.5">
            <label htmlFor="sub-meaning-en" className="block text-xs font-medium">
              English Meaning *
            </label>
            <input
              id="sub-meaning-en"
              type="text"
              maxLength={BLUEPRINT_LIMITS.MEANING_MAX}
              value={meaningEn}
              onChange={(e) => setMeaningEn(e.target.value)}
              placeholder="Dignity, integrity"
              className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
            />
            {errors.meaningEn && <p className="text-xs text-[#DC2626]">{errors.meaningEn}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sub-meaning-ar" className="block text-xs font-medium">
              Arabic Gloss (Optional)
            </label>
            <input
              id="sub-meaning-ar"
              type="text"
              dir="rtl"
              maxLength={BLUEPRINT_LIMITS.MEANING_MAX}
              value={meaningAr}
              onChange={(e) => setMeaningAr(e.target.value)}
              placeholder="الكرامة والشرف"
              className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sub-meaning-fr" className="block text-xs font-medium">
              French Gloss (Optional)
            </label>
            <input
              id="sub-meaning-fr"
              type="text"
              maxLength={BLUEPRINT_LIMITS.MEANING_MAX}
              value={meaningFr}
              onChange={(e) => setMeaningFr(e.target.value)}
              placeholder="Dignité, noblesse"
              className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sub-example" className="block text-xs font-medium">
            Contextual Example Sentence (Optional)
          </label>
          <textarea
            id="sub-example"
            rows={3}
            maxLength={BLUEPRINT_LIMITS.EXAMPLE_MAX}
            value={exampleSentence}
            onChange={(e) => setExampleSentence(e.target.value)}
            placeholder="Write a natural sentence using this word in your regional dialect..."
            className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
          />
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 text-sm font-medium rounded-md bg-[#9A3412] dark:bg-[#D97706] text-white hover:bg-[#7C2D12] disabled:opacity-50"
          >
            {submitting ? t.contribute.submitting : t.contribute.submitButton}
          </button>
        </div>
      </form>

      {mySubmissions.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-serif text-xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
            Your Submitted Entries ({mySubmissions.length})
          </h2>
          <div className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg divide-y divide-[#E2DDD2] dark:divide-[#332E28]">
            {mySubmissions.map((sub) => (
              <div key={sub.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-serif font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                    {sub.headword}
                  </p>
                  <p className="text-xs text-[#78716C] dark:text-[#9C958B]">
                    {sub.dialectId} · {sub.meaningEn}
                  </p>
                </div>
                <span className="text-xs font-mono uppercase tracking-wider text-[#57534E] dark:text-[#C7C1B8]">
                  Status: {sub.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
