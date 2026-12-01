import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { TranslationBundle } from '../../i18n';
import { useAuth } from '../../lib/auth/AuthContext';
import { validateContactInput } from '../../lib/validation/entryValidation';
import { sendContactMessage } from '../../lib/firebase/repository';

export function ContactView({ t }: { t: TranslationBundle }) {
  const { user, signInWithGoogle } = useAuth();
  const [senderName, setSenderName] = useState(user?.displayName ?? '');
  const [senderEmail, setSenderEmail] = useState(user?.email ?? '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);

    const validation = validateContactInput({
      senderName,
      senderEmail,
      subject,
      message,
    });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});

    if (!user) {
      setErrorMsg('Please sign in with Google to send a verified editorial inquiry.');
      return;
    }

    setSending(true);
    try {
      await sendContactMessage({ senderName, senderEmail, subject, message });
      setSubject('');
      setMessage('');
      setStatusMsg('Your inquiry has been delivered to the editorial board.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-[820px] mx-auto px-6 py-12 space-y-10">
      <div className="space-y-2 border-b border-[#E2DDD2] dark:border-[#332E28] pb-6">
        <p className="text-xs uppercase tracking-widest text-[#78716C] dark:text-[#9C958B]">
          Editorial Secretariat
        </p>
        <h1 className="font-serif text-3xl lg:text-4xl font-medium text-[#1C1917] dark:text-[#F5F2EB]">
          {t.nav.contact}
        </h1>
        <p className="text-sm text-[#57534E] dark:text-[#C7C1B8]">
          Reach the editorial team for institutional corpus partnerships, manuscript digitization, or researcher verification.
        </p>
      </div>

      {!user && (
        <div className="bg-[#EFEAE0] dark:bg-[#26221E] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm">Sign in with Google to verify your sender identity.</p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-4 py-2 text-xs font-medium rounded-md bg-[#9A3412] text-white"
          >
            {t.auth.signIn}
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
        className="bg-white dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] rounded-lg p-8 space-y-5"
      >
        {statusMsg && (
          <div className="p-4 rounded-md bg-[#F0FDF4] dark:bg-[#14532D]/30 border border-[#BBF7D0] text-sm text-[#166534] dark:text-[#BBF7D0] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-4 rounded-md bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 border border-[#FECACA] text-sm text-[#991B1B] dark:text-[#FECACA]">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="contact-name" className="block text-xs font-medium">
              Full Name *
            </label>
            <input
              id="contact-name"
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
            />
            {errors.senderName && <p className="text-xs text-[#DC2626]">{errors.senderName}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="contact-email" className="block text-xs font-medium">
              Email Address *
            </label>
            <input
              id="contact-email"
              type="email"
              value={senderEmail}
              onChange={(e) => setSenderEmail(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
            />
            {errors.senderEmail && <p className="text-xs text-[#DC2626]">{errors.senderEmail}</p>}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="contact-subject" className="block text-xs font-medium">
            Subject *
          </label>
          <input
            id="contact-subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
          />
          {errors.subject && <p className="text-xs text-[#DC2626]">{errors.subject}</p>}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="contact-message" className="block text-xs font-medium">
            Message *
          </label>
          <textarea
            id="contact-message"
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-md border border-[#E2DDD2] dark:border-[#332E28] bg-[#F8F5EE] dark:bg-[#141210]"
          />
          {errors.message && <p className="text-xs text-[#DC2626]">{errors.message}</p>}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending}
            className="px-6 py-2.5 text-sm font-medium rounded-md bg-[#9A3412] dark:bg-[#D97706] text-white hover:bg-[#7C2D12] disabled:opacity-50"
          >
            {sending ? 'Sending...' : 'Send Message'}
          </button>
        </div>
      </form>
    </div>
  );
}
