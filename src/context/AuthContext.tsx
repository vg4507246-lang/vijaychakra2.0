import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export interface AuthUser {
  id: string;
  email: string;
  emailMasked: string;
  name: string;
  role: 'user' | 'admin';
  emailVerified: boolean;
  totpEnabled: boolean;
  recoveryCodesRemaining: number;
  connectedProviders: string[];
  createdAt: string;
}

export interface AuthCapabilities {
  providers: {
    password: boolean;
    googleFirebase: boolean;
    googleOAuth: boolean;
    githubOAuth: boolean;
  };
  turnstile: {
    enabled: boolean;
    siteKey: string | null;
  };
  emailConfigured: boolean;
  emailProviderMode: string;
  redisConfigured: boolean;
  databaseUrlConfigured: boolean;
  ephemeralSecretActive: boolean;
}

export interface TwoFactorChallengeState {
  challengeToken: string;
  emailMasked: string;
  callbackUrl: string;
}

export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T & {
    error?: string;
    code?: string;
    message?: string;
    fieldErrors?: Record<string, string[] | undefined>;
    retryAfterSeconds?: number;
    requireCaptcha?: boolean;
  };
}

interface AuthContextValue {
  authUser: AuthUser | null;
  currentSessionId: string | null;
  authLoading: boolean;
  capabilities: AuthCapabilities;
  pending2FA: TwoFactorChallengeState | null;
  setPending2FA: (state: TwoFactorChallengeState | null) => void;
  refreshSession: () => Promise<AuthUser | null>;
  authFetch: <T = Record<string, unknown>>(path: string, init?: RequestInit) => Promise<ApiResult<T>>;
  clearLocalAuthState: () => void;
}

const DEFAULT_CAPABILITIES: AuthCapabilities = {
  providers: { password: true, googleFirebase: true, googleOAuth: false, githubOAuth: false },
  turnstile: { enabled: false, siteKey: null },
  emailConfigured: false,
  emailProviderMode: 'dev_outbox',
  redisConfigured: false,
  databaseUrlConfigured: false,
  ephemeralSecretActive: false,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [capabilities, setCapabilities] = useState<AuthCapabilities>(DEFAULT_CAPABILITIES);
  const [pending2FA, setPending2FA] = useState<TwoFactorChallengeState | null>(null);
  const csrfRef = useRef<string>('');

  const ensureCsrfToken = useCallback(async (): Promise<string> => {
    if (csrfRef.current) return csrfRef.current;
    try {
      const res = await fetch('/api/auth/csrf', { credentials: 'include' });
      const data = (await res.json()) as { csrfToken?: string };
      if (data.csrfToken) {
        csrfRef.current = data.csrfToken;
        return data.csrfToken;
      }
    } catch {
      // handled by caller
    }
    return '';
  }, []);

  const authFetch = useCallback(
    async <T = Record<string, unknown>>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> => {
      const method = (init.method || 'GET').toUpperCase();
      const headers = new Headers(init.headers || {});
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      if (method !== 'GET' && method !== 'HEAD') {
        const token = await ensureCsrfToken();
        if (token) headers.set('X-CSRF-Token', token);
      }

      try {
        const res = await fetch(path, {
          ...init,
          method,
          headers,
          credentials: 'include',
        });
        const data = (await res.json().catch(() => ({}))) as ApiResult<T>['data'];
        const maybeCsrf = (data as unknown as { csrfToken?: string }).csrfToken;
        if (typeof maybeCsrf === 'string') {
          csrfRef.current = maybeCsrf;
        }
        return { ok: res.ok, status: res.status, data };
      } catch {
        return {
          ok: false,
          status: 0,
          data: {
            error: 'Network error. Check your connection and try again.',
            code: 'NETWORK_ERROR',
          } as ApiResult<T>['data'],
        };
      }
    },
    [ensureCsrfToken],
  );

  const refreshSession = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const [cfgRes, meRes] = await Promise.all([
        fetch('/api/auth/config', { credentials: 'include' }),
        fetch('/api/auth/me', { credentials: 'include' }),
      ]);
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json()) as AuthCapabilities & { csrfToken?: string };
        if (cfg.csrfToken) csrfRef.current = cfg.csrfToken;
        setCapabilities({
          providers: cfg.providers,
          turnstile: cfg.turnstile,
          emailConfigured: cfg.emailConfigured,
          emailProviderMode: cfg.emailProviderMode,
          redisConfigured: cfg.redisConfigured,
          databaseUrlConfigured: cfg.databaseUrlConfigured,
          ephemeralSecretActive: cfg.ephemeralSecretActive,
        });
      }
      if (meRes.ok) {
        const me = (await meRes.json()) as {
          authenticated?: boolean;
          user?: AuthUser | null;
          currentSessionId?: string | null;
          csrfToken?: string;
        };
        if (me.csrfToken) csrfRef.current = me.csrfToken;
        setAuthUser(me.authenticated && me.user ? me.user : null);
        setCurrentSessionId(me.authenticated ? me.currentSessionId || null : null);
        return me.authenticated && me.user ? me.user : null;
      }
    } catch {
      // ignore transient network failures on boot
    } finally {
      setAuthLoading(false);
    }
    return null;
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const clearLocalAuthState = useCallback(() => {
    setAuthUser(null);
    setCurrentSessionId(null);
    setPending2FA(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authUser,
        currentSessionId,
        authLoading,
        capabilities,
        pending2FA,
        setPending2FA,
        refreshSession,
        authFetch,
        clearLocalAuthState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
