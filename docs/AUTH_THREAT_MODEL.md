# Authentication Threat Model — VijayChakra Universal Tools

This document describes the authentication protections currently implemented, how the system behaves when optional infrastructure is unconfigured, and what remains outside the scope of this single-node build. No software can guarantee immunity against all attacks; treat this as a living checklist.

## Implemented Controls
1. **Password Storage**: `bcryptjs` (cost factor 12). Minimum length 10 characters with local common-password rejection and client-only password strength feedback. Dummy bcrypt verification runs when an email does not exist to reduce timing side channels.
2. **Session Management**: Opaque random session tokens stored **hashed** (HMAC-SHA256) server-side. Sent in `HttpOnly` cookies (`SameSite=Lax` by default, or `SameSite=None; Secure; Partitioned` when `AUTH_COOKIE_SAME_SITE=none`). Sessions rotate on login and are revoked on password change, password reset, and sign-out-of-all-devices.
3. **CSRF & Origin Protection**: State-changing `/api/auth/*` endpoints enforce both same-origin validation (`Origin` / `Referer`) and double-submit CSRF tokens (`vc_csrf` cookie matched against `X-CSRF-Token` using `crypto.timingSafeEqual`).
4. **Anti-Enumeration & Open Redirect Defense**: Generic responses on login (`Invalid email or password`) and forgot-password (`If an account exists, we've sent an email`). `callbackUrl` is validated against an allowlist of relative same-site paths via `sanitizeCallbackUrl()`.
5. **Single-Use Short-Lived Tokens**: Email verification and password reset tokens are generated with `crypto.randomBytes`, stored hashed, expire promptly, and are invalidated immediately on use.
6. **Brute-Force & Progressive Lockout**: Per-IP and per-account rate limits plus progressive lockout thresholds (5 failures = 1 min, 6 = 2 min, 7 = 5 min, doubling up to 30 min) with `Retry-After` responses.
7. **2FA (TOTP) & Recovery Codes**: Built with `otplib` v13. Recovery codes are displayed once and stored hashed. Disabling 2FA requires password re-authentication.
8. **HTTP Security & Indexing**: Auth API routes send `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, and `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`. Auth pages emit `noindex, nofollow` and are excluded from `public/sitemap.xml` and `public/robots.txt`.
9. **Minimal Audit Logging**: Security events record event type, timestamp, and hashed actor/IP metadata without raw passwords, tokens, or full email addresses.

## Graceful Degradation (When Optional Env Vars Are Unset)
- **`AUTH_SECRET` unset**: Uses a random ephemeral secret per process; sessions reset on restart.
- **`DATABASE_URL` / `REDIS_URL` unset**: Uses in-memory adapters (`InMemoryAuthStore`, `InMemoryRateLimitStore`); state does not persist across restarts or multiple server replicas.
- **`EMAIL_PROVIDER` / API keys unset**: Writes verification and reset links to a loopback-only dev outbox (`GET /api/auth/dev-outbox`, disabled in `NODE_ENV=production`).
- **Google/GitHub server OAuth unset**: Hidden from the UI and returns HTTP `501` if invoked directly.
- **`TURNSTILE_SITE_KEY` / `SECRET_KEY` unset**: CAPTCHA challenge step is skipped gracefully.

## Out of Scope / Residual Risks
- **Multi-instance persistence & shared rate limits**: Requires wiring PostgreSQL (`DATABASE_URL`) and Redis (`REDIS_URL`) adapters before scaling horizontally.
- **Standalone CSP `frame-ancestors`**: Applied to HTML pages only when `AUTH_STRICT_FRAME_ANCESTORS=true` so embedded preview environments continue functioning.
- **Manual assistive-tech QA**: Automated `axe-core` scans catch many WCAG defects, but real screen reader testing (NVDA/VoiceOver) and keyboard-only audits remain recommended before GA launch.
- **Infrastructure security**: TLS termination, WAF/DDoS filtering, secret manager rotation, and DNS SPF/DKIM/DMARC records must be configured in production hosting.
