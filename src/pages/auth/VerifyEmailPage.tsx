import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, MailCheck } from 'lucide-react';
import { AuthCardLayout } from '../../components/auth/AuthCardLayout';
import { useAuth } from '../../context/AuthContext';
import type { AppRoute } from '../../components/Navbar';

export function VerifyEmailPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { authUser, capabilities, authFetch, refreshSession } = useAuth();
  const token = new URLSearchParams(window.location.search).get('token') || '';

  const [status, setStatus] = useState<'idle' | 'verifying' | 'verified' | 'error'>(token ? 'verifying' : 'idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    authFetch('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }).then(async (res) => {
      if (!active) return;
      if (res.ok) {
        setStatus('verified');
        await refreshSession();
      } else {
        setStatus('error');
        setErrorMsg(res.data.error || 'This verification link is invalid or expired.');
      }
    });
    return () => {
      active = false;
    };
  }, [token, authFetch, refreshSession]);

  const handleResend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (resending) return;
    setResending(true);
    setResendNotice(null);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email: authUser?.email || resendEmail }),
      });
      if (!res.ok) {
        setErrorMsg(res.data.error || 'Could not resend verification email right now.');
      } else {
        setResendNotice(res.data.message || 'If an unverified account matches, we sent a new verification link.');
      }
    } finally {
      setResending(false);
    }
  };

  if (status === 'verifying') {
    return (
      <AuthCardLayout heading="Verifying your email" navigate={navigate}>
        <div className="flex flex-col items-center gap-3 py-4 text-sm text-zinc-600 dark:text-zinc-300">
          <Loader2 className="w-6 h-6 animate-spin text-sky-400" aria-hidden="true" />
          <p>Confirming your single-use verification link...</p>
        </div>
      </AuthCardLayout>
    );
  }

  if (status === 'verified' || authUser?.emailVerified) {
    return (
      <AuthCardLayout
        heading="Email verified"
        subheading="Your account now has full access to saved projects, billing, and two-factor authentication."
        navigate={navigate}
      >
        <div
          role="status"
          className="rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-center gap-2.5 text-sm text-emerald-800 dark:text-emerald-200"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Your email address is verified.</span>
        </div>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => navigate({ page: 'dashboard' })}
            className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
          >
            Go to Dashboard
          </button>
          <button
            type="button"
            onClick={() => navigate({ page: 'accountSecurity' })}
            className="w-full min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Manage Security &amp; 2FA
          </button>
        </div>
      </AuthCardLayout>
    );
  }

  return (
    <AuthCardLayout
      heading="Verify your email"
      subheading="Verify your email address before accessing billing, saved cloud projects, API keys, or 2FA setup."
      navigate={navigate}
    >
      {status === 'error' && errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p>{errorMsg}</p>
        </div>
      )}

      {resendNotice && (
        <div
          role="status"
          className="rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 flex items-start gap-2 text-xs text-emerald-800 dark:text-emerald-200"
        >
          <MailCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p>{resendNotice}</p>
        </div>
      )}

      {!capabilities.emailConfigured && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          No live email provider is configured yet (RESEND_API_KEY, SENDGRID_API_KEY, or SMTP_*). Links are held in the local non-production test outbox.
        </p>
      )}

      <form onSubmit={handleResend} className="space-y-4">
        {!authUser && (
          <div className="space-y-1.5">
            <label htmlFor="verify-email-input" className="block text-sm font-medium text-zinc-900 dark:text-zinc-200">
              Email address
            </label>
            <input
              id="verify-email-input"
              type="email"
              autoComplete="email"
              required
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-400"
            />
          </div>
        )}
        <button
          type="submit"
          disabled={resending}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 disabled:opacity-60 text-zinc-950 cursor-pointer"
        >
          {resending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          {resending ? 'Sending...' : 'Resend verification email'}
        </button>
      </form>

      <div className="text-center text-xs text-zinc-500">
        <button
          type="button"
          onClick={() => navigate({ page: 'dashboard' })}
          className="hover:text-zinc-900 dark:hover:text-white underline underline-offset-4 cursor-pointer"
        >
          Continue to Dashboard
        </button>
      </div>
    </AuthCardLayout>
  );
}
