import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, ChevronDown, Clock } from 'lucide-react';
import {
  TOOL_CATALOG_COUNTS,
  TOOL_CATEGORIES,
  TOOL_REGISTRY,
  STATUS_LABELS,
  getCategoryName,
} from '../data/toolRegistry';
import {
  fuzzySearchAndFilterTools,
  loadRecentSearches,
  saveRecentSearch,
} from '../utils/fuzzySearch';
import { PRICING_PLANS } from '../data/plans';
import { CoinMotionStage } from '../components/CoinMotionStage';
import { OnboardingHint } from '../components/OnboardingHint';
import { StatusBadge } from '../components/ui/Primitives';
import type { AppRoute } from '../components/Navbar';

import PRISM_TORUS from '../assets/images/prism_hero_torus_1797765997208.jpg';
import PRISM_CUBES from '../assets/images/prism_ribbon_cubes_1797765995364.jpg';

const FAQS = [
  {
    q: 'Do native browser tools upload my files or passwords?',
    a: 'No. All 14 browser-native tools — including the Password Strength Checker, JSON Formatter, QR Code Generator, Image Compressor, and Resume Builder — run locally in your browser memory.',
  },
  {
    q: 'How are AI tools and credits handled?',
    a: 'AI tools connect through a server-side Gemini endpoint with zero server-side prompt retention (store: false). You always see credit usage before running an AI workflow.',
  },
  {
    q: 'Is Stripe billing live immediately?',
    a: 'The backend implements real Stripe Checkout sessions, Billing Portal access, and signature-verified webhooks. Configure STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Secrets to activate live or test payments.',
  },
  {
    q: 'What happens to tools marked Coming Soon?',
    a: 'Every tool in the 1,000-tool catalog carries an honest status label. Unfinished modules remain marked Coming Soon with their planned build phase and requirements until built and tested end-to-end.',
  },
];

const QUICK_PICKS = [
  { label: 'JSON Formatter', slug: 'json-formatter' },
  { label: 'QR Code', slug: 'qr-code-generator' },
  { label: 'Password Check', slug: 'password-strength' },
  { label: 'Image Compress', slug: 'image-resize-compress' },
  { label: 'GST & EMI Calc', slug: 'calculator-unit-converter' },
];

export function LandingPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const [rawQuery, setRawQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const id = window.setTimeout(() => {
      setSearchQuery(rawQuery);
      setActiveIdx(0);
    }, 90);
    return () => window.clearTimeout(id);
  }, [rawQuery]);

  const featuredTools = useMemo(() => TOOL_REGISTRY.filter((t) => t.featured), []);

  const searchResults = useMemo(
    () => (searchQuery.trim() ? fuzzySearchAndFilterTools(TOOL_REGISTRY, { query: searchQuery }).slice(0, 7) : []),
    [searchQuery],
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = rawQuery.trim();
    if (!q) {
      navigate({ page: 'tools' });
      return;
    }
    setRecentSearches(saveRecentSearch(q));
    if (searchResults[activeIdx]) {
      navigate({ page: 'tool', slug: searchResults[activeIdx].slug });
    } else {
      navigate({ page: 'tools', query: q });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!searchOpen || searchResults.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(searchResults.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Escape') {
      setSearchOpen(false);
    }
  };

  const markErr = (k: string) => setImgErrors((prev) => ({ ...prev, [k]: true }));

  return (
    <div className="bg-[var(--vc-bg)] text-[var(--vc-text)]">
      {/* 1. Search-First Smart Hero */}
      <section className="relative overflow-hidden border-b border-[var(--vc-border)]">
        <div
          aria-hidden="true"
          className="pointer-events-none hidden dark:block absolute inset-0 bg-[radial-gradient(ellipse_at_72%_28%,rgba(56,189,248,0.12),transparent_52%),radial-gradient(ellipse_at_88%_72%,rgba(167,139,250,0.08),transparent_48%)]"
        />
        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 py-10 sm:py-14 lg:py-20 grid lg:grid-cols-[1.08fr_0.92fr] gap-8 lg:gap-12 items-center">
          <div className="space-y-5 min-w-0">
            <p className="text-xs font-semibold tracking-wide text-[var(--vc-accent)]">
              One Platform. Every Tool.
            </p>
            <h1 className="text-[length:var(--vc-text-hero)] font-bold font-display leading-[1.08] tracking-tight text-[var(--vc-text)] [text-wrap:balance]">
              Find the right tool in seconds.
            </h1>
            <p className="text-base leading-relaxed text-[var(--vc-text-muted)] max-w-xl">
              Run {TOOL_CATALOG_COUNTS.liveNative} browser-native utilities free with zero uploads, use {TOOL_CATALOG_COUNTS.liveConnected} Gemini AI workflows, and browse {TOOL_CATALOG_COUNTS.total.toLocaleString()} indexed tools across {TOOL_CATEGORIES.length} categories.
            </p>

            {/* Primary job: Instant fuzzy search */}
            <form onSubmit={handleSearchSubmit} className="relative w-full max-w-xl min-w-0 pt-1">
              <div className="relative flex items-center">
                <Search className="w-5 h-5 text-[var(--vc-text-subtle)] absolute left-4 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search tools"
                  aria-expanded={searchOpen && Boolean(rawQuery.trim())}
                  autoComplete="off"
                  value={rawQuery}
                  onFocus={() => setSearchOpen(true)}
                  onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                  onKeyDown={handleKeyDown}
                  onChange={(e) => {
                    setRawQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search JSON, GST, PDF, QR code..."
                  className="w-full min-h-[52px] pl-12 pr-24 rounded-xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)] placeholder:text-[var(--vc-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--vc-accent)]/50 shadow-[var(--vc-shadow-sm)]"
                />
                <button
                  type="submit"
                  className="absolute right-2 min-h-[38px] px-4 text-xs font-semibold rounded-lg bg-[var(--vc-accent)] hover:bg-[var(--vc-accent-hover)] text-[var(--vc-accent-contrast)] transition-colors cursor-pointer"
                >
                  Search
                </button>
              </div>

              {searchOpen && rawQuery.trim() && (
                <div
                  role="listbox"
                  aria-label="Instant tool matches"
                  className="absolute left-0 right-0 mt-2 rounded-xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] shadow-[var(--vc-shadow-lg)] z-30 overflow-hidden divide-y divide-[var(--vc-border)]"
                >
                  {searchResults.length > 0 ? (
                    searchResults.map((tool, idx) => (
                      <button
                        key={tool.id}
                        type="button"
                        role="option"
                        aria-selected={idx === activeIdx}
                        onMouseDown={() => {
                          setRecentSearches(saveRecentSearch(rawQuery));
                          navigate({ page: 'tool', slug: tool.slug });
                        }}
                        className={`w-full min-h-[52px] px-4 py-2.5 text-left flex items-center justify-between gap-3 cursor-pointer ${
                          idx === activeIdx ? 'bg-[var(--vc-bg-subtle)]' : 'hover:bg-[var(--vc-bg-subtle)]/70'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--vc-text)] truncate">{tool.name}</div>
                          <div className="text-xs text-[var(--vc-text-muted)] truncate">
                            {STATUS_LABELS[tool.status]} · {getCategoryName(tool.category)}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[var(--vc-text-subtle)] shrink-0" aria-hidden="true" />
                      </button>
                    ))
                  ) : (
                    <div className="px-4 py-4 text-xs text-[var(--vc-text-muted)]">
                      No match for “{rawQuery}”. Press Search to browse all {TOOL_CATALOG_COUNTS.total.toLocaleString()} tools.
                    </div>
                  )}
                </div>
              )}
            </form>

            {/* Quick native shortcuts (scrollable on phones, wrapped on tablet/desktop) */}
            <div className="flex sm:flex-wrap items-center gap-2 overflow-x-auto sm:overflow-visible no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 py-0.5">
              {QUICK_PICKS.map((pick) => (
                <button
                  key={pick.slug}
                  type="button"
                  onClick={() => navigate({ page: 'tool', slug: pick.slug })}
                  className="min-h-[38px] px-3 rounded-lg border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] hover:border-[var(--vc-accent)] text-xs font-medium text-[var(--vc-text)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {pick.label}
                </button>
              ))}
              {recentSearches.slice(0, 2).map((term) => (
                <button
                  key={`recent-${term}`}
                  type="button"
                  onClick={() => {
                    setRawQuery(term);
                    setSearchQuery(term);
                    setSearchOpen(true);
                  }}
                  className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg bg-[var(--vc-bg-subtle)] text-xs text-[var(--vc-text-muted)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Clock className="w-3 h-3" aria-hidden="true" /> {term}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => navigate({ page: 'tools' })}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 text-sm font-semibold rounded-lg bg-[var(--vc-accent)] hover:bg-[var(--vc-accent-hover)] text-[var(--vc-accent-contrast)] transition-colors cursor-pointer"
              >
                Explore All Tools <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'pricing' })}
                className="min-h-[44px] text-sm font-medium text-[var(--vc-text-muted)] hover:text-[var(--vc-text)] underline underline-offset-4 cursor-pointer"
              >
                View Pricing
              </button>
            </div>
          </div>

          {/* Animated Optical Stage — hidden below md so mobile keeps search first */}
          <div className="hidden md:block">
            <CoinMotionStage />
          </div>
        </div>

        {/* Honest Summary Strip */}
        <div className="border-t border-[var(--vc-border)] bg-[var(--vc-bg-elevated)]/70">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-5 grid grid-cols-2 lg:grid-cols-4 gap-5 tabular-nums">
            <div>
              <div className="text-2xl font-bold font-display text-[var(--vc-text)]">{TOOL_CATALOG_COUNTS.total.toLocaleString()}</div>
              <div className="text-xs text-[var(--vc-text-muted)] mt-0.5">Indexed catalog tools</div>
            </div>
            <div>
              <div className="text-2xl font-bold font-display text-[var(--vc-text)]">{TOOL_CATALOG_COUNTS.liveNative}</div>
              <div className="text-xs text-[var(--vc-text-muted)] mt-0.5">Browser-native live today</div>
            </div>
            <div>
              <div className="text-2xl font-bold font-display text-[var(--vc-text)]">{TOOL_CATEGORIES.length}</div>
              <div className="text-xs text-[var(--vc-text-muted)] mt-0.5">Structured categories</div>
            </div>
            <div>
              <div className="text-2xl font-bold font-display text-[var(--vc-text)]">0 B</div>
              <div className="text-xs text-[var(--vc-text-muted)] mt-0.5">Passwords or images uploaded</div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-8">
        <OnboardingHint />
      </div>

      {/* 2. Featured Native Tools */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-[var(--vc-space-section)] space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-[length:var(--vc-text-2xl)] font-bold font-display tracking-tight text-[var(--vc-text)]">
              Ready-to-use native tools
            </h2>
            <p className="text-sm leading-relaxed text-[var(--vc-text-muted)]">
              Start immediately with zero sign-up. Every tool below runs locally in your browser with copy, download, and clear states.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate({ page: 'tools', category: 'all' })}
            className="text-sm font-medium text-[var(--vc-accent)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Browse all {TOOL_CATALOG_COUNTS.total.toLocaleString()} tools →
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {featuredTools[0] && (
            <div className="sm:col-span-2 rounded-2xl border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] overflow-hidden grid md:grid-cols-[1.08fr_0.92fr]">
              <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <StatusBadge status={featuredTools[0].status} />
                  <h3 className="text-xl sm:text-2xl font-bold font-display text-[var(--vc-text)]">
                    {featuredTools[0].name}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--vc-text-muted)]">
                    {featuredTools[0].shortDescription}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'tool', slug: featuredTools[0].slug })}
                  className="w-fit inline-flex items-center gap-2 min-h-[44px] px-4 text-xs font-semibold rounded-lg bg-[var(--vc-accent)] hover:bg-[var(--vc-accent-hover)] text-[var(--vc-accent-contrast)] transition-colors cursor-pointer"
                >
                  Open {featuredTools[0].name} <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="relative hidden md:block min-h-[220px] bg-[#05070C]">
                {!imgErrors.bentoLeft && (
                  <img
                    src={PRISM_TORUS}
                    alt="Frosted-glass torus ring enclosing a mirror-chrome sphere"
                    referrerPolicy="no-referrer"
                    onError={() => markErr('bentoLeft')}
                    className="w-full h-full object-cover object-center"
                  />
                )}
              </div>
            </div>
          )}

          {featuredTools.slice(1).map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => navigate({ page: 'tool', slug: tool.slug })}
              className="text-left rounded-2xl border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] hover:border-[var(--vc-accent)]/60 p-6 flex flex-col justify-between gap-5 transition-colors cursor-pointer"
            >
              <div className="space-y-2.5">
                <StatusBadge status={tool.status} />
                <h3 className="text-lg font-semibold font-display text-[var(--vc-text)]">{tool.name}</h3>
                <p className="text-xs leading-relaxed text-[var(--vc-text-muted)]">{tool.shortDescription}</p>
              </div>
              <span className="text-xs font-semibold text-[var(--vc-accent)] inline-flex items-center gap-1">
                Launch tool <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. All 19 Categories Grid */}
      <section className="border-y border-[var(--vc-border)] bg-[var(--vc-bg-elevated)]/55">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-[var(--vc-space-section)] space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <h2 className="text-[length:var(--vc-text-2xl)] font-bold font-display tracking-tight text-[var(--vc-text)]">
                Explore {TOOL_CATEGORIES.length} categories
              </h2>
              <p className="text-sm text-[var(--vc-text-muted)]">
                Every category shows its real tool count and upcoming roadmap entries clearly labeled.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ page: 'tools', category: 'all' })}
              className="text-sm font-medium text-[var(--vc-accent)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open full catalog →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5">
            {TOOL_CATEGORIES.map((cat, idx) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate({ page: 'tools', category: cat.id })}
                className="text-left pb-4 border-b border-[var(--vc-border)] hover:border-[var(--vc-accent)] transition-colors cursor-pointer space-y-1 min-h-[56px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold font-display text-[var(--vc-text)]">
                    {String(idx + 1).padStart(2, '0')}. {cat.name}
                  </span>
                  <span className="text-xs text-[var(--vc-text-subtle)] tabular-nums shrink-0">
                    {TOOL_CATALOG_COUNTS.byCategory[cat.id] || 0}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--vc-text-muted)] line-clamp-2">
                  {cat.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Pricing Preview */}
      <section className="relative overflow-hidden border-b border-[var(--vc-border)]">
        <div className="hidden dark:block absolute inset-0 opacity-15 pointer-events-none">
          <img src={PRISM_CUBES} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover object-center" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#05070C] via-[#05070C]/80 to-[#05070C]" />
        </div>
        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 py-[var(--vc-space-section)] space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-[length:var(--vc-text-2xl)] font-bold font-display tracking-tight text-[var(--vc-text)]">
                Clear plans powered by Stripe
              </h2>
              <p className="text-sm text-[var(--vc-text-muted)]">
                Keep all {TOOL_CATALOG_COUNTS.liveNative} browser-native tools free forever. No hidden fees, easy cancellation, and transparent AI quotas before you run a request.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ page: 'pricing' })}
              className="text-sm font-medium text-[var(--vc-accent)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Compare full matrix →
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {PRICING_PLANS.map((plan) => (
              <div
                key={plan.id}
                className={`rounded-2xl border p-6 flex flex-col justify-between gap-5 ${
                  plan.highlighted
                    ? 'border-[var(--vc-accent)] bg-[var(--vc-bg-elevated)] shadow-[var(--vc-shadow-md)]'
                    : 'border-[var(--vc-border)] bg-[var(--vc-bg-elevated)]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="text-sm font-semibold font-display text-[var(--vc-text)]">{plan.name}</div>
                  <div className="text-xs text-[var(--vc-text-muted)]">{plan.audience}</div>
                  <div className="pt-1 text-3xl font-bold font-display tabular-nums text-[var(--vc-text)]">
                    {plan.monthlyPrice === null ? 'Custom' : `$${plan.monthlyPrice}`}
                    {plan.monthlyPrice !== null && (
                      <span className="text-xs font-normal text-[var(--vc-text-muted)]"> / mo</span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--vc-text-muted)]">{plan.aiMonthlyQuota} · {plan.savedProjectsLimit}</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate({ page: plan.id === 'free' ? 'dashboard' : 'pricing' })}
                  className={`w-full min-h-[44px] text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    plan.highlighted
                      ? 'bg-[var(--vc-accent)] hover:bg-[var(--vc-accent-hover)] text-[var(--vc-accent-contrast)]'
                      : 'border border-[var(--vc-border-strong)] text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)]'
                  }`}
                >
                  {plan.ctaLabel}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. FAQ */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-[var(--vc-space-section)] space-y-6">
        <h2 className="text-[length:var(--vc-text-2xl)] font-bold font-display tracking-tight text-center text-[var(--vc-text)]">
          Frequently asked questions
        </h2>
        <div className="divide-y divide-[var(--vc-border)] border-y border-[var(--vc-border)]">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full min-h-[52px] py-4 flex items-center justify-between gap-4 text-left text-sm font-medium text-[var(--vc-text)] cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown className={`w-4 h-4 text-[var(--vc-text-subtle)] shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {isOpen && (
                  <p className="pb-4 text-sm leading-relaxed text-[var(--vc-text-muted)]">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
