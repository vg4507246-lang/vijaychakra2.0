import { useEffect, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { AuthCardLayout } from '../../components/auth/AuthCardLayout';
import { PasswordField } from '../../components/auth/PasswordField';
import { PasswordStrengthMeter } from '../../components/auth/PasswordStrengthMeter';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { signupSchema } from '../../utils/authValidation';
import type { AppRoute } from '../../components/Navbar';

export function SignupPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { authUser, authLoading, authFetch, refreshSession } = useAuth();
  const { user: firebaseUser, showToast } = useWorkspace();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});

  useEffect(() => {
    if (!authLoading && (authUser || firebaseUser)) {
      navigate({ page: 'dashboard' });
    }
  }, [authLoading, authUser, firebaseUser, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSummaryError(null);
    setFieldErrors({});

    const parsed = signupSchema.safeParse({
      name,
      email,
      password,
      confirmPassword,
      acceptTerms,
    });
    if (!parsed.success) {
      const errs = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        name: errs.name?.[0],
        email: errs.email?.[0],
        password: errs.password?.[0],
        confirmPassword: errs.confirmPassword?.[0],
        acceptTerms: errs.acceptTerms?.[0],
      });
      setSummaryError('Please review the highlighted fields below.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch<{ redirectTo?: string; emailDeliveryMode?: string }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });

      if (!res.ok) {
        if (res.data.fieldErrors) {
          setFieldErrors({
            name: res.data.fieldErrors.name?.[0],
            email: res.data.fieldErrors.email?.[0],
            password: res.data.fieldErrors.password?.[0],
            confirmPassword: res.data.fieldErrors.confirmPassword?.[0],
            acceptTerms: res.data.fieldErrors.acceptTerms?.[0],
          });
        }
        setSummaryError(res.data.error || 'Could not create your account. Please try again.');
        return;
      }

      await refreshSession();
      showToast('Account created. Check verification instructions to unlock sensitive features.', 'success');
      navigate({ page: 'verifyEmail' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardLayout
      heading="Create your account"
      subheading="Free native browser tools always work without an account. Sign up to save projects and manage billing."
      navigate={navigate}
    >
      {summaryError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p>{summaryError}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="signup-name" className="block text-sm font-medium text-zinc-900 dark:text-zinc-200">
            Full name
          </label>
          <input
            id="signup-name"
            name="name"
            type="text"
            autoComplete="name"
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={fieldErrors.name ? 'true' : 'false'}
            aria-describedby={fieldErrors.name ? 'signup-name-error' : undefined}
            className={`w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-lg border bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-white focus:outline-none focus:ring-2 ${
              fieldErrors.name
                ? 'border-rose-500 focus:ring-rose-500/40'
                : 'border-zinc-300 dark:border-zinc-700 focus:border-sky-400 focus:ring-sky-400/40'
            }`}
          />
          {fieldErrors.name && (
            <p id="signup-name-error" role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="signup-email" className="block text-sm font-medium text-zinc-900 dark:text-zinc-200">
            Email address
          </label>
          <input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={fieldErrors.email ? 'true' : 'false'}
            aria-describedby={fieldErrors.email ? 'signup-email-error' : undefined}
            className={`w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-lg border bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-white focus:outline-none focus:ring-2 ${
              fieldErrors.email
                ? 'border-rose-500 focus:ring-rose-500/40'
                : 'border-zinc-300 dark:border-zinc-700 focus:border-sky-400 focus:ring-sky-400/40'
            }`}
          />
          {fieldErrors.email && (
            <p id="signup-email-error" role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="space-y-2.5">
          <PasswordField
            id="signup-password"
            label="Password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            error={fieldErrors.password}
          />
          <PasswordStrengthMeter password={password} />
        </div>

        <PasswordField
          id="signup-confirm-password"
          label="Confirm password (optional)"
          value={confirmPassword}
          onChange={setConfirmPassword}
          autoComplete="new-password"
          required={false}
          error={fieldErrors.confirmPassword}
        />

        <div className="space-y-1.5 pt-1">
          <label className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer min-h-[44px] py-1">
            <input
              id="signup-terms"
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              aria-invalid={fieldErrors.acceptTerms ? 'true' : 'false'}
              aria-describedby={fieldErrors.acceptTerms ? 'signup-terms-error' : undefined}
              className="mt-0.5 w-4 h-4 rounded border-zinc-300 dark:border-zinc-600 accent-sky-400 shrink-0"
            />
            <span className="leading-relaxed">
              I agree to the{' '}
              <button
                type="button"
                onClick={() => navigate({ page: 'legal', doc: 'terms' })}
                className="text-sky-700 dark:text-sky-300 underline underline-offset-2 cursor-pointer"
              >
                Terms of Service
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => navigate({ page: 'legal', doc: 'privacy' })}
                className="text-sky-700 dark:text-sky-300 underline underline-offset-2 cursor-pointer"
              >
                Privacy Policy
              </button>
              .
            </span>
          </label>
          {fieldErrors.acceptTerms && (
            <p id="signup-terms-error" role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {fieldErrors.acceptTerms}
            </p>
          )}
        </div>

        {/* Plain-language privacy note */}
        <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#080A0E] p-3">
          What we store: your name, normalized email, hashed password, and security session logs until you delete your account. Tool inputs and passwords checked in native tools are never stored unless you enable history.
        </p>

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 disabled:opacity-60 text-zinc-950 transition-colors cursor-pointer"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          {submitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <div className="space-y-3 text-center text-xs text-zinc-600 dark:text-zinc-400">
        <p>
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => navigate({ page: 'login' })}
            className="font-semibold text-sky-700 dark:text-sky-300 hover:underline underline-offset-4 cursor-pointer"
          >
            Sign in
          </button>
        </p>
        <p>
          <button
            type="button"
            onClick={() => navigate({ page: 'tools' })}
            className="hover:text-zinc-900 dark:hover:text-white underline underline-offset-4 cursor-pointer"
          >
            Continue as guest — use free tools
          </button>
        </p>
      </div>
    </AuthCardLayout>
  );
}
