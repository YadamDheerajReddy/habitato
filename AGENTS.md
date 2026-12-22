# Habitato

Complaint platform for gated communities and hostels. Read docs/ before coding.
If a request conflicts with docs/, stop and ask.

## Must
- Next.js 16 App Router, TypeScript strict, Tailwind 4, shadcn/ui, Supabase.
- Check current library docs before using an API. Do not rely on memory.
- Free plans only. Never add a paid service or anything that needs a card.
- All issue writes go through the database functions in doc 04.
- Validate every input with Zod, on the server too.
- Server Components read; Server Actions write. "use client" only where needed.
- Use design tokens. No raw colours in components.
- All visible text comes from src/messages/. Follow the wording in doc 03.
- Every screen has loading, empty, error, offline and full states.
- Write the permission test before the permission.

## Never
- Never put the secret key in client code, or use admin.ts outside its four allowed places.
- Never send sensitive issues, names, phones, emails or unit numbers to the AI provider.
- Never log issue text or personal data.
- Never add reporter_id to issues, or make the ledger editable.
- Never turn off a failing test, type check or row security to move on.
- Never expose guest passes, the gate or the guard role in a hostel. Check in the database.
- Never invent statistics, testimonials or customers.

## Done means
Type check, lint, unit, pgTAP and Playwright pass; keyboard works; 360 px works;
light and dark both work; you have listed what you did not do.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
