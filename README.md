# SodaqohMasjid

## Zero-Waste & Smart Mosque Food Sadaqah Coordination Platform

[![Live Demo](https://img.shields.io/badge/Live%20Demo-SodaqohMasjid-065F46?style=flat-square)](https://SodaqohMasjid.replit.app/)
[![React](https://img.shields.io/badge/React-19.1.0-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Express](https://img.shields.io/badge/Express-5-111111?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle%20ORM-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![pnpm](https://img.shields.io/badge/pnpm-workspaces-F69220?style=flat-square&logo=pnpm&logoColor=white)](https://pnpm.io/)

SodaqohMasjid helps mosques coordinate free food programs throughout the year while reducing single-use packaging and preventing food waste. Donors can pledge food without an account, community members can claim surplus portions, and Takmir teams can coordinate deliveries and reminders.

## Core Features

- **Global mosque directory and discovery** — Search by mosque, country, or city; use “Near Me” for GPS-based distance ranking with Haversine calculations.
- **Prayer times and local schedules** — Calculate Subuh, Dzuhur, and Maghrib from mosque coordinates with [`adhan`](https://github.com/batoulapps/adhan-js), using each mosque’s calculation method and timezone. Takmir can configure Ramadan dates and prayer-time overrides. Past sessions and sessions past their drop-off cutoff are locked using mosque-local time.
- **Four food sadaqah programs** — Sedekah Subuh, Sedekah Jumat, Takjil Ramadan, and Special Events. Recurring schedules roll forward automatically; Takjil is seasonal.
- **Eco-impact tracking** — Reusable containers earn 50 Eco Points, biodegradable packaging earns 25, and single-use plastic earns 0. See estimated plastics saved, food-waste and CO₂ impact, program and packaging breakdowns, and donor badges.
- **Surplus rescue** — Share leftover food with a live countdown, claim portions, receive a pickup ticket such as `#SM-234`, and prepare an English or Indonesian WhatsApp broadcast. Expired alerts cannot be claimed.
- **Takmir portal** — Mosque registration, invite-code staff onboarding, owner/staff permissions, mosque-level data isolation, pledge delivery tracking, pickup verification, and a notification log. Donor phone numbers are hidden from public views.
- **WhatsApp notifications** — Pledge confirmations and manual or scheduled reminders are logged. Configure a webhook for live dispatch; without one, the app uses a demo queue with `wa.me` links.
- **Bilingual, mobile-first UI** — Switch between English and Indonesian. The responsive layout includes mobile bottom navigation.

## Quick Demo Guide

### As a donor

1. Open the [Live Demo](https://SodaqohMasjid.replit.app/).
2. Search or browse the mosque directory. Use **Near Me** to sort by distance (grant location access when prompted).
3. Select a mosque or program, open an upcoming session, and submit a pledge. Donor login is not required.
4. Choose a packaging type to see the Eco Points for the pledge.

### As a surplus recipient

1. Open **Surplus Rescue** or select **Claim** on the live surplus banner.
2. Enter a name, choose a recipient type, and select the number of portions.
3. Keep the generated pickup code and show it to the mosque team when collecting food.

### As a mosque administrator

1. Open `/takmir` on the live demo.
2. Select **Demo Takmir Login** to open the Masjid Al-Ikhlas owner dashboard.
3. Review today’s pledges, update delivery status, prepare WhatsApp reminders, manage surplus alerts, or verify a pickup code.

Demo owner account: `demo@sodaqohmasjid.app` / `demo1234`  
Demo staff account: `panitia@sodaqohmasjid.app` / `demo1234`

WhatsApp uses demo mode unless a webhook is configured. Demo messages are logged and can be opened as `wa.me` links; they are not sent automatically.

## Tech Stack

- **Workspace:** pnpm monorepo, TypeScript 5.9
- **Web app:** React 19, Vite 7, Tailwind CSS 4, TanStack Query, Wouter, Framer Motion
- **API:** Node.js, Express 5, Zod 4, Orval-generated React Query hooks and validation schemas
- **Database:** PostgreSQL, Drizzle ORM and Drizzle Kit
- **Prayer calculations:** `adhan`

## Repository Structure

```text
.
├── artifacts/
│   ├── api-server/          # Express API service mounted at /api
│   ├── sodaqoh-masjid/      # React/Vite web application
│   └── mockup-sandbox/      # Workspace component-preview tool
├── lib/
│   ├── api-spec/            # OpenAPI source and Orval configuration
│   ├── api-client-react/    # Generated React Query client and fetch helper
│   ├── api-zod/             # Generated Zod request schemas
│   └── db/                  # Drizzle schema, PostgreSQL client, and config
├── scripts/                 # Workspace scripts and post-merge setup
├── package.json             # Root workspace commands
└── pnpm-workspace.yaml      # Workspace packages, dependency catalog, overrides
```

### Database tables

The Drizzle schema in `lib/db/src/schema/index.ts` defines `mosques`, `users`, `auth_sessions`, `programs`, `food_sessions`, `pledges`, `surplus_alerts`, `surplus_claims`, and `notification_logs`.

### API route groups

The API is served under `/api`. Its route groups cover:

- `GET /healthz`
- `/mosques` — directory, filters, mosque details, and mosque programs
- `/sessions` — upcoming/history sessions, session details, and public pledges
- `/surplus` — alerts, claims, and WhatsApp broadcast text
- `/impact` and `/activity` — impact summary, breakdowns, leaderboard, and recent activity
- `/auth` — login, demo login, logout, mosque registration, and staff onboarding
- `/admin` — Takmir dashboard, pledges, programs, sessions, mosque settings, surplus, claims, and notification logs
- `/notifications` — authenticated custom WhatsApp notifications

The source-of-truth API contract is `lib/api-spec/openapi.yaml`.

## Getting Started

### Requirements

- Node.js 24
- pnpm
- A PostgreSQL database

### Install and configure

```bash
pnpm install
```

Set `DATABASE_URL` to the PostgreSQL connection string in your development environment or Replit Secrets. The application does not include database credentials in the repository.

Push the current Drizzle schema to the development database:

```bash
pnpm --filter @workspace/db run push
```

### Run in Replit

Start the configured **API Server** and **web** workflows. They supply the required service ports and route `/api` to the API service.

The underlying development commands are:

```bash
# API terminal
PORT=8080 pnpm --filter @workspace/api-server run dev

# Web terminal
PORT=20747 BASE_PATH=/ pnpm --filter @workspace/sodaqoh-masjid run dev
```

The web client calls the API at `/api`; Replit routes that path to the API workflow. Outside Replit, provide an equivalent reverse-proxy route.

On API startup, the app seeds its five-mosque demo dataset only when the `mosques` table is empty. It also ensures Masjid Al Mukmin Malang has the correct coordinates and timezone, creates upcoming sample sessions if needed, and creates a sample active surplus alert if none is active.

### Typecheck and build

```bash
# Typecheck shared libraries and workspace packages
pnpm run typecheck

# Typecheck and build workspace packages (Vite artifacts need PORT and BASE_PATH)
pnpm run build
```

The web Vite configuration requires `PORT` and `BASE_PATH` at build or runtime. Replit workflows provide these values. For a direct web build, set them explicitly, for example:

```bash
PORT=20747 BASE_PATH=/ pnpm --filter @workspace/sodaqoh-masjid run build
```

The API package scripts are:

```bash
pnpm --filter @workspace/api-server run typecheck
pnpm --filter @workspace/api-server run build
```

To build the web artifact by itself:

```bash
PORT=20747 BASE_PATH=/ pnpm --filter @workspace/sodaqoh-masjid run build
```

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection used by the API and Drizzle Kit |
| `PORT` | Runtime | Service port supplied by the Replit workflow |
| `BASE_PATH` | Web runtime/build | Vite base path supplied by the web workflow |
| `WHATSAPP_WEBHOOK_URL` | No | Global fallback webhook URL for live WhatsApp dispatch; a mosque-specific webhook can override it |
| `WHATSAPP_API_TOKEN` | No | Optional bearer token sent to the configured WhatsApp webhook |
| `LOG_LEVEL` | No | Pino logger level; defaults to `info` |
| `NODE_ENV` | No | Controls development/production logging and build behavior |

When no WhatsApp webhook is configured, notifications are saved with `queued_demo` status and a `wa.me` link. For live messaging, configure a trusted webhook endpoint and the optional token using Replit Secrets.

## Useful Commands

```bash
# Regenerate API hooks and Zod schemas after editing the OpenAPI contract
pnpm --filter @workspace/api-spec run codegen

# Apply development database schema changes
pnpm --filter @workspace/db run push

# Run the full workspace typecheck
pnpm run typecheck
```

