import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  ArrowRight,
  Clock,
  Sun,
  Moon,
  LayoutGrid,
  Star,
  Keyboard,
  Home,
} from 'lucide-react';
import {
  TOOL_REGISTRY,
  STATUS_LABELS,
  getCategoryName,
} from '../data/toolRegistry';
import {
  fuzzySearchAndFilterTools,
  loadRecentSearches,
  saveRecentSearch,
} from '../utils/fuzzySearch';
import { useWorkspace } from '../context/WorkspaceContext';
import type { AppRoute } from './Navbar';

type PaletteItem = {
  id: string;
  label: string;
  subtitle: string;
  kind: 'tool' | 'action';
  action: () => void;
};

const QUICK_SUGGESTIONS = ['json', 'gst', 'pdf', 'password', 'qr code', 'image resize'];

export function CommandPalette({
  open,
  onClose,
  navigate,
  onOpenShortcuts,
}: {
  open: boolean;
  onClose: () => void;
  navigate: (next: AppRoute) => void;
  onOpenShortcuts: () => void;
}) {
  const { theme, toggleTheme } = useWorkspace();
  const [rawQuery, setRawQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setRecentSearches(loadRecentSearches());
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setRawQuery('');
      setDebouncedQuery('');
    }
  }, [open]);

  // Fast 100ms debounce so typing stays crisp across 1,000 tools
  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedQuery(rawQuery);
      setActiveIndex(0);
    }, 100);
    return () => window.clearTimeout(id);
  }, [rawQuery]);

  const items: PaletteItem[] = useMemo(() => {
    const q = debouncedQuery.trim();
    if (!q) {
      const quickActions: PaletteItem[] = [
        {
          id: 'act-home',
          label: 'Go to Home',
          subtitle: 'Landing page & instant search',
          kind: 'action',
          action: () => navigate({ page: 'landing' }),
        },
        {
          id: 'act-tools',
          label: 'Explore all 1,000 tools',
          subtitle: '19 categories with filters & load more',
          kind: 'action',
          action: () => navigate({ page: 'tools' }),
        },
        {
          id: 'act-favs',
          label: 'View Favorites',
          subtitle: 'Jump to your pinned tools',
          kind: 'action',
          action: () => navigate({ page: 'dashboard', tab: 'favorites' }),
        },
        {
          id: 'act-theme',
          label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
          subtitle: 'Persists across visits',
          kind: 'action',
          action: () => {
            void toggleTheme();
          },
        },
        {
          id: 'act-shortcuts',
          label: 'Keyboard shortcuts',
          subtitle: 'Press ? anywhere',
          kind: 'action',
          action: () => onOpenShortcuts(),
        },
      ];
      const featuredLive = TOOL_REGISTRY.filter((t) => t.enabled)
        .slice(0, 6)
        .map<PaletteItem>((tool) => ({
          id: tool.id,
          label: tool.name,
          subtitle: `${STATUS_LABELS[tool.status]} · ${getCategoryName(tool.category)}`,
          kind: 'tool',
          action: () => navigate({ page: 'tool', slug: tool.slug }),
        }));
      return [...featuredLive, ...quickActions];
    }

    const matches = fuzzySearchAndFilterTools(TOOL_REGISTRY, { query: q }).slice(0, 12);
    return matches.map<PaletteItem>((tool) => ({
      id: tool.id,
      label: tool.name,
      subtitle: tool.enabled
        ? `${STATUS_LABELS[tool.status]} · ${getCategoryName(tool.category)}`
        : `Coming Soon · Planned: ${tool.plannedStatus ? STATUS_LABELS[tool.plannedStatus] : 'TBD'} · ${getCategoryName(tool.category)}`,
      kind: 'tool',
      action: () => {
        setRecentSearches(saveRecentSearch(q));
        navigate({ page: 'tool', slug: tool.slug });
      },
    }));
  }, [debouncedQuery, navigate, onOpenShortcuts, theme, toggleTheme]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(Math.max(items.length - 1, 0), i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].action();
        onClose();
      } else if (e.key === 'Enter' && rawQuery.trim() && items.length === 0) {
        e.preventDefault();
        setRecentSearches(saveRecentSearch(rawQuery));
        navigate({ page: 'tools', query: rawQuery.trim() });
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, activeIndex, onClose, navigate, rawQuery]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[var(--vc-z-modal)] bg-black/65 backdrop-blur-sm flex items-start justify-center pt-[8dvh] sm:pt-[12dvh] px-3 sm:px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Universal tool search and command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-2xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] shadow-[var(--vc-shadow-lg)] overflow-hidden flex flex-col max-h-[80dvh]">
        {/* Search Input Row */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--vc-border)]">
          <Search className="w-5 h-5 text-[var(--vc-text-muted)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={rawQuery}
            onChange={(e) => setRawQuery(e.target.value)}
            placeholder="Search 1,000 tools or jump to a page..."
            aria-label="Search tools and commands"
            className="flex-1 bg-transparent text-base sm:text-sm text-[var(--vc-text)] placeholder:text-[var(--vc-text-subtle)] focus:outline-none min-h-[36px]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-lg text-[var(--vc-text-muted)] hover:text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Recent Searches */}
        {!debouncedQuery.trim() && recentSearches.length > 0 && (
          <div className="px-4 py-2.5 border-b border-[var(--vc-border)] flex items-center gap-2 overflow-x-auto no-scrollbar">
            <Clock className="w-3.5 h-3.5 text-[var(--vc-text-subtle)] shrink-0" aria-hidden="true" />
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setRawQuery(term)}
                className="px-2.5 py-1 text-xs rounded-md border border-[var(--vc-border)] bg-[var(--vc-bg-subtle)] text-[var(--vc-text)] whitespace-nowrap shrink-0 cursor-pointer hover:border-[var(--vc-accent)]"
              >
                {term}
              </button>
            ))}
          </div>
        )}

        {/* Results */}
        <div className="overflow-y-auto p-2 space-y-1" role="listbox" aria-label="Search results">
          {items.length === 0 ? (
            <div className="py-8 px-4 text-center space-y-3">
              <p className="text-sm font-medium text-[var(--vc-text)]">No exact match for “{debouncedQuery}”</p>
              <p className="text-xs text-[var(--vc-text-muted)]">Try a broader keyword or pick a popular topic:</p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {QUICK_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRawQuery(s)}
                    className="px-3 py-1.5 text-xs rounded-lg border border-[var(--vc-border-strong)] text-[var(--vc-text)] hover:border-[var(--vc-accent)] cursor-pointer"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            items.map((item, idx) => {
              const isSelected = idx === activeIndex;
              const Icon =
                item.id === 'act-home'
                  ? Home
                  : item.id === 'act-tools'
                    ? LayoutGrid
                    : item.id === 'act-favs'
                      ? Star
                      : item.id === 'act-theme'
                        ? theme === 'dark'
                          ? Sun
                          : Moon
                        : item.id === 'act-shortcuts'
                          ? Keyboard
                          : Search;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className={`w-full min-h-[48px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--vc-bg-subtle)] text-[var(--vc-text)] ring-1 ring-[var(--vc-accent)]/40'
                      : 'text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)]/70'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-[var(--vc-accent)] shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{item.label}</div>
                      <div className="text-xs text-[var(--vc-text-muted)] truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[var(--vc-text-subtle)] shrink-0" aria-hidden="true" />
                </button>
              );
            })
          )}
        </div>

        {/* Footer keyboard hints */}
        <div className="hidden sm:flex items-center justify-between gap-4 px-4 py-2.5 border-t border-[var(--vc-border)] text-[11px] text-[var(--vc-text-muted)]">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          {debouncedQuery.trim() && (
            <button
              type="button"
              onClick={() => {
                setRecentSearches(saveRecentSearch(debouncedQuery));
                navigate({ page: 'tools', query: debouncedQuery.trim() });
                onClose();
              }}
              className="text-[var(--vc-accent)] hover:underline underline-offset-4 cursor-pointer"
            >
              View all matches in catalog →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
