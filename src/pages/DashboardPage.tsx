import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Star,
  FolderKanban,
  Gauge,
  CreditCard,
  Shield,
  SlidersHorizontal,
  Plus,
  Trash2,
  Download,
  ArrowRight,
  LogIn,
  LogOut,
  AlertCircle,
  Sun,
  Moon,
  ExternalLink,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useWorkspace, type SavedProjectRecord } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { TOOL_REGISTRY, STATUS_LABELS, getToolBySlug, getCategoryName } from '../data/toolRegistry';
import { PRICING_PLANS } from '../data/plans';
import { downloadTextFile } from '../utils/browser';
import type { AppRoute } from '../components/Navbar';

type DashTab = 'overview' | 'favorites' | 'projects' | 'usage' | 'billing' | 'account' | 'admin';

export function DashboardPage({
  initialTab = 'overview',
  navigate,
}: {
  initialTab?: string;
  navigate: (next: AppRoute) => void;
}) {
  const {
    user,
    isAdmin,
    profile,
    privateInfo,
    favorites,
    projects,
    recentTools,
    theme,
    historyOptIn,
    billingStatus,
    toggleTheme,
    setHistoryOptIn,
    toggleFavorite,
    saveProject,
    deleteProject,
    login,
    exportAccountData,
    deleteAllUserData,
    showToast,
  } = useWorkspace();
  const { authUser } = useAuth();
  const isSignedIn = Boolean(user || authUser);
  const isEffectiveAdmin = isAdmin || authUser?.role === 'admin';

  const [tab, setTab] = useState<DashTab>((initialTab as DashTab) || 'overview');
  useEffect(() => {
    setTab((initialTab as DashTab) || 'overview');
  }, [initialTab]);
  const [projectSearch, setProjectSearch] = useState('');
  const [editingProj, setEditingProj] = useState<{
    id?: string;
    title: string;
    toolSlug: string;
    summary: string;
    content: string;
  } | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [checkoutBanner, setCheckoutBanner] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [tickets, setTickets] = useState<Array<{ id: string; subject: string; email: string; status: string }>>([]);
  const [adminQuery, setAdminQuery] = useState('');
  const [adminPage, setAdminPage] = useState(1);

  // Check return URL params from Stripe checkout
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkoutState = params.get('checkout');
    const sessionId = params.get('session_id');
    if (checkoutState === 'success' && sessionId) {
      fetch(`/api/billing/session/${encodeURIComponent(sessionId)}`)
        .then((r) => r.json())
        .then((d: { paymentStatus?: string; planTier?: string }) => {
          setCheckoutBanner(
            d.paymentStatus === 'paid'
              ? `Stripe verified payment for ${d.planTier || 'subscription'}. Webhook updates account billing state.`
              : 'Returned from Stripe checkout. Payment confirmation pending.',
          );
        })
        .catch(() => setCheckoutBanner('Returned from Stripe checkout.'));
    }
  }, []);

  useEffect(() => {
    if (tab === 'admin' && isAdmin) {
      const q = query(collection(db, 'supportTickets'), limit(25));
      getDocs(q)
        .then((snap) => {
          setTickets(
            snap.docs.map((d) => ({
              id: d.id,
              subject: String(d.data().subject || 'Support request'),
              email: String(d.data().email || ''),
              status: String(d.data().status || 'open'),
            })),
          );
        })
        .catch(() => setTickets([]));
    }
  }, [tab, isAdmin]);

  const currentPlanId = profile?.planTier || 'free';
  const currentPlan = PRICING_PLANS.find((p) => p.id === currentPlanId) || PRICING_PLANS[0];
  const aiUsed = profile?.aiRequestsUsed || 0;
  const aiPct = Math.min(100, Math.round((aiUsed / Math.max(1, currentPlan.aiQuotaNumber)) * 100));

  const sidebarItems: Array<{ id: DashTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'favorites', label: 'Favorites', icon: <Star className="w-4 h-4" /> },
    { id: 'projects', label: 'Saved Projects', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'usage', label: 'Usage & Credits', icon: <Gauge className="w-4 h-4" /> },
    { id: 'billing', label: 'Billing & Stripe', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'account', label: 'Account & Privacy', icon: <Shield className="w-4 h-4" /> },
    ...(isEffectiveAdmin ? [{ id: 'admin' as const, label: 'Admin Panel', icon: <SlidersHorizontal className="w-4 h-4" /> }] : []),
  ];

  const favoriteTools = favorites.map((slug) => getToolBySlug(slug)).filter(Boolean);
  const filteredProjects = projects.filter(
    (p) =>
      p.title.toLowerCase().includes(projectSearch.trim().toLowerCase()) ||
      p.toolSlug.toLowerCase().includes(projectSearch.trim().toLowerCase()),
  );

  const openStripePortal = async () => {
    if (!privateInfo?.stripeCustomerId) {
      showToast('No active Stripe customer ID is attached to this account yet.', 'info');
      return;
    }
    setPortalLoading(true);
    try {
      const res = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerId: privateInfo.stripeCustomerId }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (res.ok && data.url) {
        window.location.assign(data.url);
      } else {
        showToast(data.error || 'Unable to open billing portal.', 'error');
      }
    } catch {
      showToast('Failed to reach billing portal endpoint.', 'error');
    } finally {
      setPortalLoading(false);
    }
  };

  const handleSaveProjectForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProj || !editingProj.title.trim()) return;
    await saveProject({
      id: editingProj.id,
      title: editingProj.title,
      toolSlug: editingProj.toolSlug,
      summary: editingProj.summary,
      content: editingProj.content,
    });
    setEditingProj(null);
  };

  const startEdit = (p: SavedProjectRecord) => {
    setEditingProj({
      id: p.id,
      title: p.title,
      toolSlug: p.toolSlug,
      summary: p.summary || '',
      content: p.content,
    });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8">
      <div className="grid lg:grid-cols-[248px_1fr] gap-8 items-start">
        {/* Sidebar Navigation */}
        <aside className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-4 space-y-5 lg:sticky lg:top-24">
          <div className="px-2 pb-4 border-b border-slate-100 dark:border-zinc-800">
            <div className="text-sm font-semibold font-display text-zinc-900 dark:text-white truncate">
              {user ? profile?.displayName || user.displayName || 'Workspace User' : authUser ? authUser.name : 'Guest Preview'}
            </div>
            <div className="text-xs text-zinc-500 truncate mt-0.5">
              {user ? privateInfo?.email || user.email : authUser ? authUser.email : 'Local browser storage'}
            </div>
          </div>

          <nav aria-label="Dashboard sections" className="space-y-1">
            {sidebarItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-sky-300 text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 space-y-2">
            <button
              type="button"
              onClick={() => navigate({ page: 'accountSecurity' })}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" /> Security &amp; 2FA
            </button>
            {isSignedIn ? (
              <button
                type="button"
                onClick={() => navigate({ page: 'logout' })}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate({ page: 'login', callbackUrl: '/dashboard' })}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" /> Sign in
              </button>
            )}
          </div>
        </aside>

        {/* Main Viewport */}
        <main className="space-y-8 min-w-0">
          {/* Breadcrumb Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800">
            <div>
              <div className="text-xs text-zinc-500">Workspace / {sidebarItems.find((i) => i.id === tab)?.label}</div>
              <h1 className="text-2xl font-bold font-display text-zinc-900 dark:text-white mt-0.5">
                {sidebarItems.find((i) => i.id === tab)?.label}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate({ page: 'tools' })}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Explore Tools
              </button>
              <button
                type="button"
                onClick={() =>
                  setEditingProj({
                    title: '',
                    toolSlug: 'markdown-editor',
                    summary: '',
                    content: '',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> New Project
              </button>
            </div>
          </div>

          {checkoutBanner && (
            <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300">
              {checkoutBanner}
            </div>
          )}

          {/* OVERVIEW TAB */}
          {tab === 'overview' && (
            <div className="space-y-8">
              {!isSignedIn && (
                <div className="rounded-xl border border-sky-400/35 bg-sky-400/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold font-display text-zinc-900 dark:text-white">
                      Sync your workspace across devices
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      Sign in with email and password or Google to sync favorites, drafts, and billing status. Native tools work locally while signed out.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'login', callbackUrl: '/dashboard' })}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      onClick={login}
                      className="px-3.5 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-white/15 text-zinc-800 dark:text-zinc-200 cursor-pointer"
                    >
                      Google
                    </button>
                  </div>
                </div>
              )}
              {authUser && !authUser.emailVerified && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
                  <span>Please verify your email address to unlock account export, billing management, and full security controls.</span>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'verifyEmail' })}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-medium whitespace-nowrap cursor-pointer"
                  >
                    Verify email
                  </button>
                </div>
              )}

              {/* 4-column tabular KPI row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-5">
                  <div className="text-xs text-zinc-500">Current Plan</div>
                  <div className="text-2xl font-bold font-display text-zinc-900 dark:text-white mt-1 capitalize">{currentPlan.name}</div>
                </div>
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-5">
                  <div className="text-xs text-zinc-500">Pinned Favorites</div>
                  <div className="text-2xl font-bold font-display text-zinc-900 dark:text-white mt-1">{favorites.length}</div>
                </div>
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-5">
                  <div className="text-xs text-zinc-500">Saved Projects</div>
                  <div className="text-2xl font-bold font-display text-zinc-900 dark:text-white mt-1">{projects.length}</div>
                </div>
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-5">
                  <div className="text-xs text-zinc-500">AI Credits Used</div>
                  <div className="text-2xl font-bold font-display text-zinc-900 dark:text-white mt-1">
                    {aiUsed} <span className="text-xs font-normal text-zinc-500">/ {currentPlan.aiQuotaNumber}</span>
                  </div>
                </div>
              </div>

              {/* Quick Launch Favorites */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold font-display text-zinc-900 dark:text-white">Quick Launch Favorites</h2>
                  <button type="button" onClick={() => setTab('favorites')} className="text-xs text-sky-700 dark:text-sky-300 cursor-pointer">
                    Manage →
                  </button>
                </div>
                {favoriteTools.length === 0 ? (
                  <p className="text-xs text-zinc-500">No favorite tools pinned yet. Visit Explore Tools to star your essentials.</p>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {favoriteTools.slice(0, 6).map((tool) => (
                      <button
                        key={tool!.id}
                        type="button"
                        onClick={() => navigate({ page: 'tool', slug: tool!.slug })}
                        className="text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] hover:border-sky-400/60 p-4 space-y-1.5 transition-colors cursor-pointer"
                      >
                        <div className="text-xs text-zinc-500">{STATUS_LABELS[tool!.status]} · {getCategoryName(tool!.category)}</div>
                        <div className="text-sm font-semibold font-display text-zinc-900 dark:text-white">{tool!.name}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Tools (Opt-in) */}
              <div className="space-y-3">
                <h2 className="text-base font-semibold font-display text-zinc-900 dark:text-white">Recent Tools (Opt-In)</h2>
                {!historyOptIn ? (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-zinc-500">
                      Tool history is off by default for privacy. Opt in to remember tool slugs you opened recently (inputs are never saved).
                    </p>
                    <button
                      type="button"
                      onClick={() => setHistoryOptIn(true)}
                      className="px-3.5 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 shrink-0 cursor-pointer"
                    >
                      Enable History
                    </button>
                  </div>
                ) : recentTools.length === 0 ? (
                  <p className="text-xs text-zinc-500">Open any tool to record it here.</p>
                ) : (
                  <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12]">
                    {recentTools.slice(0, 5).map((rec) => {
                      const t = getToolBySlug(rec.toolSlug);
                      if (!t) return null;
                      return (
                        <button
                          key={rec.toolSlug}
                          type="button"
                          onClick={() => navigate({ page: 'tool', slug: t.slug })}
                          className="w-full px-4 py-3 flex items-center justify-between text-xs hover:bg-zinc-50 dark:hover:bg-zinc-900/60 cursor-pointer"
                        >
                          <span className="font-medium text-zinc-900 dark:text-white">{t.name}</span>
                          <span className="text-zinc-500 font-mono tabular-nums">
                            {new Date(rec.lastUsedAt).toLocaleDateString()}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* FAVORITES TAB */}
          {tab === 'favorites' && (
            <div className="space-y-4">
              {favoriteTools.length === 0 ? (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-10 text-center space-y-3">
                  <p className="text-sm text-zinc-500">You have not pinned any tools yet.</p>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'tools' })}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-sky-300 text-zinc-950 cursor-pointer"
                  >
                    Browse Tools
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12]">
                  {favoriteTools.map((tool) => (
                    <div key={tool!.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold font-display text-zinc-900 dark:text-white">{tool!.name}</div>
                        <div className="text-xs text-zinc-500">{STATUS_LABELS[tool!.status]} · {getCategoryName(tool!.category)}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => toggleFavorite(tool!.slug)}
                          className="text-xs text-zinc-500 hover:text-rose-500 cursor-pointer"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate({ page: 'tool', slug: tool!.slug })}
                          className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-300 cursor-pointer"
                        >
                          Open <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SAVED PROJECTS TAB */}
          {tab === 'projects' && (
            <div className="space-y-4">
              <input
                type="text"
                aria-label="Search saved projects"
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.target.value)}
                placeholder="Search saved projects..."
                className="w-full max-w-sm px-4 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-900 dark:text-white"
              />
              {filteredProjects.length === 0 ? (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-10 text-center text-xs text-zinc-500">
                  No saved projects match your filter. Click “New Project” to create one.
                </div>
              ) : (
                <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] divide-y divide-zinc-200 dark:divide-zinc-800">
                  {filteredProjects.map((proj) => (
                    <div key={proj.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="text-sm font-semibold font-display text-zinc-900 dark:text-white truncate">{proj.title}</div>
                        <div className="text-xs text-zinc-500">
                          {getToolBySlug(proj.toolSlug)?.name || proj.toolSlug} · Updated {new Date(proj.updatedAt).toLocaleDateString()}
                        </div>
                        {proj.summary && <p className="text-xs text-zinc-400 truncate">{proj.summary}</p>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(proj)}
                          className="px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadTextFile(`${proj.title.toLowerCase().replace(/\s+/g, '-')}.txt`, proj.content)}
                          className="p-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                          aria-label={`Download ${proj.title}`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteProject(proj.id)}
                          className="p-1.5 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          aria-label={`Delete ${proj.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* USAGE TAB */}
          {tab === 'usage' && (
            <div className="space-y-6 max-w-2xl">
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold font-display text-zinc-900 dark:text-white">Monthly AI Request Quota</span>
                  <span className="font-mono tabular-nums text-zinc-500">
                    {aiUsed} / {currentPlan.aiQuotaNumber}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div className="h-full bg-sky-300 transition-all" style={{ width: `${aiPct}%` }} />
                </div>
                <p className="text-xs text-zinc-500">
                  Native browser utilities do not consume AI credits and remain unlimited across all plans.
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-2 text-xs text-zinc-600 dark:text-zinc-400">
                <div className="font-semibold text-zinc-900 dark:text-white text-sm font-display">Saved Projects Capacity</div>
                <p className="tabular-nums">{projects.length} stored of {currentPlan.savedProjectsLimit}.</p>
              </div>
            </div>
          )}

          {/* BILLING & STRIPE TAB */}
          {tab === 'billing' && (
            <div className="space-y-6 max-w-3xl">
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-zinc-500">Active Subscription</div>
                  <div className="text-xl font-bold font-display text-zinc-900 dark:text-white capitalize">{currentPlan.name} Plan</div>
                  <div className="text-xs text-zinc-500">
                    Billing status: {privateInfo?.billingStatus || 'none'} · {currentPlan.aiMonthlyQuota}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'pricing' })}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
                  >
                    Change Plan
                  </button>
                  <button
                    type="button"
                    disabled={portalLoading}
                    onClick={openStripePortal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 cursor-pointer"
                  >
                    Manage in Stripe <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/20 p-5 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold">
                    Stripe Integration: {billingStatus.stripeConfigured ? 'Active on Server' : 'Awaiting Secret Keys'}
                  </div>
                  <p className="leading-relaxed opacity-90">
                    {billingStatus.stripeConfigured
                      ? `Webhook endpoint ready (${billingStatus.webhookConfigured ? 'signature secret configured' : 'set STRIPE_WEBHOOK_SECRET to verify webhooks'}).`
                      : 'Routes /api/billing/checkout, /api/billing/portal, and /api/billing/webhook are implemented. Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Settings > Secrets to enable live charges.'}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-3">
                <h2 className="text-sm font-semibold font-display text-zinc-900 dark:text-white">Invoices &amp; Receipts</h2>
                <p className="text-xs text-zinc-500">
                  No completed Stripe invoices recorded for this account yet. Once you subscribe through Stripe Checkout, receipts appear in your Stripe Customer Portal.
                </p>
              </div>
            </div>
          )}

          {/* ACCOUNT & PRIVACY TAB */}
          {tab === 'account' && (
            <div className="space-y-6 max-w-2xl">
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-4">
                <h2 className="text-sm font-semibold font-display text-zinc-900 dark:text-white">Preferences &amp; Privacy</h2>
                <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-zinc-800">
                  <div>
                    <div className="text-xs font-medium text-zinc-900 dark:text-white">Appearance</div>
                    <div className="text-xs text-zinc-500">Switch between dark-first and light workspace modes.</div>
                  </div>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 cursor-pointer"
                  >
                    {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                    {theme === 'dark' ? 'Light' : 'Dark'}
                  </button>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div>
                    <div className="text-xs font-medium text-zinc-900 dark:text-white">Opt-in Tool History</div>
                    <div className="text-xs text-zinc-500">Records tool names &amp; timestamps only — never tool inputs or passwords.</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHistoryOptIn(!historyOptIn)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                      historyOptIn
                        ? 'border-sky-400 bg-sky-300 text-zinc-950'
                        : 'border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {historyOptIn ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-4">
                <h2 className="text-sm font-semibold font-display text-zinc-900 dark:text-white">Data Portability &amp; Deletion</h2>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      downloadTextFile('vijaychakra-account-export.json', exportAccountData(), 'application/json');
                      showToast('Downloaded JSON account export.', 'success');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export My Data (JSON)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Account Data
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ADMIN PANEL (RBAC-Gated) */}
          {tab === 'admin' && isEffectiveAdmin && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] overflow-hidden">
                {(() => {
                  const q = adminQuery.trim().toLowerCase();
                  const filteredRegistry = q
                    ? TOOL_REGISTRY.filter(
                        (t) =>
                          t.name.toLowerCase().includes(q) ||
                          t.slug.toLowerCase().includes(q) ||
                          getCategoryName(t.category).toLowerCase().includes(q) ||
                          t.status.toLowerCase().includes(q),
                      )
                    : TOOL_REGISTRY;
                  const pageSize = 25;
                  const totalAdminPages = Math.max(1, Math.ceil(filteredRegistry.length / pageSize));
                  const safeAdminPage = Math.min(adminPage, totalAdminPages);
                  const adminRows = filteredRegistry.slice((safeAdminPage - 1) * pageSize, safeAdminPage * pageSize);
                  return (
                    <>
                      <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <h2 className="text-sm font-semibold font-display text-zinc-900 dark:text-white tabular-nums">
                          Tool Registry Overview ({filteredRegistry.length.toLocaleString()} of {TOOL_REGISTRY.length.toLocaleString()})
                        </h2>
                        <input
                          type="text"
                          aria-label="Filter registry overview"
                          value={adminQuery}
                          onChange={(e) => {
                            setAdminQuery(e.target.value);
                            setAdminPage(1);
                          }}
                          placeholder="Filter tools..."
                          className="px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-white sm:w-56"
                        />
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs min-w-[560px]">
                          <thead className="border-b border-zinc-100 dark:border-zinc-800 text-zinc-500">
                            <tr>
                              <th className="py-2.5 px-5 font-medium">Tool</th>
                              <th className="py-2.5 px-5 font-medium">Category</th>
                              <th className="py-2.5 px-5 font-medium">Status</th>
                              <th className="py-2.5 px-5 font-medium">Phase</th>
                              <th className="py-2.5 px-5 font-medium">Tier</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                            {adminRows.map((t) => (
                              <tr key={t.id}>
                                <td className="py-2.5 px-5 font-medium text-zinc-900 dark:text-white">{t.name}</td>
                                <td className="py-2.5 px-5 text-zinc-500">{getCategoryName(t.category)}</td>
                                <td className="py-2.5 px-5 text-zinc-600 dark:text-zinc-300">
                                  {STATUS_LABELS[t.status]}
                                  {!t.enabled && t.plannedStatus ? ` (planned: ${STATUS_LABELS[t.plannedStatus]})` : ''}
                                </td>
                                <td className="py-2.5 px-5 text-zinc-500 tabular-nums">{t.buildPhase ? `P${t.buildPhase}` : '—'}</td>
                                <td className="py-2.5 px-5 text-zinc-500 capitalize">{t.accessTier}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {totalAdminPages > 1 && (
                        <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 tabular-nums">
                          <span>
                            Page {safeAdminPage} of {totalAdminPages}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={safeAdminPage <= 1}
                              onClick={() => setAdminPage((p) => Math.max(1, p - 1))}
                              className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
                            >
                              Prev
                            </button>
                            <button
                              type="button"
                              disabled={safeAdminPage >= totalAdminPages}
                              onClick={() => setAdminPage((p) => Math.min(totalAdminPages, p + 1))}
                              className="px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
                            >
                              Next
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-5 space-y-3">
                <h2 className="text-sm font-semibold font-display text-zinc-900 dark:text-white">Recent Support Tickets</h2>
                {tickets.length === 0 ? (
                  <p className="text-xs text-zinc-500">No support tickets submitted yet.</p>
                ) : (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                    {tickets.map((tk) => (
                      <div key={tk.id} className="py-2.5 flex justify-between gap-4">
                        <span className="font-medium text-zinc-900 dark:text-white">{tk.subject}</span>
                        <span className="text-zinc-500">{tk.email} · {tk.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Create / Edit Project Modal */}
      {editingProj && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveProjectForm}
            className="max-w-lg w-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-4 shadow-2xl"
          >
            <h2 className="text-lg font-semibold font-display text-zinc-900 dark:text-white">
              {editingProj.id ? 'Edit Saved Project' : 'New Saved Project'}
            </h2>
            <label className="block space-y-1 text-xs text-zinc-500">
              Title
              <input
                required
                maxLength={160}
                value={editingProj.title}
                onChange={(e) => setEditingProj({ ...editingProj, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-500">
              Associated Tool
              <select
                value={editingProj.toolSlug}
                onChange={(e) => setEditingProj({ ...editingProj, toolSlug: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white"
              >
                {TOOL_REGISTRY.filter((t) => t.enabled).map((t) => (
                  <option key={t.slug} value={t.slug}>{t.name}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs text-zinc-500">
              Summary (Optional)
              <input
                maxLength={320}
                value={editingProj.summary}
                onChange={(e) => setEditingProj({ ...editingProj, summary: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-sm text-zinc-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1 text-xs text-zinc-500">
              Content
              <textarea
                rows={6}
                maxLength={20000}
                value={editingProj.content}
                onChange={(e) => setEditingProj({ ...editingProj, content: e.target.value })}
                className="w-full px-3 py-2 font-mono text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-white"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProj(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
              >
                Save Project
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Account Data Deletion Modal */}
      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="max-w-md w-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] p-6 space-y-4 shadow-2xl">
            <h2 className="text-lg font-semibold font-display text-zinc-900 dark:text-white">
              Delete all workspace data?
            </h2>
            <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              This removes your favorites, saved projects, and recent tool history {user ? 'from Firestore and signs you out' : 'from local browser storage'}. Consider exporting a JSON backup first.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmDeleteOpen(false);
                  await deleteAllUserData();
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
