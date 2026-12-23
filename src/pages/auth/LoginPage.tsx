import { useEffect, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { AuthCardLayout } from '../../components/auth/AuthCardLayout';
import { PasswordField } from '../../components/auth/PasswordField';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { loginSchema, sanitizeCallbackUrl } from '../../utils/authValidation';
import type { AppRoute } from '../../components/Navbar';

export function LoginPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { authUser, authLoading, capabilities, authFetch, refreshSession, setPending2FA } = useAuth();
  const { user: firebaseUser, login: firebaseGoogleLogin, showToast } = useWorkspace();

  const rawCallback = new URLSearchParams(window.location.search).get('callbackUrl');
  const safeCallback = sanitizeCallbackUrl(rawCallback, '/dashboard');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  // Redirect already-authenticated users away from /login
  useEffect(() => {
    if (!authLoading && (authUser || firebaseUser)) {
      navigate(safeCallback === '/admin' ? { page: 'dashboard', tab: 'admin' } : { page: 'path', path: safeCallback });
    }
  }, [authLoading, authUser, firebaseUser, navigate, safeCallback]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSummaryError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password, rememberMe });
    if (!parsed.success) {
      const errs = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: errs.email?.[0],
        password: errs.password?.[0],
      });
      setSummaryError('Please check the highlighted fields and try again.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch<{
        requiresTwoFactor?: boolean;
        challengeToken?: string;
        emailMasked?: string;
        redirectTo?: string;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });

      if (!res.ok) {
        if (res.data.code === 'ACCOUNT_LOCKED') {
          setSummaryError(res.data.error || 'Account temporarily locked. Try again later.');
        } else if (res.data.code === 'RATE_LIMITED') {
          setSummaryError(res.data.error || 'Too many attempts. Please wait before retrying.');
        } else {
          setSummaryError(res.data.error || 'Invalid email or password.');
        }
        return;
      }

      if (res.data.requiresTwoFactor && res.data.challengeToken) {
        setPending2FA({
          challengeToken: res.data.challengeToken,
          emailMasked: res.data.emailMasked || '',
          callbackUrl: safeCallback,
        });
        navigate({ page: 'twoFactor' });
        return;
      }

      const loggedUser = await refreshSession();
      showToast('Signed in successfully.', 'success');
      const roleDefault = loggedUser?.role === 'admin' ? '/admin' : '/dashboard';
      const destination = rawCallback ? safeCallback : roleDefault;
      navigate({ page: 'path', path: destination });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    if (googleLoading) return;
    setSummaryError(null);
    setGoogleLoading(true);
    try {
      await firebaseGoogleLogin();
      navigate({ page: 'path', path: safeCallback });
    } catch {
      setSummaryError('Google sign-in could not be completed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const showSocial = capabilities.providers.googleFirebase || capabilities.providers.githubOAuth;

  return (
    <AuthCardLayout
      heading="Welcome back"
      subheading="Sign in to sync your saved projects, favorites, and billing across devices."
      navigate={navigate}
    >
      {summaryError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p>{summaryError}</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="login-email" className="block text-sm font-medium text-zinc-900 dark:text-zinc-200">
            Email address
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={fieldErrors.email ? 'true' : 'false'}
            aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
            className={`w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-lg border bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-white focus:outline-none focus:ring-2 transition-colors ${
              fieldErrors.email
                ? 'border-rose-500 focus:ring-rose-500/40'
                : 'border-zinc-300 dark:border-zinc-700 focus:border-sky-400 focus:ring-sky-400/40'
            }`}
          />
          {fieldErrors.email && (
            <p id="login-email-error" role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          error={fieldErrors.password}
        />

        <div className="flex items-center justify-between gap-4 pt-1">
          <label className="inline-flex items-center gap-2.5 min-h-[44px] text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-600 accent-sky-400"
            />
            <span>Remember me (30 days)</span>
          </label>

          <button
            type="button"
            onClick={() => navigate({ page: 'forgotPassword' })}
            className="min-h-[44px] inline-flex items-center text-xs font-medium text-sky-700 dark:text-sky-300 hover:underline underline-offset-4 cursor-pointer"
          >
            Forgot password?
          </button>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 disabled:opacity-60 text-zinc-950 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      {showSocial && (
        <div className="space-y-3">
          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
            <span className="shrink-0 mx-3 text-xs text-zinc-500 dark:text-zinc-400">or continue with</span>
            <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
          </div>

          <div className="space-y-2.5">
            {capabilities.providers.googleFirebase && (
              <button
                type="button"
                disabled={googleLoading}
                onClick={handleGoogle}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {googleLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                Continue with Google
              </button>
            )}
            {capabilities.providers.githubOAuth && (
              <a
                href="/api/auth/oauth/github"
                className="w-full min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
              >
                Continue with GitHub
              </a>
            )}
          </div>
        </div>
      )}

      <div className="space-y-3 text-center text-xs text-zinc-600 dark:text-zinc-400">
        <p>
          New to VijayChakra?{' '}
          <button
            type="button"
            onClick={() => navigate({ page: 'signup' })}
            className="font-semibold text-sky-700 dark:text-sky-300 hover:underline underline-offset-4 cursor-pointer"
          >
            Create an account
          </button>
        </p>
        <p>
          <button
            type="button"
            onClick={() => navigate({ page: 'tools' })}
            className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white underline underline-offset-4 cursor-pointer"
          >
            Continue as guest — use free tools without signing in
          </button>
        </p>
      </div>
    </AuthCardLayout>
  );
}
