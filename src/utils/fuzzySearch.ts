import { getCategoryName, normalizeCategoryId, type BuildPhase, type ToolCategoryId, type ToolDefinition, type ToolStatus } from '../data/toolRegistry';

export interface SearchOptions {
  query?: string;
  category?: ToolCategoryId | string | 'all';
  status?: ToolStatus | 'all';
  plannedStatus?: Exclude<ToolStatus, 'coming_soon'> | 'all';
  buildPhase?: BuildPhase | 'all';
  access?: 'all' | 'free' | 'paid';
  browserOnly?: boolean;
  favoritesOnly?: boolean;
  favoriteSlugs?: string[];
}

function isSubsequence(needle: string, haystack: string): boolean {
  if (needle.length < 2) return false;
  let i = 0;
  let j = 0;
  while (i < needle.length && j < haystack.length) {
    if (needle[i] === haystack[j]) i++;
    j++;
  }
  return i === needle.length;
}

function scoreTool(tool: ToolDefinition, q: string, tokens: string[]): number {
  const name = tool.name.toLowerCase();
  const slug = tool.slug.toLowerCase();
  const cat = getCategoryName(tool.category).toLowerCase();
  const desc = tool.shortDescription.toLowerCase();
  const tags = tool.tags.join(' ').toLowerCase();

  let score = 0;

  if (name === q || slug === q) score += 120;
  else if (name.startsWith(q)) score += 90;
  else if (name.includes(q)) score += 65;
  else if (slug.includes(q)) score += 55;
  else if (tags.includes(q)) score += 45;
  else if (cat.includes(q)) score += 30;
  else if (desc.includes(q)) score += 20;

  // Token-level scoring for multi-word use-case queries like "compress jpg" or "india gst"
  let matchedTokens = 0;
  for (const tok of tokens) {
    if (name.includes(tok)) {
      score += 18;
      matchedTokens++;
    } else if (tags.includes(tok) || slug.includes(tok)) {
      score += 12;
      matchedTokens++;
    } else if (cat.includes(tok) || desc.includes(tok)) {
      score += 6;
      matchedTokens++;
    } else if (tok.length >= 3 && isSubsequence(tok, name.replace(/\s+/g, ''))) {
      score += 4;
      matchedTokens++;
    }
  }

  if (tokens.length > 0 && matchedTokens < tokens.length) {
    // Require all short tokens or at least 60% of multi-word query tokens to hit
    if (matchedTokens / tokens.length < 0.6) return 0;
  }

  // Tie-break gently toward live, working tools (real availability — NOT fake popularity!)
  if (score > 0 && tool.enabled) score += 15;
  return score;
}

export function fuzzySearchAndFilterTools(tools: ToolDefinition[], options: SearchOptions): ToolDefinition[] {
  const q = (options.query || '').trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const favSet = new Set(options.favoriteSlugs || []);
  const normCat = normalizeCategoryId(options.category);

  const filtered: Array<{ tool: ToolDefinition; score: number }> = [];

  for (const tool of tools) {
    if (normCat !== 'all' && tool.category !== normCat) continue;
    if (options.status && options.status !== 'all' && tool.status !== options.status) continue;
    if (options.plannedStatus && options.plannedStatus !== 'all' && tool.plannedStatus !== options.plannedStatus) continue;
    if (options.buildPhase && options.buildPhase !== 'all' && tool.buildPhase !== options.buildPhase) continue;
    if (options.access === 'free' && tool.accessTier !== 'free') continue;
    if (options.access === 'paid' && tool.accessTier === 'free') continue;
    if (options.browserOnly && (tool.status !== 'native' || tool.requiresProvider)) continue;
    if (
      options.favoritesOnly &&
      !favSet.has(tool.slug) &&
      !(tool.aliases && tool.aliases.some((a) => favSet.has(a)))
    ) {
      continue;
    }

    if (!q) {
      filtered.push({ tool, score: tool.enabled ? 1 : 0 });
      continue;
    }

    const s = scoreTool(tool, q, tokens);
    if (s > 0) filtered.push({ tool, score: s });
  }

  if (q) {
    filtered.sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name));
  }
  return filtered.map((item) => item.tool);
}

const RECENT_SEARCHES_KEY = 'vc_recent_searches_v1';

export function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(term: string): string[] {
  const clean = term.trim().slice(0, 60);
  if (clean.length < 2) return loadRecentSearches();
  const next = [clean, ...loadRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
