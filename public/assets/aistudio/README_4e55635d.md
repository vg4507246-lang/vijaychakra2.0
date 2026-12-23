# VijayChakra Universal Tools & SaaS — Build Package

This package contains the product master prompt, tool catalog, and architecture specification to guide development of the VijayChakra all-in-one tools platform.

## Files
- `prompts/MASTER_BUILD_PROMPT.md` — copy into your AI coding agent / website builder.
- `docs/TOOL_CATALOG.md` — categorized roadmap of universal tools.
- `docs/TECHNICAL_ARCHITECTURE.md` — architecture, entities, API conventions, and security checklist.
- `docs/MVP_ROADMAP.md` — phased implementation plan.

## How to use
1. Open the master prompt and paste it into your coding agent.
2. Upload or paste the two docs as project context.
3. Ask the agent to inspect the current project before making changes.
4. Build Phase 1 and Phase 2 first; validate every tool works.
5. Configure secrets only in the deployment environment, never in frontend code.
6. Test and deploy using the generated README and environment template.

## Important
This is a specification package, not a completed or deployed website source code. A developer or coding agent must implement the application, connect providers, configure credentials, and run tests.
