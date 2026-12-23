import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isAdminUser,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from '../lib/firebase';

export interface UserProfileData {
  uid: string;
  displayName: string;
  photoURL?: string;
  theme: 'dark' | 'light';
  historyOptIn: boolean;
  planTier: 'free' | 'pro' | 'business' | 'enterprise';
  aiRequestsUsed: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface UserPrivateData {
  uid: string;
  email: string;
  billingStatus: 'none' | 'active' | 'past_due' | 'canceled' | 'trialing';
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
}

export interface SavedProjectRecord {
  id: string;
  ownerId: string;
  title: string;
  toolSlug: string;
  summary?: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecentToolRecord {
  toolSlug: string;
  lastUsedAt: string;
}

export interface BillingStatusInfo {
  stripeConfigured: boolean;
  webhookConfigured: boolean;
  mode: string;
  recentVerifiedEvents: number;
}

interface ToastState {
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface WorkspaceContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  profile: UserProfileData | null;
  privateInfo: UserPrivateData | null;
  favorites: string[];
  projects: SavedProjectRecord[];
  recentTools: RecentToolRecord[];
  theme: 'dark' | 'light';
  historyOptIn: boolean;
  billingStatus: BillingStatusInfo;
  toast: ToastState | null;
  showToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  toggleTheme: () => Promise<void>;
  setHistoryOptIn: (enabled: boolean) => Promise<void>;
  toggleFavorite: (toolSlug: string) => Promise<void>;
  recordRecentTool: (toolSlug: string) => Promise<void>;
  saveProject: (input: { id?: string; title: string; toolSlug: string; content: string; summary?: string }) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  incrementAiUsage: () => Promise<void>;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  exportAccountData: () => string;
  deleteAllUserData: () => Promise<void>;
  refreshBillingStatus: () => Promise<void>;
}

const LOCAL_FAV_KEY = 'vc_favorites_v1';
const LOCAL_PROJ_KEY = 'vc_projects_v1';
const LOCAL_RECENT_KEY = 'vc_recent_v1';
const LOCAL_THEME_KEY = 'vc_theme_v1';
const LOCAL_HIST_KEY = 'vc_history_optin_v1';
const LOCAL_AI_KEY = 'vc_ai_used_v1';

const DEFAULT_SEED_PROJECTS: SavedProjectRecord[] = [
  {
    id: 'seed-api-payload',
    ownerId: 'local-guest',
    title: 'Sample REST API Payload',
    toolSlug: 'json-formatter',
    summary: 'Starter JSON schema for webhook testing',
    content: JSON.stringify(
      {
        event: 'workspace.project.created',
        version: '1.0',
        data: { name: 'VijayChakra Launch Checklist', status: 'draft' },
      },
      null,
      2,
    ),
    createdAt: '2026-12-18T09:00:00.000Z',
    updatedAt: '2026-12-18T09:00:00.000Z',
  },
  {
    id: 'seed-product-brief',
    ownerId: 'local-guest',
    title: 'Sprint Release Notes Draft',
    toolSlug: 'markdown-editor',
    summary: 'Weekly engineering update template',
    content:
      '# Weekly Update\n\n## Completed\n- Shipped browser-native JSON Formatter\n- Verified local-only password strength checker\n\n## Next\n- Connect Stripe webhook endpoint in Secrets',
    createdAt: '2026-12-19T14:30:00.000Z',
    updatedAt: '2026-12-19T14:30:00.000Z',
  },
];

function safeParseJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function toIsoString(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateData | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() =>
    safeParseJson<string[]>(LOCAL_FAV_KEY, ['json-formatter', 'qr-code-generator', 'markdown-editor']),
  );
  const [projects, setProjects] = useState<SavedProjectRecord[]>(() =>
    safeParseJson<SavedProjectRecord[]>(LOCAL_PROJ_KEY, DEFAULT_SEED_PROJECTS),
  );
  const [recentTools, setRecentTools] = useState<RecentToolRecord[]>(() =>
    safeParseJson<RecentToolRecord[]>(LOCAL_RECENT_KEY, []),
  );
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
      if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
        return 'light';
      }
    } catch {
      // fallback to dark-first default
    }
    return 'dark';
  });
  const [historyOptIn, setHistoryOptInState] = useState<boolean>(() =>
    safeParseJson<boolean>(LOCAL_HIST_KEY, false),
  );
  const [billingStatus, setBillingStatus] = useState<BillingStatusInfo>({
    stripeConfigured: false,
    webhookConfigured: false,
    mode: 'setup_required',
    recentVerifiedEvents: 0,
  });
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3400);
  }, []);

  // Apply Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(LOCAL_THEME_KEY, theme);
  }, [theme]);

  const refreshBillingStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/billing/status');
      if (res.ok) {
        const data = (await res.json()) as BillingStatusInfo;
        setBillingStatus(data);
      }
    } catch {
      // Keep default honest setup_required state
    }
  }, []);

  // Startup Firestore connection test + billing status probe
  useEffect(() => {
    testConnection();
    refreshBillingStatus();
  }, [refreshBillingStatus]);

  // Load signed-in user Firestore data
  const hydrateUserData = useCallback(async (currentUser: User) => {
    const uid = currentUser.uid;
    const profileRef = doc(db, 'users', uid);
    try {
      const snap = await getDoc(profileRef);
      if (!snap.exists()) {
        const safeName = (currentUser.displayName || currentUser.email?.split('@')[0] || 'User').slice(0, 120);
        const newProfile = {
          uid,
          displayName: safeName,
          ...(currentUser.photoURL ? { photoURL: currentUser.photoURL.slice(0, 512) } : {}),
          theme,
          historyOptIn: false,
          planTier: 'free' as const,
          aiRequestsUsed: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(profileRef, newProfile);
        setProfile({
          ...newProfile,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } else {
        const data = snap.data() as UserProfileData;
        setProfile({
          uid: data.uid,
          displayName: data.displayName,
          photoURL: data.photoURL,
          theme: data.theme === 'light' ? 'light' : 'dark',
          historyOptIn: Boolean(data.historyOptIn),
          planTier: data.planTier || 'free',
          aiRequestsUsed: typeof data.aiRequestsUsed === 'number' ? data.aiRequestsUsed : 0,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        });
        setTheme(data.theme === 'light' ? 'light' : 'dark');
        setHistoryOptInState(Boolean(data.historyOptIn));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }

    // Split private info (PII isolation)
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    try {
      const privSnap = await getDoc(privateRef);
      if (!privSnap.exists() && currentUser.email) {
        const initialPriv = {
          uid,
          email: currentUser.email.slice(0, 254),
          billingStatus: 'none' as const,
          updatedAt: serverTimestamp(),
        };
        await setDoc(privateRef, initialPriv);
        setPrivateInfo({ uid, email: currentUser.email, billingStatus: 'none' });
      } else if (privSnap.exists()) {
        const d = privSnap.data() as UserPrivateData;
        setPrivateInfo({
          uid: d.uid,
          email: d.email,
          billingStatus: d.billingStatus || 'none',
          stripeCustomerId: d.stripeCustomerId,
          stripeSubscriptionId: d.stripeSubscriptionId,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${uid}/private/info`);
    }

    // Favorites
    try {
      const favSnap = await getDocs(collection(db, 'users', uid, 'favorites'));
      setFavorites(favSnap.docs.map((d) => d.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/favorites`);
    }

    // Saved projects (bounded)
    try {
      const projSnap = await getDocs(collection(db, 'users', uid, 'projects'));
      const loaded: SavedProjectRecord[] = projSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: uid,
          title: String(data.title || 'Untitled'),
          toolSlug: String(data.toolSlug || 'markdown-editor'),
          summary: data.summary ? String(data.summary) : undefined,
          content: String(data.content || ''),
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      });
      loaded.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setProjects(loaded.slice(0, 100));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/projects`);
    }

    // Opt-in recent tools
    try {
      const recSnap = await getDocs(collection(db, 'users', uid, 'recentTools'));
      const recs = recSnap.docs.map((d) => ({
        toolSlug: String(d.data().toolSlug || d.id),
        lastUsedAt: toIsoString(d.data().lastUsedAt),
      }));
      recs.sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt));
      setRecentTools(recs.slice(0, 12));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/recentTools`);
    }

    // Avoid unused warning for limit/orderBy
    void limit;
    void orderBy;
  }, [theme]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          await hydrateUserData(nextUser);
        } catch {
          showToast('Signed in, but cloud profile sync encountered an error.', 'error');
        }
      } else {
        setProfile(null);
        setPrivateInfo(null);
        setFavorites(safeParseJson<string[]>(LOCAL_FAV_KEY, ['json-formatter', 'qr-code-generator', 'markdown-editor']));
        setProjects(safeParseJson<SavedProjectRecord[]>(LOCAL_PROJ_KEY, DEFAULT_SEED_PROJECTS));
        setRecentTools(safeParseJson<RecentToolRecord[]>(LOCAL_RECENT_KEY, []));
      }
      setAuthReady(true);
    });
    return unsub;
  }, [hydrateUserData, showToast]);

  const toggleTheme = useCallback(async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user && profile) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          theme: next,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, theme: next } : prev));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      }
    }
  }, [theme, user, profile]);

  const setHistoryOptIn = useCallback(
    async (enabled: boolean) => {
      setHistoryOptInState(enabled);
      localStorage.setItem(LOCAL_HIST_KEY, JSON.stringify(enabled));
      if (!enabled) {
        setRecentTools([]);
        localStorage.removeItem(LOCAL_RECENT_KEY);
      }
      if (user) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            historyOptIn: enabled,
            updatedAt: serverTimestamp(),
          });
          setProfile((prev) => (prev ? { ...prev, historyOptIn: enabled } : prev));
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
        }
      }
      showToast(enabled ? 'Recent tool history enabled (inputs are never stored).' : 'Tool history paused.', 'success');
    },
    [user, showToast],
  );

  const toggleFavorite = useCallback(
    async (toolSlug: string) => {
      const exists = favorites.includes(toolSlug);
      const next = exists ? favorites.filter((s) => s !== toolSlug) : [toolSlug, ...favorites];
      setFavorites(next);

      if (user) {
        const favRef = doc(db, 'users', user.uid, 'favorites', toolSlug);
        try {
          if (exists) {
            await deleteDoc(favRef);
          } else {
            await setDoc(favRef, {
              ownerId: user.uid,
              toolSlug,
              createdAt: serverTimestamp(),
            });
          }
          showToast(exists ? 'Removed from favorites.' : 'Pinned to favorites.', 'success');
        } catch (error) {
          setFavorites(favorites);
          handleFirestoreError(error, exists ? OperationType.DELETE : OperationType.CREATE, `users/${user.uid}/favorites/${toolSlug}`);
        }
      } else {
        localStorage.setItem(LOCAL_FAV_KEY, JSON.stringify(next));
        showToast(exists ? 'Removed from local favorites.' : 'Saved to local favorites.', 'success');
      }
    },
    [favorites, user, showToast],
  );

  const recordRecentTool = useCallback(
    async (toolSlug: string) => {
      if (!historyOptIn) return;
      const nowIso = new Date().toISOString();
      const next = [{ toolSlug, lastUsedAt: nowIso }, ...recentTools.filter((r) => r.toolSlug !== toolSlug)].slice(0, 12);
      setRecentTools(next);

      if (user) {
        const ref = doc(db, 'users', user.uid, 'recentTools', toolSlug);
        try {
          await setDoc(ref, {
            ownerId: user.uid,
            toolSlug,
            lastUsedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal opt-in history write
        }
      } else {
        localStorage.setItem(LOCAL_RECENT_KEY, JSON.stringify(next));
      }
    },
    [historyOptIn, recentTools, user],
  );

  const saveProject = useCallback(
    async (input: { id?: string; title: string; toolSlug: string; content: string; summary?: string }) => {
      const safeTitle = input.title.trim().slice(0, 160);
      const safeContent = input.content.slice(0, 20000);
      const safeSummary = input.summary?.trim().slice(0, 320);
      if (!safeTitle) throw new Error('Project title is required.');

      const projectId = input.id || `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const nowIso = new Date().toISOString();

      if (user) {
        const ref = doc(db, 'users', user.uid, 'projects', projectId);
        try {
          const isEdit = projects.some((p) => p.id === projectId);
          if (isEdit) {
            await updateDoc(ref, {
              title: safeTitle,
              toolSlug: input.toolSlug,
              ...(safeSummary !== undefined ? { summary: safeSummary } : {}),
              content: safeContent,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ownerId: user.uid,
              title: safeTitle,
              toolSlug: input.toolSlug,
              ...(safeSummary ? { summary: safeSummary } : {}),
              content: safeContent,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          setProjects((prev) => {
            const existing = prev.find((p) => p.id === projectId);
            const record: SavedProjectRecord = {
              id: projectId,
              ownerId: user.uid,
              title: safeTitle,
              toolSlug: input.toolSlug,
              summary: safeSummary,
              content: safeContent,
              createdAt: existing?.createdAt || nowIso,
              updatedAt: nowIso,
            };
            return [record, ...prev.filter((p) => p.id !== projectId)];
          });
          showToast('Project saved to your cloud workspace.', 'success');
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/projects/${projectId}`);
        }
      } else {
        setProjects((prev) => {
          const existing = prev.find((p) => p.id === projectId);
          const record: SavedProjectRecord = {
            id: projectId,
            ownerId: 'local-guest',
            title: safeTitle,
            toolSlug: input.toolSlug,
            summary: safeSummary,
            content: safeContent,
            createdAt: existing?.createdAt || nowIso,
            updatedAt: nowIso,
          };
          const updated = [record, ...prev.filter((p) => p.id !== projectId)];
          localStorage.setItem(LOCAL_PROJ_KEY, JSON.stringify(updated));
          return updated;
        });
        showToast('Project saved locally. Sign in to sync across devices.', 'success');
      }
    },
    [projects, user, showToast],
  );

  const deleteProject = useCallback(
    async (id: string) => {
      if (user) {
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'projects', id));
          setProjects((prev) => prev.filter((p) => p.id !== id));
          showToast('Project deleted.', 'info');
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/projects/${id}`);
        }
      } else {
        setProjects((prev) => {
          const updated = prev.filter((p) => p.id !== id);
          localStorage.setItem(LOCAL_PROJ_KEY, JSON.stringify(updated));
          return updated;
        });
        showToast('Project deleted.', 'info');
      }
    },
    [user, showToast],
  );

  const incrementAiUsage = useCallback(async () => {
    if (user && profile) {
      const nextCount = (profile.aiRequestsUsed || 0) + 1;
      setProfile((prev) => (prev ? { ...prev, aiRequestsUsed: nextCount } : prev));
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          aiRequestsUsed: nextCount,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal counter increment
      }
    } else {
      const current = safeParseJson<number>(LOCAL_AI_KEY, 0);
      localStorage.setItem(LOCAL_AI_KEY, JSON.stringify(current + 1));
    }
  }, [user, profile]);

  const login = useCallback(async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in with Google.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or failed.';
      showToast(msg, 'error');
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    try {
      await signOutUser();
      showToast('Signed out.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not sign out.', 'error');
    }
  }, [showToast]);

  const exportAccountData = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      service: 'VijayChakra Universal Tools',
      mode: user ? 'cloud-account' : 'local-browser',
      profile: profile || { displayName: 'Guest', theme, historyOptIn, planTier: 'free' },
      email: privateInfo?.email || null,
      favorites,
      projects,
      recentTools: historyOptIn ? recentTools : [],
    };
    return JSON.stringify(payload, null, 2);
  }, [user, profile, theme, historyOptIn, privateInfo, favorites, projects, recentTools]);

  const deleteAllUserData = useCallback(async () => {
    if (user) {
      const uid = user.uid;
      try {
        const batch = writeBatch(db);
        const favSnap = await getDocs(collection(db, 'users', uid, 'favorites'));
        favSnap.forEach((d) => batch.delete(d.ref));
        const projSnap = await getDocs(collection(db, 'users', uid, 'projects'));
        projSnap.forEach((d) => batch.delete(d.ref));
        const recSnap = await getDocs(collection(db, 'users', uid, 'recentTools'));
        recSnap.forEach((d) => batch.delete(d.ref));
        batch.delete(doc(db, 'users', uid, 'private', 'info'));
        batch.delete(doc(db, 'users', uid));
        await batch.commit();
        await signOutUser();
        showToast('Cloud workspace records deleted.', 'success');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
      }
    } else {
      localStorage.removeItem(LOCAL_FAV_KEY);
      localStorage.removeItem(LOCAL_PROJ_KEY);
      localStorage.removeItem(LOCAL_RECENT_KEY);
      localStorage.removeItem(LOCAL_HIST_KEY);
      localStorage.removeItem(LOCAL_AI_KEY);
      setFavorites([]);
      setProjects([]);
      setRecentTools([]);
      setHistoryOptInState(false);
      showToast('Local workspace data cleared.', 'success');
    }
  }, [user, showToast]);

  return (
    <WorkspaceContext.Provider
      value={{
        user,
        authReady,
        isAdmin: isAdminUser(user),
        profile,
        privateInfo,
        favorites,
        projects,
        recentTools,
        theme,
        historyOptIn,
        billingStatus,
        toast,
        showToast,
        toggleTheme,
        setHistoryOptIn,
        toggleFavorite,
        recordRecentTool,
        saveProject,
        deleteProject,
        incrementAiUsage,
        login,
        logout,
        exportAccountData,
        deleteAllUserData,
        refreshBillingStatus,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
