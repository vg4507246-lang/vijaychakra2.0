# Technical Architecture

## High-level components
- Web app: responsive pages, shared design system, tool catalog, search, tool workspaces.
- Tool registry: typed metadata, access level, status, schema, module route, provider requirements.
- Tool runtime: validated inputs, tool execution, result rendering, export and error handling.
- Auth and account: sessions, profile, roles, preferences, plan, favorites, projects.
- AI gateway: provider adapters, server-side secrets, usage tracking, rate limits, safety and error handling.
- File service: upload validation, object storage, short-lived processing, retention/deletion.
- Billing: provider abstraction, checkout, webhook validation, plan enforcement.
- Admin: tool publishing, flags, users, support, usage and audit trail.
- Observability: structured logs without sensitive payloads, error reporting, uptime checks.

## Suggested database entities
- User
- Account / Session (auth provider dependent)
- UserProfile
- Organization
- OrganizationMember
- Subscription
- Plan
- UsageEvent
- CreditBalance
- Tool
- ToolVersion
- ToolFavorite
- ToolRun (only when history is enabled; store minimal metadata)
- SavedProject
- UploadedFile
- IntegrationConnection
- ApiKey (hashed at rest; reveal once if user-facing keys are supported)
- SupportTicket
- AdminAuditLog
- FeatureFlag

## API conventions
- `/api/tools` list/filter tool metadata
- `/api/tools/[slug]/run` validated execution endpoint where server execution is needed
- `/api/ai/chat` AI gateway endpoint
- `/api/files/upload` signed upload or controlled upload flow
- `/api/account/export` user data export
- `/api/account/delete` account deletion request
- `/api/billing/checkout` checkout creation
- `/api/billing/webhook` signed provider webhook
- `/api/admin/*` role-protected admin endpoints

## Security checklist
- Validate inputs on server and client
- Enforce authorization on every private resource
- Isolate organization data by tenant
- Rate-limit expensive actions and authentication
- Use secure session cookies and maintained auth libraries
- Avoid unrestricted server-side URL fetching; defend against SSRF
- Prevent path traversal and unsafe file parsing
- Sanitize rich text and HTML
- Check upload MIME, extension, size, and actual file signature
- Keep secrets in environment/secret manager
- Verify billing webhook signatures
- Add admin audit events
- Provide privacy disclosures and retention policy
- Add dependency scanning and security tests

## Tool statuses
- `native`: functional in VijayChakra without third-party credentials
- `connected`: functional after external integration setup
- `beta`: working but limited/experimental
- `coming_soon`: catalog entry only; not yet implemented
- `external`: opens a third-party service; do not imply VijayChakra owns or runs it

## Delivery gates
Before public launch: test auth, tool inputs, exports, file upload limits, plan enforcement, payment webhooks, account deletion, mobile layouts, accessibility, backups, monitoring, and incident response.
