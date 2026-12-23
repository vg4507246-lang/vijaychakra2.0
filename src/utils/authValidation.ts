import { z } from 'zod';

/**
 * Shared validation, normalization, password policy, and open-redirect protection
 * used identically by both the browser UI and the Express auth API.
 */

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_NAME_LENGTH = 100;

/** Curated subset of high-frequency weak/common passwords (lowercase). */
export const COMMON_PASSWORDS = new Set<string>([
  'password',
  'password123',
  'password1234',
  '1234567890',
  '12345678901',
  '123456789012',
  'qwerty12345',
  'qwertyuiop',
  'letmein1234',
  'welcome1234',
  'admin123456',
  'iloveyou123',
  'sunshine123',
  'football123',
  'monkey12345',
  'dragon12345',
  'changeme123',
  'vijaychakra',
  'passw0rd123',
  'p@ssword123',
  'abc12345678',
  '1111111111',
  '0000000000',
  'trustno1234',
  'master12345',
  'superman123',
  'baseball123',
  'princess123',
  'starwars123',
  'shadow12345',
]);

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isCommonPassword(password: string): boolean {
  const lower = password.trim().toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) return true;
  // Reject trivial repeated single-character passwords like "aaaaaaaaaa"
  if (lower.length >= MIN_PASSWORD_LENGTH && /^(.)\1+$/.test(lower)) return true;
  return false;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very weak' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
  checks: {
    minLength: boolean;
    notCommon: boolean;
    hasMixedCase: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
}

/** Local-only password strength estimator (never leaves the browser). */
export function evaluateLocalPasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= MIN_PASSWORD_LENGTH,
    notCommon: password.length > 0 && !isCommonPassword(password),
    hasMixedCase: /[a-z]/.test(password) && /[A-Z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
  };

  if (!password) {
    return { score: 0, label: 'Very weak', checks };
  }
  if (!checks.notCommon) {
    return { score: 1, label: 'Weak', checks };
  }

  let points = 0;
  if (checks.minLength) points += 1;
  if (password.length >= 14) points += 1;
  if (checks.hasMixedCase) points += 1;
  if (checks.hasNumber) points += 1;
  if (checks.hasSymbol) points += 1;

  const clamped = Math.min(4, Math.max(1, points)) as 1 | 2 | 3 | 4;
  const labels: Record<0 | 1 | 2 | 3 | 4, PasswordStrengthResult['label']> = {
    0: 'Very weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very strong',
  };

  return {
    score: clamped,
    label: labels[clamped],
    checks,
  };
}

/** Same-site path prefixes allowed for post-login callbackUrl redirects. */
const ALLOWED_CALLBACK_PREFIXES = [
  '/',
  '/dashboard',
  '/admin',
  '/tools',
  '/tool/',
  '/assistant',
  '/pricing',
  '/help',
  '/account/security',
  '/messages',
  '/legal/',
];

/**
 * Validates callbackUrl against a strict same-site allowlist to block open redirects.
 * Rejects protocol-relative URLs (//evil.com), backslashes, external schemes,
 * control characters, and auth pages to prevent redirect loops.
 */
export function sanitizeCallbackUrl(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return fallback;

  // Block control chars, whitespace, backslashes, or non-leading-slash paths
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//')) return fallback;
  if (trimmed.includes('\\') || /[\u0000-\u001F\u007F]/.test(trimmed)) return fallback;

  // Decode once to block encoded bypasses like /%2f/evil.com or /%5cevil.com
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return fallback;
  }
  if (decoded.startsWith('//') || decoded.includes('\\') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decoded)) {
    return fallback;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, 'http://localhost');
  } catch {
    return fallback;
  }
  if (parsed.origin !== 'http://localhost') return fallback;

  const pathname = parsed.pathname;
  // Never bounce back onto auth loop routes
  const blockedAuthPaths = [
    '/login',
    '/signup',
    '/logout',
    '/forgot-password',
    '/reset-password',
    '/two-factor',
  ];
  if (blockedAuthPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return fallback;
  }

  const allowed = ALLOWED_CALLBACK_PREFIXES.some((prefix) =>
    prefix === '/' ? pathname === '/' : pathname === prefix || pathname.startsWith(prefix),
  );
  if (!allowed) return fallback;

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

/** Mask an email address for logs or UI display without exposing the full address. */
export function maskEmail(email: string): string {
  const normalized = normalizeEmail(email);
  const atIdx = normalized.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export const emailSchema = z
  .string()
  .trim()
  .min(3, 'Enter a valid email address.')
  .max(MAX_EMAIL_LENGTH, `Email must be ${MAX_EMAIL_LENGTH} characters or fewer.`)
  .transform(normalizeEmail)
  .pipe(z.string().email('Enter a valid email address.'));

export const strongPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
  .max(MAX_PASSWORD_LENGTH, `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`)
  .refine((val) => !isCommonPassword(val), {
    message: 'This password is too common. Choose a more unique phrase.',
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(MAX_PASSWORD_LENGTH),
  rememberMe: z.boolean().optional().default(false),
  turnstileToken: z.string().max(4096).optional(),
});

export const signupSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Enter your full name (at least 2 characters).')
      .max(MAX_NAME_LENGTH, `Name must be ${MAX_NAME_LENGTH} characters or fewer.`),
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string().max(MAX_PASSWORD_LENGTH).optional().or(z.literal('')),
    acceptTerms: z.literal(true, {
      error: 'You must accept the Terms of Service and Privacy Policy.',
    }),
    turnstileToken: z.string().max(4096).optional(),
  })
  .refine(
    (data) => !data.confirmPassword || data.confirmPassword === data.password,
    {
      message: 'Passwords do not match.',
      path: ['confirmPassword'],
    },
  );

export const forgotPasswordSchema = z.object({
  email: emailSchema,
  turnstileToken: z.string().max(4096).optional(),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Reset link token is invalid.').max(256),
    password: strongPasswordSchema,
    confirmPassword: z.string().max(MAX_PASSWORD_LENGTH).optional().or(z.literal('')),
  })
  .refine(
    (data) => !data.confirmPassword || data.confirmPassword === data.password,
    {
      message: 'Passwords do not match.',
      path: ['confirmPassword'],
    },
  );

export const verifyEmailTokenSchema = z.object({
  token: z.string().trim().min(16, 'Verification token is invalid.').max(256),
});

export const twoFactorVerifySchema = z.object({
  challengeToken: z.string().trim().min(16).max(256).optional(),
  code: z
    .string()
    .trim()
    .min(6, 'Enter your 6-digit code or a recovery code.')
    .max(32)
    .transform((v) => v.replace(/\s+/g, '')),
  isRecoveryCode: z.boolean().optional().default(false),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.').max(MAX_PASSWORD_LENGTH),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().max(MAX_PASSWORD_LENGTH).optional().or(z.literal('')),
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'New password must be different from your current password.',
    path: ['newPassword'],
  })
  .refine((data) => !data.confirmPassword || data.confirmPassword === data.newPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const reauthPasswordSchema = z.object({
  password: z.string().min(1, 'Enter your password to confirm this action.').max(MAX_PASSWORD_LENGTH),
});
