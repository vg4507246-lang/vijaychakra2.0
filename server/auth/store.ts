import crypto from 'node:crypto';
import { hashIdentifierForLog, hashToken } from './security';

export type UserRole = 'user' | 'admin';

export interface AuthUserRecord {
  id: string;
  email: string; // normalized lowercase
  name: string;
  role: UserRole;
  passwordHash: string;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  totpEnabled: boolean;
  totpSecret: string | null;
  totpPendingSecret: string | null;
  recoveryCodeHashes: string[];
  connectedProviders: string[]; // e.g., ['password'] or ['password', 'google']
  knownDeviceHashes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  id: string; // public opaque session ID for UI listing/revocation (not the cookie secret)
  tokenHash: string;
  userId: string;
  rememberMe: boolean;
  deviceLabel: string;
  deviceHash: string;
  ipMasked: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

export interface OneTimeTokenRecord {
  id: string;
  tokenHash: string;
  userId: string;
  purpose: 'verify_email' | 'reset_password';
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export interface TwoFactorChallengeRecord {
  id: string;
  tokenHash: string;
  userId: string;
  rememberMe: boolean;
  expiresAt: string;
  attempts: number;
  createdAt: string;
}

export interface AuthAuditEvent {
  id: string;
  event:
    | 'signup_success'
    | 'login_success'
    | 'login_failure'
    | 'login_locked'
    | 'logout'
    | 'email_verified'
    | 'password_reset_requested'
    | 'password_reset_completed'
    | 'password_changed'
    | 'two_factor_enabled'
    | 'two_factor_disabled'
    | 'two_factor_failed'
    | 'recovery_code_used'
    | 'sessions_revoked_all'
    | 'session_revoked'
    | 'account_deleted'
    | 'role_changed';
  actorHash: string; // HMAC-hashed userId or email (never full email/password/token)
  ipHash: string;
  deviceLabel: string;
  createdAt: string;
  note?: string;
}

export interface DevOutboxEmail {
  id: string;
  toMasked: string;
  toHash: string;
  subject: string;
  purpose: string;
  actionUrl?: string;
  createdAt: string;
}

/**
 * In-memory authoritative server store for preview & local development.
 * When DATABASE_URL is connected to PostgreSQL/Cloud SQL, implement the same methods
 * backed by parameterized SQL queries.
 */
class InMemoryAuthStore {
  users = new Map<string, AuthUserRecord>();
  usersByEmail = new Map<string, string>();
  sessions = new Map<string, SessionRecord>(); // keyed by tokenHash
  tokens = new Map<string, OneTimeTokenRecord>(); // keyed by tokenHash
  challenges = new Map<string, TwoFactorChallengeRecord>(); // keyed by tokenHash
  auditLogs: AuthAuditEvent[] = [];
  devOutbox: DevOutboxEmail[] = [];

  createUser(params: {
    email: string;
    name: string;
    passwordHash: string;
    role?: UserRole;
    deviceHash?: string;
  }): AuthUserRecord {
    const now = new Date().toISOString();
    const id = `usr_${crypto.randomBytes(12).toString('hex')}`;
    const record: AuthUserRecord = {
      id,
      email: params.email,
      name: params.name,
      role: params.role || 'user',
      passwordHash: params.passwordHash,
      emailVerified: false,
      emailVerifiedAt: null,
      totpEnabled: false,
      totpSecret: null,
      totpPendingSecret: null,
      recoveryCodeHashes: [],
      connectedProviders: ['password'],
      knownDeviceHashes: params.deviceHash ? [params.deviceHash] : [],
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(id, record);
    this.usersByEmail.set(params.email, id);
    return record;
  }

  getUserById(id: string): AuthUserRecord | null {
    return this.users.get(id) || null;
  }

  getUserByEmail(email: string): AuthUserRecord | null {
    const id = this.usersByEmail.get(email.trim().toLowerCase());
    return id ? this.users.get(id) || null : null;
  }

  createSession(params: {
    userId: string;
    rawToken: string;
    rememberMe: boolean;
    deviceLabel: string;
    deviceHash: string;
    ipMasked: string;
  }): SessionRecord {
    const now = Date.now();
    const ttlMs = params.rememberMe ? 30 * 24 * 60 * 60_000 : 24 * 60 * 60_000;
    const tokenHash = hashToken(params.rawToken);
    const session: SessionRecord = {
      id: `ses_${crypto.randomBytes(8).toString('hex')}`,
      tokenHash,
      userId: params.userId,
      rememberMe: params.rememberMe,
      deviceLabel: params.deviceLabel,
      deviceHash: params.deviceHash,
      ipMasked: params.ipMasked,
      createdAt: new Date(now).toISOString(),
      lastActiveAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttlMs).toISOString(),
    };
    this.sessions.set(tokenHash, session);
    return session;
  }

  getSessionByRawToken(rawToken: string | undefined): SessionRecord | null {
    if (!rawToken) return null;
    const tokenHash = hashToken(rawToken);
    const session = this.sessions.get(tokenHash);
    if (!session) return null;
    if (Date.now() > Date.parse(session.expiresAt)) {
      this.sessions.delete(tokenHash);
      return null;
    }
    session.lastActiveAt = new Date().toISOString();
    return session;
  }

  deleteSessionByRawToken(rawToken: string | undefined): boolean {
    if (!rawToken) return false;
    return this.sessions.delete(hashToken(rawToken));
  }

  deleteSessionByIdForUser(sessionId: string, userId: string): boolean {
    for (const [hash, ses] of this.sessions.entries()) {
      if (ses.id === sessionId && ses.userId === userId) {
        this.sessions.delete(hash);
        return true;
      }
    }
    return false;
  }

  listSessionsForUser(userId: string): SessionRecord[] {
    const now = Date.now();
    const results: SessionRecord[] = [];
    for (const [hash, ses] of this.sessions.entries()) {
      if (now > Date.parse(ses.expiresAt)) {
        this.sessions.delete(hash);
        continue;
      }
      if (ses.userId === userId) results.push(ses);
    }
    results.sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
    return results;
  }

  revokeAllUserSessions(userId: string, keepTokenHash?: string): number {
    let removed = 0;
    for (const [hash, ses] of this.sessions.entries()) {
      if (ses.userId === userId && hash !== keepTokenHash) {
        this.sessions.delete(hash);
        removed += 1;
      }
    }
    return removed;
  }

  createOneTimeToken(params: {
    userId: string;
    rawToken: string;
    purpose: 'verify_email' | 'reset_password';
    ttlMs: number;
  }): OneTimeTokenRecord {
    // Invalidate previous unused tokens for the same user & purpose
    for (const existing of this.tokens.values()) {
      if (existing.userId === params.userId && existing.purpose === params.purpose && !existing.usedAt) {
        existing.usedAt = new Date().toISOString();
      }
    }
    const now = Date.now();
    const tokenHash = hashToken(params.rawToken);
    const rec: OneTimeTokenRecord = {
      id: `tok_${crypto.randomBytes(8).toString('hex')}`,
      tokenHash,
      userId: params.userId,
      purpose: params.purpose,
      expiresAt: new Date(now + params.ttlMs).toISOString(),
      usedAt: null,
      createdAt: new Date(now).toISOString(),
    };
    this.tokens.set(tokenHash, rec);
    return rec;
  }

  consumeOneTimeToken(
    rawToken: string,
    purpose: 'verify_email' | 'reset_password',
  ): { ok: true; record: OneTimeTokenRecord } | { ok: false; reason: 'invalid' | 'expired' | 'used' } {
    const rec = this.tokens.get(hashToken(rawToken));
    if (!rec || rec.purpose !== purpose) return { ok: false, reason: 'invalid' };
    if (rec.usedAt) return { ok: false, reason: 'used' };
    if (Date.now() > Date.parse(rec.expiresAt)) return { ok: false, reason: 'expired' };
    rec.usedAt = new Date().toISOString();
    return { ok: true, record: rec };
  }

  invalidatePurposeTokens(userId: string, purpose: 'verify_email' | 'reset_password') {
    const now = new Date().toISOString();
    for (const rec of this.tokens.values()) {
      if (rec.userId === userId && rec.purpose === purpose && !rec.usedAt) {
        rec.usedAt = now;
      }
    }
  }

  createChallenge(params: { userId: string; rawToken: string; rememberMe: boolean }): TwoFactorChallengeRecord {
    const now = Date.now();
    const tokenHash = hashToken(params.rawToken);
    const challenge: TwoFactorChallengeRecord = {
      id: `chg_${crypto.randomBytes(8).toString('hex')}`,
      tokenHash,
      userId: params.userId,
      rememberMe: params.rememberMe,
      expiresAt: new Date(now + 5 * 60_000).toISOString(),
      attempts: 0,
      createdAt: new Date(now).toISOString(),
    };
    this.challenges.set(tokenHash, challenge);
    return challenge;
  }

  getChallenge(rawToken: string): TwoFactorChallengeRecord | null {
    const ch = this.challenges.get(hashToken(rawToken));
    if (!ch) return null;
    if (Date.now() > Date.parse(ch.expiresAt)) {
      this.challenges.delete(ch.tokenHash);
      return null;
    }
    return ch;
  }

  deleteChallenge(rawToken: string): void {
    this.challenges.delete(hashToken(rawToken));
  }

  deleteUser(userId: string): boolean {
    const user = this.users.get(userId);
    if (!user) return false;
    this.users.delete(userId);
    this.usersByEmail.delete(user.email);
    this.revokeAllUserSessions(userId);
    for (const [h, t] of this.tokens.entries()) {
      if (t.userId === userId) this.tokens.delete(h);
    }
    for (const [h, c] of this.challenges.entries()) {
      if (c.userId === userId) this.challenges.delete(h);
    }
    return true;
  }

  appendAudit(params: {
    event: AuthAuditEvent['event'];
    actorIdentifier: string;
    ip: string;
    deviceLabel: string;
    note?: string;
  }): void {
    this.auditLogs.unshift({
      id: `aud_${crypto.randomBytes(6).toString('hex')}`,
      event: params.event,
      actorHash: hashIdentifierForLog(params.actorIdentifier),
      ipHash: hashIdentifierForLog(params.ip),
      deviceLabel: params.deviceLabel,
      createdAt: new Date().toISOString(),
      note: params.note,
    });
    if (this.auditLogs.length > 500) this.auditLogs.length = 500;
  }

  getRecentAuditsForUser(userId: string, limitCount = 20): AuthAuditEvent[] {
    const targetHash = hashIdentifierForLog(userId);
    return this.auditLogs.filter((a) => a.actorHash === targetHash).slice(0, limitCount);
  }

  recordDevOutbox(item: DevOutboxEmail): void {
    this.devOutbox.unshift(item);
    if (this.devOutbox.length > 50) this.devOutbox.length = 50;
  }
}

export const authStore = new InMemoryAuthStore();
