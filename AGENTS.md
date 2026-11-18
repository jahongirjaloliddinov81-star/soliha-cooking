<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project rules — SOLIHA COOKING

- Read `docs/ARCHITECTURE.md` and `docs/PLAN.md` first; update the PLAN tracker when a task is done.
- Every business-owned table has `business_id`; translated text is jsonb `{uz, ru}`; money is whole UZS `bigint`.
- Schema changes = new file in `supabase/migrations/` (never edit an applied migration) + tests in `tests/db/`.
- Order status changes only via `public.set_order_status()`.
- Every protected page calls `requirePageCapability`, every server action calls `assertCapability`.
- All UI text goes in `messages/uz.json` and `messages/ru.json` (both, always).
- Use `Link`/`redirect` from `@/i18n/navigation`, never from `next/link` directly.
- No fake functionality: no buttons without actions, no links to pages that don't exist, no invented business claims. Demo rows must have `is_demo = true`.
- Before finishing a phase: `npm run check` must pass.
