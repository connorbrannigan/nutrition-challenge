# Implementation Plan: Service Foundation

**Branch**: `001-service-foundation` | **Date**: 2026-12-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-service-foundation/spec.md`

## Summary

Build the smallest service that runs end to end: a React page showing the result of one API health
check, PostgreSQL behind the API, and a command that sends a test email. Docker Compose runs
PostgreSQL and Mailpit locally and in CI, and the whole service on one Akamai (Linode) instance.
Setup choices come from the closed PR #2 where a requirement needs them, simplified where possible
(see [research.md](./research.md)).

## Technical Context

**Language/Version**: TypeScript 5.9 (strict) on Node.js 24 LTS, 24.12 or later. The API runs its
TypeScript directly; it has no build step (R1)

**Primary Dependencies**: API: Fastify 5, Kysely with `pg`, nodemailer. Web: React 19, Vite 8.
Contract: openapi-typescript

**Storage**: PostgreSQL 17. This feature creates no tables

**Testing**: Jest 30 with `@swc/jest`; Fastify `inject()` against real PostgreSQL; real Mailpit;
React Testing Library with jsdom; a smoke test of the production stack

**Target Platform**: WSL 2 for development; one Linode (Ubuntu 24.04) with Docker Compose; phone
browsers first

**Project Type**: Web application (API + single-page app) in an npm-workspaces monorepo

**Performance Goals**: health check answers within 3 seconds even when the database is down; CI
under 10 minutes (SC-004)

**Constraints**: headless in WSL; usable at 360 px; only web and SSH ports public; no secrets in
output

**Scale/Scope**: 1 API operation, 1 page, 2 commands, about 110 eventual users

## Constitution Check

*Checked before research and again after design.*

| Principle | Result | Evidence |
|-----------|--------|----------|
| I. Traceability | ✅ | FR IDs appear in the contract and the file list below, and will in tasks, tests and commits |
| II. Test-First | ⚠️ justified | Jest, TDD, CI and coverage floors are in place. Parts of User Story 3 can't be fully automated: see Complexity Tracking |
| III. Tenant Isolation | ✅ not yet applicable | No tenant data exists. The API already connects as a restricted role, so row-level security can be added later (R4) |
| IV. Privacy & Security | ✅ | No personal data stored; settings from the environment; errors never include setting values; health check reveals only "ok" or "unavailable" |
| V. API-First | ✅ | [openapi.yaml](../../packages/contracts/openapi.yaml) written first; types generated from it and shared; responses tested against it |
| VI. Mobile-First | ✅ | One page, designed at 360 px |
| VII. Simplicity | ✅ | No router, API client library, build step for the API or web framework beyond React. Each is added when a spec needs it |
| Tech constraints | ✅ | Monorepo, Node, React, Jest, WSL, Akamai config in the repo |

**Endpoint test categories (Principle II)**: the health check takes no input, is public and returns
no tenant data. Validation, authorization and cross-tenant tests therefore don't apply; its tests
cover "database working" and "database unavailable".

**Coverage**: the 80% overall floor is enforced now. The 90% floor for business logic is added with
the first business logic.

## Project Structure

### Documentation (this feature)

```text
specs/001-service-foundation/
├── spec.md
├── plan.md                 # this file
├── research.md             # decisions and alternatives
├── data-model.md           # health report and settings (no tables)
├── contracts/
│   └── commands.md         # developer and operator commands (the API contract is in packages/contracts)
├── quickstart.md           # local and server guides; linked from the README (FR-018 to FR-020)
└── tasks.md                # created by /speckit-tasks
```

### Source Code (repository root)

```text
package.json                # workspaces, engines, root scripts (FR-006, FR-009, FR-011)
.npmrc                      # engine-strict: wrong Node version stops the install (FR-006)
.nvmrc                      # 24
.env.example                # local settings, ready to use (FR-007)
tsconfig.base.json  eslint.config.js  .prettierrc  .dockerignore
Dockerfile                  # one file, two targets: api, web
compose.yaml                # postgres: shared by every environment
compose.dev.yaml            # + local ports and Mailpit (FR-009, FR-010)
compose.prod.yaml           # + api, migrate, caddy (FR-014 to FR-017)
compose.mailpit.yaml        # + temporary server inbox (FR-021)
.github/workflows/ci.yml    # FR-013

docker/postgres/init/
└── 01-roles.sh             # creates the API's restricted database role (R4)

deploy/
├── .env.example            # server settings, no real secrets (FR-007)
├── Caddyfile               # HTTPS, web app, /api proxy (FR-015)
└── smoke-test.sh           # runs the production stack and checks it (US3)

packages/contracts/
├── openapi.yaml            # FR-002
└── src/generated.ts        # generated types, checked in CI

apps/api/
├── src/
│   ├── config.ts           # reads and checks settings (FR-008)
│   ├── app.ts              # Fastify app: health route (FR-002)
│   ├── server.ts           # entry point
│   ├── email.ts            # SMTP sender (FR-005)
│   ├── db/
│   │   ├── connection.ts   # connection pool and "is it reachable"
│   │   ├── migrate.ts      # applies migrations (FR-004)
│   │   └── migrations.ts   # ordered list; empty in this feature (R5)
│   └── cli/
│       ├── run.ts          # shared: prints the result or the reason, sets the exit code
│       ├── migrate.ts
│       └── send-test-email.ts
└── tests/                  # unit and integration

apps/web/
├── index.html  vite.config.ts
├── src/
│   ├── main.tsx
│   ├── StatusPage.tsx      # FR-003
│   ├── health.ts           # asks the API for the health report
│   └── styles.css
└── tests/
```

**Structure Decision**: npm-workspaces monorepo with two apps and one shared package, as the
constitution requires. Folders such as `domain/` and `components/` appear when a spec gives them
something to hold.

## Delivery Order

Each step is a small, reviewable commit or group of commits, and leaves the repository working.

1. **Run locally (US1)**: repository setup, PostgreSQL and Mailpit, health check, page, test email.
2. **Prove changes work (US2)**: CI, coverage floors, version check.
3. **Server (US3)**: images, production stack, smoke test, then a real deployment.

Tests come first within each step, so the test tooling is set up in step 1.

## Complexity Tracking

| Exception | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Parts of User Story 3 are checked by hand | A public certificate, delivery to a real inbox, a server reboot and an outside port scan need a real server. The smoke test automates the rest: HTTPS with a local certificate, HTTP redirect, health, restart, update with data kept, and published ports | Creating a Linode on every CI run costs money, needs cloud credentials in CI and is slow |
| A restricted database role as well as the admin role | The API should not run as a database superuser (Principle IV) | One role is simpler, but superusers also ignore row-level security, which the next spec is expected to rely on |
