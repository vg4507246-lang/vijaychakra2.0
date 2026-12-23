import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { AuthCardLayout } from '../../components/auth/AuthCardLayout';
import { PasswordField } from '../../components/auth/PasswordField';
import { PasswordStrengthMeter } from '../../components/auth/PasswordStrengthMeter';
import { useAuth } from '../../context/AuthContext';
import { resetPasswordSchema } from '../../utils/authValidation';
import type { AppRoute } from '../../components/Navbar';

export function ResetPasswordPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { authFetch, clearLocalAuthState } = useAuth();
  const token = new URLSearchParams(window.location.search).get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSummaryError(null);
    setFieldErrors({});

    const parsed = resetPasswordSchema.safeParse({ token, password, confirmPassword });
    if (!parsed.success) {
      const errs = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        password: errs.password?.[0],
        confirmPassword: errs.confirmPassword?.[0],
      });
      setSummaryError(errs.token?.[0] || 'Please review the highlighted password requirements.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        if (res.data.code === 'TOKEN_EXPIRED') {
          navigate({ page: 'authError', reason: 'expired' });
          return;
        }
        setSummaryError(res.data.error || 'This reset link is invalid or has already been used.');
        return;
      }
      clearLocalAuthState();
      setDone(true);
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <AuthCardLayout
        heading="Invalid reset link"
        subheading="This password reset URL is missing a valid token."
        navigate={navigate}
      >
        <button
          type="button"
          onClick={() => navigate({ page: 'forgotPassword' })}
          className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
        >
          Request a new reset link
        </button>
      </AuthCardLayout>
    );
  }

  return (
    <AuthCardLayout
      heading="Choose a new password"
      subheading="Resetting your password signs out all active sessions on every device."
      navigate={navigate}
    >
      {done ? (
        <div className="space-y-4">
          <div
            role="status"
            className="rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-start gap-2.5 text-sm text-emerald-800 dark:text-emerald-200"
          >
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p>Your password has been updated and active sessions have been signed out.</p>
          </div>
          <button
            type="button"
            onClick={() => navigate({ page: 'login' })}
            className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
          >
            Sign in with new password
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {summaryError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p>{summaryError}</p>
            </div>
          )}

          <div className="space-y-2.5">
            <PasswordField
              id="reset-password"
              label="New password"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              error={fieldErrors.password}
            />
            <PasswordStrengthMeter password={password} />
          </div>

          <PasswordField
            id="reset-confirm-password"
            label="Confirm new password (optional)"
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
            required={false}
            error={fieldErrors.confirmPassword}
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 disabled:opacity-60 text-zinc-950 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {submitting ? 'Updating password...' : 'Update password'}
          </button>
        </form>
      )}
    </AuthCardLayout>
  );
}
