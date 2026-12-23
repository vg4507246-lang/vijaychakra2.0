# VijayChakra Universal Tools

**One Platform. Every Tool.** — A SaaS workspace combining browser-native developer/utility tools, server-backed Gemini AI modules, Stripe billing, and a full authentication & account security suite.

## Quick Start

```bash
npm install
npm run dev
```

The Express + Vite dev server runs on `http://localhost:3000`.

## Running Tests

```bash
npx --yes tsx --test src/utils/toolLogic.test.ts src/utils/authValidation.test.ts
```

## Authentication & Security Configuration

Copy `.env.example` to `.env` (or configure secrets in your hosting platform's secret manager — **never commit real secrets**).

| Feature | Env Vars | Behavior When Unset |
|---|---|---|
| Session Signing Secret | `AUTH_SECRET` | Generates an ephemeral random secret on boot (sessions reset on restart). **Set a persistent 32+ byte secret in production.** |
| Canonical URL | `AUTH_URL` / `APP_URL` | Used in email verification/reset links and Origin checks. |
| Cross-site iframe cookies | `AUTH_COOKIE_SAME_SITE` | Defaults to `lax`. Set `none` for cross-site iframe previews (`Secure; SameSite=None; Partitioned`). |
| Strict framing CSP | `AUTH_STRICT_FRAME_ANCESTORS` | Set `true` in standalone production deployments to add `frame-ancestors 'none'` on HTML responses. |
| Database / Redis | `DATABASE_URL`, `REDIS_URL` | Falls back to single-node `InMemoryAuthStore` and `InMemoryRateLimitStore`. Wire Postgres/Redis adapters before horizontal scaling. |
| Google Sign-In | Firebase client config (`src/lib/firebase.ts`) | Uses real Firebase `GoogleAuthProvider`. |
| Server OAuth (optional) | `GOOGLE_CLIENT_ID`/`SECRET`, `GITHUB_CLIENT_ID`/`SECRET` | Hidden in the UI when unset; returns HTTP `501` if called directly. |
| Transactional Email | `EMAIL_PROVIDER` (`resend` \| `sendgrid` \| `smtp`), `EMAIL_FROM`, `RESEND_API_KEY` / `SENDGRID_API_KEY` / `SMTP_*` | Falls back to local loopback-only dev outbox (`GET /api/auth/dev-outbox`, disabled when `NODE_ENV=production`). |
| Turnstile Bot Check | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Disabled until both keys are set. |
| Stripe Billing | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*` | Returns clear setup notice until configured. |
| Gemini AI | `GEMINI_API_KEY` | Required for `/api/ai/*` tools. |

### OAuth Callback Redirect URIs
- Google (server OAuth, optional): `<AUTH_URL>/api/auth/oauth/google/callback`
- GitHub (server OAuth, optional): `<AUTH_URL>/api/auth/oauth/github/callback`

### Email Authentication DNS (SPF, DKIM, DMARC)
Configure these records for your sending domain before enabling production email delivery:
- **SPF (`TXT @`)**: `v=spf1 include:_spf.resend.com ~all` (replace with SendGrid/SMTP provider include)
- **DKIM (`CNAME` or `TXT`)**: Provided by your email provider dashboard
- **DMARC (`TXT _dmarc`)**: `v=DMARC1; p=quarantine; rua=mailto:dmarc@yourdomain.com; pct=100`

### Secret Rotation Procedure
1. Generate a new 32-byte secret: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`
2. Update `AUTH_SECRET` in your secret manager and restart all server instances. Existing sessions and outstanding verification/reset tokens signed with the previous secret are invalidated immediately.
3. Rotate `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, and OAuth client secrets via their respective dashboards on a 90-day schedule or immediately after suspected exposure.

## Authentication Routes (`noindex`, excluded from `sitemap.xml`)
- `/login` — Email/password + configured social sign-in, `callbackUrl` allowlist
- `/signup` — Registration with password strength meter, common-password check, terms/privacy notice
- `/forgot-password` — Anti-enumeration reset request
- `/reset-password` — Single-use token password reset (revokes all sessions)
- `/verify-email` — Token verification & resend
- `/two-factor` — TOTP or recovery code entry
- `/logout` — POST-based sign-out confirmation
- `/account/security` — Change password, TOTP 2FA setup/disable, active sessions, revoke all, data export & deletion
- `/error` — Friendly expired link, invalid token, locked account, `401`, and `403` views
