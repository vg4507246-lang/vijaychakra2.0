import crypto from 'node:crypto';
import { getAuthConfig } from '../auth/config';

const EPHEMERAL_CHAT_SECRET = crypto.randomBytes(32).toString('hex');

function getChatTokenSecret(): string {
  const dedicated = process.env.CHAT_TOKEN_SECRET?.trim();
  if (dedicated && dedicated.length >= 16) return dedicated;
  const authCfg = getAuthConfig();
  if (!authCfg.authSecretEphemeral && authCfg.authSecret.length >= 16) {
    return authCfg.authSecret;
  }
  return EPHEMERAL_CHAT_SECRET;
}

export interface ChatAccessTokenPayload {
  sub: string;
  name: string;
  authSource: 'session' | 'firebase';
  iat: number;
  exp: number;
}

export const CHAT_ACCESS_TOKEN_TTL_SECONDS = 300; // 5 minutes short-lived token

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Buffer {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(normalized, 'base64');
}

export function signChatAccessToken(input: {
  uid: string;
  name: string;
  authSource: 'session' | 'firebase';
  ttlSeconds?: number;
  secretOverride?: string;
}): { token: string; expiresAt: string; ttlSeconds: number } {
  const ttlSeconds = Math.max(30, Math.min(3600, Math.floor(input.ttlSeconds ?? CHAT_ACCESS_TOKEN_TTL_SECONDS)));
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: ChatAccessTokenPayload = {
    sub: input.uid,
    name: input.name.slice(0, 120) || 'User',
    authSource: input.authSource,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'VCT' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const secret = input.secretOverride || getChatTokenSecret();
  const sigB64 = base64UrlEncode(crypto.createHmac('sha256', secret).update(signingInput).digest());
  return {
    token: `${signingInput}.${sigB64}`,
    expiresAt: new Date((nowSec + ttlSeconds) * 1000).toISOString(),
    ttlSeconds,
  };
}

export function verifyChatAccessToken(
  token: string | undefined | null,
  secretOverride?: string,
  nowSecOverride?: number,
): { ok: true; payload: ChatAccessTokenPayload } | { ok: false; reason: 'missing' | 'malformed' | 'signature' | 'expired' } {
  if (!token || typeof token !== 'string') return { ok: false, reason: 'missing' };
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'malformed' };
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return { ok: false, reason: 'malformed' };

  const secret = secretOverride || getChatTokenSecret();
  const expectedSig = crypto.createHmac('sha256', secret).update(`${headerB64}.${payloadB64}`).digest();
  let providedSig: Buffer;
  try {
    providedSig = base64UrlDecode(sigB64);
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(providedSig, expectedSig)) {
    return { ok: false, reason: 'signature' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));
  } catch {
    return { ok: false, reason: 'malformed' };
  }

  if (!parsed || typeof parsed !== 'object') return { ok: false, reason: 'malformed' };
  const rec = parsed as Partial<ChatAccessTokenPayload>;
  if (
    typeof rec.sub !== 'string' ||
    !rec.sub ||
    typeof rec.name !== 'string' ||
    (rec.authSource !== 'session' && rec.authSource !== 'firebase') ||
    typeof rec.iat !== 'number' ||
    typeof rec.exp !== 'number'
  ) {
    return { ok: false, reason: 'malformed' };
  }

  const nowSec = nowSecOverride ?? Math.floor(Date.now() / 1000);
  if (nowSec >= rec.exp) return { ok: false, reason: 'expired' };

  return { ok: true, payload: rec as ChatAccessTokenPayload };
}

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface IceConfigurationResponse {
  iceServers: IceServerConfig[];
  turnConfigured: boolean;
  turnMode: 'ephemeral_hmac' | 'static' | 'stun_only';
  ttlSeconds: number;
  expiresAt: string;
}

function splitUrlList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((u) => u.trim())
    .filter((u) => /^(stun|stuns|turn|turns):/i.test(u));
}

/**
 * Generates WebRTC ICE server config strictly on the server.
 * Supports:
 *  - Time-limited coturn / REST HMAC-SHA1 credentials (TURN_URLS + TURN_SECRET)
 *  - Static TURN credentials (TURN_URLS + TURN_USERNAME + TURN_CREDENTIAL)
 *  - STUN-only fallback when no TURN server is configured yet (reported honestly via turnConfigured: false)
 */
export function buildIceServerConfig(uid: string): IceConfigurationResponse {
  const stunUrls = splitUrlList(process.env.STUN_URLS);
  const resolvedStun =
    stunUrls.length > 0
      ? stunUrls
      : ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'];

  const iceServers: IceServerConfig[] = [{ urls: resolvedStun }];
  const turnUrls = splitUrlList(process.env.TURN_URLS);
  const turnSecret = process.env.TURN_SECRET?.trim() || '';
  const turnUser = process.env.TURN_USERNAME?.trim() || '';
  const turnCred = process.env.TURN_CREDENTIAL?.trim() || '';
  const ttlRaw = Number(process.env.TURN_TTL_SECONDS || 3600);
  const ttlSeconds = Number.isFinite(ttlRaw) ? Math.max(300, Math.min(86400, Math.floor(ttlRaw))) : 3600;
  const expiresEpoch = Math.floor(Date.now() / 1000) + ttlSeconds;

  if (turnUrls.length > 0 && turnSecret) {
    // Standard RFC/coturn TURN REST API ephemeral credential format
    const safeUid = uid.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 48) || 'user';
    const username = `${expiresEpoch}:${safeUid}`;
    const credential = crypto.createHmac('sha1', turnSecret).update(username).digest('base64');
    iceServers.push({ urls: turnUrls, username, credential });
    return {
      iceServers,
      turnConfigured: true,
      turnMode: 'ephemeral_hmac',
      ttlSeconds,
      expiresAt: new Date(expiresEpoch * 1000).toISOString(),
    };
  }

  if (turnUrls.length > 0 && turnUser && turnCred) {
    iceServers.push({ urls: turnUrls, username: turnUser, credential: turnCred });
    return {
      iceServers,
      turnConfigured: true,
      turnMode: 'static',
      ttlSeconds,
      expiresAt: new Date(expiresEpoch * 1000).toISOString(),
    };
  }

  return {
    iceServers,
    turnConfigured: false,
    turnMode: 'stun_only',
    ttlSeconds,
    expiresAt: new Date(expiresEpoch * 1000).toISOString(),
  };
}
