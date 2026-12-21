# Implementation Plan: Super-Admins Manage Gyms

**Branch**: `002-super-admin` | **Date**: 2026-12-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-super-admin/spec.md`

## Summary

Add the platform's first accounts and its first tenant table. Super-admins live in their own table,
are created, reset and removed only by a server command, and sign in on their own page with a
server-side session in a cookie. Signed in, they add gyms, see them, remove (deactivate) them and
restore them, and every gym state change is recorded with who made it. Passwords use Node's built-in argon2id; failed sign-ins are counted in PostgreSQL per
email and per source. The web app gains a `/super-admin` area without adding a router. Decisions
and alternatives are in [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript 5.9 (strict) on Node.js 24 LTS, 24.12 or later (unchanged)

**Primary Dependencies**: unchanged from feature 001, plus `cookie` (already used by Fastify's test tools). Password hashing uses
`node:crypto` argon2, so no native package is added (R1). Tests add `ajv-formats`, so the contract
check also verifies `uuid` and `date-time` values

**Storage**: PostgreSQL 17. First migration: `super_admins`, `super_admin_sessions`,
`sign_in_failures`, `gyms`, `gym_state_changes` ([data-model.md](./data-model.md))

**Testing**: Jest 30; Fastify `inject()` against a real PostgreSQL database per test file; the
command tested as a process with the password piped in; ajv checks every response against
`openapi.yaml`; React Testing Library for the pages

**Target Platform**: unchanged: WSL 2 for development, one Debian 13 Linode with Docker Compose,
phone browsers first

**Project Type**: Web application (API + single-page app) in an npm-workspaces monorepo

**Performance Goals**: a sign-in answers within 1 second; wrong-password and unknown-email
sign-ins differ by under 100 ms on average (SC-005)

**Constraints**: no names, emails or passwords in logs (FR-018); usable at 360 px (FR-019); works
before real email is approved (no email in this feature)

**Scale/Scope**: 1 to 3 super-admins, tens of gyms; 9 API operations, 1 command with 3
subcommands, 2 screens

## Constitution Check

*Checked before research and again after design.*

| Principle | Result | Evidence |
|-----------|--------|----------|
| I. Traceability | ✅ | FR IDs are named in the contract operations, the command contract and the file list below, and will be in tasks, tests and commits |
| II. Test-First | ✅ | Every acceptance scenario maps to an API, command or page test. Each gym operation is tested for success, validation failure and not signed in (see "Endpoint test categories") |
| III. Tenant Isolation | ✅ | Super-admins are the tenant-agnostic orchestrator role, in their own table (FR-003). `gyms` is the tenant table itself; no tenant-owned rows exist yet, so row-level security starts with the next feature. The API's role can't delete gyms at all (R11) |
| IV. Privacy & Security | ✅ | argon2id (R1); sign-in rate-limited per email and per source (R4); server-side sessions that end at once (R2); only hashes of tokens, emails and addresses in the session and failure tables; one message and equal timing for wrong password and unknown email (R5); passwords never on the command line (R9); a log test for FR-018 (R13); an append-only audit log of gym state changes (R14) |
| V. API-First | ✅ | All 9 operations are in [openapi.yaml](../../packages/contracts/openapi.yaml) before any route is written; types are generated from it; every response is checked against it |
| VI. Mobile-First | ✅ | Two screens designed at 360 px; form fields and buttons come from one small shared set in `apps/web/src/components/` |
| VII. Simplicity | ✅ | No router, auth library, session library or rate-limit plugin; one new dependency (`cookie`). Business rules are pure functions in `domain/`, kept apart from HTTP routes and database queries |
| Tech constraints | ✅ | Monorepo, Node, React, Jest, WSL; server steps in the repository's guide |

**Endpoint test categories (Principle II)**: every super-admin operation is tested for success,
validation failure (where it takes input) and authorization failure (no cookie, an expired
session, a signed-out session, a session of a removed account). **Cross-tenant tests don't apply
yet**: super-admins are deliberately tenant-agnostic and no gym accounts exist. They start with
the next feature.

**Coverage**: the 80% overall floor stays. The 90% floor for business logic starts now, on
`apps/api/src/domain/`.

## Project Structure

### Documentation (this feature)

```text
specs/002-super-admin/
├── spec.md
├── plan.md                 # this file
├── research.md             # decisions and alternatives
├── data-model.md           # tables, rules and grants
├── contracts/
│   └── commands.md         # the super-admin command (the API contract is in packages/contracts)
├── quickstart.md           # how to check the feature works, locally and on the server
└── tasks.md                # created by /speckit-tasks
```

### Source Code (repository root)

```text
package.json                         # + "super-admin" script (FR-004)

packages/contracts/
├── openapi.yaml                     # + 9 super-admin operations and their schemas (FR-020)
└── src/index.ts                     # + exported types

apps/api/src/
├── app.ts                           # registers the routes below; takes the database (cookies read with `cookie`, R2)
├── domain/                          # pure rules, no I/O (90% coverage floor)
│   ├── accounts.ts                  # names, email and password rules (FR-001, FR-002, FR-005)
│   ├── gyms.ts                      # gym name rules, the list query and gym IDs (FR-015, FR-016, R16)
│   ├── throttle.ts                  # when sign-in is blocked (FR-010)
│   └── errors.ts                    # error codes shared by commands and routes
├── auth/
│   ├── passwords.ts                 # argon2id hash and verify (FR-005, R1)
│   ├── sessions.ts                  # create, find, end sessions (FR-011, R2)
│   ├── throttle-store.ts            # records and counts failed sign-ins (FR-010, R4)
│   ├── sign-in.ts                   # checks throttle, password and timing, starts a session (FR-008, FR-009)
│   └── change-password.ts           # own password, through the sign-in throttle (FR-024, R15)
├── super-admins/store.ts            # create, find, reset password, remove; keeps the last one (FR-004, FR-006, FR-007, FR-013)
├── gyms/store.ts                    # add, list a page with counts, remove, restore; records each change (FR-014 to FR-016, FR-021)
├── routes/
│   ├── super-admin-session.ts       # sign in, who am I, sign out (FR-008 to FR-012)
│   ├── super-admin-account.ts       # own details and password (FR-023, FR-024)
│   ├── super-admin-gyms.ts          # gym operations (FR-012, FR-014 to FR-016)
│   └── errors.ts                    # one error shape; database outages become 503 without details
├── db/
│   ├── connection.ts                # Schema gains the five tables
│   └── migrations/0001_super_admins_and_gyms.ts  # tables, constraints, grants (R11)
└── cli/
    ├── super-admin.ts               # create | reset-password | remove (FR-004, FR-006, FR-007)
    └── prompt.ts                    # reads a password without echoing it

apps/api/tests/
├── unit/                            # domain rules, password hashing
└── integration/                     # each operation, the command, logs (SC-004), timing (SC-005)

apps/web/src/
├── App.tsx                          # "/" → status page; "/super-admin" → super-admin area
├── api.ts                           # small typed fetch helper for the super-admin operations
├── components/                      # shared Field, Button and Notice (Principle VI)
└── super-admin/
    ├── SuperAdminApp.tsx            # signed in or not
    ├── SignInPage.tsx               # FR-008, FR-009
    ├── AccountPage.tsx              # own details and password (FR-023, FR-024)
    ├── GymsPage.tsx                 # one table, 25 a page, Active and Removed counters, remove over the row, restore (FR-014, FR-016, FR-017, FR-025)
    └── AddGymDialog.tsx             # the Add gym window (FR-015, R12)

specs/001-service-foundation/quickstart.md   # server guide gains "create the first super-admin" (SC-001)
```

**Structure Decision**: same monorepo. The API's code is grouped by job: pure rules in
`domain/`, database work in `auth/`, `super-admins/` and `gyms/`, HTTP in `routes/`. A database
module receives the connection as an argument and a route receives its modules from `buildApp`,
so tests can run each layer on its own.

## Delivery Order

One pull request per user story, as in feature 001. Each leaves `main` working.

1. **Sign in and out (US1)**: contract, migration, password hashing, the command, sessions,
   throttling, sign-in page, server guide step.
2. **Add gyms (US2)**: gym operations for add and list, the gyms page.
3. **Remove and restore gyms (US3)**: remove and restore operations, confirmation, removed gyms.

The migration creates all five tables in step 1, so later steps change no schema.

## Complexity Tracking

| Exception | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Failed sign-ins stored in PostgreSQL rather than in memory | FR-010 limits must hold across restarts and apply to unknown emails too | An in-memory counter resets on every deployment or crash, which would let an attacker keep guessing |
| A hidden password prompt in the command | Passwords on the command line end up in shell history and the process list | Reading the password from an argument is shorter but leaks it (Principle IV) |
