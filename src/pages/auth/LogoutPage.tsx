import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { AuthCardLayout } from '../../components/auth/AuthCardLayout';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { AppRoute } from '../../components/Navbar';

export function LogoutPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { authUser, authLoading, authFetch, clearLocalAuthState } = useAuth();
  const { user: firebaseUser, logout: firebaseLogout } = useWorkspace();
  const [state, setState] = useState<'confirm' | 'signing_out' | 'done'>('confirm');

  const performLogout = async () => {
    setState('signing_out');
    if (authUser) {
      await authFetch('/api/auth/logout', { method: 'POST' });
    }
    if (firebaseUser) {
      await firebaseLogout();
    }
    clearLocalAuthState();
    setState('done');
  };

  useEffect(() => {
    if (!authLoading && !authUser && !firebaseUser && state === 'confirm') {
      setState('done');
    }
  }, [authLoading, authUser, firebaseUser, state]);

  return (
    <AuthCardLayout
      heading={state === 'done' ? 'You are signed out' : 'Sign out'}
      subheading={
        state === 'done'
          ? 'Your session has ended safely. Browser-native free tools remain available without signing in.'
          : 'Confirm below to end your current session on this device.'
      }
      navigate={navigate}
    >
      {state === 'signing_out' && (
        <div className="flex flex-col items-center gap-3 py-4 text-sm text-zinc-600 dark:text-zinc-300">
          <Loader2 className="w-6 h-6 animate-spin text-sky-400" aria-hidden="true" />
          <p>Signing out securely...</p>
        </div>
      )}

      {state === 'confirm' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void performLogout();
          }}
          className="space-y-3"
        >
          <button
            type="submit"
            className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
          >
            Sign out of this device
          </button>
          <button
            type="button"
            onClick={() => navigate({ page: 'dashboard' })}
            className="w-full min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Cancel
          </button>
        </form>
      )}

      {state === 'done' && (
        <div className="space-y-4">
          <div
            role="status"
            className="rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-center gap-2.5 text-sm text-emerald-800 dark:text-emerald-200"
          >
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Signed out cleanly.</span>
          </div>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => navigate({ page: 'login' })}
              className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
            >
              Sign in again
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'tools' })}
              className="w-full min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Continue as guest
            </button>
          </div>
        </div>
      )}
    </AuthCardLayout>
  );
}
