import express, { type Request, type Response, type NextFunction } from 'express';
import QRCode from 'qrcode';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  maskEmail,
  reauthPasswordSchema,
  resetPasswordSchema,
  signupSchema,
  twoFactorVerifySchema,
  verifyEmailTokenSchema,
} from '../../src/utils/authValidation';
import { getAuthConfig, getPublicAuthCapabilities } from './config';
import {
  buildPasswordResetEmail,
  buildSecurityAlertEmail,
  buildVerificationEmail,
  sendTransactionalEmail,
} from './emails';
import { defaultRateLimitStore, formatRetryMinutes } from './rateLimit';
import {
  buildTotpUri,
  computeDeviceHash,
  generateOpaqueToken,
  generateRecoveryCodes,
  generateTotpSecret,
  hashPassword,
  hashRecoveryCode,
  hashToken,
  maskIp,
  safeCompareStrings,
  summarizeUserAgent,
  verifyPassword,
  verifyTotpCode,
  verifyTurnstileIfConfigured,
} from './security';
import { authStore, type AuthUserRecord, type SessionRecord } from './store';

export const SESSION_COOKIE_NAME = 'vc_session';
export const CSRF_COOKIE_NAME = 'vc_csrf';

function getSafeBaseUrl(req: Request): string {
  const cfg = getAuthConfig();
  if (cfg.authUrl && cfg.authUrl !== 'http://localhost:3000') return cfg.authUrl;
  const proto = ((req.headers['x-forwarded-proto'] as string) || req.protocol || 'http').split(',')[0].trim();
  const host = ((req.headers['x-forwarded-host'] as string) || req.headers.host || 'localhost:3000').split(',')[0].trim();
  return `${proto === 'https' ? 'https' : 'http'}://${host}`;
}

function getClientIp(req: Request): string {
  return (req.ip || req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}

function isLoopbackIp(ip: string): boolean {
  return ip === '127.0.0.1' || ip === '::1' || ip === 'localhost';
}

function serializeCookie(
  name: string,
  value: string,
  opts: { maxAgeSeconds: number; httpOnly: boolean; secure: boolean; sameSite: 'lax' | 'strict' | 'none' },
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(opts.maxAgeSeconds))}`,
    `SameSite=${opts.sameSite === 'none' ? 'None' : opts.sameSite === 'strict' ? 'Strict' : 'Lax'}`,
  ];
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.secure) parts.push('Secure');
  if (opts.sameSite === 'none' && opts.secure) parts.push('Partitioned');
  return parts.join('; ');
}

function appendSetCookie(res: Response, cookieStr: string): void {
  const prev = res.getHeader('Set-Cookie');
  if (!prev) res.setHeader('Set-Cookie', [cookieStr]);
  else if (Array.isArray(prev)) res.setHeader('Set-Cookie', [...prev.map(String), cookieStr]);
  else res.setHeader('Set-Cookie', [String(prev), cookieStr]);
}

function setSessionCookie(res: Response, rawToken: string, rememberMe: boolean): void {
  const cfg = getAuthConfig();
  const maxAgeSeconds = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
  appendSetCookie(
    res,
    serializeCookie(SESSION_COOKIE_NAME, rawToken, {
      maxAgeSeconds,
      httpOnly: true,
      secure: cfg.cookieSecure,
      sameSite: cfg.cookieSameSite,
    }),
  );
}

function clearSessionCookie(res: Response): void {
  const cfg = getAuthConfig();
  appendSetCookie(
    res,
    serializeCookie(SESSION_COOKIE_NAME, '', {
      maxAgeSeconds: 0,
      httpOnly: true,
      secure: cfg.cookieSecure,
      sameSite: cfg.cookieSameSite,
    }),
  );
}

function issueCsrfCookie(req: Request, res: Response): string {
  const existing = (req.cookies?.[CSRF_COOKIE_NAME] as string | undefined) || '';
  if (existing && existing.length >= 24) return existing;
  const token = generateOpaqueToken(24);
  const cfg = getAuthConfig();
  appendSetCookie(
    res,
    serializeCookie(CSRF_COOKIE_NAME, token, {
      maxAgeSeconds: 24 * 60 * 60,
      httpOnly: false, // readable for double-submit X-CSRF-Token header
      secure: cfg.cookieSecure,
      sameSite: cfg.cookieSameSite,
    }),
  );
  return token;
}

function toPublicUser(user: AuthUserRecord) {
  return {
    id: user.id,
    email: user.email,
    emailMasked: maskEmail(user.email),
    name: user.name,
    role: user.role,
    emailVerified: user.emailVerified,
    totpEnabled: user.totpEnabled,
    recoveryCodesRemaining: user.recoveryCodeHashes.length,
    connectedProviders: user.connectedProviders,
    createdAt: user.createdAt,
  };
}

function getAuthenticatedSession(req: Request): { session: SessionRecord; user: AuthUserRecord } | null {
  const raw = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = authStore.getSessionByRawToken(raw);
  if (!session) return null;
  const user = authStore.getUserById(session.userId);
  if (!user) {
    authStore.deleteSessionByRawToken(raw);
    return null;
  }
  return { session, user };
}

function getRedirectTargetForUser(user: AuthUserRecord): string {
  return user.role === 'admin' ? '/admin' : '/dashboard';
}

export const authRouter = express.Router();

// Strict security headers on every auth endpoint
authRouter.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  next();
});

// Origin + CSRF double-submit verification for state-changing auth requests
function verifyCsrf(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  // Same-origin check when Origin header is present
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    const reqHost = ((req.headers['x-forwarded-host'] as string) || req.headers.host || '').split(',')[0].trim();
    try {
      const originHost = new URL(origin).host;
      if (reqHost && originHost !== reqHost) {
        res.status(403).json({ error: 'Cross-site request blocked.', code: 'CSRF_ORIGIN_MISMATCH' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid request origin.', code: 'CSRF_ORIGIN_INVALID' });
      return;
    }
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const headerToken = (req.headers['x-csrf-token'] as string | undefined) || '';
  if (!cookieToken || !headerToken || !safeCompareStrings(cookieToken, headerToken)) {
    res.status(403).json({
      error: 'Security check failed (missing or invalid CSRF token). Refresh the page and try again.',
      code: 'CSRF_INVALID',
    });
    return;
  }

  next();
}

// Public capabilities + CSRF token bootstrap
authRouter.get('/config', (req: Request, res: Response) => {
  const csrfToken = issueCsrfCookie(req, res);
  res.json({
    ...getPublicAuthCapabilities(),
    csrfToken,
  });
});

authRouter.get('/csrf', (req: Request, res: Response) => {
  const csrfToken = issueCsrfCookie(req, res);
  res.json({ csrfToken });
});

// Current session probe
authRouter.get('/me', (req: Request, res: Response) => {
  const csrfToken = issueCsrfCookie(req, res);
  const authCtx = getAuthenticatedSession(req);
  if (!authCtx) {
    res.json({ authenticated: false, user: null, currentSessionId: null, csrfToken });
    return;
  }
  res.json({
    authenticated: true,
    user: toPublicUser(authCtx.user),
    currentSessionId: authCtx.session.id,
    csrfToken,
  });
});

// Signup
authRouter.post('/signup', verifyCsrf, async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const deviceLabel = summarizeUserAgent(req.headers['user-agent']);
  const ipLimit = defaultRateLimitStore.hit(`signup:ip:${ip}`, 10, 15 * 60_000);
  if (!ipLimit.allowed) {
    res.status(429).json({
      error: `Too many signup attempts. Try again in ${formatRetryMinutes(ipLimit.retryAfterSeconds)}.`,
      retryAfterSeconds: ipLimit.retryAfterSeconds,
      code: 'RATE_LIMITED',
    });
    return;
  }

  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please fix the highlighted fields and try again.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const turnstileCheck = await verifyTurnstileIfConfigured(parsed.data.turnstileToken, ip);
  if (!turnstileCheck.ok) {
    res.status(400).json({ error: turnstileCheck.error || 'Human verification failed.', code: 'TURNSTILE_FAILED' });
    return;
  }

  const { email, name, password } = parsed.data;
  const existing = authStore.getUserByEmail(email);
  if (existing) {
    // Avoid disclosing exact account existence with a noisy duplicate alert; use calm guidance
    res.status(409).json({
      error: 'We could not create an account with those details. If you already have an account, sign in or reset your password.',
      code: 'SIGNUP_UNAVAILABLE',
    });
    return;
  }

  const passwordHash = await hashPassword(password);
  const deviceHash = computeDeviceHash(req.headers['user-agent']);
  const user = authStore.createUser({
    email,
    name,
    passwordHash,
    role: email === 'vg4507246@gmail.com' ? 'admin' : 'user',
    deviceHash,
  });

  // Create single-use email verification token (24h)
  const rawVerifyToken = generateOpaqueToken(32);
  authStore.createOneTimeToken({
    userId: user.id,
    rawToken: rawVerifyToken,
    purpose: 'verify_email',
    ttlMs: 24 * 60 * 60_000,
  });
  const baseUrl = getSafeBaseUrl(req);
  const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
  const emailResult = await sendTransactionalEmail(buildVerificationEmail(user.email, verifyUrl));

  // Issue fresh rotated session cookie
  const rawSession = generateOpaqueToken(32);
  const session = authStore.createSession({
    userId: user.id,
    rawToken: rawSession,
    rememberMe: false,
    deviceLabel,
    deviceHash,
    ipMasked: maskIp(ip),
  });
  setSessionCookie(res, rawSession, false);

  authStore.appendAudit({
    event: 'signup_success',
    actorIdentifier: user.id,
    ip,
    deviceLabel,
  });

  res.status(201).json({
    authenticated: true,
    user: toPublicUser(user),
    currentSessionId: session.id,
    verificationEmailSent: emailResult.delivered,
    emailDeliveryMode: emailResult.mode,
    redirectTo: '/verify-email?status=sent',
  });
});

// Login with progressive lockout, constant-time missing-user check, and optional 2FA challenge
authRouter.post('/login', verifyCsrf, async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const deviceLabel = summarizeUserAgent(req.headers['user-agent']);
  const ipLimit = defaultRateLimitStore.hit(`login:ip:${ip}`, 25, 15 * 60_000);
  if (!ipLimit.allowed) {
    res.status(429).json({
      error: `Too many sign-in attempts from this network. Try again in ${formatRetryMinutes(ipLimit.retryAfterSeconds)}.`,
      retryAfterSeconds: ipLimit.retryAfterSeconds,
      code: 'RATE_LIMITED',
    });
    return;
  }

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Enter a valid email address and password.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { email, password, rememberMe, turnstileToken } = parsed.data;
  const acctKey = `login:acct:${email}`;
  const acctState = defaultRateLimitStore.getState(acctKey);
  if (acctState.lockedUntil > Date.now()) {
    const retryAfterSeconds = Math.max(1, Math.ceil((acctState.lockedUntil - Date.now()) / 1000));
    authStore.appendAudit({
      event: 'login_locked',
      actorIdentifier: email,
      ip,
      deviceLabel,
    });
    res.status(423).json({
      error: `This account is temporarily locked after multiple failed attempts. Try again in ${formatRetryMinutes(retryAfterSeconds)}.`,
      retryAfterSeconds,
      code: 'ACCOUNT_LOCKED',
    });
    return;
  }

  // Require Turnstile after 3 failed attempts when configured
  if (acctState.attempts >= 3) {
    const turnstileCheck = await verifyTurnstileIfConfigured(turnstileToken, ip);
    if (!turnstileCheck.ok) {
      res.status(400).json({
        error: turnstileCheck.error || 'Complete the human verification check to continue.',
        requireCaptcha: true,
        code: 'TURNSTILE_REQUIRED',
      });
      return;
    }
  }

  const user = authStore.getUserByEmail(email);
  const passwordValid = await verifyPassword(password, user?.passwordHash);

  if (!user || !passwordValid) {
    const lock = defaultRateLimitStore.recordFailure(acctKey);
    authStore.appendAudit({
      event: 'login_failure',
      actorIdentifier: user ? user.id : email,
      ip,
      deviceLabel,
    });
    if (lock.lockedUntil > Date.now()) {
      res.status(423).json({
        error: `Too many failed sign-in attempts. Try again in ${formatRetryMinutes(lock.retryAfterSeconds)}.`,
        retryAfterSeconds: lock.retryAfterSeconds,
        code: 'ACCOUNT_LOCKED',
      });
      return;
    }
    res.status(401).json({
      error: 'Invalid email or password.',
      code: 'INVALID_CREDENTIALS',
      requireCaptcha: lock.attempts >= 3 && getAuthConfig().turnstileConfigured,
    });
    return;
  }

  // Clear failure counters upon valid primary credentials
  defaultRateLimitStore.reset(acctKey);

  // If 2FA is enabled, require TOTP / recovery code before issuing session cookie
  if (user.totpEnabled && user.totpSecret) {
    const challengeToken = generateOpaqueToken(32);
    authStore.createChallenge({ userId: user.id, rawToken: challengeToken, rememberMe });
    res.json({
      requiresTwoFactor: true,
      challengeToken,
      emailMasked: maskEmail(user.email),
    });
    return;
  }

  // Rotate any prior session token to prevent session fixation
  const priorRaw = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (priorRaw) authStore.deleteSessionByRawToken(priorRaw);

  const deviceHash = computeDeviceHash(req.headers['user-agent']);
  const isNewDevice = !user.knownDeviceHashes.includes(deviceHash);
  if (isNewDevice) {
    user.knownDeviceHashes.push(deviceHash);
    if (user.knownDeviceHashes.length > 20) user.knownDeviceHashes.shift();
    const baseUrl = getSafeBaseUrl(req);
    void sendTransactionalEmail(
      buildSecurityAlertEmail({
        to: user.email,
        purpose: 'new_device_login',
        subject: 'New device sign-in on VijayChakra',
        title: 'New sign-in detected',
        summary: 'Your VijayChakra account was just signed into from a device or browser we had not seen before.',
        deviceLabel,
        securityUrl: `${baseUrl}/account/security`,
      }),
    );
  }

  const rawSession = generateOpaqueToken(32);
  const session = authStore.createSession({
    userId: user.id,
    rawToken: rawSession,
    rememberMe,
    deviceLabel,
    deviceHash,
    ipMasked: maskIp(ip),
  });
  setSessionCookie(res, rawSession, rememberMe);

  authStore.appendAudit({
    event: 'login_success',
    actorIdentifier: user.id,
    ip,
    deviceLabel,
    note: isNewDevice ? 'new_device' : undefined,
  });

  res.json({
    authenticated: true,
    user: toPublicUser(user),
    currentSessionId: session.id,
    redirectTo: getRedirectTargetForUser(user),
  });
});

// Two-factor verification (TOTP or recovery code)
authRouter.post('/two-factor/verify', verifyCsrf, async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const deviceLabel = summarizeUserAgent(req.headers['user-agent']);
  const ipLimit = defaultRateLimitStore.hit(`2fa:ip:${ip}`, 15, 10 * 60_000);
  if (!ipLimit.allowed) {
    res.status(429).json({
      error: `Too many verification attempts. Try again in ${formatRetryMinutes(ipLimit.retryAfterSeconds)}.`,
      retryAfterSeconds: ipLimit.retryAfterSeconds,
      code: 'RATE_LIMITED',
    });
    return;
  }

  const parsed = twoFactorVerifySchema.safeParse(req.body);
  if (!parsed.success || !parsed.data.challengeToken) {
    res.status(400).json({ error: 'Enter a valid 6-digit code or recovery code.' });
    return;
  }

  const challenge = authStore.getChallenge(parsed.data.challengeToken);
  if (!challenge) {
    res.status(401).json({
      error: 'Your verification session expired. Please sign in again.',
      code: 'CHALLENGE_EXPIRED',
    });
    return;
  }

  const user = authStore.getUserById(challenge.userId);
  if (!user || !user.totpEnabled || !user.totpSecret) {
    authStore.deleteChallenge(parsed.data.challengeToken);
    res.status(401).json({ error: 'Two-factor challenge is no longer valid.', code: 'CHALLENGE_INVALID' });
    return;
  }

  const acctKey = `2fa:acct:${user.id}`;
  const lockState = defaultRateLimitStore.getState(acctKey);
  if (lockState.lockedUntil > Date.now()) {
    const retryAfterSeconds = Math.max(1, Math.ceil((lockState.lockedUntil - Date.now()) / 1000));
    res.status(423).json({
      error: `Too many failed codes. Try again in ${formatRetryMinutes(retryAfterSeconds)}.`,
      retryAfterSeconds,
      code: 'ACCOUNT_LOCKED',
    });
    return;
  }

  let verified = false;
  let usedRecovery = false;
  if (parsed.data.isRecoveryCode) {
    const candidateHash = hashRecoveryCode(parsed.data.code);
    const idx = user.recoveryCodeHashes.findIndex((h) => safeCompareStrings(h, candidateHash));
    if (idx !== -1) {
      user.recoveryCodeHashes.splice(idx, 1); // single-use recovery code
      verified = true;
      usedRecovery = true;
    }
  } else {
    verified = verifyTotpCode(parsed.data.code, user.totpSecret);
  }

  if (!verified) {
    challenge.attempts += 1;
    const lock = defaultRateLimitStore.recordFailure(acctKey);
    authStore.appendAudit({
      event: 'two_factor_failed',
      actorIdentifier: user.id,
      ip,
      deviceLabel,
    });
    if (challenge.attempts >= 5) {
      authStore.deleteChallenge(parsed.data.challengeToken);
      res.status(423).json({
        error: 'Too many invalid verification codes. Please sign in again.',
        code: 'CHALLENGE_LOCKED',
      });
      return;
    }
    res.status(401).json({
      error: parsed.data.isRecoveryCode
        ? 'That recovery code is invalid or already used.'
        : 'Invalid authenticator code. Check the current 6-digit code and try again.',
      code: 'INVALID_2FA_CODE',
      retryAfterSeconds: lock.retryAfterSeconds || undefined,
    });
    return;
  }

  authStore.deleteChallenge(parsed.data.challengeToken);
  defaultRateLimitStore.reset(acctKey);

  // Rotate session ID on login completion
  const priorRaw = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (priorRaw) authStore.deleteSessionByRawToken(priorRaw);

  const deviceHash = computeDeviceHash(req.headers['user-agent']);
  const rawSession = generateOpaqueToken(32);
  const session = authStore.createSession({
    userId: user.id,
    rawToken: rawSession,
    rememberMe: challenge.rememberMe,
    deviceLabel,
    deviceHash,
    ipMasked: maskIp(ip),
  });
  setSessionCookie(res, rawSession, challenge.rememberMe);

  authStore.appendAudit({
    event: usedRecovery ? 'recovery_code_used' : 'login_success',
    actorIdentifier: user.id,
    ip,
    deviceLabel,
    note: usedRecovery ? 'recovery_code_login' : 'totp_login',
  });

  res.json({
    authenticated: true,
    user: toPublicUser(user),
    currentSessionId: session.id,
    usedRecoveryCode: usedRecovery,
    redirectTo: getRedirectTargetForUser(user),
  });
});

// Logout (POST-only)
authRouter.post('/logout', verifyCsrf, (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const deviceLabel = summarizeUserAgent(req.headers['user-agent']);
  const authCtx = getAuthenticatedSession(req);
  const raw = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (raw) authStore.deleteSessionByRawToken(raw);
  clearSessionCookie(res);
  if (authCtx) {
    authStore.appendAudit({
      event: 'logout',
      actorIdentifier: authCtx.user.id,
      ip,
      deviceLabel,
    });
  }
  res.json({ ok: true, signedOut: true });
});

// Forgot password (always generic message to prevent user enumeration)
authRouter.post('/forgot-password', verifyCsrf, async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const deviceLabel = summarizeUserAgent(req.headers['user-agent']);
  const ipLimit = defaultRateLimitStore.hit(`forgot:ip:${ip}`, 8, 15 * 60_000);
  if (!ipLimit.allowed) {
    res.status(429).json({
      error: `Too many reset requests. Try again in ${formatRetryMinutes(ipLimit.retryAfterSeconds)}.`,
      retryAfterSeconds: ipLimit.retryAfterSeconds,
      code: 'RATE_LIMITED',
    });
    return;
  }

  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Enter a valid email address.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const turnstileCheck = await verifyTurnstileIfConfigured(parsed.data.turnstileToken, ip);
  if (!turnstileCheck.ok) {
    res.status(400).json({ error: turnstileCheck.error || 'Human verification failed.', code: 'TURNSTILE_FAILED' });
    return;
  }

  const { email } = parsed.data;
  defaultRateLimitStore.hit(`forgot:acct:${email}`, 3, 15 * 60_000);
  const user = authStore.getUserByEmail(email);

  if (user) {
    const rawToken = generateOpaqueToken(32);
    authStore.createOneTimeToken({
      userId: user.id,
      rawToken,
      purpose: 'reset_password',
      ttlMs: 30 * 60_000,
    });
    const baseUrl = getSafeBaseUrl(req);
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
    await sendTransactionalEmail(buildPasswordResetEmail(user.email, resetUrl));
    authStore.appendAudit({
      event: 'password_reset_requested',
      actorIdentifier: user.id,
      ip,
      deviceLabel,
    });
  }

  // Always return identical generic response and status code
  res.json({
    ok: true,
    message: "If an account exists, we've sent an email with password reset instructions.",
  });
});

// Reset password (single-use token, invalidates all active sessions)
authRouter.post('/reset-password', verifyCsrf, async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const deviceLabel = summarizeUserAgent(req.headers['user-agent']);
  const ipLimit = defaultRateLimitStore.hit(`reset:ip:${ip}`, 10, 15 * 60_000);
  if (!ipLimit.allowed) {
    res.status(429).json({
      error: `Too many requests. Try again in ${formatRetryMinutes(ipLimit.retryAfterSeconds)}.`,
      retryAfterSeconds: ipLimit.retryAfterSeconds,
      code: 'RATE_LIMITED',
    });
    return;
  }

  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please review the highlighted password requirements.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const consumed = authStore.consumeOneTimeToken(parsed.data.token, 'reset_password');
  if (!consumed.ok) {
    res.status(400).json({
      error:
        consumed.reason === 'expired'
          ? 'This password reset link has expired. Request a new link.'
          : 'This password reset link is invalid or has already been used.',
      code: consumed.reason === 'expired' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID',
    });
    return;
  }

  const user = authStore.getUserById(consumed.record.userId);
  if (!user) {
    res.status(400).json({ error: 'This password reset link is no longer valid.', code: 'TOKEN_INVALID' });
    return;
  }

  user.passwordHash = await hashPassword(parsed.data.password);
  user.updatedAt = new Date().toISOString();
  authStore.invalidatePurposeTokens(user.id, 'reset_password');
  // Invalidate ALL sessions across every device after password reset
  authStore.revokeAllUserSessions(user.id);
  clearSessionCookie(res);
  defaultRateLimitStore.reset(`login:acct:${user.email}`);

  const baseUrl = getSafeBaseUrl(req);
  await sendTransactionalEmail(
    buildSecurityAlertEmail({
      to: user.email,
      purpose: 'password_changed',
      subject: 'Your VijayChakra password was reset',
      title: 'Password reset completed',
      summary: 'Your account password was changed using a reset link and all active sessions were signed out.',
      deviceLabel,
      securityUrl: `${baseUrl}/account/security`,
    }),
  );

  authStore.appendAudit({
    event: 'password_reset_completed',
    actorIdentifier: user.id,
    ip,
    deviceLabel,
  });

  res.json({
    ok: true,
    message: 'Password updated and all active sessions signed out. Please sign in with your new password.',
  });
});

// Verify email (single-use token)
authRouter.post('/verify-email', verifyCsrf, (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const deviceLabel = summarizeUserAgent(req.headers['user-agent']);
  const parsed = verifyEmailTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Verification link is invalid.', code: 'TOKEN_INVALID' });
    return;
  }

  const consumed = authStore.consumeOneTimeToken(parsed.data.token, 'verify_email');
  if (!consumed.ok) {
    res.status(400).json({
      error:
        consumed.reason === 'expired'
          ? 'This verification link has expired. Request a new one below.'
          : 'This verification link is invalid or has already been used.',
      code: consumed.reason === 'expired' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID',
    });
    return;
  }

  const user = authStore.getUserById(consumed.record.userId);
  if (!user) {
    res.status(400).json({ error: 'Verification link is no longer valid.', code: 'TOKEN_INVALID' });
    return;
  }

  user.emailVerified = true;
  user.emailVerifiedAt = new Date().toISOString();
  user.updatedAt = user.emailVerifiedAt;
  authStore.appendAudit({
    event: 'email_verified',
    actorIdentifier: user.id,
    ip,
    deviceLabel,
  });

  res.json({ ok: true, user: toPublicUser(user) });
});

// Resend verification email
authRouter.post('/resend-verification', verifyCsrf, async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const ipLimit = defaultRateLimitStore.hit(`resend:ip:${ip}`, 5, 15 * 60_000);
  if (!ipLimit.allowed) {
    res.status(429).json({
      error: `Please wait ${formatRetryMinutes(ipLimit.retryAfterSeconds)} before requesting another verification email.`,
      retryAfterSeconds: ipLimit.retryAfterSeconds,
      code: 'RATE_LIMITED',
    });
    return;
  }

  const authCtx = getAuthenticatedSession(req);
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const targetUser = authCtx?.user || (rawEmail ? authStore.getUserByEmail(rawEmail) : null);

  if (targetUser && !targetUser.emailVerified) {
    const rawVerifyToken = generateOpaqueToken(32);
    authStore.createOneTimeToken({
      userId: targetUser.id,
      rawToken: rawVerifyToken,
      purpose: 'verify_email',
      ttlMs: 24 * 60 * 60_000,
    });
    const baseUrl = getSafeBaseUrl(req);
    const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
    await sendTransactionalEmail(buildVerificationEmail(targetUser.email, verifyUrl));
  }

  res.json({
    ok: true,
    message: 'If an unverified account matches, we sent a fresh verification link.',
  });
});

// Change password (requires auth + re-auth with current password; invalidates other sessions)
authRouter.post('/change-password', verifyCsrf, async (req: Request, res: Response) => {
  const authCtx = getAuthenticatedSession(req);
  if (!authCtx) {
    res.status(401).json({ error: 'Sign in to change your password.', code: 'UNAUTHORIZED' });
    return;
  }
  const ip = getClientIp(req);
  const deviceLabel = summarizeUserAgent(req.headers['user-agent']);

  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please check the highlighted password fields.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const valid = await verifyPassword(parsed.data.currentPassword, authCtx.user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Your current password is incorrect.', code: 'REAUTH_FAILED' });
    return;
  }

  authCtx.user.passwordHash = await hashPassword(parsed.data.newPassword);
  authCtx.user.updatedAt = new Date().toISOString();
  authStore.invalidatePurposeTokens(authCtx.user.id, 'reset_password');

  // Rotate current session and revoke ALL other sessions across devices
  authStore.revokeAllUserSessions(authCtx.user.id);
  const newRawSession = generateOpaqueToken(32);
  const newSession = authStore.createSession({
    userId: authCtx.user.id,
    rawToken: newRawSession,
    rememberMe: authCtx.session.rememberMe,
    deviceLabel,
    deviceHash: authCtx.session.deviceHash,
    ipMasked: maskIp(ip),
  });
  setSessionCookie(res, newRawSession, authCtx.session.rememberMe);

  const baseUrl = getSafeBaseUrl(req);
  await sendTransactionalEmail(
    buildSecurityAlertEmail({
      to: authCtx.user.email,
      purpose: 'password_changed',
      subject: 'Your VijayChakra password was changed',
      title: 'Password changed',
      summary: 'Your account password was updated from Account Security and other active sessions were signed out.',
      deviceLabel,
      securityUrl: `${baseUrl}/account/security`,
    }),
  );

  authStore.appendAudit({
    event: 'password_changed',
    actorIdentifier: authCtx.user.id,
    ip,
    deviceLabel,
  });

  res.json({
    ok: true,
    currentSessionId: newSession.id,
    message: 'Password changed and other active devices signed out.',
  });
});

// Two-factor enrollment (requires verified email + re-auth password)
authRouter.post('/two-factor/enroll', verifyCsrf, async (req: Request, res: Response) => {
  const authCtx = getAuthenticatedSession(req);
  if (!authCtx) {
    res.status(401).json({ error: 'Sign in first.', code: 'UNAUTHORIZED' });
    return;
  }
  if (!authCtx.user.emailVerified) {
    res.status(403).json({
      error: 'Verify your email address before enabling two-factor authentication.',
      code: 'EMAIL_NOT_VERIFIED',
    });
    return;
  }

  const parsed = reauthPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter your current password to begin 2FA setup.' });
    return;
  }
  const ok = await verifyPassword(parsed.data.password, authCtx.user.passwordHash);
  if (!ok) {
    res.status(401).json({ error: 'Incorrect password.', code: 'REAUTH_FAILED' });
    return;
  }

  const secret = generateTotpSecret();
  authCtx.user.totpPendingSecret = secret;
  const otpauthUri = buildTotpUri(authCtx.user.email, secret);
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, { width: 220, margin: 1 });

  res.json({
    ok: true,
    secret,
    otpauthUri,
    qrDataUrl,
  });
});

// Confirm 2FA setup and issue single-display hashed recovery codes
authRouter.post('/two-factor/confirm', verifyCsrf, async (req: Request, res: Response) => {
  const authCtx = getAuthenticatedSession(req);
  if (!authCtx) {
    res.status(401).json({ error: 'Sign in first.', code: 'UNAUTHORIZED' });
    return;
  }
  const pending = authCtx.user.totpPendingSecret;
  if (!pending) {
    res.status(400).json({ error: 'No pending two-factor setup found. Start enrollment again.' });
    return;
  }

  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!verifyTotpCode(code, pending)) {
    res.status(400).json({ error: 'That 6-digit code did not match. Verify your authenticator clock and retry.' });
    return;
  }

  const recoveryCodes = generateRecoveryCodes(10);
  authCtx.user.totpSecret = pending;
  authCtx.user.totpPendingSecret = null;
  authCtx.user.totpEnabled = true;
  authCtx.user.recoveryCodeHashes = recoveryCodes.map(hashRecoveryCode);
  authCtx.user.updatedAt = new Date().toISOString();

  const ip = getClientIp(req);
  const deviceLabel = summarizeUserAgent(req.headers['user-agent']);
  const baseUrl = getSafeBaseUrl(req);
  await sendTransactionalEmail(
    buildSecurityAlertEmail({
      to: authCtx.user.email,
      purpose: 'two_factor_enabled',
      subject: 'Two-factor authentication enabled on VijayChakra',
      title: 'Two-factor authentication enabled',
      summary: 'Authenticator app protection and single-use recovery codes are now active on your account.',
      deviceLabel,
      securityUrl: `${baseUrl}/account/security`,
    }),
  );

  authStore.appendAudit({
    event: 'two_factor_enabled',
    actorIdentifier: authCtx.user.id,
    ip,
    deviceLabel,
  });

  res.json({
    ok: true,
    recoveryCodes, // Shown once only!
    user: toPublicUser(authCtx.user),
  });
});

// Disable 2FA (requires re-auth password + current TOTP or recovery code)
authRouter.post('/two-factor/disable', verifyCsrf, async (req: Request, res: Response) => {
  const authCtx = getAuthenticatedSession(req);
  if (!authCtx) {
    res.status(401).json({ error: 'Sign in first.', code: 'UNAUTHORIZED' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

  const pwOk = await verifyPassword(password, authCtx.user.passwordHash);
  if (!pwOk) {
    res.status(401).json({ error: 'Incorrect password.', code: 'REAUTH_FAILED' });
    return;
  }

  if (authCtx.user.totpEnabled && authCtx.user.totpSecret) {
    const totpOk = verifyTotpCode(code, authCtx.user.totpSecret);
    const recHash = hashRecoveryCode(code);
    const recOk = authCtx.user.recoveryCodeHashes.some((h) => safeCompareStrings(h, recHash));
    if (!totpOk && !recOk) {
      res.status(400).json({ error: 'Enter a valid 6-digit authenticator code or recovery code to disable 2FA.' });
      return;
    }
  }

  authCtx.user.totpEnabled = false;
  authCtx.user.totpSecret = null;
  authCtx.user.totpPendingSecret = null;
  authCtx.user.recoveryCodeHashes = [];
  authCtx.user.updatedAt = new Date().toISOString();

  const ip = getClientIp(req);
  const deviceLabel = summarizeUserAgent(req.headers['user-agent']);
  const baseUrl = getSafeBaseUrl(req);
  await sendTransactionalEmail(
    buildSecurityAlertEmail({
      to: authCtx.user.email,
      purpose: 'two_factor_disabled',
      subject: 'Two-factor authentication disabled on VijayChakra',
      title: 'Two-factor authentication disabled',
      summary: 'Two-factor protection was turned off on your account.',
      deviceLabel,
      securityUrl: `${baseUrl}/account/security`,
    }),
  );

  authStore.appendAudit({
    event: 'two_factor_disabled',
    actorIdentifier: authCtx.user.id,
    ip,
    deviceLabel,
  });

  res.json({ ok: true, user: toPublicUser(authCtx.user) });
});

// Active sessions list & revocation
authRouter.get('/sessions', (req: Request, res: Response) => {
  const authCtx = getAuthenticatedSession(req);
  if (!authCtx) {
    res.status(401).json({ error: 'Sign in first.', code: 'UNAUTHORIZED' });
    return;
  }
  const sessions = authStore.listSessionsForUser(authCtx.user.id).map((s) => ({
    id: s.id,
    deviceLabel: s.deviceLabel,
    ipMasked: s.ipMasked,
    rememberMe: s.rememberMe,
    createdAt: s.createdAt,
    lastActiveAt: s.lastActiveAt,
    expiresAt: s.expiresAt,
    isCurrent: s.id === authCtx.session.id,
  }));
  res.json({ sessions, auditEvents: authStore.getRecentAuditsForUser(authCtx.user.id, 15) });
});

authRouter.delete('/sessions/:sessionId', verifyCsrf, (req: Request, res: Response) => {
  const authCtx = getAuthenticatedSession(req);
  if (!authCtx) {
    res.status(401).json({ error: 'Sign in first.', code: 'UNAUTHORIZED' });
    return;
  }
  const sessionId = String(req.params.sessionId || '');
  const removed = authStore.deleteSessionByIdForUser(sessionId, authCtx.user.id);
  if (sessionId === authCtx.session.id) clearSessionCookie(res);
  if (removed) {
    authStore.appendAudit({
      event: 'session_revoked',
      actorIdentifier: authCtx.user.id,
      ip: getClientIp(req),
      deviceLabel: summarizeUserAgent(req.headers['user-agent']),
    });
  }
  res.json({ ok: removed, signedOutCurrent: sessionId === authCtx.session.id });
});

authRouter.post('/sessions/revoke-all', verifyCsrf, (req: Request, res: Response) => {
  const authCtx = getAuthenticatedSession(req);
  if (!authCtx) {
    res.status(401).json({ error: 'Sign in first.', code: 'UNAUTHORIZED' });
    return;
  }
  const includeCurrent = req.body?.includeCurrent !== false;
  const keepHash = includeCurrent ? undefined : hashToken(String(req.cookies?.[SESSION_COOKIE_NAME] || ''));
  const count = authStore.revokeAllUserSessions(authCtx.user.id, keepHash);
  if (includeCurrent) clearSessionCookie(res);
  authStore.appendAudit({
    event: 'sessions_revoked_all',
    actorIdentifier: authCtx.user.id,
    ip: getClientIp(req),
    deviceLabel: summarizeUserAgent(req.headers['user-agent']),
  });
  res.json({ ok: true, revokedCount: count, signedOutCurrent: includeCurrent });
});

// Account export (verified email required)
authRouter.post('/account/export', verifyCsrf, (req: Request, res: Response) => {
  const authCtx = getAuthenticatedSession(req);
  if (!authCtx) {
    res.status(401).json({ error: 'Sign in first.', code: 'UNAUTHORIZED' });
    return;
  }
  if (!authCtx.user.emailVerified) {
    res.status(403).json({
      error: 'Verify your email address before exporting account data.',
      code: 'EMAIL_NOT_VERIFIED',
    });
    return;
  }
  res.json({
    exportedAt: new Date().toISOString(),
    service: 'VijayChakra Universal Tools',
    account: toPublicUser(authCtx.user),
    activeSessionsCount: authStore.listSessionsForUser(authCtx.user.id).length,
    recentSecurityEvents: authStore.getRecentAuditsForUser(authCtx.user.id, 30),
  });
});

// Account deletion (verified + re-auth required)
authRouter.post('/account/delete', verifyCsrf, async (req: Request, res: Response) => {
  const authCtx = getAuthenticatedSession(req);
  if (!authCtx) {
    res.status(401).json({ error: 'Sign in first.', code: 'UNAUTHORIZED' });
    return;
  }
  const parsed = reauthPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter your current password to delete your account.' });
    return;
  }
  const ok = await verifyPassword(parsed.data.password, authCtx.user.passwordHash);
  if (!ok) {
    res.status(401).json({ error: 'Incorrect password.', code: 'REAUTH_FAILED' });
    return;
  }
  const uid = authCtx.user.id;
  authStore.deleteUser(uid);
  clearSessionCookie(res);
  authStore.appendAudit({
    event: 'account_deleted',
    actorIdentifier: uid,
    ip: getClientIp(req),
    deviceLabel: summarizeUserAgent(req.headers['user-agent']),
  });
  res.json({ ok: true, deleted: true });
});

// Honest OAuth endpoint stub for unconfigured server-side OAuth providers
authRouter.get('/oauth/:provider', (req: Request, res: Response) => {
  const provider = String(req.params.provider || '').toLowerCase();
  const cfg = getAuthConfig();
  if (provider === 'google' && !cfg.googleOAuthConfigured) {
    res.status(501).json({
      error: 'Server-side Google OAuth is not configured (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET). Use Firebase Google Sign-In on /login.',
      code: 'PROVIDER_NOT_CONFIGURED',
    });
    return;
  }
  if (provider === 'github' && !cfg.githubOAuthConfigured) {
    res.status(501).json({
      error: 'GitHub sign-in is not configured (set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET).',
      code: 'PROVIDER_NOT_CONFIGURED',
    });
    return;
  }
  res.status(404).json({ error: 'Unknown authentication provider.' });
});

// Strictly non-production, loopback-only outbox for local E2E testing of verify-email / reset-password links
authRouter.get('/dev-outbox', (req: Request, res: Response) => {
  const cfg = getAuthConfig();
  const ip = getClientIp(req);
  if (cfg.isProd || !isLoopbackIp(ip)) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
  res.json({ emails: authStore.devOutbox.slice(0, 20) });
});
