import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { getAuthConfig } from './config';

export const BCRYPT_COST = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

// Precomputed valid bcrypt cost-12 hash used strictly for constant-time missing-user comparisons
const DUMMY_BCRYPT_HASH = bcrypt.hashSync('__vijaychakra_timing_equalizer_never_matches__', BCRYPT_COST);

export async function verifyPassword(plain: string, storedHash: string | null | undefined): Promise<boolean> {
  const hashToCheck = storedHash || DUMMY_BCRYPT_HASH;
  const ok = await bcrypt.compare(plain, hashToCheck);
  return Boolean(storedHash) && ok;
}

export function generateOpaqueToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

export function hashToken(token: string): string {
  const cfg = getAuthConfig();
  return crypto.createHmac('sha256', cfg.authSecret).update(token).digest('hex');
}

export function verifyTokenHash(token: string, expectedHexHash: string): boolean {
  const actual = hashToken(token);
  const a = Buffer.from(actual, 'hex');
  const b = Buffer.from(expectedHexHash, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashIdentifierForLog(value: string): string {
  const cfg = getAuthConfig();
  return crypto.createHmac('sha256', cfg.authSecret).update(value.trim().toLowerCase()).digest('hex').slice(0, 16);
}

export function generateTotpSecret(): string {
  return generateSecret();
}

export function buildTotpUri(email: string, secret: string): string {
  return generateURI({
    issuer: 'VijayChakra',
    label: email,
    secret,
  });
}

export function verifyTotpCode(token: string, secret: string): boolean {
  const cleaned = token.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) return false;
  try {
    const result = verifySync({ token: cleaned, secret });
    return Boolean(result && result.valid);
  } catch {
    return false;
  }
}

export function generateRecoveryCodes(count = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5, 10)}`);
  }
  return codes;
}

export function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashRecoveryCode(code: string): string {
  return hashToken(`recovery:${normalizeRecoveryCode(code)}`);
}

export function summarizeUserAgent(ua: string | undefined): string {
  if (!ua) return 'Unknown browser';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua) && !/Chromium/.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua) && !/Chrome\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua)
      ? 'macOS'
      : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad/.test(ua)
          ? 'iOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Device';
  return `${browser} on ${os}`;
}

export function computeDeviceHash(ua: string | undefined): string {
  return hashIdentifierForLog(summarizeUserAgent(ua));
}

export function maskIp(ip: string | undefined): string {
  if (!ip) return 'unknown';
  const clean = ip.replace(/^::ffff:/, '');
  if (clean.includes(':')) {
    return `${clean.split(':').slice(0, 2).join(':')}:*`;
  }
  const parts = clean.split('.');
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.*.*`;
  }
  return 'unknown';
}

export function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Verify Cloudflare Turnstile token when configured; degrade gracefully if unconfigured. */
export async function verifyTurnstileIfConfigured(
  token: string | undefined,
  remoteIp: string | undefined,
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getAuthConfig();
  if (!cfg.turnstileConfigured) {
    return { ok: true };
  }
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || !token?.trim()) {
    return { ok: false, error: 'Please complete the human verification check.' };
  }
  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', token.trim());
    if (remoteIp) form.set('remoteip', remoteIp);

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    const data = (await res.json()) as { success?: boolean };
    if (data.success) return { ok: true };
    return { ok: false, error: 'Human verification failed. Please retry.' };
  } catch {
    return { ok: false, error: 'Could not verify human check right now. Please retry.' };
  }
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
