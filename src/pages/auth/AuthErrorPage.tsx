import { AlertTriangle, Lock, ShieldAlert } from 'lucide-react';
import { AuthCardLayout } from '../../components/auth/AuthCardLayout';
import type { AppRoute } from '../../components/Navbar';

export type AuthErrorReason = 'expired' | 'invalid-token' | 'locked' | 'unauthorized' | 'forbidden';

const ERROR_COPY: Record<
  AuthErrorReason,
  { heading: string; description: string; actionLabel: string; actionTarget: AppRoute; icon: 'warn' | 'lock' | 'shield' }
> = {
  expired: {
    heading: 'This link has expired',
    description:
      'Verification and password reset links are single-use and short-lived to protect your account. Request a fresh link to continue.',
    actionLabel: 'Request a new link',
    actionTarget: { page: 'forgotPassword' },
    icon: 'warn',
  },
  'invalid-token': {
    heading: 'Invalid or used link',
    description:
      'This link has already been used, replaced by a newer email, or copied incompletely.',
    actionLabel: 'Return to sign in',
    actionTarget: { page: 'login' },
    icon: 'warn',
  },
  locked: {
    heading: 'Account temporarily locked',
    description:
      'We paused sign-in attempts after multiple failed tries. Wait a few minutes before retrying, or reset your password if you forgot it.',
    actionLabel: 'Reset password',
    actionTarget: { page: 'forgotPassword' },
    icon: 'lock',
  },
  unauthorized: {
    heading: 'Sign in required (401)',
    description:
      'Please sign in to access this workspace page. Native free tools remain available without an account.',
    actionLabel: 'Sign in',
    actionTarget: { page: 'login' },
    icon: 'lock',
  },
  forbidden: {
    heading: 'Access denied (403)',
    description:
      'Your account does not have permission to open this area, or your email address has not been verified yet.',
    actionLabel: 'Back to Dashboard',
    actionTarget: { page: 'dashboard' },
    icon: 'shield',
  },
};

export function AuthErrorPage({
  reason,
  navigate,
}: {
  reason?: string;
  navigate: (next: AppRoute) => void;
}) {
  const key: AuthErrorReason =
    reason === 'expired' ||
    reason === 'invalid-token' ||
    reason === 'locked' ||
    reason === 'unauthorized' ||
    reason === 'forbidden'
      ? reason
      : 'invalid-token';

  const copy = ERROR_COPY[key];

  return (
    <AuthCardLayout heading={copy.heading} subheading={copy.description} navigate={navigate}>
      <div className="flex justify-center py-2">
        <div className="w-12 h-12 rounded-xl border border-sky-400/40 bg-sky-300/10 flex items-center justify-center text-sky-700 dark:text-sky-300">
          {copy.icon === 'lock' ? (
            <Lock className="w-6 h-6" aria-hidden="true" />
          ) : copy.icon === 'shield' ? (
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-6 h-6" aria-hidden="true" />
          )}
        </div>
      </div>
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => navigate(copy.actionTarget)}
          className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
        >
          {copy.actionLabel}
        </button>
        <button
          type="button"
          onClick={() => navigate({ page: 'tools' })}
          className="w-full min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
        >
          Use free tools as guest
        </button>
      </div>
    </AuthCardLayout>
  );
}
