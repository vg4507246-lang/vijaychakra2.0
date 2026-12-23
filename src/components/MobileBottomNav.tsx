import { Home, LayoutGrid, MessageSquare, Search, User } from 'lucide-react';
import { useRealtime } from '../context/RealtimeContext';
import type { AppRoute } from './Navbar';

export function MobileBottomNav({
  route,
  navigate,
  onOpenSearch,
  isSignedIn,
}: {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  onOpenSearch: () => void;
  isSignedIn: boolean;
}) {
  const { unreadCount } = useRealtime();
  const items: Array<{
    key: string;
    label: string;
    icon: typeof Home;
    active: boolean;
    badge?: number;
    onClick: () => void;
  }> = [
    {
      key: 'home',
      label: 'Home',
      icon: Home,
      active: route.page === 'landing',
      onClick: () => navigate({ page: 'landing' }),
    },
    {
      key: 'explore',
      label: 'Explore',
      icon: LayoutGrid,
      active: route.page === 'tools' || route.page === 'tool',
      onClick: () => navigate({ page: 'tools' }),
    },
    {
      key: 'messages',
      label: 'Chat',
      icon: MessageSquare,
      active: route.page === 'messages',
      badge: unreadCount,
      onClick: () => navigate({ page: 'messages' }),
    },
    {
      key: 'search',
      label: 'Search',
      icon: Search,
      active: false,
      onClick: onOpenSearch,
    },
    {
      key: 'account',
      label: 'Account',
      icon: User,
      active:
        route.page === 'dashboard' ||
        route.page === 'login' ||
        route.page === 'accountSecurity',
      onClick: () => navigate(isSignedIn ? { page: 'dashboard' } : { page: 'login' }),
    },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-[var(--vc-z-bottom-nav)] border-t border-[var(--vc-border)] bg-[var(--vc-bg-elevated)]/95 backdrop-blur-xl safe-pb"
    >
      <div className="grid grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className={`relative min-h-[56px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                item.active ? 'text-[var(--vc-accent)]' : 'text-[var(--vc-text-muted)]'
              }`}
            >
              <span className="relative inline-flex">
                <Icon className="w-5 h-5" aria-hidden="true" />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)] text-[9px] font-bold inline-flex items-center justify-center tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
