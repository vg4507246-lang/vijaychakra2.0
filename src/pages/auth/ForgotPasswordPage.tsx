import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { AuthCardLayout } from '../../components/auth/AuthCardLayout';
import { useAuth } from '../../context/AuthContext';
import { forgotPasswordSchema } from '../../utils/authValidation';
import type { AppRoute } from '../../components/Navbar';

export function ForgotPasswordPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { authFetch } = useAuth();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.flatten().fieldErrors.email?.[0] || 'Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        setError(res.data.error || 'Could not process your request. Please retry.');
        return;
      }
      setSentMessage(
        res.data.message || "If an account exists, we've sent an email with password reset instructions.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardLayout
      heading="Reset your password"
      subheading="Enter your email address and we will send a single-use link valid for 30 minutes."
      navigate={navigate}
    >
      {sentMessage ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-start gap-2.5 text-sm text-emerald-800 dark:text-emerald-200"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-2">
            <p className="leading-relaxed">{sentMessage}</p>
            <p className="text-xs opacity-80">Check your spam folder if you do not see it within a few minutes.</p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p>{error}</p>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="forgot-email" className="block text-sm font-medium text-zinc-900 dark:text-zinc-200">
              Email address
            </label>
            <input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={error ? 'true' : 'false'}
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-400"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 disabled:opacity-60 text-zinc-950 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {submitting ? 'Sending link...' : 'Send reset link'}
          </button>
        </form>
      )}

      <p className="text-center text-xs text-zinc-600 dark:text-zinc-400">
        Remembered it?{' '}
        <button
          type="button"
          onClick={() => navigate({ page: 'login' })}
          className="font-semibold text-sky-700 dark:text-sky-300 hover:underline underline-offset-4 cursor-pointer"
        >
          Back to sign in
        </button>
      </p>
    </AuthCardLayout>
  );
}
