# MASTER BUILD PROMPT — VIJAYCHAKRA UNIVERSAL TOOLS & SAAS

Act as a principal product designer, senior full-stack engineer, SaaS architect, AI integration engineer, security specialist, and QA lead. Build a polished, production-minded web platform named **VijayChakra Universal Tools** at the VijayChakra brand.

## Product vision
Create one modern web destination where individuals, students, creators, developers, freelancers, and businesses can discover and use a broad library of digital tools and SaaS workflows. The platform should feel cohesive, fast, trustworthy, accessible, and premium—not like a random collection of links.

Tagline: **One Platform. Every Tool.**
Brand positioning: VijayChakra is a modular universal digital workspace and tools ecosystem.

## Important implementation principles
1. Build a genuinely functional MVP first; do not create fake buttons or claim integrations work when they do not.
2. Every tool must have a clear status: `native`, `connected`, `beta`, `coming_soon`, or `external`.
3. Native tools should work in the browser or server. AI tools must use configured providers and secure server-side API routes.
4. Never expose API keys, secrets, or service credentials in client-side code.
5. Use modular tool definitions so new tools can be added through a registry/configuration rather than rewriting the entire app.
6. Use accessible components, responsive layouts, loading states, empty states, error messages, and clear success feedback.
7. For file tools, validate file types and sizes, protect against malicious uploads, and delete temporary files according to a documented retention policy.
8. Clearly disclose usage limits, AI credit consumption, privacy terms, and any third-party processing.
9. Do not make unsupported claims about encryption, compliance, AI accuracy, or data deletion.
10. Provide setup documentation, environment variable examples, database migrations/schema, seed data, tests, and deployment instructions.

## Suggested stack
Use a modern TypeScript stack:
- Next.js App Router + React + TypeScript
- Tailwind CSS and a consistent component library such as shadcn/ui
- PostgreSQL with Prisma ORM
- Auth.js or another secure, maintained authentication provider
- Stripe or an India-supported payment provider such as Razorpay, behind a payment abstraction
- Object storage for user files (S3-compatible)
- AI provider abstraction supporting configured providers (e.g. OpenAI-compatible API), with keys stored server-side
- Redis or equivalent for rate limits, queues, and caching when needed
- Vitest/Jest and Playwright for tests
If the chosen environment has a different supported stack, adapt while preserving the architecture and security requirements.

## Brand and visual design
Create a premium dark-first SaaS UI:
- Deep navy/near-black background
- Electric blue and violet accent gradients, used sparingly
- Glass-like panels with restrained blur and thin borders
- Crisp typography, generous spacing, clean icons, polished micro-interactions
- High-contrast readable text and accessible focus states
- Light mode optional
Avoid clutter, excessive neon, giant gradients, and low-contrast text.
Use a consistent design system for colors, spacing, typography, buttons, cards, inputs, modals, tables, and notifications.

## Main pages
1. Landing page: headline, search, featured tools, categories, value proposition, pricing, FAQ, footer.
2. Explore Tools: searchable/filterable catalog, category pages, tags, popularity, new tools, favorites.
3. Tool detail/workspace: tool name, description, inputs, output area, history, export/download, privacy note, usage status.
4. Universal dashboard: recent tools, favorites, saved projects, usage meter, recommended tools.
5. AI Assistant: conversational tool discovery and supported task routing; ask clarifying questions when necessary; never pretend to execute unavailable actions.
6. User account: profile, preferences, plan, usage, billing, connected apps, data export/delete controls.
7. Pricing: Free, Pro, Business, Enterprise; feature matrix and transparent limits.
8. Admin panel: user/plan management, tool registry, categories, feature flags, usage/credit analytics, support reports, audit logs.
9. Help center: documentation, tool guides, status, contact/support.
10. Legal pages: Terms, Privacy, Cookie policy, acceptable use, AI limitations.

## Universal search
Search by tool name, capability, category, keyword, and use case. Include:
- autocomplete and recent searches
- category filters
- clear labels for native/AI/external/beta tools
- keyboard navigation
- helpful zero-result state
- natural-language intent discovery powered by AI only when configured
Search results must not show fake popularity/rating data. If metrics are shown, derive them from real usage.

## Tool registry
Create a typed tool registry with fields:
- id, slug, name, shortDescription, category, tags
- icon, status, visibility, accessTier
- inputSchema, outputType, route/component reference
- provider/integration requirements
- usageCost, limits, privacy/data handling note
- version, enabled flag, created/updated timestamps

Each tool should be an independent module with validated input/output and shared UI primitives. Provide a tool SDK/template so future tools can be added consistently.

## Initial tool catalog
Seed the platform with the categories and ideas in `docs/TOOL_CATALOG.md`. Prioritize working native utilities first, then connect external/AI services, and clearly mark planned tools.

## MVP tools to implement first
Implement a small but useful, genuinely working set:
- QR code generator
- Word counter and text case converter
- JSON formatter/validator
- Base64 encode/decode
- URL encoder/decoder
- Password-strength checker (local-only; never store entered passwords)
- Markdown editor/preview
- Pomodoro study timer and stopwatch/countdown
- Image resize/compress tool where feasible
- PDF merge/compress or PDF conversion only if reliable libraries and safe processing are available
- Resume builder with editable form and PDF export
- AI text assistant only after server-side provider configuration
- AI file/document summary only after secure upload and provider configuration

## User workspace
Logged-in users can:
- favorite tools
- access recent tool history
- save named projects where supported
- manage files and exports
- view usage/credits and plan
- configure privacy preferences
Do not store sensitive tool inputs by default. Make history opt-in and explain what is saved.

## Plans and billing
Design Free / Pro / Business / Enterprise tiers. Billing and plan enforcement must be server-side. Keep payment providers abstracted. Include:
- subscription status
- invoices/receipts
- cancellation and renewal behavior
- payment failure handling
- plan limits and AI credits
- upgrade/downgrade flows
Do not claim a payment system is live until credentials and webhooks are configured and tested.

## Security and privacy
- Server-side validation for all inputs
- Authentication, authorization, and tenant isolation
- Rate limiting, CSRF protection where applicable, secure cookies, and safe headers
- Sanitize HTML and protect against XSS, SSRF, path traversal, and injection
- Restrict upload size/types and scan or safely process files
- Never log secrets or sensitive user content
- Store minimal personal data
- Provide account deletion and data export workflows
- Add audit logging for admin actions
- Document data retention and third-party AI processing
- Run dependency/security checks

## Performance and accessibility
- Responsive mobile/tablet/desktop layouts
- WCAG-conscious color contrast, labels, keyboard support, and screen-reader semantics
- Lazy load heavy modules and avoid loading every tool at once
- Optimize images, caching, bundle size, and server work
- SEO metadata, sitemap, robots rules, structured data where appropriate

## Delivery requirements
Produce:
1. A working application—not just a static mockup.
2. Clean folder structure and reusable components.
3. Tool registry and seeded catalog.
4. Working MVP tools listed above, or explicit honest status where environment prevents implementation.
5. Authentication and account pages with secure configuration.
6. Admin tools with role-based access.
7. Pricing UI and payment integration abstraction.
8. Database schema and migration instructions.
9. `.env.example` with placeholder names only; never include real secrets.
10. README with install, run, test, build, deploy, and integration setup.
11. Unit and end-to-end tests for core flows.
12. A final report listing completed features, incomplete integrations, required credentials, known limitations, and next steps.

## Build sequence
Phase 1: design system, landing page, navigation, tool registry, catalog/search, responsive shell.
Phase 2: implement native MVP tools and test them.
Phase 3: authentication, user dashboard, favorites, optional history/projects.
Phase 4: secure AI provider layer, AI assistant, AI tool workflows.
Phase 5: subscriptions, usage limits, billing webhooks.
Phase 6: admin panel, analytics, moderation/support, deployment hardening.

Start by inspecting the environment and choosing the best supported implementation. Then build the application, run tests, fix errors, and document exactly how to launch it. Do not stop after generating a plan or a pretty homepage.
