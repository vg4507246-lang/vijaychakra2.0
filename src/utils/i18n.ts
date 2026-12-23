/**
 * English-first UI copy dictionary structured for future Hindi (hi) localization,
 * plus Indian number formatting (lakh/crore) and INR helpers.
 */
export type Locale = 'en';

export const STRINGS = {
  en: {
    brandName: 'VijayChakra',
    tagline: 'One Platform. Every Tool.',
    skipToContent: 'Skip to main content',
    searchPlaceholder: 'Search 1,000 tools (JSON, GST, PDF, QR...)',
    navHome: 'Home',
    navExplore: 'Explore',
    navSearch: 'Search',
    navFavorites: 'Favorites',
    navAccount: 'Account',
    navCategories: 'Categories',
    navDashboard: 'Dashboard',
    navAssistant: 'Assistant',
    navPricing: 'Pricing',
    navHelp: 'Help',
    signIn: 'Sign in',
    workspace: 'Workspace',
    comingSoonNote: 'This tool is honestly marked Coming Soon until built and tested end-to-end.',
    offlineNotice: 'You’re offline. Browser-native tools work locally; AI, sign-in, and billing need a connection.',
    emptyNoResults: 'No matching tools found',
    resetFilters: 'Reset filters',
    shareCopied: 'Link copied to clipboard.',
    installApp: 'Install App',
  },
} as const;

export type StringKey = keyof typeof STRINGS.en;

export function t(key: StringKey, locale: Locale = 'en'): string {
  return STRINGS[locale][key];
}

export function formatIndianNumber(value: number, maxFractionDigits = 2): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: maxFractionDigits }).format(value);
}

export function formatINR(value: number, maxFractionDigits = 2): string {
  if (!Number.isFinite(value)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

/**
 * Formats large INR values with human-friendly lakh / crore suffix when helpful.
 */
export function formatIndianCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  return formatINR(value, 0);
}
