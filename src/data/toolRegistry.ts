import {
  SEED_ACCESS_TIERS,
  SEED_CATEGORY_SLUGS,
  SEED_PLANNED_STATUSES,
  TOOL_REGISTRY_SEED_TUPLES,
} from './toolRegistrySeed';

export type ToolStatus = 'native' | 'connected' | 'beta' | 'coming_soon' | 'external';
export type AccessTier = 'free' | 'credits' | 'pro' | 'business' | 'enterprise';
export type BuildPhase = 2 | 4 | 5 | 6;

export type ToolCategoryId =
  | 'pdf-and-documents'
  | 'image'
  | 'text-and-writing'
  | 'developer-and-web'
  | 'seo-and-marketing'
  | 'security-and-privacy'
  | 'finance-india'
  | 'finance-and-business'
  | 'math-and-science'
  | 'unit-converters'
  | 'date-and-time'
  | 'health-and-fitness'
  | 'education-and-career'
  | 'productivity'
  | 'audio-and-video'
  | 'design-and-creative'
  | 'ai-tools'
  | 'business-and-saas-modules'
  | 'fun-and-games';

export interface ToolCategory {
  id: ToolCategoryId;
  name: string;
  description: string;
}

export interface ToolDefinition {
  id: string;
  slug: string;
  aliases?: string[];
  workspaceKey?: string;
  name: string;
  shortDescription: string;
  category: ToolCategoryId;
  tags: string[];
  status: ToolStatus;
  plannedStatus?: Exclude<ToolStatus, 'coming_soon'>;
  buildPhase?: BuildPhase;
  requiresAccount?: boolean;
  requiresProvider?: boolean;
  accessTier: AccessTier;
  outputType: string;
  privacyNote: string;
  usageCost: string;
  providerRequirement?: string;
  disclaimer?: string;
  featured?: boolean;
  version: string;
  enabled: boolean;
}

export const TOOL_CATEGORIES: ToolCategory[] = [
  { id: 'developer-and-web', name: 'Developer & Web', description: 'Formatters, encoders, JWT, diff, regex, API, DNS, and web engineering utilities.' },
  { id: 'text-and-writing', name: 'Text & Writing', description: 'Word analysis, case conversion, Markdown editing, cleanup, and extraction tools.' },
  { id: 'pdf-and-documents', name: 'PDF & Documents', description: 'PDF manipulation, conversion, OCR roadmap, resumes, and document templates.' },
  { id: 'image', name: 'Image', description: 'Browser-side resizing, compression, cropping, format conversion, and palettes.' },
  { id: 'ai-tools', name: 'AI Tools', description: 'Server-side Gemini writing, summarization, code explanation, and prompt workflows.' },
  { id: 'security-and-privacy', name: 'Security & Privacy', description: 'Local password entropy checks, UUIDs, hashing, encryption, and audit utilities.' },
  { id: 'finance-india', name: 'Finance (India)', description: 'GST, EMI, income tax, SIP, PPF, NPS, and Indian banking calculators.' },
  { id: 'finance-and-business', name: 'Finance & Business', description: 'Margins, break-even, invoices, cash flow, ROI, and commercial calculators.' },
  { id: 'math-and-science', name: 'Math & Science', description: 'Expression calculators, algebra, statistics, geometry, physics, and chemistry.' },
  { id: 'unit-converters', name: 'Unit Converters', description: 'Length, weight, temperature, data size, pressure, speed, and energy converters.' },
  { id: 'date-and-time', name: 'Date & Time', description: 'Timestamps, countdowns, timezone planners, duration math, and calendars.' },
  { id: 'seo-and-marketing', name: 'SEO & Marketing', description: 'Meta tags, sitemaps, schema builders, UTM links, and campaign helpers.' },
  { id: 'education-and-career', name: 'Education & Career', description: 'Focus timers, study planners, GPA calculators, resumes, and interview prep.' },
  { id: 'productivity', name: 'Productivity', description: 'Notes, Kanban, checklists, habit tracking, and everyday workspace helpers.' },
  { id: 'audio-and-video', name: 'Audio & Video', description: 'Trimming, transcoding, captions, waveform tools, and media conversion roadmap.' },
  { id: 'design-and-creative', name: 'Design & Creative', description: 'QR codes, color systems, CSS gradients, shadows, icons, and layout generators.' },
  { id: 'health-and-fitness', name: 'Health & Fitness', description: 'Informational wellness, hydration, and activity estimators (not medical advice).' },
  { id: 'business-and-saas-modules', name: 'Business & SaaS Modules', description: 'Account-backed CRM, ticketing, billing, portals, and integration directories.' },
  { id: 'fun-and-games', name: 'Fun & Games', description: 'Name generators, quizzes, quick browser puzzles, and randomizers.' },
];

const CATEGORY_MAP = new Map<string, ToolCategory>(TOOL_CATEGORIES.map((c) => [c.id, c]));

const LEGACY_CATEGORY_ALIASES: Record<string, ToolCategoryId> = {
  developer: 'developer-and-web',
  writing: 'text-and-writing',
  documents: 'pdf-and-documents',
  design: 'design-and-creative',
  media: 'audio-and-video',
  security: 'security-and-privacy',
  math: 'math-and-science',
  education: 'education-and-career',
  ai: 'ai-tools',
  finance: 'finance-india',
  business: 'business-and-saas-modules',
  health: 'health-and-fitness',
  travel: 'date-and-time',
  marketplace: 'business-and-saas-modules',
};

export function normalizeCategoryId(raw?: string): ToolCategoryId | 'all' {
  if (!raw || raw === 'all') return 'all';
  if (CATEGORY_MAP.has(raw)) return raw as ToolCategoryId;
  return LEGACY_CATEGORY_ALIASES[raw] ?? 'all';
}

export const PHASE_LABELS: Record<BuildPhase, string> = {
  2: 'Phase 2 · Core Native',
  4: 'Phase 4 · Beta & Connected',
  5: 'Phase 5 · SaaS Modules',
  6: 'Phase 6 · Ecosystem',
};

const TAX_GST_REGEX =
  /\b(gst|income tax|old vs new|tax regime|tds|capital gains|stamp duty|professional tax|hra|tax calculator|advance tax|self-assessment|corporate tax|vat|sales tax|payroll tax)\b/i;
const LEGAL_TEMPLATE_REGEX = /\b(nda|contract|privacy policy|terms of service|terms and conditions|legal|agreement|disclaimer generator|cookie policy|refund policy)\b/i;
const URL_FETCH_REGEX =
  /\b(http tester|http header|dns|whois|ssl|redirect checker|status code checker|broken link|link checker|webhook tester|url checker|uptime|ping|traceroute|robots\.txt tester|sitemap validator|opengraph preview|meta tag scraper)\b/i;

function getComplianceDisclaimer(name: string, category: ToolCategoryId): string | undefined {
  if (category === 'health-and-fitness') {
    return 'Informational only: estimates are for general wellness context and are not medical advice, diagnosis, or treatment.';
  }
  if (TAX_GST_REGEX.test(name)) {
    return 'Tax & GST note: verify rates against current official notifications and effective dates before filing. Rates are kept in config; India’s GST shifted mainly to 5% and 18% (plus 40% for specified goods) from 22 September 2025.';
  }
  if (LEGAL_TEMPLATE_REGEX.test(name)) {
    return 'Template only: generated documents are starting templates and do not constitute legal advice.';
  }
  if (URL_FETCH_REGEX.test(name)) {
    return 'Security requirement: server-side URL fetching requires SSRF protection, host allowlists, strict timeouts, and rate limits.';
  }
  return undefined;
}

function buildSeedDescription(
  name: string,
  categoryName: string,
  plannedStatus: Exclude<ToolStatus, 'coming_soon'>,
  buildPhase: BuildPhase,
  requiresAccount: boolean,
  requiresProvider: boolean,
): string {
  if (plannedStatus === 'native') {
    return requiresAccount
      ? `Planned native ${categoryName.toLowerCase()} module for ${name} (${PHASE_LABELS[buildPhase]}). Requires a signed-in workspace account and database storage.`
      : `Planned browser-native ${categoryName.toLowerCase()} utility for ${name} (${PHASE_LABELS[buildPhase]}), designed to run without third-party credentials.`;
  }
  if (plannedStatus === 'beta') {
    return `Planned beta ${categoryName.toLowerCase()} tool for ${name} (${PHASE_LABELS[buildPhase]}). Requires extended format testing and edge-case validation before launch.`;
  }
  if (plannedStatus === 'connected') {
    return requiresProvider
      ? `Planned connected ${categoryName.toLowerCase()} workflow for ${name} (${PHASE_LABELS[buildPhase]}). Needs an external provider or server compute with usage limits.`
      : `Planned connected ${categoryName.toLowerCase()} tool for ${name} (${PHASE_LABELS[buildPhase]}).`;
  }
  return `Planned directory listing for ${name} (${PHASE_LABELS[buildPhase]}). Opens or links to an independent third-party service.`;
}

function buildSeedTags(name: string, slug: string, category: ToolCategoryId): string[] {
  const words = `${slug.replace(/-/g, ' ')} ${name} ${category.replace(/-/g, ' ')}`
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 2 && w !== 'and' && w !== 'to' && w !== 'for' && w !== 'of' && w !== 'in');
  return Array.from(new Set(words)).slice(0, 8);
}

/**
 * Live implemented tool overrides keyed by their matching seed slug.
 * Preserves the exact 17 working modules (14 native + 3 connected AI) with
 * their established slugs as primary and seed slugs as aliases so both work.
 */
const LIVE_OVERRIDES_BY_SEED_SLUG: Record<string, Omit<ToolDefinition, 'id' | 'plannedStatus' | 'buildPhase' | 'requiresAccount' | 'requiresProvider'>> = {
  // 14 NATIVE WORKING TOOLS
  'json-formatter': {
    slug: 'json-formatter',
    workspaceKey: 'json-formatter',
    name: 'JSON Formatter & Validator',
    shortDescription: 'Pretty-print, minify, validate syntax, and inspect key statistics for JSON payloads.',
    category: 'developer-and-web',
    tags: ['json', 'format', 'validate', 'minify', 'api', 'developer'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Formatted JSON & diagnostics',
    privacyNote: 'Runs entirely in your browser. Payloads are never transmitted to any server.',
    usageCost: 'Free · Unlimited',
    featured: true,
    version: '1.2.0',
    enabled: true,
  },
  'qr-code-generator': {
    slug: 'qr-code-generator',
    workspaceKey: 'qr-code-generator',
    name: 'QR Code Generator',
    shortDescription: 'Generate scannable QR codes for links, text, or contact info and download PNG or SVG.',
    category: 'design-and-creative',
    tags: ['qr', 'barcode', 'png', 'svg', 'link', 'share'],
    status: 'native',
    accessTier: 'free',
    outputType: 'PNG & SVG image export',
    privacyNote: 'Generated locally on device canvas without external tracking redirects.',
    usageCost: 'Free · Unlimited',
    featured: true,
    version: '1.1.0',
    enabled: true,
  },
  'password-strength-checker': {
    slug: 'password-strength',
    aliases: ['password-strength-checker'],
    workspaceKey: 'password-strength',
    name: 'Password Strength Checker',
    shortDescription: 'Estimate entropy bits, crack time, and weak patterns strictly in local memory.',
    category: 'security-and-privacy',
    tags: ['password', 'security', 'entropy', 'privacy', 'passphrase'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Local strength report',
    privacyNote: 'Local-only: entered passwords are never logged, saved, or sent over the network.',
    usageCost: 'Free · Unlimited',
    featured: true,
    version: '1.0.0',
    enabled: true,
  },
  'markdown-editor-and-preview': {
    slug: 'markdown-editor',
    aliases: ['markdown-editor-and-preview'],
    workspaceKey: 'markdown-editor',
    name: 'Markdown Editor & Preview',
    shortDescription: 'Split-pane live Markdown writing workspace with safe HTML rendering and export.',
    category: 'text-and-writing',
    tags: ['markdown', 'md', 'preview', 'docs', 'writing', 'editor'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Rendered preview & .md download',
    privacyNote: 'Runs locally in your browser; saving a project to cloud sync is strictly opt-in.',
    usageCost: 'Free · Unlimited',
    featured: true,
    version: '1.1.0',
    enabled: true,
  },
  'image-resize': {
    slug: 'image-resize-compress',
    aliases: ['image-resize'],
    workspaceKey: 'image-resize-compress',
    name: 'Image Resize & Compressor',
    shortDescription: 'Resize dimensions, convert between WebP, JPEG, and PNG, and compare file savings.',
    category: 'image',
    tags: ['image', 'resize', 'compress', 'webp', 'jpeg', 'png'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Optimized image file',
    privacyNote: 'Processed using your browser Canvas API. Images never leave your device.',
    usageCost: 'Free · Unlimited',
    featured: true,
    version: '1.0.0',
    enabled: true,
  },
  'resume-builder': {
    slug: 'resume-builder',
    workspaceKey: 'resume-builder',
    name: 'Resume Builder & PDF Export',
    shortDescription: 'Edit structured profile, experience, education, and skills with clean PDF print export.',
    category: 'education-and-career',
    tags: ['resume', 'cv', 'pdf', 'export', 'career', 'job'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Printable PDF & JSON backup',
    privacyNote: 'Drafts remain in local browser memory until you explicitly export or save.',
    usageCost: 'Free · Unlimited',
    featured: true,
    version: '1.0.0',
    enabled: true,
  },
  'word-counter': {
    slug: 'word-counter',
    workspaceKey: 'word-counter',
    name: 'Word & Character Counter',
    shortDescription: 'Measure words, characters, sentences, paragraphs, reading time, and top terms.',
    category: 'text-and-writing',
    tags: ['word', 'character', 'counter', 'reading time', 'text', 'seo'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Real-time text metrics',
    privacyNote: 'Analyzed locally in your browser with zero server storage.',
    usageCost: 'Free · Unlimited',
    version: '1.0.0',
    enabled: true,
  },
  'text-case-converter': {
    slug: 'text-case-converter',
    workspaceKey: 'text-case-converter',
    name: 'Text Case & Line Utilities',
    shortDescription: 'Transform casing, deduplicate lines, sort alphabetically, and build clean URL slugs.',
    category: 'text-and-writing',
    tags: ['case', 'uppercase', 'camelCase', 'snake_case', 'slug', 'sort', 'dedupe'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Transformed text',
    privacyNote: 'Runs locally in your browser without storing submitted text.',
    usageCost: 'Free · Unlimited',
    version: '1.0.0',
    enabled: true,
  },
  'base64-encode-and-decode': {
    slug: 'base64-url-encoder',
    aliases: ['base64-encode-and-decode'],
    workspaceKey: 'base64-url-encoder',
    name: 'Base64 & URL Encoder',
    shortDescription: 'UTF-8 safe Base64 and URL encoding/decoding with instant syntax feedback.',
    category: 'developer-and-web',
    tags: ['base64', 'url', 'encode', 'decode', 'utf8', 'developer'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Encoded or decoded text',
    privacyNote: 'Processed entirely client-side inside your browser.',
    usageCost: 'Free · Unlimited',
    version: '1.0.0',
    enabled: true,
  },
  'uuid-generator': {
    slug: 'uuid-random-generator',
    aliases: ['uuid-generator'],
    workspaceKey: 'uuid-random-generator',
    name: 'UUID & Secure Random Generator',
    shortDescription: 'Generate cryptographically random UUID v4 lists, hex tokens, and readable passphrases.',
    category: 'developer-and-web',
    tags: ['uuid', 'guid', 'random', 'token', 'passphrase', 'crypto'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Batch copyable identifiers',
    privacyNote: 'Uses browser Web Crypto (crypto.getRandomValues); values are never uploaded.',
    usageCost: 'Free · Unlimited',
    version: '1.0.0',
    enabled: true,
  },
  'text-diff-checker': {
    slug: 'text-diff-checker',
    workspaceKey: 'text-diff-checker',
    name: 'Text Diff Checker',
    shortDescription: 'Compare two text blocks or code snippets line by line to inspect additions and removals.',
    category: 'text-and-writing',
    tags: ['diff', 'compare', 'text', 'code', 'merge', 'changes'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Line-by-line diff report',
    privacyNote: 'Computed locally in memory; compared documents are never sent to servers.',
    usageCost: 'Free · Unlimited',
    version: '1.0.0',
    enabled: true,
  },
  'pomodoro-timer': {
    slug: 'pomodoro-timer',
    workspaceKey: 'pomodoro-timer',
    name: 'Pomodoro, Stopwatch & Countdown',
    shortDescription: 'Configurable focus sessions, stopwatch with lap tracking, and quick countdown alerts.',
    category: 'productivity',
    tags: ['pomodoro', 'timer', 'stopwatch', 'countdown', 'study', 'focus'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Live timer & lap table',
    privacyNote: 'Runs entirely locally with optional Web Audio chime notification.',
    usageCost: 'Free · Unlimited',
    version: '1.0.0',
    enabled: true,
  },
  'unit-converter': {
    slug: 'calculator-unit-converter',
    aliases: ['unit-converter'],
    workspaceKey: 'calculator-unit-converter',
    name: 'Calculator, GST, EMI & Units',
    shortDescription: 'Safe math expression calculator, India GST calculator, loan EMI estimator, and unit converter.',
    category: 'unit-converters',
    tags: ['calculator', 'unit', 'converter', 'gst', 'emi', 'finance', 'math'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Exact numeric calculation',
    privacyNote: 'Calculated locally with a deterministic expression parser (no eval).',
    disclaimer: 'Tax & GST note: verify rates against current official notifications before filing. India’s GST shifted mainly to 5% and 18% (plus 40% for specified goods) from 22 September 2025.',
    usageCost: 'Free · Unlimited',
    version: '1.0.0',
    enabled: true,
  },
  'jwt-decoder': {
    slug: 'jwt-hash-timestamp',
    aliases: ['jwt-decoder'],
    workspaceKey: 'jwt-hash-timestamp',
    name: 'JWT Decoder, Hash & Timestamp',
    shortDescription: 'Decode JWT payloads locally, generate SHA-256/512 hashes, and convert Unix timestamps.',
    category: 'developer-and-web',
    tags: ['jwt', 'hash', 'sha256', 'timestamp', 'unix', 'iso'],
    status: 'native',
    accessTier: 'free',
    outputType: 'Decoded JSON, hash, or date',
    privacyNote: 'Decode only: does not verify cryptographic signatures or transmit tokens.',
    usageCost: 'Free · Unlimited',
    version: '1.0.0',
    enabled: true,
  },

  // 3 CONNECTED AI TOOLS (real server-side @google/genai Interactions API)
  'ai-chat-assistant': {
    slug: 'ai-assistant',
    aliases: ['ai-chat-assistant'],
    workspaceKey: 'ai-assistant',
    name: 'AI Workflow Assistant',
    shortDescription: 'Discover tools, draft content, and troubleshoot workflows through server-side Gemini AI.',
    category: 'ai-tools',
    tags: ['ai', 'assistant', 'chat', 'gemini', 'workflow'],
    status: 'connected',
    accessTier: 'free',
    outputType: 'Conversational response',
    privacyNote: 'Processed via server-side Gemini API with store: false. Do not paste secrets.',
    usageCost: '1 AI credit per message',
    providerRequirement: 'GEMINI_API_KEY (server-side)',
    version: '1.0.0',
    enabled: true,
  },
  'ai-summarizer': {
    slug: 'ai-summarizer',
    workspaceKey: 'ai-summarizer',
    name: 'AI Summarizer & Rewrite',
    shortDescription: 'Turn long articles, notes, or drafts into executive summaries, bullets, or cleaner prose.',
    category: 'ai-tools',
    tags: ['ai', 'summarize', 'rewrite', 'editing', 'notes'],
    status: 'connected',
    accessTier: 'free',
    outputType: 'Structured summary or rewrite',
    privacyNote: 'Processed server-side without retaining prompts. Review outputs for accuracy.',
    usageCost: '1 AI credit per run',
    providerRequirement: 'GEMINI_API_KEY (server-side)',
    version: '1.0.0',
    enabled: true,
  },
  'ai-code-explainer': {
    slug: 'ai-code-explainer',
    workspaceKey: 'ai-code-explainer',
    name: 'AI Code Explainer & Prompt Builder',
    shortDescription: 'Break down unfamiliar code snippets or craft structured reusable prompts for LLMs.',
    category: 'ai-tools',
    tags: ['ai', 'code', 'explain', 'debug', 'prompt'],
    status: 'connected',
    accessTier: 'free',
    outputType: 'Technical breakdown or prompt',
    privacyNote: 'Remove private keys or credentials before submitting snippets.',
    usageCost: '1 AI credit per run',
    providerRequirement: 'GEMINI_API_KEY (server-side)',
    version: '1.0.0',
    enabled: true,
  },
};

function buildToolRegistry(): ToolDefinition[] {
  const liveFirst: ToolDefinition[] = [];
  const comingSoon: ToolDefinition[] = [];

  for (const [id, slug, name, catIdx, plannedIdx, tierIdx, buildPhase, flags] of TOOL_REGISTRY_SEED_TUPLES) {
    const category = SEED_CATEGORY_SLUGS[catIdx] as ToolCategoryId;
    const plannedStatus = SEED_PLANNED_STATUSES[plannedIdx] as Exclude<ToolStatus, 'coming_soon'>;
    const accessTier = SEED_ACCESS_TIERS[tierIdx] as AccessTier;
    const requiresAccount = Boolean(flags & 1);
    const requiresProvider = Boolean(flags & 2);
    const liveOverride = LIVE_OVERRIDES_BY_SEED_SLUG[slug];

    if (liveOverride) {
      liveFirst.push({
        id,
        ...liveOverride,
        plannedStatus,
        buildPhase,
        requiresAccount,
        requiresProvider,
      });
      continue;
    }

    const catName = CATEGORY_MAP.get(category)?.name ?? category;
    const disclaimer = getComplianceDisclaimer(name, category);
    const privacyNote = requiresProvider
      ? 'Planned with server-side credentials, strict timeouts, and usage quotas. Not active yet.'
      : requiresAccount
        ? 'Planned module using authenticated workspace storage with tenant isolation. Not active yet.'
        : plannedStatus === 'external'
          ? 'External directory entry: linked third-party services operate under their own privacy policies.'
          : 'Planned to run locally in your browser without uploading files or text. Not active yet.';

    const usageCost =
      accessTier === 'credits'
        ? 'Planned · Credits'
        : accessTier === 'pro'
          ? 'Planned · Pro tier'
          : 'Planned · Free';

    const providerRequirement = requiresProvider
      ? category === 'audio-and-video'
        ? 'Media transcoding worker (FFmpeg)'
        : category === 'ai-tools'
          ? 'Server-side AI provider API key'
          : category === 'pdf-and-documents'
            ? 'Document conversion / OCR worker'
            : 'External API / server compute'
      : requiresAccount
        ? 'Authenticated workspace database'
        : undefined;

    comingSoon.push({
      id,
      slug,
      name,
      shortDescription: buildSeedDescription(name, catName, plannedStatus, buildPhase, requiresAccount, requiresProvider),
      category,
      tags: buildSeedTags(name, slug, category),
      status: 'coming_soon',
      plannedStatus,
      buildPhase,
      requiresAccount,
      requiresProvider,
      accessTier,
      outputType: plannedStatus === 'external' ? 'Third-party link' : requiresAccount ? 'Workspace module' : 'Utility output',
      privacyNote,
      usageCost,
      providerRequirement,
      disclaimer,
      version: '0.1.0',
      enabled: false,
    });
  }

  // Keep featured & live tools at the top of the catalog so users immediately see working utilities.
  liveFirst.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  return [...liveFirst, ...comingSoon];
}

export const TOOL_REGISTRY: ToolDefinition[] = buildToolRegistry();

const TOOL_BY_SLUG = new Map<string, ToolDefinition>();
for (const tool of TOOL_REGISTRY) {
  TOOL_BY_SLUG.set(tool.slug, tool);
  if (tool.aliases) {
    for (const alias of tool.aliases) {
      if (!TOOL_BY_SLUG.has(alias)) {
        TOOL_BY_SLUG.set(alias, tool);
      }
    }
  }
}

export const TOOL_CATALOG_COUNTS = (() => {
  const byCategory: Record<string, number> = {};
  const byPlanned: Record<string, number> = {};
  const byPhase: Record<number, number> = {};
  let liveNative = 0;
  let liveConnected = 0;
  let comingSoon = 0;

  for (const t of TOOL_REGISTRY) {
    byCategory[t.category] = (byCategory[t.category] || 0) + 1;
    if (t.plannedStatus) byPlanned[t.plannedStatus] = (byPlanned[t.plannedStatus] || 0) + 1;
    if (t.buildPhase) byPhase[t.buildPhase] = (byPhase[t.buildPhase] || 0) + 1;
    if (t.status === 'native') liveNative++;
    else if (t.status === 'connected') liveConnected++;
    else comingSoon++;
  }

  return {
    total: TOOL_REGISTRY.length,
    categories: TOOL_CATEGORIES.length,
    liveNative,
    liveConnected,
    liveTotal: liveNative + liveConnected,
    comingSoon,
    byCategory,
    byPlanned,
    byPhase,
  };
})();

export const STATUS_LABELS: Record<ToolStatus, string> = {
  native: 'Native',
  connected: 'Connected AI',
  beta: 'Beta',
  coming_soon: 'Coming Soon',
  external: 'External',
};

export function getToolBySlug(slug: string): ToolDefinition | undefined {
  return TOOL_BY_SLUG.get(slug);
}

export function getCategoryName(id: ToolCategoryId): string {
  return CATEGORY_MAP.get(id)?.name || id;
}

export function searchAndFilterTools(
  tools: ToolDefinition[],
  options: {
    query?: string;
    category?: ToolCategoryId | string | 'all';
    status?: ToolStatus | 'all';
    plannedStatus?: Exclude<ToolStatus, 'coming_soon'> | 'all';
    buildPhase?: BuildPhase | 'all';
    favoritesOnly?: boolean;
    favoriteSlugs?: string[];
  },
): ToolDefinition[] {
  const q = (options.query || '').trim().toLowerCase();
  const favSet = new Set(options.favoriteSlugs || []);
  const normCat = normalizeCategoryId(options.category);

  return tools.filter((tool) => {
    if (normCat !== 'all' && tool.category !== normCat) {
      return false;
    }
    if (options.status && options.status !== 'all' && tool.status !== options.status) {
      return false;
    }
    if (options.plannedStatus && options.plannedStatus !== 'all' && tool.plannedStatus !== options.plannedStatus) {
      return false;
    }
    if (options.buildPhase && options.buildPhase !== 'all' && tool.buildPhase !== options.buildPhase) {
      return false;
    }
    if (
      options.favoritesOnly &&
      !favSet.has(tool.slug) &&
      !(tool.aliases && tool.aliases.some((a) => favSet.has(a)))
    ) {
      return false;
    }
    if (!q) return true;
    const catName = getCategoryName(tool.category).toLowerCase();
    return (
      tool.name.toLowerCase().includes(q) ||
      tool.slug.toLowerCase().includes(q) ||
      tool.shortDescription.toLowerCase().includes(q) ||
      catName.includes(q) ||
      tool.tags.some((tag) => tag.toLowerCase().includes(q)) ||
      tool.status.toLowerCase().includes(q) ||
      (tool.plannedStatus ? tool.plannedStatus.toLowerCase().includes(q) : false)
    );
  });
}
