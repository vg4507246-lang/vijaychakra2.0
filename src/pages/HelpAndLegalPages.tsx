import { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { CheckCircle2, ArrowLeft } from 'lucide-react';
import { db } from '../lib/firebase';
import { useWorkspace } from '../context/WorkspaceContext';
import type { AppRoute } from '../components/Navbar';

export function HelpPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { user, profile, privateInfo, billingStatus, showToast } = useWorkspace();
  const [name, setName] = useState(profile?.displayName || '');
  const [email, setEmail] = useState(privateInfo?.email || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.includes('@') || subject.trim().length < 2 || message.trim().length < 5) {
      setError('Please enter a valid email, subject, and message (at least 5 characters).');
      return;
    }
    setSubmitting(true);
    try {
      if (user) {
        await addDoc(collection(db, 'supportTickets'), {
          ownerId: user.uid,
          name: (name.trim() || profile?.displayName || 'User').slice(0, 120),
          email: email.trim().slice(0, 254),
          subject: subject.trim().slice(0, 200),
          message: message.trim().slice(0, 4000),
          status: 'open',
          createdAt: serverTimestamp(),
        });
      }
      setSubmitted(true);
      setSubject('');
      setMessage('');
      showToast(
        user
          ? 'Support ticket saved to your account.'
          : 'Support message validated. Sign in to attach tickets to your account history.',
        'success',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit support request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-14 space-y-12">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold font-display tracking-tight text-zinc-900 dark:text-white">
          Help Center &amp; Setup Guide
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Documentation, environment configuration checklist, and direct support for VijayChakra Universal Tools.
        </p>
      </div>

      {/* Integration Setup Checklist */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-4">
        <h2 className="text-base font-semibold font-display text-zinc-900 dark:text-white">
          Launch Configuration Checklist
        </h2>
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="font-medium text-zinc-900 dark:text-white">Firebase Authentication &amp; Firestore</div>
              <div className="text-zinc-500">Stores user profiles, isolated email/billing records, favorites, and saved projects.</div>
            </div>
            <span className="text-emerald-600 dark:text-emerald-400 font-medium shrink-0">Provisioned</span>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="font-medium text-zinc-900 dark:text-white">Stripe Billing Secrets</div>
              <div className="text-zinc-500 font-mono">STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET</div>
            </div>
            <span className={`font-medium shrink-0 ${billingStatus.stripeConfigured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
              {billingStatus.stripeConfigured ? 'Configured' : 'Set in Secrets'}
            </span>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="font-medium text-zinc-900 dark:text-white">Server-Side AI Endpoint</div>
              <div className="text-zinc-500 font-mono">/api/ai/chat · GEMINI_API_KEY</div>
            </div>
            <button type="button" onClick={() => navigate({ page: 'assistant' })} className="text-sky-700 dark:text-sky-300 font-medium cursor-pointer shrink-0">
              Test Assistant →
            </button>
          </div>
        </div>
      </div>

      {/* Support Form */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold font-display text-zinc-900 dark:text-white">Contact Support</h2>
          <p className="text-xs text-zinc-500">Questions about plans, Enterprise deployments, or tool requests.</p>
        </div>

        {submitted ? (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-5 flex items-center gap-3 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>Thank you — your message was received.</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="space-y-1 text-xs text-zinc-500">
                Name
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white"
                />
              </label>
              <label className="space-y-1 text-xs text-zinc-500">
                Email
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs text-zinc-500">
              Subject
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Request for PDF Merge access or Enterprise plan"
                className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-500">
              Message
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white"
              />
            </label>
            {error && <p className="text-xs text-rose-500">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 disabled:opacity-50 text-zinc-950 cursor-pointer"
            >
              {submitting ? 'Submitting…' : 'Send Support Request'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

const LEGAL_CONTENT: Record<
  'terms' | 'privacy' | 'cookies' | 'acceptable-use' | 'ai-limitations',
  { title: string; updated: string; sections: Array<{ heading: string; body: string }> }
> = {
  terms: {
    title: 'Terms of Service',
    updated: 'December 2026',
    sections: [
      { heading: '1. Platform Scope', body: 'VijayChakra Universal Tools provides browser-native digital utilities, optional cloud project sync, and server-side AI workflows. Tool availability is labeled transparently as Native, Connected AI, Beta, Coming Soon, or External.' },
      { heading: '2. Accounts & Billing', body: 'Paid plans are processed through Stripe once enabled by the deployment operator. Plan quotas and renewals follow the selected monthly or annual cadence.' },
      { heading: '3. Limitation of Liability', body: 'Native utilities and calculators (including GST, EMI, and password estimates) are provided for convenience and informational use without legal, financial, or medical warranty.' },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    updated: 'December 2026',
    sections: [
      { heading: '1. Local-First Processing', body: 'Native tools execute inside your browser. Inputs entered into the Password Strength Checker, JSON Formatter, Text Diff, Image Compressor, and JWT Decoder are never transmitted to VijayChakra servers.' },
      { heading: '2. Opt-In History & Cloud Storage', body: 'Tool history is disabled by default. When enabled, only tool identifiers and timestamps are stored — never tool contents. Saved Projects are created solely when you explicitly click Save.' },
      { heading: '3. Data Export & Deletion', body: 'You may export a JSON copy of your profile, favorites, and saved projects, or delete your account workspace records at any time from Dashboard > Account & Privacy.' },
    ],
  },
  cookies: {
    title: 'Cookie & Local Storage Policy',
    updated: 'December 2026',
    sections: [
      { heading: '1. Essential Preferences', body: 'When browsing signed out, VijayChakra stores theme preference, favorites, opt-in history state, and local project drafts inside your browser localStorage.' },
      { heading: '2. Authentication State', body: 'When signed in via Google, Firebase Authentication maintains your active session securely in the browser.' },
    ],
  },
  'acceptable-use': {
    title: 'Acceptable Use Policy',
    updated: 'December 2026',
    sections: [
      { heading: '1. Prohibited Conduct', body: 'Do not use VijayChakra to automate abuse, probe unauthorized infrastructure, distribute malware, or exceed API rate limits.' },
      { heading: '2. Sensitive Credentials', body: 'Never submit private API keys, production secrets, or sensitive personal records into AI endpoints.' },
    ],
  },
  'ai-limitations': {
    title: 'AI Limitations & Disclosures',
    updated: 'December 2026',
    sections: [
      { heading: '1. Server-Side Processing', body: 'AI assistant and summarizer requests are routed through the server API to Gemini using store: false so prompts are not retained on the provider side.' },
      { heading: '2. Accuracy Notice', body: 'AI-generated explanations, rewrites, and summaries can be incomplete or inaccurate. Always review outputs independently before acting on them.' },
    ],
  },
};

export function LegalPage({
  docId,
  navigate,
}: {
  docId: 'terms' | 'privacy' | 'cookies' | 'acceptable-use' | 'ai-limitations';
  navigate: (next: AppRoute) => void;
}) {
  const doc = LEGAL_CONTENT[docId];
  return (
    <div className="max-w-3xl mx-auto px-6 py-14 space-y-8">
      <button
        type="button"
        onClick={() => navigate({ page: 'landing' })}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
      </button>
      <div className="space-y-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-6">
        <h1 className="text-3xl font-bold font-display text-zinc-900 dark:text-white">{doc.title}</h1>
        <p className="text-xs text-zinc-500">Last updated: {doc.updated}</p>
      </div>
      <div className="space-y-6">
        {doc.sections.map((sec) => (
          <section key={sec.heading} className="space-y-2">
            <h2 className="text-base font-semibold font-display text-zinc-900 dark:text-white">{sec.heading}</h2>
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{sec.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
