# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Setup Manager HUD is a real-time webhook dashboard for Jamf Setup Manager, deployed to Cloudflare Workers. It receives webhook events from macOS devices during enrollment and displays them on a React dashboard via WebSocket.

**This is the npm package source repository** (`@motionbug/setupmanagerhud-core`). Users deploy via the [starter template](https://github.com/motionbug/setupmanagerhud-starter), not this repo directly.

**Stack:** Cloudflare Workers, Durable Objects, D1 (SQLite), React 19, TypeScript, Vite, Tailwind CSS v4

**Requirements:** Node.js >=22

**Authentication model:** Cloudflare Access protects the dashboard and API endpoints at the edge, and the Worker verifies the Access JWT itself. Since 2.0.0 the Worker **fails closed**: if `CF_ACCESS_AUD` or `CF_ACCESS_TEAM_DOMAIN` is unset, every route except `POST /webhook` returns 503. The only bypass is `ALLOW_UNAUTHENTICATED_DASHBOARD="true"`, for local development only. Don't add other bypasses or make Access optional again. The `/webhook` endpoint requires `WEBHOOK_TOKEN` validation in production — Setup Manager sends this via the `token` key in its webhook configuration plist. Bearer token format is also supported for manual `curl` testing.

## Development Commands

```bash
npm install          # Install dependencies (requires Node.js >=22)
npm run dev          # Vite dev server (frontend only, hot reload on :5173)
npm run dev:worker   # Wrangler dev (full stack with D1, Durable Objects, WebSocket on :8787)
npm run build        # Full package build: UI + worker + version check + scripts (see npm Package Build)
npm run deploy       # Apply D1 migrations (remote) + wrangler deploy
npm run typecheck    # TypeScript type checking
npm test             # Build and run Vitest suite once
npm run test:watch   # Run Vitest in watch mode
```

**Local development workflow:** Copy `.dev.vars.example` to `.dev.vars` (it sets `ALLOW_UNAUTHENTICATED_DASHBOARD=true` so the dashboard works without Access locally), then run `npm run dev` and `npm run dev:worker` in separate terminals. Vite proxies `/webhook`, `/api/*`, and `/ws` to the Worker at localhost:8787.

**Secrets:** Managed via `wrangler secret put WEBHOOK_TOKEN`, never committed. For local dev, use `.dev.vars` (see `.dev.vars.example`).

## Architecture

```
src/
├── index.ts           # Worker entry: routes, CORS, JWT validation, webhook handler, security headers
├── DashboardRoom.ts   # Durable Object: WebSocket hub with hibernation
├── events.ts          # D1 event persistence helpers (insert, fetch, stats, setDisabledState)
├── types.ts           # Shared types + webhook payload validation + shared constants (EVENT_STARTED, TIME_RANGE_MS, etc.)
├── main.tsx           # React entry point
├── hooks/
│   └── useWebSocket.ts   # WebSocket client with reconnect + client-side stats computation
├── lib/               # formatters.ts, chartStyles.ts, utils.ts (cn helper)
├── styles/
│   └── globals.css    # Global styles
└── components/
    ├── dashboard/     # App, KpiCards, EventsTable, Charts, Filters, etc.
    └── ui/            # shadcn/ui primitives (Button, Card, Table, etc.)
```

**Data flow:**
1. Device POSTs to `/webhook` → validated → stored in D1 (`events` table) → broadcast via Durable Object
2. Dashboard connects to `/ws` → DashboardRoom sends history + streams new events (`setup-manager-event`, `record-visibility`)
3. Stats computed two ways: server-side via D1 aggregate query in `fetchEventStats` (`/api/stats`), and client-side in `useWebSocket`'s `useMemo` from the live event buffer — keep both in sync when changing stat logic

**Records visibility (a.k.a. "disabled"/"archive"):** Events aren't deleted, just flagged. The `events` table has an `is_archived` column (legacy name from the original "archive" feature); the API and UI now call this "disabled"/"hidden" instead of "archived" — don't reintroduce archive terminology in new code. Flow: `POST /api/records/visibility` (`src/index.ts`) → `setDisabledState` (`src/events.ts`) toggles `is_archived` → broadcasts a `record-visibility` WS message → `App.tsx` applies an optimistic 200ms-fade update with rollback-on-failure. `GET /api/records?state=hidden` fetches the disabled list on demand (not pushed over the WebSocket history).

**Path alias:** `@/` maps to `src/` (configured in vite.config.ts and tsconfig.json)

**Design principles:** See `docs/design-principles.md` for UI guidance. The dashboard is an IT operations console — prefer dense, scannable layouts, stable tables, compact charts, clear failure states, and restrained motion.

## Key Constants

| Constant | Value | File | Purpose |
|---|---|---|---|
| `MAX_WEBHOOK_PAYLOAD_SIZE` | `8192` (8 KB) | `src/index.ts` | Max webhook request body |
| `MAX_WS_MESSAGE_SIZE` | `4096` (4 KB) | `src/DashboardRoom.ts` | Max WebSocket message |
| `MAX_HISTORY` | `200` | `src/DashboardRoom.ts` | Max events returned for history requests |

## Security Hardening Applied

Key security measures in this codebase:

- **Security headers** (`src/index.ts`): CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy on all responses
- **Timing-safe token comparison** (`src/index.ts`): HMAC-SHA256 digests for constant-time comparison
- **Payload size limit**: 8 KB max on `/webhook` (enforced on the streamed body via `readBodyWithLimit`, not just `Content-Length`), 4 KB max on WebSocket messages
- **Prototype pollution guard** (`src/types.ts`): Rejects `__proto__`, `constructor`, `prototype` keys
- **Same-origin CORS** (`src/index.ts`): Only allows CORS for same-origin requests
- **Content-Type validation**: `/webhook` requires `application/json` (blocks form-based CSRF)
- **CSV injection sanitization** (`src/components/dashboard/Filters.tsx`): Prefixes formula-triggering characters
- **Generic error responses**: Validation errors logged server-side, generic message to client

### Security Configuration Notes

- **Webhook authentication**: `WEBHOOK_TOKEN` is the production secret; `/webhook` must stay reachable outside Cloudflare Access but rejects missing/wrong tokens
- **Cloudflare Access (fail closed)**: Dashboard, API, WebSocket routes require `CF_ACCESS_AUD` and `CF_ACCESS_TEAM_DOMAIN`. When either is unset, `validateAccessJwt` returns 503 unless `ALLOW_UNAUTHENTICATED_DASHBOARD` is exactly `"true"` (local dev only, never in production)
- **Never commit**: `.dev.vars`, real webhook tokens, Access audience values, team domains, Cloudflare account IDs, or customer-specific D1 database IDs

### Operational

- Audit Cloudflare Access membership periodically
- Document and practice `WEBHOOK_TOKEN` rotation procedure
- Monitor `/api/health` from outside perimeter to detect accidental public exposure

## Testing

Two test suites with different Vitest configs:

**Worker tests** (`npm test`) — run in Cloudflare runtime via `@cloudflare/vitest-plugin`:
- `src/index.test.ts` — Worker routes, CORS, health endpoint
- `src/events.test.ts` — D1 persistence helpers
- `src/types.test.ts` — Webhook payload validation
- `src/security-headers.test.ts` — Security header verification
- `src/visibility-route.test.ts` — `/api/records/visibility` toggle behavior
- `test/webhook-auth.test.ts` — Webhook token authentication flows

**Component tests** (`npm run test:components`) — run in jsdom via `vitest.config.components.ts`:
- `src/components/**/*.test.tsx` — React component tests with Testing Library

```bash
npm test                           # Worker tests (requires build first)
npm run test:components            # Component tests
npm run test:all                   # Both suites
npm run test:watch                 # Worker tests in watch mode
npm test -- src/events.test.ts    # Run a single test file
```

Run `npm run typecheck` and `npm test` before PRs.

Send a test webhook manually:
```bash
curl -X POST http://localhost:8787/webhook \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"name":"Started","event":"com.jamf.setupmanager.started","timestamp":"2025-01-01T00:00:00Z","started":"2025-01-01T00:00:00Z","modelName":"MacBook Pro","modelIdentifier":"Mac15,3","macOSBuild":"24A335","macOSVersion":"15.0","serialNumber":"TEST001","setupManagerVersion":"2.0.0"}'
```

## Deployment Notes

- SVG assets must be in `public/` for the `PoweredByJamf` component
- D1 database binding must be configured in `wrangler.toml` or Cloudflare dashboard
- Cloudflare Access JWT validation requires `CF_ACCESS_AUD` and `CF_ACCESS_TEAM_DOMAIN` in `wrangler.toml` vars
- Rate limiting is handled via Cloudflare WAF rules (configured in dashboard, not code)
- Customer docs must use placeholders for `CF_ACCESS_AUD`, `CF_ACCESS_TEAM_DOMAIN`, D1 database IDs, and tokens

## npm Package Build

The package exports Worker code, pre-built React dashboard, migrations, and sync scripts. Consumers (the starter template) never build this repo themselves — they install the published package and run its scripts.

```bash
npm run build:ui             # Vite → dist/ (React dashboard)
npm run build:worker         # tsup → dist-worker/ (Worker + Durable Object), injects __PACKAGE_VERSION__ from package.json
npm run check:worker-version # Verifies the version tsup baked into dist-worker/index.js matches package.json — catches stale builds
npm run build:scripts        # Copy scripts/sync-*.js → dist-scripts/ (chmod +x on sync-all.js)
npm run build                # All four, in order
```

`scripts/sync-*.js` run in the *consumer's* project, not here:
- `sync-migrations.js` — copies `migrations/*.sql` into the consumer's `migrations/` dir, additive only (never overwrites a file that already exists there)
- `sync-assets.js` — copies the built `dist/` dashboard into the consumer's `public/` dir, overwriting (assets are content-hashed, so overwrite is safe)
- `sync-all.js` — runs both; published as the `setupmanagerhud-sync` bin command

Published files: `dist/`, `dist-worker/`, `dist-scripts/`, `migrations/` (see `files` in `package.json`).

**Releasing:** pushing a `v*` tag runs `.github/workflows/publish.yml`, which publishes via npm trusted publishing (OIDC) with provenance. No npm token is stored. Use semver strictly: anything that changes deployment requirements or behaviour for existing consumers is a **major** bump (e.g. 2.0.0 made Access mandatory). Create a GitHub Release with upgrade notes, and update the starter repo's dependency and `docs/upgrading.md`. GitHub Actions are pinned to commit SHAs; bump them deliberately.
