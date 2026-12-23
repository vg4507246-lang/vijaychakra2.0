import { useState } from 'react';
import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { AuthCardLayout } from '../../components/auth/AuthCardLayout';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { sanitizeCallbackUrl } from '../../utils/authValidation';
import type { AppRoute } from '../../components/Navbar';

export function TwoFactorPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { pending2FA, setPending2FA, authFetch, refreshSession } = useAuth();
  const { showToast } = useWorkspace();
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!pending2FA) {
    return (
      <AuthCardLayout
        heading="Two-factor verification"
        subheading="Start by entering your email and password to receive a verification challenge."
        navigate={navigate}
      >
        <div className="flex flex-col items-center gap-4 py-2 text-center">
          <ShieldCheck className="w-8 h-8 text-sky-400" aria-hidden="true" />
          <button
            type="button"
            onClick={() => navigate({ page: 'login' })}
            className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
          >
            Go to Sign in
          </button>
        </div>
      </AuthCardLayout>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    if (!code.trim()) {
      setError(useRecovery ? 'Enter one of your unused recovery codes.' : 'Enter the 6-digit code from your authenticator app.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch<{ usedRecoveryCode?: boolean; redirectTo?: string }>('/api/auth/two-factor/verify', {
        method: 'POST',
        body: JSON.stringify({
          challengeToken: pending2FA.challengeToken,
          code: code.trim(),
          isRecoveryCode: useRecovery,
        }),
      });
      if (!res.ok) {
        if (res.data.code === 'CHALLENGE_EXPIRED' || res.data.code === 'CHALLENGE_LOCKED') {
          setPending2FA(null);
        }
        setError(res.data.error || 'Verification failed. Please check the code and retry.');
        return;
      }

      const target = sanitizeCallbackUrl(pending2FA.callbackUrl, res.data.redirectTo || '/dashboard');
      setPending2FA(null);
      await refreshSession();
      showToast(
        res.data.usedRecoveryCode
          ? 'Signed in with a recovery code. Generate new codes in Account Security if running low.'
          : 'Two-factor verification complete.',
        'success',
      );
      navigate({ page: 'path', path: target });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardLayout
      heading="Two-factor verification"
      subheading={`Enter the verification code for ${pending2FA.emailMasked || 'your account'}.`}
      navigate={navigate}
    >
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="twofa-code" className="block text-sm font-medium text-zinc-900 dark:text-zinc-200">
            {useRecovery ? 'Single-use recovery code' : '6-digit authenticator code'}
          </label>
          <input
            id="twofa-code"
            type="text"
            inputMode={useRecovery ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            required
            maxLength={32}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={useRecovery ? 'XXXXX-XXXXX' : '000000'}
            className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono tracking-widest rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-400"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 disabled:opacity-60 text-zinc-950 cursor-pointer"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          {submitting ? 'Verifying...' : 'Verify & sign in'}
        </button>
      </form>

      <div className="flex flex-col items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
        <button
          type="button"
          onClick={() => {
            setUseRecovery((r) => !r);
            setCode('');
            setError(null);
          }}
          className="text-sky-700 dark:text-sky-300 hover:underline underline-offset-4 cursor-pointer min-h-[36px]"
        >
          {useRecovery ? 'Use authenticator app code instead' : 'Lost your device? Use a recovery code'}
        </button>
        <button
          type="button"
          onClick={() => {
            setPending2FA(null);
            navigate({ page: 'login' });
          }}
          className="hover:text-zinc-900 dark:hover:text-white underline underline-offset-4 cursor-pointer min-h-[32px]"
        >
          Cancel and return to sign in
        </button>
      </div>
    </AuthCardLayout>
  );
}
