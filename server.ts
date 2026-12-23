import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'node:http';
import cookieParser from 'cookie-parser';
import fs from 'fs';
import path from 'path';
import Stripe from 'stripe';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { authRouter } from './server/auth/routes';
import { getAuthConfig } from './server/auth/config';
import { chatRouter } from './server/chat/routes';
import { attachChatSocketServer } from './server/chat/socket';
import { buildIceServerConfig } from './server/chat/tokens';

const PORT = 3000;
const app = express();

// Trust reverse proxy headers in Cloud Run / AI Studio preview
app.set('trust proxy', 1);

// Baseline safe HTTP headers (no X-Frame-Options unless AUTH_STRICT_FRAME_ANCESTORS=true so preview iframe works)
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const authCfg = getAuthConfig();
  if (authCfg.strictFrameAncestors) {
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
  }
  const authPaths = ['/login', '/signup', '/forgot-password', '/reset-password', '/verify-email', '/two-factor', '/logout', '/account'];
  if (authPaths.some((p) => req.path === p || req.path.startsWith(`${p}/`))) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  next();
});

// Lazily construct Stripe and Gemini clients strictly on the server
function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Validate return URL origin to avoid open redirects
function getSafeBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // fall through
    }
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || `localhost:${PORT}`;
  const safeHost = host.split(',')[0].trim();
  const safeProto = proto.split(',')[0].trim() === 'https' ? 'https' : 'http';
  return `${safeProto}://${safeHost}`;
}

// Simple bounded in-memory rate limiter per IP
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || now > existing.resetAt) {
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) return false;
  existing.count += 1;
  return true;
}

// Track recent Stripe checkout session states in memory (non-sensitive event tracking)
interface VerifiedBillingEvent {
  eventId: string;
  eventType: string;
  userId?: string;
  planTier?: string;
  billingStatus?: string;
  receivedAt: string;
}
const recentWebhookEvents: VerifiedBillingEvent[] = [];

// IMPORTANT: Mount Stripe webhook route BEFORE express.json() so raw body signature verification works
app.post(
  '/api/billing/webhook',
  express.raw({ type: 'application/json', limit: '1mb' }),
  (req: Request, res: Response) => {
    const stripe = getStripeClient();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!stripe || !webhookSecret) {
      res.status(503).json({
        error: 'Stripe webhook is not configured. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.',
      });
      return;
    }

    const signature = req.headers['stripe-signature'];
    if (typeof signature !== 'string') {
      res.status(400).json({ error: 'Missing stripe-signature header.' });
      return;
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(req.body as Buffer, signature, webhookSecret);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? `Invalid signature: ${err.message}` : 'Invalid webhook signature.',
      });
      return;
    }

    const metadata: Record<string, string> = {};
    if (
      event.type === 'checkout.session.completed' &&
      'metadata' in event.data.object &&
      event.data.object.metadata
    ) {
      Object.assign(metadata, event.data.object.metadata);
    }

    recentWebhookEvents.unshift({
      eventId: event.id,
      eventType: event.type,
      userId: metadata.userId,
      planTier: metadata.planTier,
      billingStatus:
        event.type === 'invoice.payment_failed'
          ? 'past_due'
          : event.type === 'customer.subscription.deleted'
            ? 'canceled'
            : 'active',
      receivedAt: new Date().toISOString(),
    });
    if (recentWebhookEvents.length > 50) recentWebhookEvents.length = 50;

    res.json({ received: true, eventId: event.id });
  },
);

// Standard JSON + Cookie parsers for all other API routes
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// Authentication & Account Security API
app.use('/api/auth', authRouter);

// Live Chat & WebRTC Video Calling API
app.use('/api/chat', chatRouter);

// Health endpoint (booleans only, never returns keys)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'vijaychakra-api',
    geminiConfigured: Boolean(getGeminiClient()),
    stripeConfigured: Boolean(getStripeClient()),
    chatEnabled: true,
    turnConfigured: buildIceServerConfig('health').turnConfigured,
  });
});

// Billing status endpoint
app.get('/api/billing/status', (_req: Request, res: Response) => {
  const stripeConfigured = Boolean(getStripeClient());
  const webhookConfigured = Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
  res.json({
    stripeConfigured,
    webhookConfigured,
    mode: stripeConfigured ? 'stripe_live_or_test' : 'setup_required',
    pricesConfigured: {
      proMonthly: Boolean(process.env.STRIPE_PRICE_PRO_MONTHLY?.trim()),
      proAnnual: Boolean(process.env.STRIPE_PRICE_PRO_ANNUAL?.trim()),
      businessMonthly: Boolean(process.env.STRIPE_PRICE_BUSINESS_MONTHLY?.trim()),
      businessAnnual: Boolean(process.env.STRIPE_PRICE_BUSINESS_ANNUAL?.trim()),
    },
    recentVerifiedEvents: recentWebhookEvents.length,
  });
});

// Server-side plan price catalog (authoritative USD amounts in cents)
const PLAN_PRICE_CATALOG: Record<
  'pro' | 'business',
  {
    name: string;
    monthlyCents: number;
    annualCents: number;
    envMonthly: string;
    envAnnual: string;
  }
> = {
  pro: {
    name: 'VijayChakra Pro',
    monthlyCents: 1200,
    annualCents: 11500,
    envMonthly: 'STRIPE_PRICE_PRO_MONTHLY',
    envAnnual: 'STRIPE_PRICE_PRO_ANNUAL',
  },
  business: {
    name: 'VijayChakra Business',
    monthlyCents: 3900,
    annualCents: 37400,
    envMonthly: 'STRIPE_PRICE_BUSINESS_MONTHLY',
    envAnnual: 'STRIPE_PRICE_BUSINESS_ANNUAL',
  },
};

const checkoutSchema = z.object({
  planId: z.enum(['pro', 'business']),
  interval: z.enum(['monthly', 'annual']),
  customerEmail: z.string().email().max(254).optional(),
  userId: z.string().regex(/^[a-zA-Z0-9_\-]{1,128}$/).optional(),
});

app.post('/api/billing/checkout', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(`checkout:${clientIp}`, 15, 60_000)) {
    res.status(429).json({ error: 'Too many checkout requests. Please wait a moment.' });
    return;
  }

  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid checkout parameters.', details: parsed.error.flatten() });
    return;
  }

  const stripe = getStripeClient();
  if (!stripe) {
    res.status(503).json({
      error:
        'Stripe checkout is not active yet because STRIPE_SECRET_KEY is not configured in Settings > Secrets.',
      code: 'STRIPE_NOT_CONFIGURED',
      requiredEnv: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
    });
    return;
  }

  const { planId, interval, customerEmail, userId } = parsed.data;
  const plan = PLAN_PRICE_CATALOG[planId];
  const configuredPriceId =
    interval === 'annual' ? process.env[plan.envAnnual]?.trim() : process.env[plan.envMonthly]?.trim();
  const baseUrl = getSafeBaseUrl(req);

  try {
    const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = configuredPriceId
      ? { price: configuredPriceId, quantity: 1 }
      : {
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: interval === 'annual' ? plan.annualCents : plan.monthlyCents,
            recurring: { interval: interval === 'annual' ? 'year' : 'month' },
            product_data: {
              name: `${plan.name} (${interval === 'annual' ? 'Annual' : 'Monthly'})`,
              description: 'Universal workspace tools, higher AI request quota, and priority export tools.',
            },
          },
        };

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [lineItem],
      customer_email: customerEmail,
      success_url: `${baseUrl}/?view=dashboard&tab=billing&checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/?view=pricing&checkout=canceled`,
      metadata: {
        planTier: planId,
        interval,
        ...(userId ? { userId } : {}),
      },
    });

    res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create Stripe checkout session.';
    res.status(502).json({ error: message, code: 'STRIPE_ERROR' });
  }
});

const portalSchema = z.object({
  customerId: z.string().regex(/^cus_[a-zA-Z0-9]{1,120}$/),
});

app.post('/api/billing/portal', async (req: Request, res: Response) => {
  const stripe = getStripeClient();
  if (!stripe) {
    res.status(503).json({
      error: 'Stripe billing portal requires STRIPE_SECRET_KEY in Settings > Secrets.',
      code: 'STRIPE_NOT_CONFIGURED',
    });
    return;
  }

  const parsed = portalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid Stripe customerId is required.' });
    return;
  }

  try {
    const baseUrl = getSafeBaseUrl(req);
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: parsed.data.customerId,
      return_url: `${baseUrl}/?view=dashboard&tab=billing`,
    });
    res.json({ url: portalSession.url });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to open Stripe billing portal.',
    });
  }
});

// Verify a completed checkout session (read-only status confirmation)
app.get('/api/billing/session/:sessionId', async (req: Request, res: Response) => {
  const stripe = getStripeClient();
  if (!stripe) {
    res.status(503).json({ error: 'Stripe is not configured.', code: 'STRIPE_NOT_CONFIGURED' });
    return;
  }
  const sessionId = String(req.params.sessionId || '');
  if (!/^cs_[a-zA-Z0-9_]{8,160}$/.test(sessionId)) {
    res.status(400).json({ error: 'Invalid session ID format.' });
    return;
  }
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    res.json({
      id: session.id,
      status: session.status,
      paymentStatus: session.payment_status,
      planTier: session.metadata?.planTier || null,
      interval: session.metadata?.interval || null,
    });
  } catch (err) {
    res.status(404).json({
      error: err instanceof Error ? err.message : 'Checkout session not found.',
    });
  }
});

// Gemini AI Gateway (/api/ai/chat) using modern @google/genai Interactions API
const aiChatSchema = z.object({
  prompt: z.string().min(1).max(12000),
  mode: z.enum(['assistant', 'summarize', 'rewrite', 'code_explain', 'prompt_builder']).default('assistant'),
  context: z.string().max(12000).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(6000),
      }),
    )
    .max(10)
    .optional(),
});

const MODE_INSTRUCTIONS: Record<string, string> = {
  assistant:
    'You are the VijayChakra Universal Tools assistant. Help users discover the right tool, plan workflows, solve writing/developer/productivity problems clearly, and give honest guidance. Never pretend to execute unavailable actions or claim external integrations are active unless the user confirms. Mention relevant VijayChakra native tools by plain name when helpful (for example: JSON Formatter, QR Code Generator, Password Strength Checker, Markdown Editor, Text Diff Checker, Image Resize & Compress, Resume Builder, Pomodoro Timer, Calculator & Unit Converter, JWT Decoder). Keep responses clear, well-structured, and concise.',
  summarize:
    'Summarize the supplied text clearly. Provide: (1) a 2-sentence executive summary, (2) 3 to 5 concise bullet takeaways, and (3) any open questions or action items. Do not invent facts outside the input.',
  rewrite:
    'Rewrite the supplied text for clarity, natural rhythm, and concise precision while preserving meaning. Return the improved version first, followed by a brief 2-line note on what changed.',
  code_explain:
    'Explain the provided code clearly: state what it does, walk through key logic steps, highlight potential edge cases or bugs, and suggest one concise improvement if relevant.',
  prompt_builder:
    'Transform the user request into a crisp, reusable structured prompt with sections: Role, Context, Task, Constraints, and Output Format.',
};

app.post('/api/ai/chat', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(`ai:${clientIp}`, 20, 60_000)) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute before sending another request.' });
    return;
  }

  const parsed = aiChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid prompt (1-12,000 characters).' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI service is not configured. Check GEMINI_API_KEY in Settings > Secrets.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
    return;
  }

  const { prompt, mode, context, history } = parsed.data;
  const systemInstruction = MODE_INSTRUCTIONS[mode] || MODE_INSTRUCTIONS.assistant;

  const combinedLines: string[] = [];
  if (history && history.length > 0) {
    combinedLines.push('Conversation context:');
    for (const msg of history) {
      combinedLines.push(`${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.text}`);
    }
    combinedLines.push('---');
  }
  if (context?.trim()) {
    combinedLines.push(`Additional context:\n${context.trim()}\n---`);
  }
  combinedLines.push(prompt.trim());

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: combinedLines.join('\n'),
      store: false,
    });

    const text = interaction.output_text?.trim() || '';
    if (!text) {
      res.status(502).json({ error: 'The AI model returned an empty response. Please try again.' });
      return;
    }

    res.json({
      text,
      mode,
      model: 'gemini-helium',
      storedOnServer: false,
    });
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : 'AI request failed.';
    const status =
      rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')
        ? 429
        : rawMessage.includes('403') || rawMessage.includes('API_KEY_INVALID')
          ? 403
          : 502;
    res.status(status).json({
      error:
        status === 403
          ? 'Please verify GEMINI_API_KEY in Settings > Secrets.'
          : status === 429
            ? 'AI rate or quota limit reached. Please wait briefly or check your plan.'
            : rawMessage,
    });
  }
});

// Unknown API routes return clean JSON 404
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  const httpServer = http.createServer(app);
  attachChatSocketServer(httpServer);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VijayChakra server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
