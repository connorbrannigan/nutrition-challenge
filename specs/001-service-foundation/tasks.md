---

description: "Task list for the service foundation"
---

# Tasks: Service Foundation

**Input**: Design documents from `/specs/001-service-foundation/`

**Prerequisites**: plan.md, spec.md, research.md (R1–R10), data-model.md, contracts/, quickstart.md

**Tests**: Mandatory and written first (Constitution Principle II). See
[Scenario coverage](#scenario-coverage) for where each acceptance scenario is tested.

**Reference**: PR #2's files can be read with
`git show origin/001-tenant-user-accounts:<path>`. Bring over only what a task asks for.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story from spec.md

---

## Phase 1: Setup

**Purpose**: A repository that installs, lints and type checks.

- [X] T001 Create the npm workspace: `package.json` (workspaces, `engines.node` `>=24.12 <25`, root scripts from contracts/commands.md), `.nvmrc`, `.npmrc` with `engine-strict=true`, and `apps/api/package.json`, `apps/web/package.json`, `packages/contracts/package.json` with the dependencies in plan.md; commit `package-lock.json` (FR-001, FR-006)
- [X] T002 [P] Configure TypeScript in `tsconfig.base.json` and a `tsconfig.json` in `apps/api`, `apps/web` and `packages/contracts`; in the API set `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions` and `noEmit` (R1)
- [X] T003 [P] Configure linting and formatting in `eslint.config.js`, `.prettierrc` and `.prettierignore`, excluding `specs/`, `.specify/`, `.claude/` and generated files (FR-013)
- [X] T004 [P] Configure Jest in `apps/api/jest.config.cjs` (loads the root `.env` if present; transforms Kysely, which ships only ES modules) and `apps/web/jest.config.cjs` (jsdom, CSS stub in `apps/web/tests/support/style-stub.cjs`)

**Checkpoint**: `npm install`, `npm run lint`, `npm run typecheck` and `npm test` succeed.

---

## Phase 2: Foundational

**Purpose**: The local services, contract and settings that every story uses.

- [X] T005 Create `compose.yaml`: fixed project name, PostgreSQL 17, named volume, and a health check over TCP so it can't pass during first-time initialisation (R3)
- [X] T006 [P] Create `docker/postgres/init/01-roles.sh`, which creates `app_user` as described under "Database roles" in data-model.md (R4)
- [X] T007 Create `compose.dev.yaml` (Mailpit 1.27 and all local ports on `127.0.0.1`) and `.env.example` with the local defaults from data-model.md `Settings`; check that `npm run db:up`, `db:down` and `db:reset` work as contracts/commands.md says (FR-007, FR-009, FR-010)
- [X] T008 [P] Move `specs/001-service-foundation/contracts/openapi.yaml` to `packages/contracts/openapi.yaml`, generate `packages/contracts/src/generated.ts` with a `generate` script, export the health type from `packages/contracts/src/index.ts`, and update links to the moved file in `specs/001-service-foundation/` (FR-002)
- [X] T009 [P] Write failing tests in `apps/api/tests/unit/config.test.ts`: all settings present; each required one missing; an invalid URL; error messages name the setting and never contain its value (FR-008)
- [X] T010 Implement `apps/api/src/config.ts` to pass T009, with one loader for each program's settings: data-model.md `Settings.DATABASE_URL`, `Settings.SMTP_URL`, `Settings.EMAIL_FROM` and `Settings.DATABASE_ADMIN_URL` (FR-007, FR-008)

**Checkpoint**: PostgreSQL and Mailpit start with one command, and settings are checked.

---

## Phase 3: User Story 1 - Run the service locally (Priority: P1) 🎯 MVP

**Goal**: A developer follows Part 1 of the quickstart and sees the service working.

**Independent Test**: On a fresh clone, follow Part 1; the page reports everything working and the
test email appears in Mailpit.

### Tests for User Story 1 (write first, see them fail) ⚠️

- [X] T011 [US1] Create the test database helper in `apps/api/tests/support/db.ts` and `apps/api/tests/support/global-setup.ts`: randomly named databases, dropped afterwards, with leftovers from interrupted runs removed at the start of the next (FR-012, R8)
- [X] T012 [P] [US1] Write migration tests in `apps/api/tests/integration/migrate.test.ts` using example migrations: applies them, safe to repeat, works with an empty list, and a failure undoes the whole run and is reported (FR-004)
- [X] T013 [P] [US1] Write health tests in `apps/api/tests/integration/health.test.ts`: `200` with a working database; `503` within 3 seconds without one; recovery after connections are cut, without a restart; every response matches `packages/contracts/openapi.yaml`; connected as `app_user`, not a superuser (FR-002)
- [X] T014 [P] [US1] Write test email tests in `apps/api/tests/integration/send-test-email.test.ts` against real Mailpit: delivered message read back through Mailpit's API using a unique address; bad or missing `--to`; unreachable server; password never in the output (FR-005)
- [X] T015 [P] [US1] Write page tests in `apps/web/tests/StatusPage.test.tsx` for the four states in data-model.md "Health report", including a proxy error page that isn't JSON (FR-003)

### Implementation for User Story 1

- [X] T016 [US1] Implement `apps/api/src/db/connection.ts`: pool with a 2-second connection timeout, a listener for pool errors, and a "database is reachable" check with its own 2-second limit (R4)
- [X] T017 [US1] Implement `apps/api/src/db/migrate.ts`, the empty list in `apps/api/src/db/migrations.ts` and the command in `apps/api/src/cli/migrate.ts` to pass T012 (FR-004, R5)
- [X] T018 [US1] Implement the health route in `apps/api/src/app.ts` and the entry point `apps/api/src/server.ts` to pass T013, returning data-model.md `Health report.api` and `Health report.database`; shut down cleanly on `SIGTERM` (FR-002, FR-008)
- [X] T019 [P] [US1] Implement `apps/api/src/email.ts` (10-second timeouts) and `apps/api/src/cli/send-test-email.ts` to pass T014, with the output in contracts/commands.md (FR-005, R6)
- [X] T020 [P] [US1] Implement `apps/web/index.html`, `apps/web/src/main.tsx`, `apps/web/src/StatusPage.tsx` and `apps/web/src/styles.css` to pass T015, designed at 360 px first (FR-001, FR-003)
- [X] T021 [US1] Configure `apps/web/vite.config.ts` (reachable from Windows, `/api` forwarded to port 3000) and the root `dev` script, and check that API and web changes reload and Ctrl+C stops both (FR-011)
- [X] T022 [US1] Follow Part 1 of `specs/001-service-foundation/quickstart.md` on a fresh clone and correct it where needed: time it (SC-001), view the page at 360 px in the Windows browser, stop the database to see the unavailable message, and confirm `npm install` is refused on Node 22 (FR-006, FR-018, FR-020)

**Checkpoint**: The service runs locally end to end. This is the MVP.

---

## Phase 4: User Story 2 - Prove that changes work (Priority: P2)

**Goal**: The same checks run locally and on every push.

**Independent Test**: Push a branch with a failing test and see CI fail.

### Tests for User Story 2 (write first, see them fail) ⚠️

- [X] T023 [P] [US2] Write `apps/api/tests/unit/versions.test.ts`: the Node major version agrees in `.nvmrc`, `package.json` and every `FROM node:` line in `Dockerfile` (skip `Dockerfile` until T030 creates it) (FR-006)

### Implementation for User Story 2

- [X] T024 [US2] Set the 80% coverage floors in `apps/api/jest.config.cjs` and `apps/web/jest.config.cjs`, counting files that no test imports, leaving out only `apps/web/src/main.tsx` and the API's `server.ts` and `cli/` (tested as separate processes, which Jest can't measure), and add tests if either app falls short (FR-013)
- [X] T025 [US2] Create `.github/workflows/ci.yml`, run on push and pull request: Node from `.nvmrc`, `npm ci`, `.env` copied from `.env.example`, `npm run db:up`, lint, type checks, generated contract types up to date, `npm run test:coverage` (FR-013)
- [X] T026 [US2] Add local data checks to `.github/workflows/ci.yml`: create a marker table in the development database before the tests; confirm that it is there after them and after `db:down` and `db:up`, and gone after `db:reset` (FR-009, FR-012)
- [X] T027 [US2] With the user's approval to push, confirm that CI passes in under 10 minutes (SC-004) and that a deliberately failing test makes it fail, then remove that test; no file changes remain in `apps/api/tests/`

**Checkpoint**: No change can be merged without visible check results.

---

## Phase 5: User Story 3 - Set the service up on an Akamai server (Priority: P3)

**Goal**: An operator follows Part 2 of the quickstart and gets a public HTTPS address.

**Independent Test**: Follow Part 2 on a new Linode and open the address on a phone.

### Tests for User Story 3 (write first, see them fail) ⚠️

- [X] T028 [US3] Write `deploy/smoke-test.sh` and the root `test:stack` script. Use a separate Compose project and temporary settings, and always clean up only that project. Use the temporary Mailpit inbox for email. Check: HTTPS page and health using a local certificate; HTTP redirects to HTTPS; only ports 80 and 443 published to the internet, and the inbox only on `127.0.0.1`; API not running as root or holding the admin password; the test email command delivers to the inbox; a marker row survives a restart and a repeated build, migrate and start; services have a restart policy (FR-004, FR-005, FR-014 to FR-017, FR-021)

### Implementation for User Story 3

- [X] T029 [P] [US3] Create `deploy/Caddyfile`: site from data-model.md `Settings.DOMAIN`, `/api` forwarded to the API, web app files with a fallback to `index.html`, and security headers (FR-015)
- [X] T030 [P] [US3] Create `Dockerfile` with an `api` target (production dependencies, runs as the `node` user) and a `web` target (built files in a Caddy 2 image), plus `.dockerignore` excluding `.env` files; remove the skip in T023 (FR-014)
- [X] T031 [US3] Create `compose.prod.yaml` (`api`, one-off `migrate`, `caddy`; restart policies; API health check; log size limits; only Caddy publishes ports; only `migrate` gets the admin URL) and `deploy/.env.example` with the server settings from data-model.md `Settings`; create `compose.mailpit.yaml` for the temporary inbox (inbox on `127.0.0.1` only) and extend `apps/api/tests/unit/versions.test.ts` so the Mailpit version agrees across Compose files (FR-006, FR-007, FR-014 to FR-017, FR-021)
- [X] T032 [US3] Make `deploy/smoke-test.sh` pass, then run it as a second job in `.github/workflows/ci.yml` (FR-013, FR-014)
- [ ] T033 [US3] **With the user, who provides the Linode and domain, and later the SMTP account**: follow Part 2 of `specs/001-service-foundation/quickstart.md` from start to finish and correct it where needed. Record: setup time (SC-002), page over HTTPS on a phone, email in the temporary inbox through SSH and later in a real inbox, recovery after a reboot (SC-003), an update with data kept, outside port scan (SC-005), and whether 2 GB is enough to build (R9) (FR-015 to FR-017, FR-019 to FR-021)
  - **2026-12-20, on Debian 13 at `hscf-nutrition.theherdsoftware.com`, using the temporary inbox:** fresh install to working page in 45 minutes (SC-002 ✅). Page works over HTTPS on a phone with a Let's Encrypt certificate. Test email reached the inbox through the SSH tunnel. Back by itself after a reboot (SC-003 ✅). Update kept a marker row. HTTP redirects to HTTPS, and the security headers are present. Ports 1025, 3000, 5432 and 8025 are closed from outside, and 22, 80 and 443 are open; a full `nmap` scan was not run (SC-005, partly). 2 GB was enough to build, without extra swap.
  - **Still open:** delivery to a real inbox (US3-2), once the SMTP account is ready, and the full port scan

**Checkpoint**: The service is live at a public address.

---

## Phase 6: Polish

- [X] T034 Update `README.md`: link both quickstart parts, list the main commands and bring **Status** up to date (FR-020)
- [ ] T035 Remove the draft notice from `specs/001-service-foundation/quickstart.md`, confirm that spec, plan, research and contracts match the code, and check that every FR is named in at least one test or recorded manual check

---

## Scenario coverage

| Scenario | Automated | By hand |
|----------|-----------|---------|
| US1-1 Page shows everything working | T013, T015 | T022 |
| US1-2 Test email caught locally | T014 | T022 |
| US1-3 Data survives a restart | T026 | |
| US1-4 Reset gives an empty database | T026 | |
| US2-1 Tests run headless on real services | T025 | |
| US2-2 Development data unchanged by tests | T026 | |
| US2-3 CI fails when a check fails | | T027 |
| US3-1 Public HTTPS page | T028 (local certificate) | T033 |
| US3-2 Real email delivered | T014, T028 (Mailpit) | T033, once the SMTP account is ready |
| US3-3 Recovers after a reboot | T028 (restart) | T033 |
| US3-4 Update keeps data | T028 | T033 |
| US3-5 Database and API not reachable | T028 (published ports) | T033 |

US1-3 and US1-4 are automated in US2, because they need CI's disposable database. T007 checks the
same commands by hand first. Manual-only and partly manual checks are justified in plan.md under
Complexity Tracking, except US2-3: CI can't test its own failure.

## Dependencies & Execution Order

- **Setup → Foundational → US1 → US2 → US3 → Polish.** US2 and US3 test and package what US1
  builds. US3's files (T028–T031) can be written alongside US2; T032 needs T025.
- **Within US1**: T011 before T012 and T013; T016 before T017 and T018; T018 and T020 before T021.
- **T033 waits on you** for the Linode and domain. With the temporary inbox it doesn't wait for
  email; only its last check, real delivery, does. T034 doesn't need T033; T035 does.

### Parallel opportunities

- **Setup**: T002, T003, T004 after T001
- **Foundational**: T006, T008, T009 alongside T005
- **US1 tests**: T012–T015 after T011
- **US1 code**: T019 and T020 alongside T016–T018
- **US3**: T029 and T030 after T028

## Implementation Strategy

1. **MVP**: Phases 1 to 3. Stop and review: the service runs locally.
2. **Safety net**: Phase 4, so every later change is checked.
3. **Go live**: Phase 5, as soon as the server accounts are ready.

Commit after each task or small group, naming its FR IDs. One pull request per user story keeps
each review small.
