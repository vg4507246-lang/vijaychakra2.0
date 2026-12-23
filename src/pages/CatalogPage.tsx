import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Star,
  ArrowRight,
  SlidersHorizontal,
  X,
  FileText,
  Clock,
} from 'lucide-react';
import {
  PHASE_LABELS,
  TOOL_CATALOG_COUNTS,
  TOOL_CATEGORIES,
  TOOL_REGISTRY,
  STATUS_LABELS,
  getCategoryName,
  getToolBySlug,
  normalizeCategoryId,
  type BuildPhase,
  type ToolCategoryId,
  type ToolStatus,
} from '../data/toolRegistry';
import {
  fuzzySearchAndFilterTools,
  loadRecentSearches,
  saveRecentSearch,
} from '../utils/fuzzySearch';
import { useWorkspace } from '../context/WorkspaceContext';
import { Breadcrumbs, EmptyState, SheetModal, StatusBadge } from '../components/ui/Primitives';
import { OnboardingHint } from '../components/OnboardingHint';
import type { AppRoute } from '../components/Navbar';

const BATCH_SIZE = 36;
const SCROLL_KEY = 'vc_catalog_scroll_v1';
const COUNT_KEY = 'vc_catalog_visible_v1';
const SUGGESTIONS = ['json', 'gst', 'pdf', 'qr code', 'password', 'image'];

export function CatalogPage({
  initialCategory = 'all',
  initialQuery = '',
  navigate,
}: {
  initialCategory?: string;
  initialQuery?: string;
  navigate: (next: AppRoute) => void;
}) {
  const { favorites, recentTools, toggleFavorite } = useWorkspace();
  const [rawQuery, setRawQuery] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<ToolCategoryId | 'all'>(() => normalizeCategoryId(initialCategory));
  const [status, setStatus] = useState<ToolStatus | 'all'>('all');
  const [access, setAccess] = useState<'all' | 'free' | 'paid'>('all');
  const [browserOnly, setBrowserOnly] = useState(false);
  const [plannedStatus, setPlannedStatus] = useState<Exclude<ToolStatus, 'coming_soon'> | 'all'>('all');
  const [buildPhase, setBuildPhase] = useState<BuildPhase | 'all'>('all');
  const [favOnly, setFavOnly] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [visibleCount, setVisibleCount] = useState<number>(() => {
    try {
      const saved = Number(sessionStorage.getItem(COUNT_KEY));
      return Number.isFinite(saved) && saved >= BATCH_SIZE ? saved : BATCH_SIZE;
    } catch {
      return BATCH_SIZE;
    }
  });
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCategory(normalizeCategoryId(initialCategory));
  }, [initialCategory]);

  // Restore scroll position on back-navigation
  useEffect(() => {
    try {
      const y = Number(sessionStorage.getItem(SCROLL_KEY));
      if (y > 0) {
        requestAnimationFrame(() => window.scrollTo(0, y));
        sessionStorage.removeItem(SCROLL_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Debounce live search across 1,000 tools
  useEffect(() => {
    const id = window.setTimeout(() => {
      setQuery(rawQuery);
    }, 100);
    return () => window.clearTimeout(id);
  }, [rawQuery]);

  // Press '/' to focus search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filtered = useMemo(
    () =>
      fuzzySearchAndFilterTools(TOOL_REGISTRY, {
        query,
        category,
        status,
        access,
        browserOnly,
        plannedStatus,
        buildPhase,
        favoritesOnly: favOnly,
        favoriteSlugs: favorites,
      }),
    [query, category, status, access, browserOnly, plannedStatus, buildPhase, favOnly, favorites],
  );

  const visibleItems = filtered.slice(0, visibleCount);
  const remaining = Math.max(0, filtered.length - visibleItems.length);

  const recentToolDefs = useMemo(
    () => recentTools.map((r) => getToolBySlug(r.toolSlug)).filter((t): t is NonNullable<typeof t> => Boolean(t)).slice(0, 5),
    [recentTools],
  );

  const activeFilterCount =
    (status !== 'all' ? 1 : 0) +
    (access !== 'all' ? 1 : 0) +
    (browserOnly ? 1 : 0) +
    (plannedStatus !== 'all' ? 1 : 0) +
    (buildPhase !== 'all' ? 1 : 0) +
    (favOnly ? 1 : 0);

  const resetFilters = () => {
    setRawQuery('');
    setQuery('');
    setCategory('all');
    setStatus('all');
    setAccess('all');
    setBrowserOnly(false);
    setPlannedStatus('all');
    setBuildPhase('all');
    setFavOnly(false);
    setVisibleCount(BATCH_SIZE);
    try {
      sessionStorage.removeItem(COUNT_KEY);
    } catch {
      // ignore
    }
  };

  const openTool = (slug: string) => {
    if (rawQuery.trim()) setRecentSearches(saveRecentSearch(rawQuery));
    try {
      sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
      sessionStorage.setItem(COUNT_KEY, String(visibleCount));
    } catch {
      // ignore
    }
    navigate({ page: 'tool', slug });
  };

  const handleLoadMore = () => {
    const next = visibleCount + BATCH_SIZE;
    setVisibleCount(next);
    try {
      sessionStorage.setItem(COUNT_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const filterControls = (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-[var(--vc-text-muted)]">Availability</span>
        <div className="flex flex-wrap gap-1.5">
          {([
            { id: 'all', label: `All (${TOOL_CATALOG_COUNTS.total})` },
            { id: 'native', label: `Native (${TOOL_CATALOG_COUNTS.liveNative})` },
            { id: 'connected', label: `AI (${TOOL_CATALOG_COUNTS.liveConnected})` },
            { id: 'coming_soon', label: `Coming Soon (${TOOL_CATALOG_COUNTS.comingSoon})` },
          ] as const).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setStatus(s.id);
                setVisibleCount(BATCH_SIZE);
              }}
              className={`min-h-[40px] px-3 text-xs font-medium rounded-lg border transition-colors tabular-nums cursor-pointer ${
                status === s.id
                  ? 'border-[var(--vc-accent)] bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)]'
                  : 'border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text-muted)] hover:text-[var(--vc-text)]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1 text-xs text-[var(--vc-text-muted)] block">
          <span>Pricing Tier</span>
          <select
            aria-label="Filter by pricing tier"
            value={access}
            onChange={(e) => {
              setAccess(e.target.value as 'all' | 'free' | 'paid');
              setVisibleCount(BATCH_SIZE);
            }}
            className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)]"
          >
            <option value="all">Free &amp; Credits/Pro</option>
            <option value="free">Free only</option>
            <option value="paid">Credits / Pro planned</option>
          </select>
        </label>

        <label className="space-y-1 text-xs text-[var(--vc-text-muted)] block">
          <span>Planned Type</span>
          <select
            aria-label="Filter by planned release type"
            value={plannedStatus}
            onChange={(e) => {
              setPlannedStatus(e.target.value as Exclude<ToolStatus, 'coming_soon'> | 'all');
              setVisibleCount(BATCH_SIZE);
            }}
            className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)]"
          >
            <option value="all">All planned types</option>
            <option value="native">Native ({TOOL_CATALOG_COUNTS.byPlanned.native || 0})</option>
            <option value="beta">Beta ({TOOL_CATALOG_COUNTS.byPlanned.beta || 0})</option>
            <option value="connected">Connected ({TOOL_CATALOG_COUNTS.byPlanned.connected || 0})</option>
            <option value="external">External ({TOOL_CATALOG_COUNTS.byPlanned.external || 0})</option>
          </select>
        </label>

        <label className="space-y-1 text-xs text-[var(--vc-text-muted)] block sm:col-span-2">
          <span>Build Phase</span>
          <select
            aria-label="Filter by build phase"
            value={String(buildPhase)}
            onChange={(e) => {
              const v = e.target.value;
              setBuildPhase(v === 'all' ? 'all' : (Number(v) as BuildPhase));
              setVisibleCount(BATCH_SIZE);
            }}
            className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)]"
          >
            <option value="all">All build phases</option>
            {([2, 4, 5, 6] as const).map((p) => (
              <option key={p} value={p}>
                {PHASE_LABELS[p]} ({TOOL_CATALOG_COUNTS.byPhase[p] || 0})
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex items-center gap-2.5 min-h-[44px] text-sm text-[var(--vc-text)] cursor-pointer">
        <input
          type="checkbox"
          checked={browserOnly}
          onChange={(e) => {
            setBrowserOnly(e.target.checked);
            setVisibleCount(BATCH_SIZE);
          }}
          className="w-4 h-4 accent-sky-400"
        />
        <span>Works in browser right now (no server upload)</span>
      </label>

      <label className="flex items-center gap-2.5 min-h-[44px] text-sm text-[var(--vc-text)] cursor-pointer">
        <input
          type="checkbox"
          checked={favOnly}
          onChange={(e) => {
            setFavOnly(e.target.checked);
            setVisibleCount(BATCH_SIZE);
          }}
          className="w-4 h-4 accent-amber-400"
        />
        <span>Favorites only ({favorites.length})</span>
      </label>
    </div>
  );

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Home', onClick: () => navigate({ page: 'landing' }) },
          { label: 'Explore Tools', onClick: category !== 'all' ? () => setCategory('all') : undefined },
          ...(category !== 'all' ? [{ label: getCategoryName(category) }] : []),
        ]}
      />

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-[length:var(--vc-text-2xl)] font-bold font-display tracking-tight text-[var(--vc-text)]">
            {category === 'all' ? 'Explore Tools' : getCategoryName(category)}
          </h1>
          <p className="text-sm text-[var(--vc-text-muted)] tabular-nums">
            {TOOL_CATALOG_COUNTS.total.toLocaleString()} indexed tools · {TOOL_CATALOG_COUNTS.liveTotal} live today ({TOOL_CATALOG_COUNTS.liveNative} browser-native, {TOOL_CATALOG_COUNTS.liveConnected} Gemini AI) · {TOOL_CATALOG_COUNTS.comingSoon.toLocaleString()} coming soon.
          </p>
        </div>

        <a
          href="/assets/aistudio/TOOL_CATALOG_1000_05079f0b.md"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 w-fit text-xs font-medium text-[var(--vc-accent)] hover:underline underline-offset-4 shrink-0"
        >
          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
          1,000-Tool Spec (.md)
        </a>
      </div>

      <OnboardingHint />

      {/* Search + Filter trigger row */}
      <div className="space-y-3 pb-4 border-b border-[var(--vc-border)]">
        <div className="flex gap-2 items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--vc-text-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              aria-label="Filter 1,000 tools"
              value={rawQuery}
              onChange={(e) => {
                setRawQuery(e.target.value);
                setVisibleCount(BATCH_SIZE);
              }}
              placeholder="Search by name, task, or keyword..."
              className="w-full min-h-[44px] pl-10 pr-10 rounded-xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)] placeholder:text-[var(--vc-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--vc-accent)]/45"
            />
            {rawQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setRawQuery('');
                  setQuery('');
                  searchRef.current?.focus();
                }}
                className="min-w-[36px] min-h-[36px] absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-lg text-[var(--vc-text-muted)] hover:text-[var(--vc-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFilterSheetOpen(true)}
            className="lg:hidden min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-xs font-semibold text-[var(--vc-text)] shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFavOnly((v) => !v);
              setVisibleCount(BATCH_SIZE);
            }}
            className={`hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border text-xs font-medium shrink-0 cursor-pointer transition-colors ${
              favOnly
                ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)]'
            }`}
          >
            <Star className={`w-4 h-4 ${favOnly ? 'fill-current' : ''}`} aria-hidden="true" />
            Favorites ({favorites.length})
          </button>
        </div>

        {/* Desktop inline status + quick filters */}
        <div className="hidden lg:flex flex-wrap items-center gap-2 text-xs">
          {([
            { id: 'all', label: `All (${TOOL_CATALOG_COUNTS.total})` },
            { id: 'native', label: `Native (${TOOL_CATALOG_COUNTS.liveNative})` },
            { id: 'connected', label: `Connected AI (${TOOL_CATALOG_COUNTS.liveConnected})` },
            { id: 'coming_soon', label: `Coming Soon (${TOOL_CATALOG_COUNTS.comingSoon})` },
          ] as const).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setStatus(s.id);
                setVisibleCount(BATCH_SIZE);
              }}
              className={`min-h-[36px] px-3 rounded-lg border font-medium tabular-nums cursor-pointer transition-colors ${
                status === s.id
                  ? 'border-[var(--vc-accent)] bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)]'
                  : 'border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text-muted)] hover:text-[var(--vc-text)]'
              }`}
            >
              {s.label}
            </button>
          ))}

          <select
            aria-label="Filter by pricing tier"
            value={access}
            onChange={(e) => {
              setAccess(e.target.value as 'all' | 'free' | 'paid');
              setVisibleCount(BATCH_SIZE);
            }}
            className="min-h-[36px] px-2.5 rounded-lg border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)]"
          >
            <option value="all">Free &amp; Credits</option>
            <option value="free">Free only</option>
            <option value="paid">Credits / Pro</option>
          </select>

          <select
            aria-label="Filter by build phase"
            value={String(buildPhase)}
            onChange={(e) => {
              const v = e.target.value;
              setBuildPhase(v === 'all' ? 'all' : (Number(v) as BuildPhase));
              setVisibleCount(BATCH_SIZE);
            }}
            className="min-h-[36px] px-2.5 rounded-lg border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)]"
          >
            <option value="all">All phases</option>
            {([2, 4, 5, 6] as const).map((p) => (
              <option key={p} value={p}>
                Phase {p} ({TOOL_CATALOG_COUNTS.byPhase[p] || 0})
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={browserOnly}
              onChange={(e) => {
                setBrowserOnly(e.target.checked);
                setVisibleCount(BATCH_SIZE);
              }}
              className="accent-sky-400"
            />
            Works in browser
          </label>

          {(activeFilterCount > 0 || category !== 'all' || rawQuery) && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-[var(--vc-accent)] hover:underline underline-offset-4 px-2 cursor-pointer"
            >
              Reset all
            </button>
          )}
        </div>

        {/* Horizontal scrollable category chips on mobile, tidy wrap on desktop */}
        <div
          role="tablist"
          aria-label="Tool categories"
          className="flex lg:flex-wrap gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 lg:mx-0 lg:px-0 py-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={category === 'all'}
            onClick={() => {
              setCategory('all');
              setVisibleCount(BATCH_SIZE);
            }}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 tabular-nums cursor-pointer transition-colors ${
              category === 'all'
                ? 'bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)] font-semibold'
                : 'border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text-muted)] hover:text-[var(--vc-text)]'
            }`}
          >
            All ({TOOL_CATALOG_COUNTS.total})
          </button>
          {TOOL_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={category === cat.id}
              onClick={() => {
                setCategory(cat.id);
                setVisibleCount(BATCH_SIZE);
              }}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 tabular-nums cursor-pointer transition-colors ${
                category === cat.id
                  ? 'bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)] font-semibold'
                  : 'border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text-muted)] hover:text-[var(--vc-text)]'
              }`}
            >
              {cat.name} ({TOOL_CATALOG_COUNTS.byCategory[cat.id] || 0})
            </button>
          ))}
        </div>

        {/* One-tap recent tools (only when user opted into real history) or recent searches */}
        {(recentToolDefs.length > 0 || recentSearches.length > 0) && !rawQuery.trim() && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-xs pt-0.5">
            <Clock className="w-3.5 h-3.5 text-[var(--vc-text-subtle)] shrink-0" aria-hidden="true" />
            {recentToolDefs.map((rt) => (
              <button
                key={rt.slug}
                type="button"
                onClick={() => openTool(rt.slug)}
                className="min-h-[32px] px-2.5 rounded-md bg-[var(--vc-bg-subtle)] text-[var(--vc-text)] whitespace-nowrap shrink-0 cursor-pointer hover:ring-1 hover:ring-[var(--vc-accent)]"
              >
                {rt.name}
              </button>
            ))}
            {recentToolDefs.length === 0 &&
              recentSearches.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setRawQuery(s)}
                  className="min-h-[32px] px-2.5 rounded-md bg-[var(--vc-bg-subtle)] text-[var(--vc-text)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {s}
                </button>
              ))}
          </div>
        )}
      </div>

      {/* Results summary announced to screen readers */}
      <div aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--vc-text-muted)] tabular-nums">
        <span>
          Showing {visibleItems.length} of {filtered.length.toLocaleString()} tools
          {category !== 'all' ? ` in ${getCategoryName(category)}` : ''}
          {query.trim() ? ` matching “${query.trim()}”` : ''}
        </span>
        {(activeFilterCount > 0 || category !== 'all' || rawQuery) && (
          <button
            type="button"
            onClick={resetFilters}
            className="lg:hidden text-[var(--vc-accent)] underline underline-offset-4 cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Results Grid */}
      {filtered.length === 0 ? (
        <div className="space-y-4">
          <EmptyState
            title="No matching tools found"
            description="Try a simpler keyword or clear your active filters. Here are a few common searches:"
            actionLabel="Reset filters"
            onAction={resetFilters}
          />
          <div className="flex flex-wrap justify-center gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  resetFilters();
                  setRawQuery(s);
                  setQuery(s);
                }}
                className="min-h-[40px] px-3.5 text-xs font-medium rounded-lg border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)] hover:border-[var(--vc-accent)] cursor-pointer"
              >
                Try “{s}”
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {visibleItems.map((tool) => {
              const isFav =
                favorites.includes(tool.slug) ||
                Boolean(tool.aliases && tool.aliases.some((a) => favorites.includes(a)));
              return (
                <article
                  key={tool.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors duration-150 ${
                    tool.enabled
                      ? 'border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] hover:border-[var(--vc-accent)]/60'
                      : 'border-[var(--vc-border)] bg-[var(--vc-bg-elevated)]/65 opacity-90'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge
                        status={tool.status}
                        label={
                          tool.enabled
                            ? STATUS_LABELS[tool.status]
                            : `Coming Soon · Phase ${tool.buildPhase || '?'}`
                        }
                      />
                      <button
                        type="button"
                        onClick={() => void toggleFavorite(tool.slug)}
                        aria-label={isFav ? `Remove ${tool.name} from favorites` : `Add ${tool.name} to favorites`}
                        className={`min-w-[40px] min-h-[40px] -mr-2 inline-flex items-center justify-center rounded-lg hover:bg-[var(--vc-bg-subtle)] cursor-pointer shrink-0 ${
                          isFav ? 'text-amber-500' : 'text-[var(--vc-text-subtle)]'
                        }`}
                      >
                        <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <h2 className="text-base font-semibold font-display text-[var(--vc-text)]">
                      {tool.name}
                    </h2>
                    <p className="text-xs leading-relaxed text-[var(--vc-text-muted)] line-clamp-2">
                      {tool.shortDescription}
                    </p>
                    {tool.disclaimer && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">
                        {tool.disclaimer.split(':')[0]}.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--vc-border)] text-xs">
                    <span className="text-[var(--vc-text-subtle)] truncate">
                      {getCategoryName(tool.category)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openTool(tool.slug)}
                      className={`inline-flex items-center gap-1 min-h-[36px] font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:underline underline-offset-4 ${
                        tool.enabled ? 'text-[var(--vc-accent)]' : 'text-[var(--vc-text-muted)]'
                      }`}
                    >
                      {tool.enabled ? 'Open Tool' : 'Roadmap'} <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {remaining > 0 && (
            <div className="pt-4 text-center space-y-2">
              <button
                type="button"
                onClick={handleLoadMore}
                className="min-h-[48px] px-6 text-sm font-semibold rounded-xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] hover:bg-[var(--vc-bg-subtle)] text-[var(--vc-text)] cursor-pointer tabular-nums"
              >
                Load more ({Math.min(BATCH_SIZE, remaining)} of {remaining.toLocaleString()} left)
              </button>
            </div>
          )}
        </>
      )}

      {/* Mobile bottom sheet filter picker */}
      <SheetModal open={filterSheetOpen} title="Filter Tools" onClose={() => setFilterSheetOpen(false)}>
        <div className="space-y-5">
          {filterControls}
          <div className="flex gap-2 pt-2 border-t border-[var(--vc-border)]">
            <button
              type="button"
              onClick={resetFilters}
              className="flex-1 min-h-[44px] rounded-lg border border-[var(--vc-border-strong)] text-sm font-medium text-[var(--vc-text)] cursor-pointer"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setFilterSheetOpen(false)}
              className="flex-1 min-h-[44px] rounded-lg bg-[var(--vc-accent)] text-sm font-semibold text-[var(--vc-accent-contrast)] cursor-pointer tabular-nums"
            >
              Show {filtered.length.toLocaleString()} tools
            </button>
          </div>
        </div>
      </SheetModal>
    </div>
  );
}
