<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Willow: rules for any AI tool or contributor

Willow Daily Buddy is the owner's personal life-journal app. Live site: willow-daily-buddy.vercel.app (deploys `main`). Stack: Next.js (App Router), React, TypeScript, Tailwind v4, Supabase (Auth, Postgres, Storage), TipTap, Recharts. Supabase project: "Willow - Daily Buddy". Read `HANDOFF.md` for background, but trust the code where they disagree (parts of it are out of date).

## Workflow
- Work on a branch and push it. The owner tests on the Vercel preview. **Never merge or push to `main` until the owner says so.**
- Previews use the **same database as the live site**, so test data is real data.
- Ask before anything destructive (deleting files, data or branches).
- Keep replies short and use few tool calls. Use the GitHub REST API through `gh`, not GraphQL, and use it sparingly (the hourly rate limit has been hit).
- Commits from the owner's main account are authored as `minogrow2`. Other contributors commit under their own identity; do not impersonate anyone.

## Security
- Never put the Supabase service-role key, the database password or any API key in the frontend, the repo or chat. Secrets live in Vercel and in local `.env.local` (never committed).
- Server code checks `getUser()`, never `getSession()`.
- Hermes (the owner's AI agent, reached by `src/app/api/willow/route.ts`) must never get the service-role key. Never run Tailscale Funnel on port 443 and never run serve/funnel reset.

## Database
- Inspect first, get the owner's approval, then add a **new** file in `supabase/migrations/` (never edit old ones). Include `user_id default auth.uid()` and RLS policies, apply it, then run the Supabase security checks. Ask before creating or changing tables.
- Do not import old Willow browser data.

## Product rules
- Every visible control must work. Match the frosted Willow design, in light and dark mode.
- Writing pop-ups keep what was typed (see `src/lib/drafts.ts`) and close only with their X button.
- Keep the Willow companion and the tech assistant separate.

## Before you push
`npx tsc --noEmit`, `npm run lint` and `npm run build` must pass (placeholder values `https://example.supabase.co` and `sb_publishable_x` are enough for a build). End PR descriptions as the tool you use requires.
