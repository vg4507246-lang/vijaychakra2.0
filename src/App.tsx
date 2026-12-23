import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { Navbar, type AppRoute } from './components/Navbar';
import { Footer } from './components/Footer';
import { CookieConsentBanner } from './components/auth/CookieConsentBanner';
import { MobileBottomNav } from './components/MobileBottomNav';
import { CommandPalette } from './components/CommandPalette';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { OfflineIndicator } from './components/OfflineIndicator';
import { IncomingCallModal } from './components/chat/IncomingCallModal';
import { VideoCallOverlay } from './components/chat/VideoCallOverlay';
import { t } from './utils/i18n';
import { LandingPage } from './pages/LandingPage';
import { CatalogPage } from './pages/CatalogPage';
import { ToolWorkspacePage } from './pages/ToolWorkspacePage';
import { DashboardPage } from './pages/DashboardPage';
import { MessagesPage } from './pages/MessagesPage';
import { AssistantPage } from './pages/AssistantPage';
import { PricingPage } from './pages/PricingPage';
import { HelpPage, LegalPage } from './pages/HelpAndLegalPages';
import { LoginPage } from './pages/auth/LoginPage';
import { SignupPage } from './pages/auth/SignupPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { TwoFactorPage } from './pages/auth/TwoFactorPage';
import { LogoutPage } from './pages/auth/LogoutPage';
import { AccountSecurityPage } from './pages/auth/AccountSecurityPage';
import { AuthErrorPage } from './pages/auth/AuthErrorPage';
import { sanitizeCallbackUrl } from './utils/authValidation';

const NOINDEX_PAGES = new Set<AppRoute['page']>([
  'login',
  'signup',
  'forgotPassword',
  'resetPassword',
  'verifyEmail',
  'twoFactor',
  'logout',
  'accountSecurity',
  'authError',
  'messages',
]);

function parseRouteFromPath(pathname: string, search: string): AppRoute | null {
  const params = new URLSearchParams(search);
  const clean = pathname.replace(/\/+$/, '') || '/';

  if (clean === '/login') {
    return { page: 'login', callbackUrl: params.get('callbackUrl') || undefined };
  }
  if (clean === '/signup') return { page: 'signup' };
  if (clean === '/forgot-password') return { page: 'forgotPassword' };
  if (clean === '/reset-password') return { page: 'resetPassword' };
  if (clean === '/verify-email') return { page: 'verifyEmail' };
  if (clean === '/two-factor') return { page: 'twoFactor' };
  if (clean === '/logout') return { page: 'logout' };
  if (clean === '/account/security') return { page: 'accountSecurity' };
  if (clean === '/error') return { page: 'authError', reason: params.get('reason') || undefined };
  if (clean === '/dashboard') return { page: 'dashboard', tab: params.get('tab') || undefined };
  if (clean === '/messages') return { page: 'messages' };
  if (clean === '/admin') return { page: 'dashboard', tab: 'admin' };
  if (clean === '/tools') {
    return {
      page: 'tools',
      category: params.get('category') || undefined,
      query: params.get('q') || undefined,
    };
  }
  if (clean.startsWith('/tool/')) {
    const slug = decodeURIComponent(clean.slice('/tool/'.length));
    if (slug) return { page: 'tool', slug };
  }
  if (clean === '/assistant') return { page: 'assistant' };
  if (clean === '/pricing') return { page: 'pricing' };
  if (clean === '/help') return { page: 'help' };
  if (clean.startsWith('/legal/')) {
    const doc = clean.slice('/legal/'.length) as 'terms' | 'privacy' | 'cookies' | 'acceptable-use' | 'ai-limitations';
    if (['terms', 'privacy', 'cookies', 'acceptable-use', 'ai-limitations'].includes(doc)) {
      return { page: 'legal', doc };
    }
  }
  return null;
}

function parseRouteFromUrl(): AppRoute {
  const fromPath = parseRouteFromPath(window.location.pathname, window.location.search);
  if (fromPath) return fromPath;

  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  const slug = params.get('slug');
  const tab = params.get('tab') || undefined;
  const category = params.get('category') || undefined;
  const query = params.get('q') || undefined;
  const doc = params.get('doc') as 'terms' | 'privacy' | 'cookies' | 'acceptable-use' | 'ai-limitations' | null;

  if (view === 'tool' && slug) return { page: 'tool', slug };
  if (view === 'tools') return { page: 'tools', category, query };
  if (view === 'dashboard') return { page: 'dashboard', tab };
  if (view === 'messages') return { page: 'messages' };
  if (view === 'assistant') return { page: 'assistant' };
  if (view === 'pricing') return { page: 'pricing' };
  if (view === 'help') return { page: 'help' };
  if (view === 'legal' && doc) return { page: 'legal', doc };
  return { page: 'landing' };
}

function routeToUrl(route: AppRoute): string {
  const params = new URLSearchParams();
  switch (route.page) {
    case 'landing':
      return '/';
    case 'tools':
      if (route.category && route.category !== 'all') params.set('category', route.category);
      if (route.query) params.set('q', route.query);
      return params.toString() ? `/tools?${params.toString()}` : '/tools';
    case 'tool':
      return `/tool/${encodeURIComponent(route.slug)}`;
    case 'dashboard':
      if (route.tab === 'admin') return '/admin';
      if (route.tab) params.set('tab', route.tab);
      return params.toString() ? `/dashboard?${params.toString()}` : '/dashboard';
    case 'messages':
      return '/messages';
    case 'assistant':
      return '/assistant';
    case 'pricing':
      return '/pricing';
    case 'help':
      return '/help';
    case 'legal':
      return `/legal/${route.doc}`;
    case 'login': {
      const safe = route.callbackUrl ? sanitizeCallbackUrl(route.callbackUrl, '/dashboard') : '';
      if (safe) params.set('callbackUrl', safe);
      return params.toString() ? `/login?${params.toString()}` : '/login';
    }
    case 'signup':
      return '/signup';
    case 'forgotPassword':
      return '/forgot-password';
    case 'resetPassword':
      return '/reset-password';
    case 'verifyEmail':
      return '/verify-email';
    case 'twoFactor':
      return '/two-factor';
    case 'logout':
      return '/logout';
    case 'accountSecurity':
      return '/account/security';
    case 'authError':
      if (route.reason) params.set('reason', route.reason);
      return params.toString() ? `/error?${params.toString()}` : '/error';
    case 'path':
      return sanitizeCallbackUrl(route.path, '/');
  }
}

function syncRobotsMeta(page: AppRoute['page']) {
  let tag = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!tag) {
    tag = document.createElement('meta');
    tag.name = 'robots';
    document.head.appendChild(tag);
  }
  tag.content = NOINDEX_PAGES.has(page) ? 'noindex, nofollow' : 'index, follow';
}

function AppShell() {
  const { toast, user, isAdmin } = useWorkspace();
  const { authUser, authLoading } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromUrl());
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const isSignedIn = Boolean(user || authUser);

  const navigate = useCallback((next: AppRoute) => {
    let resolved: AppRoute = next;
    if (next.page === 'path') {
      const safe = sanitizeCallbackUrl(next.path, '/');
      const [p, qs = ''] = safe.split('?');
      resolved = parseRouteFromPath(p, qs ? `?${qs}` : '') || { page: 'landing' };
    }
    setRoute(resolved);
    const nextUrl = routeToUrl(resolved);
    window.history.pushState(null, '', nextUrl);
    syncRobotsMeta(resolved.page);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    syncRobotsMeta(route.page);
  }, [route.page]);

  useEffect(() => {
    const onPop = () => setRoute(parseRouteFromUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (!inField && e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const renderPage = () => {
    // Protect /admin route cleanly
    if (route.page === 'dashboard' && route.tab === 'admin') {
      const hasAnyAuth = Boolean(user || authUser);
      const hasAdmin = isAdmin || authUser?.role === 'admin';
      if (!authLoading && !hasAnyAuth) {
        return <LoginPage navigate={navigate} />;
      }
      if (!authLoading && hasAnyAuth && !hasAdmin) {
        return <AuthErrorPage navigate={navigate} reason="forbidden" />;
      }
    }

    switch (route.page) {
      case 'landing':
        return <LandingPage navigate={navigate} />;
      case 'tools':
        return <CatalogPage initialCategory={route.category} initialQuery={route.query} navigate={navigate} />;
      case 'tool':
        return <ToolWorkspacePage slug={route.slug} navigate={navigate} />;
      case 'dashboard':
        return <DashboardPage initialTab={route.tab} navigate={navigate} />;
      case 'messages':
        return <MessagesPage navigate={navigate} />;
      case 'assistant':
        return <AssistantPage navigate={navigate} />;
      case 'pricing':
        return <PricingPage navigate={navigate} />;
      case 'help':
        return <HelpPage navigate={navigate} />;
      case 'legal':
        return <LegalPage docId={route.doc} navigate={navigate} />;
      case 'login':
        return <LoginPage navigate={navigate} />;
      case 'signup':
        return <SignupPage navigate={navigate} />;
      case 'forgotPassword':
        return <ForgotPasswordPage navigate={navigate} />;
      case 'resetPassword':
        return <ResetPasswordPage navigate={navigate} />;
      case 'verifyEmail':
        return <VerifyEmailPage navigate={navigate} />;
      case 'twoFactor':
        return <TwoFactorPage navigate={navigate} />;
      case 'logout':
        return <LogoutPage navigate={navigate} />;
      case 'accountSecurity':
        return <AccountSecurityPage navigate={navigate} />;
      case 'authError':
        return <AuthErrorPage navigate={navigate} reason={route.reason} />;
      case 'path':
        return <LandingPage navigate={navigate} />;
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--vc-bg)] text-[var(--vc-text)] pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:pb-0">
      <a href="#main-content" className="skip-to-content">
        {t('skipToContent')}
      </a>
      <Navbar
        route={route}
        navigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <OfflineIndicator />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {renderPage()}
      </main>
      <Footer navigate={navigate} />
      <CookieConsentBanner navigate={navigate} />
      <MobileBottomNav
        route={route}
        navigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
        isSignedIn={isSignedIn}
      />
      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        navigate={navigate}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <IncomingCallModal />
      <VideoCallOverlay />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-5 right-4 z-[var(--vc-z-toast)] px-4 py-2.5 rounded-xl border text-xs font-medium shadow-[var(--vc-shadow-lg)] backdrop-blur-md ${
            toast.tone === 'error'
              ? 'bg-rose-950/95 border-rose-500/50 text-rose-100'
              : toast.tone === 'success'
                ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100'
                : 'bg-[#0B101A]/95 border-white/15 text-zinc-100'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceProvider>
        <AuthProvider>
          <RealtimeProvider>
            <AppShell />
          </RealtimeProvider>
        </AuthProvider>
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}
