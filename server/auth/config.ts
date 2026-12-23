import crypto from 'node:crypto';

export interface AuthEnvConfig {
  isProd: boolean;
  authSecret: string;
  authSecretEphemeral: boolean;
  authUrl: string;
  cookieSameSite: 'lax' | 'strict' | 'none';
  cookieSecure: boolean;
  strictFrameAncestors: boolean;
  databaseUrlConfigured: boolean;
  redisUrlConfigured: boolean;
  googleOAuthConfigured: boolean;
  githubOAuthConfigured: boolean;
  firebaseGoogleConfigured: boolean;
  emailProvider: 'resend' | 'sendgrid' | 'smtp' | 'dev_outbox';
  emailConfigured: boolean;
  emailFrom: string;
  turnstileSiteKey: string;
  turnstileConfigured: boolean;
}

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

export function getAuthConfig(): AuthEnvConfig {
  const isProd = process.env.NODE_ENV === 'production';
  const rawSecret = process.env.AUTH_SECRET?.trim();
  const authSecret = rawSecret && rawSecret.length >= 16 ? rawSecret : EPHEMERAL_SECRET;
  const authSecretEphemeral = !rawSecret || rawSecret.length < 16;

  const rawUrl = process.env.AUTH_URL?.trim() || process.env.APP_URL?.trim() || 'http://localhost:3000';
  const authUrl = rawUrl === 'MY_APP_URL' ? 'http://localhost:3000' : rawUrl.replace(/\/+$/, '');

  // In AI Studio preview iframes, third-party cookies require SameSite=None; Secure; Partitioned.
  // Production standalone deployments can set AUTH_COOKIE_SAME_SITE=lax or strict.
  const rawSameSite = (process.env.AUTH_COOKIE_SAME_SITE || 'lax').trim().toLowerCase();
  const cookieSameSite: 'lax' | 'strict' | 'none' =
    rawSameSite === 'strict' ? 'strict' : rawSameSite === 'none' ? 'none' : 'lax';

  const cookieSecure = isProd || authUrl.startsWith('https://') || cookieSameSite === 'none';

  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasSendgrid = Boolean(process.env.SENDGRID_API_KEY?.trim());
  const hasSmtp = Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim());
  const requestedProvider = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();

  let emailProvider: AuthEnvConfig['emailProvider'] = 'dev_outbox';
  if (requestedProvider === 'resend' && hasResend) emailProvider = 'resend';
  else if (requestedProvider === 'sendgrid' && hasSendgrid) emailProvider = 'sendgrid';
  else if (requestedProvider === 'smtp' && hasSmtp) emailProvider = 'smtp';
  else if (hasResend) emailProvider = 'resend';
  else if (hasSendgrid) emailProvider = 'sendgrid';
  else if (hasSmtp) emailProvider = 'smtp';

  const turnstileSiteKey = process.env.TURNSTILE_SITE_KEY?.trim() || '';
  const turnstileSecretKey = process.env.TURNSTILE_SECRET_KEY?.trim() || '';

  return {
    isProd,
    authSecret,
    authSecretEphemeral,
    authUrl,
    cookieSameSite,
    cookieSecure,
    strictFrameAncestors: process.env.AUTH_STRICT_FRAME_ANCESTORS === 'true',
    databaseUrlConfigured: Boolean(process.env.DATABASE_URL?.trim()),
    redisUrlConfigured: Boolean(process.env.REDIS_URL?.trim()),
    googleOAuthConfigured: Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
    ),
    githubOAuthConfigured: Boolean(
      process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim(),
    ),
    // Firebase web Google Auth is already provisioned in firebase-applet-config.json
    firebaseGoogleConfigured: true,
    emailProvider,
    emailConfigured: emailProvider !== 'dev_outbox',
    emailFrom: process.env.EMAIL_FROM?.trim() || 'VijayChakra Security <no-reply@vijaychakra.local>',
    turnstileSiteKey,
    turnstileConfigured: Boolean(turnstileSiteKey && turnstileSecretKey),
  };
}

export function getPublicAuthCapabilities() {
  const cfg = getAuthConfig();
  return {
    providers: {
      password: true,
      googleFirebase: cfg.firebaseGoogleConfigured,
      googleOAuth: cfg.googleOAuthConfigured,
      githubOAuth: cfg.githubOAuthConfigured,
    },
    turnstile: {
      enabled: cfg.turnstileConfigured,
      siteKey: cfg.turnstileConfigured ? cfg.turnstileSiteKey : null,
    },
    emailConfigured: cfg.emailConfigured,
    emailProviderMode: cfg.emailProvider,
    redisConfigured: cfg.redisUrlConfigured,
    databaseUrlConfigured: cfg.databaseUrlConfigured,
    ephemeralSecretActive: cfg.authSecretEphemeral,
  };
}
