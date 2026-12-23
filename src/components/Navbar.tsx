import { useEffect, useRef, useState } from 'react';
import {
  Menu,
  X,
  Search,
  ChevronDown,
  Sun,
  Moon,
  Keyboard,
  User,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { TOOL_CATALOG_COUNTS, TOOL_CATEGORIES } from '../data/toolRegistry';
import { PWAInstallButton } from './PWAInstallButton';

export type AppRoute =
  | { page: 'landing' }
  | { page: 'tools'; category?: string; query?: string }
  | { page: 'tool'; slug: string }
  | { page: 'dashboard'; tab?: string }
  | { page: 'messages' }
  | { page: 'assistant' }
  | { page: 'pricing' }
  | { page: 'help' }
  | { page: 'legal'; doc: 'terms' | 'privacy' | 'cookies' | 'acceptable-use' | 'ai-limitations' }
  | { page: 'login'; callbackUrl?: string }
  | { page: 'signup' }
  | { page: 'forgotPassword' }
  | { page: 'resetPassword' }
  | { page: 'verifyEmail' }
  | { page: 'twoFactor' }
  | { page: 'logout' }
  | { page: 'accountSecurity' }
  | { page: 'authError'; reason?: string }
  | { page: 'path'; path: string };

export function Navbar({
  route,
  navigate,
  onOpenSearch,
  onOpenShortcuts,
}: {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  onOpenSearch: () => void;
  onOpenShortcuts: () => void;
}) {
  const { user, theme, toggleTheme } = useWorkspace();
  const { authUser } = useAuth();
  const { unreadCount } = useRealtime();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const megaRef = useRef<HTMLDivElement>(null);

  const isSignedIn = Boolean(user || authUser);

  useEffect(() => {
    if (!megaOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMegaOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (megaRef.current && !megaRef.current.contains(e.target as Node)) {
        setMegaOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [megaOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const handleNav = (target: AppRoute) => {
    setDrawerOpen(false);
    setMegaOpen(false);
    navigate(target);
  };

  const navItems: Array<{ label: string; target: AppRoute; active: boolean; badge?: number }> = [
    { label: 'Dashboard', target: { page: 'dashboard' }, active: route.page === 'dashboard' },
    { label: 'Messages', target: { page: 'messages' }, active: route.page === 'messages', badge: unreadCount },
    { label: 'Assistant', target: { page: 'assistant' }, active: route.page === 'assistant' },
    { label: 'Pricing', target: { page: 'pricing' }, active: route.page === 'pricing' },
    { label: 'Help', target: { page: 'help' }, active: route.page === 'help' },
  ];

  return (
    <>
      <header className="sticky top-0 z-[var(--vc-z-header)] h-16 border-b border-[var(--vc-border)] bg-[var(--vc-bg)]/92 backdrop-blur-xl safe-pt">
        <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNav({ page: 'landing' })}
              className="inline-flex items-center gap-2 min-h-[44px] text-lg font-bold font-display tracking-tight text-[var(--vc-text)] whitespace-nowrap shrink-0 cursor-pointer rounded-md"
            >
              <img src="/icon.svg" alt="" width={24} height={24} className="w-6 h-6 rounded-md shrink-0" />
              <span>VijayChakra</span>
            </button>
          </div>

          {/* Zone 2: Desktop Navigation with Categories Mega-Menu */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-5">
            <div ref={megaRef} className="relative">
              <button
                type="button"
                aria-expanded={megaOpen}
                onClick={() => setMegaOpen((o) => !o)}
                className={`inline-flex items-center gap-1 min-h-[40px] text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  route.page === 'tools' || route.page === 'tool'
                    ? 'text-[var(--vc-accent)]'
                    : 'text-[var(--vc-text-muted)] hover:text-[var(--vc-text)]'
                }`}
              >
                <span>Categories</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${megaOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>

              {megaOpen && (
                <div className="absolute left-0 top-full mt-2 w-[660px] rounded-2xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] shadow-[var(--vc-shadow-lg)] p-5 z-50">
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--vc-border)]">
                    <span className="text-xs font-semibold text-[var(--vc-text)] tabular-nums">
                      All {TOOL_CATEGORIES.length} Categories · {TOOL_CATALOG_COUNTS.total.toLocaleString()} Tools
                    </span>
                    <button
                      type="button"
                      onClick={() => handleNav({ page: 'tools', category: 'all' })}
                      className="text-xs font-medium text-[var(--vc-accent)] hover:underline underline-offset-4 cursor-pointer"
                    >
                      Explore full catalog →
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {TOOL_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleNav({ page: 'tools', category: cat.id })}
                        className="text-left px-3 py-2 rounded-lg hover:bg-[var(--vc-bg-subtle)] transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-medium text-[var(--vc-text)] truncate">{cat.name}</div>
                        <div className="text-[11px] text-[var(--vc-text-subtle)] tabular-nums">
                          {TOOL_CATALOG_COUNTS.byCategory[cat.id] || 0} tools
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                aria-current={item.active ? 'page' : undefined}
                onClick={() => handleNav(item.target)}
                className={`inline-flex items-center gap-1.5 min-h-[40px] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  item.active
                    ? 'text-[var(--vc-accent)]'
                    : 'text-[var(--vc-text-muted)] hover:text-[var(--vc-text)] hover:underline underline-offset-4'
                }`}
              >
                <span>{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)] text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </button>
            ))}
          </nav>

          {/* Zone 3: Persistent Search, Theme, Shortcuts, Account */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop persistent search trigger */}
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search tools (Command+K)"
              className="hidden md:inline-flex items-center gap-2 min-h-[40px] px-3 rounded-lg border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] hover:border-[var(--vc-border-strong)] text-xs text-[var(--vc-text-muted)] cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Search 1,000 tools…</span>
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--vc-bg-subtle)] font-mono text-[10px] text-[var(--vc-text-subtle)]">⌘K</kbd>
            </button>

            {/* Mobile search icon */}
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search tools"
              className="md:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
            >
              <Search className="w-5 h-5" />
            </button>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={() => void toggleTheme()}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[var(--vc-text-muted)] hover:text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Desktop shortcuts help */}
            <button
              type="button"
              onClick={onOpenShortcuts}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              className="hidden lg:inline-flex min-w-[40px] min-h-[40px] items-center justify-center rounded-lg text-[var(--vc-text-muted)] hover:text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
            >
              <Keyboard className="w-4 h-4" />
            </button>

            <div className="hidden xl:block">
              <PWAInstallButton compact />
            </div>

            {/* Desktop account / sign-in button */}
            <button
              type="button"
              onClick={() => handleNav(isSignedIn ? { page: 'dashboard' } : { page: 'login' })}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 text-xs font-semibold rounded-lg bg-[var(--vc-accent)] hover:bg-[var(--vc-accent-hover)] text-[var(--vc-accent-contrast)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSignedIn ? 'Workspace' : 'Sign in'}</span>
            </button>

            {/* Mobile slide-over menu & categories drawer button */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open categories and menu"
              aria-expanded={drawerOpen}
              className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Slide-over Category & Menu Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[var(--vc-z-drawer)] bg-black/65 backdrop-blur-sm flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Categories and navigation menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside className="w-full max-w-xs h-[100dvh] bg-[var(--vc-bg-elevated)] border-l border-[var(--vc-border-strong)] flex flex-col shadow-[var(--vc-shadow-lg)]">
            <div className="h-16 px-5 border-b border-[var(--vc-border)] flex items-center justify-between shrink-0">
              <span className="text-sm font-bold font-display text-[var(--vc-text)]">Menu &amp; Categories</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close drawer"
                className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-lg text-[var(--vc-text-muted)] hover:text-[var(--vc-text)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-6 safe-pb">
              <div className="space-y-1">
                {[
                  { label: 'Explore All 1,000 Tools', target: { page: 'tools' } as AppRoute },
                  ...navItems,
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleNav(item.target)}
                    className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-medium text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleNav(isSignedIn ? { page: 'dashboard' } : { page: 'login' })}
                  className="w-full min-h-[44px] mt-2 px-4 rounded-lg text-center text-sm font-semibold bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)] cursor-pointer"
                >
                  {isSignedIn ? 'Open Workspace' : 'Sign in'}
                </button>
                <div className="pt-2">
                  <PWAInstallButton />
                </div>
              </div>

              <div className="space-y-2 border-t border-[var(--vc-border)] pt-4">
                <div className="px-3 text-xs font-semibold text-[var(--vc-text-muted)]">
                  All {TOOL_CATEGORIES.length} Categories
                </div>
                <div className="space-y-0.5">
                  {TOOL_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleNav({ page: 'tools', category: cat.id })}
                      className="w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between text-left text-sm text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
                    >
                      <span className="truncate">{cat.name}</span>
                      <span className="text-xs text-[var(--vc-text-subtle)] tabular-nums shrink-0 ml-2">
                        {TOOL_CATALOG_COUNTS.byCategory[cat.id] || 0}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
