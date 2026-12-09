# Setup Manager HUD

[![npm](https://img.shields.io/npm/v/@motionbug/setupmanagerhud-core)](https://www.npmjs.com/package/@motionbug/setupmanagerhud-core)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

A real-time webhook dashboard for [Setup Manager](https://github.com/jamf/setup-manager) that helps you monitor macOS device enrollments as they happen.

Built with React and Cloudflare Workers.

> [!WARNING]
> **2.0.0 is a breaking change: authentication is now required.**
> The Worker fails closed. Until `CF_ACCESS_AUD` and `CF_ACCESS_TEAM_DOMAIN` are
> set, the dashboard, API and WebSocket return `503`. Webhooks from Setup Manager
> keep working.
>
> **Upgrading from 1.x?** Set up Cloudflare Access *before* you upgrade. Follow the
> [upgrade guide](https://github.com/motionbug/setupmanagerhud-starter/blob/main/docs/upgrading.md#upgrading-to-200)
> and see the [v2.0.0 release notes](https://github.com/motionbug/setupmanagerHUD-npm/releases/tag/v2.0.0).

## Deploy

**This is the npm package source repository.** To deploy Setup Manager HUD, use the starter repo:

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/motionbug/setupmanagerhud-starter)

See [setupmanagerhud-starter](https://github.com/motionbug/setupmanagerhud-starter)
for deployment, configuration, security, troubleshooting, and upgrade docs.

## Security

**Turn on authentication when you set it up, not later.** Public Worker URLs
get found and probed by internet-wide scanners, including automated and
AI-driven reconnaissance tools. The dashboard shows enrollment data (serial
numbers, models, macOS versions and timestamps), so it should never be reachable
without authentication, even briefly during setup.

Every deployment has two separate layers of protection:

| Route | Protected by | Required |
|---|---|---|
| Dashboard, `/api/*`, `/ws` | Cloudflare Access, verified again in the Worker (`CF_ACCESS_AUD`, `CF_ACCESS_TEAM_DOMAIN`) | Yes. Returns 503 if not configured |
| `POST /webhook` | Shared secret `WEBHOOK_TOKEN`, sent by Setup Manager | Yes. Returns 503 if not configured, 401 if wrong |

`/webhook` must stay reachable outside Cloudflare Access (add a bypass policy)
so devices can post events. Everything else must not be.

Releases are published from GitHub Actions with npm
[trusted publishing](https://docs.npmjs.com/trusted-publishers) and signed
[provenance](https://docs.npmjs.com/generating-provenance-statements). No npm
token is stored in this repository. To check a downloaded package against its
signed build record, run `npm audit signatures`.

To report a vulnerability, see [SECURITY.md](SECURITY.md). Please don't open a public issue.

## Requirements

- Node.js 22 or later
- A Cloudflare account with Workers, D1 and Durable Objects
- Cloudflare Zero Trust (Access) for dashboard authentication. The free plan is enough for small teams.

## About This Repository

This repo contains the source code for the `@motionbug/setupmanagerhud-core` npm package. The package includes:

- Worker entry point and Durable Object
- Pre-built React dashboard
- D1 migrations
- Sync scripts for assets and migrations

**Do not deploy directly from this repo.** Use the [starter template](https://github.com/motionbug/setupmanagerhud-starter) instead, which imports this package and provides the proper upgrade path.

## Versioning

This package follows [semver](https://semver.org). Major versions can require
configuration changes, so read the
[release notes](https://github.com/motionbug/setupmanagerHUD-npm/releases)
before upgrading across one.

## For Contributors

Development commands and architecture details are in [CLAUDE.md](CLAUDE.md).

```bash
npm install
cp .dev.vars.example .dev.vars   # local-only settings, including the Access opt-out for dev
npm run dev          # Frontend on :5173
npm run dev:worker   # Full stack on :8787
npm test             # Run tests
```

## Documentation

- [Package docs and release checklist](docs/README.md)
- [Design principles](docs/design-principles.md)
- [Deployment docs](https://github.com/motionbug/setupmanagerhud-starter/tree/main/docs)
- [Release notes](https://github.com/motionbug/setupmanagerHUD-npm/releases)

## License

[MIT](LICENSE)
