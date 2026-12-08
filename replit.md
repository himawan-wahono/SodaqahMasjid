# SodaqohMasjid

Mobile-first, bilingual (EN/ID) zero-waste food sadaqah platform: donors pledge food to mosque programs (Subuh, Jumat, Takjil, events), the community claims surplus food, and Takmir (mosque committees) manage everything from a dashboard.

## Run & Operate

- Workflows: `artifacts/api-server: API Server` (Express, `/api`), `artifacts/sodaqoh-masjid: web` (React/Vite, `/`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL`, `SESSION_SECRET`. Optional: `WHATSAPP_WEBHOOK_URL`, `WHATSAPP_API_TOKEN` (enables live WhatsApp sending; otherwise messages are logged as `queued_demo` with wa.me links)
- Demo Takmir login: `demo@sodaqohmasjid.app` / `demo1234` (owner, Masjid Al-Ikhlas); staff `panitia@sodaqohmasjid.app` / `demo1234`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5, cookie-parser, `adhan` for prayer times
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`); API codegen: Orval (from OpenAPI spec)
- Frontend: React + Vite + Tailwind, generated React Query hooks

## Where things live

- API contract: `lib/api-spec/openapi.yaml`; DB schema: `lib/db/src/schema/index.ts`
- Server domain logic (sessions, status, impact, surplus): `artifacts/api-server/src/lib/domain.ts`; time/timezone helpers: `lib/time.ts`; prayer times: `lib/prayer.ts`
- WhatsApp engine: `lib/whatsapp.ts`, templates `lib/messages.ts`, auto-reminder loop `lib/autoReminder.ts`
- Seed (runs only when DB has no mosques; all dates relative to today): `artifacts/api-server/src/seed.ts`
- Frontend i18n: `artifacts/sodaqoh-masjid/src/lib/i18n.tsx`

## Architecture decisions

- All "today / past / cutoff / overdue" rules are evaluated in each mosque's own IANA timezone, never server time.
- Sessions for recurring programs are materialized lazily (next 7 days / next 4 Fridays) with insert-on-conflict-do-nothing, cached ~60s per mosque.
- Auth is local email/password (scrypt) with an HTTP-only `sm_session` cookie (`sameSite: none; secure` because the preview is an iframe). Every admin route checks the user's mosque (tenant isolation); owner-only actions check role.
- Surplus claims use an atomic conditional update so portions can't go negative; pickup codes are `SM-(200+claimId)`.
- On startup, if no active surplus alert exists, one is created for Al-Ikhlas so the demo always has a live countdown.

## Product

- Mosque directory with filters, Near Me distance, live local time and prayer times
- Pledges without login, eco-points by packaging, WhatsApp confirmations and reminders
- Surplus rescue alerts with countdown, claim tickets and WhatsApp broadcast text
- Eco Impact dashboard (plastics saved, food waste, CO₂, leaderboard)
- Takmir dashboard: pledges, reminders, programs, settings, surplus, pickup verification, WhatsApp log

## Gotchas

- Seed only runs on an empty `mosques` table; to reseed in dev, truncate all app tables and restart the API.
