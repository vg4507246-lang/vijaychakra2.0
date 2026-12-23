import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { PasswordField } from '../../components/auth/PasswordField';
import { PasswordStrengthMeter } from '../../components/auth/PasswordStrengthMeter';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { changePasswordSchema } from '../../utils/authValidation';
import { downloadTextFile } from '../../utils/browser';
import type { AppRoute } from '../../components/Navbar';

interface SessionRow {
  id: string;
  deviceLabel: string;
  ipMasked: string;
  rememberMe: boolean;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

interface AuditRow {
  id: string;
  event: string;
  deviceLabel: string;
  createdAt: string;
}

export function AccountSecurityPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { authUser, authLoading, authFetch, refreshSession, clearLocalAuthState } = useAuth();
  const { user: firebaseUser, exportAccountData, deleteAllUserData, showToast } = useWorkspace();

  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [audits, setAudits] = useState<AuditRow[]>([]);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  // 2FA enrollment state
  const [enrollPassword, setEnrollPassword] = useState('');
  const [enrollQr, setEnrollQr] = useState<string | null>(null);
  const [enrollSecret, setEnrollSecret] = useState<string | null>(null);
  const [enrollCode, setEnrollCode] = useState('');
  const [recoveryCodesOnce, setRecoveryCodesOnce] = useState<string[] | null>(null);
  const [enrolling, setEnrolling] = useState(false);

  // Disable 2FA state
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [disabling, setDisabling] = useState(false);

  // Delete account state
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);

  const loadSessions = useCallback(async () => {
    if (!authUser) return;
    const res = await authFetch<{ sessions?: SessionRow[]; auditEvents?: AuditRow[] }>('/api/auth/sessions');
    if (res.ok) {
      setSessions(res.data.sessions || []);
      setAudits(res.data.auditEvents || []);
    }
  }, [authUser, authFetch]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 flex items-center justify-center gap-2 text-sm text-zinc-500">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading security settings...
      </div>
    );
  }

  if (!authUser && !firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-6 py-20 text-center space-y-5">
        <ShieldCheck className="w-10 h-10 text-sky-400 mx-auto" aria-hidden="true" />
        <h1 className="text-2xl font-bold font-display text-zinc-900 dark:text-white">
          Sign in to manage account security
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Protect your account with password management, two-factor authentication, session review, and data export.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'login', callbackUrl: '/account/security' })}
          className="min-h-[44px] px-6 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
        >
          Sign in
        </button>
      </div>
    );
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);
    setErrorNotice(null);
    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword: confirmNewPassword,
    });
    if (!parsed.success) {
      const errs = parsed.error.flatten().fieldErrors;
      setErrorNotice(
        errs.currentPassword?.[0] || errs.newPassword?.[0] || errs.confirmPassword?.[0] || 'Check password fields.',
      );
      return;
    }

    setChangingPw(true);
    try {
      const res = await authFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        setErrorNotice(res.data.error || 'Could not update password.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setStatusNotice(res.data.message || 'Password updated and other active sessions signed out.');
      await loadSessions();
    } finally {
      setChangingPw(false);
    }
  };

  const handleEnroll2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);
    setErrorNotice(null);
    setEnrolling(true);
    try {
      const res = await authFetch<{ qrDataUrl?: string; secret?: string }>('/api/auth/two-factor/enroll', {
        method: 'POST',
        body: JSON.stringify({ password: enrollPassword }),
      });
      if (!res.ok) {
        setErrorNotice(res.data.error || 'Could not start 2FA setup.');
        return;
      }
      setEnrollQr(res.data.qrDataUrl || null);
      setEnrollSecret(res.data.secret || null);
      setEnrollPassword('');
    } finally {
      setEnrolling(false);
    }
  };

  const handleConfirm2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);
    setErrorNotice(null);
    setEnrolling(true);
    try {
      const res = await authFetch<{ recoveryCodes?: string[] }>('/api/auth/two-factor/confirm', {
        method: 'POST',
        body: JSON.stringify({ code: enrollCode }),
      });
      if (!res.ok) {
        setErrorNotice(res.data.error || 'Code did not match.');
        return;
      }
      setRecoveryCodesOnce(res.data.recoveryCodes || null);
      setEnrollQr(null);
      setEnrollSecret(null);
      setEnrollCode('');
      await refreshSession();
      await loadSessions();
      setStatusNotice('Two-factor authentication is now enabled. Save your recovery codes now — they are only shown once.');
    } finally {
      setEnrolling(false);
    }
  };

  const handleDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);
    setErrorNotice(null);
    setDisabling(true);
    try {
      const res = await authFetch('/api/auth/two-factor/disable', {
        method: 'POST',
        body: JSON.stringify({ password: disablePassword, code: disableCode }),
      });
      if (!res.ok) {
        setErrorNotice(res.data.error || 'Could not disable 2FA.');
        return;
      }
      setDisablePassword('');
      setDisableCode('');
      await refreshSession();
      await loadSessions();
      setStatusNotice('Two-factor authentication disabled.');
    } finally {
      setDisabling(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    const res = await authFetch<{ signedOutCurrent?: boolean }>(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      if (res.data.signedOutCurrent) {
        clearLocalAuthState();
        navigate({ page: 'logout' });
      } else {
        await loadSessions();
        showToast('Session revoked.', 'info');
      }
    }
  };

  const handleRevokeAll = async () => {
    const res = await authFetch('/api/auth/sessions/revoke-all', {
      method: 'POST',
      body: JSON.stringify({ includeCurrent: true }),
    });
    if (res.ok) {
      clearLocalAuthState();
      showToast('Signed out of all devices.', 'info');
      navigate({ page: 'login' });
    }
  };

  const handleExport = async () => {
    if (authUser) {
      const res = await authFetch('/api/auth/account/export', { method: 'POST' });
      if (!res.ok) {
        setErrorNotice(res.data.error || 'Verify your email before exporting account data.');
        return;
      }
      downloadTextFile('vijaychakra-security-export.json', JSON.stringify(res.data, null, 2), 'application/json');
      showToast('Account data exported.', 'success');
    } else {
      downloadTextFile('vijaychakra-account-export.json', exportAccountData(), 'application/json');
      showToast('Workspace data exported.', 'success');
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorNotice(null);
    setDeleting(true);
    try {
      if (authUser) {
        const res = await authFetch('/api/auth/account/delete', {
          method: 'POST',
          body: JSON.stringify({ password: deletePassword }),
        });
        if (!res.ok) {
          setErrorNotice(res.data.error || 'Could not delete account.');
          return;
        }
        clearLocalAuthState();
        showToast('Account deleted.', 'info');
        navigate({ page: 'landing' });
      } else {
        await deleteAllUserData();
        navigate({ page: 'landing' });
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <div className="space-y-1">
          <p className="text-xs font-medium text-sky-700 dark:text-sky-300">Account &amp; Security</p>
          <h1 className="text-3xl font-bold font-display tracking-tight text-zinc-900 dark:text-white">
            Security settings
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {authUser ? authUser.email : firebaseUser?.email} ·{' '}
            {authUser?.emailVerified || firebaseUser?.emailVerified ? 'Email verified' : 'Email verification pending'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ page: 'dashboard' })}
          className="w-fit min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
        >
          Back to Dashboard
        </button>
      </header>

      {statusNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-start gap-2.5 text-sm text-emerald-800 dark:text-emerald-200"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p>{statusNotice}</p>
        </div>
      )}

      {errorNotice && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-start gap-2.5 text-sm text-rose-700 dark:text-rose-200"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p>{errorNotice}</p>
        </div>
      )}

      {authUser && !authUser.emailVerified && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/20 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-amber-900 dark:text-amber-200">
            Verify your email address to enable two-factor authentication, account exports, and billing controls.
          </p>
          <button
            type="button"
            onClick={() => navigate({ page: 'verifyEmail' })}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 shrink-0 cursor-pointer"
          >
            Verify email
          </button>
        </div>
      )}

      {/* Connected Providers */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-3">
        <h2 className="text-base font-semibold font-display text-zinc-900 dark:text-white">Connected sign-in methods</h2>
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
          {authUser && (
            <div className="py-3 flex items-center justify-between">
              <span className="text-zinc-900 dark:text-white font-medium">Email &amp; Password</span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Active (bcrypt cost 12)</span>
            </div>
          )}
          {firebaseUser && (
            <div className="py-3 flex items-center justify-between">
              <span className="text-zinc-900 dark:text-white font-medium">Google (Firebase Auth)</span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Connected</span>
            </div>
          )}
          <div className="py-3 flex items-center justify-between">
            <span className="text-zinc-700 dark:text-zinc-300">Passkeys (WebAuthn · Beta)</span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">Not configured in this runtime</span>
          </div>
        </div>
      </section>

      {/* Change Password (Server Auth users) */}
      {authUser && (
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <h2 className="text-base font-semibold font-display text-zinc-900 dark:text-white">Change password</h2>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Re-enter your current password. Changing your password immediately signs out all other active devices.
          </p>
          <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
            <PasswordField
              id="sec-current-password"
              label="Current password"
              value={currentPassword}
              onChange={setCurrentPassword}
              autoComplete="current-password"
            />
            <div className="space-y-2">
              <PasswordField
                id="sec-new-password"
                label="New password"
                value={newPassword}
                onChange={setNewPassword}
                autoComplete="new-password"
              />
              <PasswordStrengthMeter password={newPassword} />
            </div>
            <PasswordField
              id="sec-confirm-password"
              label="Confirm new password (optional)"
              value={confirmNewPassword}
              onChange={setConfirmNewPassword}
              autoComplete="new-password"
              required={false}
            />
            <button
              type="submit"
              disabled={changingPw}
              className="min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 disabled:opacity-60 text-zinc-950 cursor-pointer"
            >
              {changingPw ? 'Updating...' : 'Update password'}
            </button>
          </form>
        </section>
      )}

      {/* Two-Factor Authentication */}
      {authUser && (
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-400" aria-hidden="true" />
              <h2 className="text-base font-semibold font-display text-zinc-900 dark:text-white">
                Two-factor authentication (TOTP)
              </h2>
            </div>
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
              {authUser.totpEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </div>

          {recoveryCodesOnce && (
            <div className="rounded-xl border border-sky-400/40 bg-sky-300/5 p-5 space-y-3">
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                Save your single-use recovery codes now
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Each code works once and is stored hashed on the server. They will not be displayed again.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-xs text-zinc-900 dark:text-zinc-100">
                {recoveryCodesOnce.map((code) => (
                  <div key={code} className="px-2.5 py-2 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-center">
                    {code}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('vijaychakra-recovery-codes.txt', recoveryCodesOnce.join('\n'), 'text/plain')
                }
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" /> Download codes
              </button>
            </div>
          )}

          {!authUser.totpEnabled && !enrollQr && (
            <form onSubmit={handleEnroll2FA} className="space-y-4 max-w-md">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Confirm your password to generate an authenticator QR code and 10 single-use recovery codes.
              </p>
              <PasswordField
                id="twofa-enroll-pw"
                label="Confirm current password"
                value={enrollPassword}
                onChange={setEnrollPassword}
                autoComplete="current-password"
              />
              <button
                type="submit"
                disabled={enrolling || !authUser.emailVerified}
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 disabled:opacity-50 text-zinc-950 cursor-pointer"
              >
                {enrolling ? 'Preparing QR code...' : 'Enable two-factor auth'}
              </button>
            </form>
          )}

          {enrollQr && (
            <form onSubmit={handleConfirm2FA} className="space-y-4 max-w-md">
              <p className="text-xs text-zinc-600 dark:text-zinc-300">
                Scan this QR code in your authenticator app (or enter the manual setup key), then enter the 6-digit code to activate.
              </p>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <img src={enrollQr} alt="Two-factor authenticator QR code" className="w-40 h-40 rounded-lg border border-zinc-300 bg-white p-2" />
                {enrollSecret && (
                  <div className="space-y-1">
                    <div className="text-xs text-zinc-500">Manual setup key</div>
                    <code className="block px-3 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#080A0E] break-all">
                      {enrollSecret}
                    </code>
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <label htmlFor="twofa-confirm-code" className="block text-sm font-medium text-zinc-900 dark:text-zinc-200">
                  6-digit verification code
                </label>
                <input
                  id="twofa-confirm-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  value={enrollCode}
                  onChange={(e) => setEnrollCode(e.target.value)}
                  placeholder="000000"
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono tracking-widest rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={enrolling}
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
              >
                {enrolling ? 'Confirming...' : 'Confirm & activate 2FA'}
              </button>
            </form>
          )}

          {authUser.totpEnabled && (
            <form onSubmit={handleDisable2FA} className="space-y-4 max-w-md pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Recovery codes remaining: <strong className="tabular-nums">{authUser.recoveryCodesRemaining}</strong>. Re-authenticate to turn off 2FA.
              </p>
              <PasswordField
                id="twofa-disable-pw"
                label="Current password"
                value={disablePassword}
                onChange={setDisablePassword}
                autoComplete="current-password"
              />
              <div className="space-y-1.5">
                <label htmlFor="twofa-disable-code" className="block text-sm font-medium text-zinc-900 dark:text-zinc-200">
                  Current 6-digit code or recovery code
                </label>
                <input
                  id="twofa-disable-code"
                  type="text"
                  autoComplete="one-time-code"
                  required
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={disabling}
                className="min-h-[44px] px-5 py-2.5 text-sm font-medium rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                {disabling ? 'Disabling...' : 'Disable two-factor auth'}
              </button>
            </form>
          )}
        </section>
      )}

      {/* Active Sessions */}
      {authUser && (
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Laptop className="w-4 h-4 text-sky-400" aria-hidden="true" />
              <h2 className="text-base font-semibold font-display text-zinc-900 dark:text-white">Active sessions</h2>
            </div>
            <button
              type="button"
              onClick={handleRevokeAll}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" /> Sign out of all devices
            </button>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
            {sessions.map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="font-medium text-zinc-900 dark:text-white">
                    {s.deviceLabel} {s.isCurrent ? '(Current device)' : ''}
                  </div>
                  <div className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                    IP {s.ipMasked} · Active {new Date(s.lastActiveAt).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevokeSession(s.id)}
                  className="min-h-[36px] px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-rose-500 cursor-pointer"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>

          {audits.length > 0 && (
            <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Recent security activity</h3>
              <ul className="space-y-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {audits.slice(0, 6).map((a) => (
                  <li key={a.id} className="flex justify-between gap-4">
                    <span>{a.event.replace(/_/g, ' ')} · {a.deviceLabel}</span>
                    <span>{new Date(a.createdAt).toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Data Export & Delete Account */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-5">
        <h2 className="text-base font-semibold font-display text-zinc-900 dark:text-white">
          Data portability &amp; account deletion
        </h2>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
        >
          <Download className="w-4 h-4" aria-hidden="true" /> Export my account data (JSON)
        </button>

        <form onSubmit={handleDeleteAccount} className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3 max-w-md">
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Deleting your account permanently removes your profile, active sessions, and saved records.
          </p>
          {authUser && (
            <PasswordField
              id="sec-delete-password"
              label="Enter password to confirm deletion"
              value={deletePassword}
              onChange={setDeletePassword}
              autoComplete="current-password"
            />
          )}
          <button
            type="submit"
            disabled={deleting}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            {deleting ? 'Deleting...' : 'Delete account permanently'}
          </button>
        </form>
      </section>
    </div>
  );
}
