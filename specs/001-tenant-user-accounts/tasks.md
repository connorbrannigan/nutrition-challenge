# Tasks: Gym Tenants and User Accounts

**Input**: Design documents from `/specs/001-tenant-user-accounts/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/openapi.yaml, quickstart.md

**Tests**: Tests are MANDATORY (Constitution Principle II). Every acceptance scenario MUST map to at least one test task, and test tasks MUST come before the implementation tasks they cover.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

**Conventions used below**

- Write each test first, run it, and see it fail before writing the code it covers (TDD).
- Test names start with the IDs they prove, e.g. `it('US1-2 / FR-016: generic message on wrong password', …)`.
- Commits reference the FR IDs they implement (constitution, Development Workflow 4).
- Field constraints are cited as `data-model.md <table>.<field>` (table names as in the data model
  headings); data-model.md is the canonical source for lengths, enums, nullability and uniqueness.
- "Integration test" = Fastify `inject()` against the real test database. Every integration
  response is also validated against `packages/contracts/openapi.yaml` by the shared helper, so
  contract tests listed per story only add the cases the integration tests do not reach (error
  shapes, headers).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- API: `apps/api/src/`, tests in `apps/api/tests/{unit,integration,contract,isolation}/`
- Web: `apps/web/src/`, tests in `apps/web/tests/`
- Contract and generated types: `packages/contracts/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Monorepo, tooling, local services and CI (research R1, R2, R14)

- [X] T001 Create root `package.json` with npm workspaces `apps/*` and `packages/*`, `engines.node` 24, and root scripts `lint`, `typecheck`, `test`, `test:coverage`, `dev`, plus local database scripts `db:up` (`docker compose up -d --wait`), `db:down` (`docker compose down`) and `db:reset` (`docker compose down -v`, then `db:up`, then `npm run db:migrate --workspace apps/api`); add `.nvmrc` with `24`
- [X] T002 [P] Create `tsconfig.base.json` (strict, ES2023, NodeNext modules) for workspaces to extend
- [X] T003 [P] Create `eslint.config.js` (typescript-eslint strict + import order) and `.prettierrc`; add `lint` scripts per workspace
- [X] T004 [P] Create `docker-compose.yml` using the stock `postgres:17` image (port 5432, health check, named volume; `POSTGRES_PASSWORD` from `.env`) and Mailpit (SMTP 1025, web 8025), both bound so the Windows host can reach them. Create `docker/postgres/init/01-roles.sh`, mounted at `/docker-entrypoint-initdb.d/`, which creates the login roles `app_user` (NOSUPERUSER, NOBYPASSRLS) and `app_platform` (NOSUPERUSER, BYPASSRLS) with passwords from `APP_DB_PASSWORD` and `PLATFORM_DB_PASSWORD`; it is idempotent and also runnable with `psql` against any server (CI, production). No custom image is built
- [X] T005 [P] Create `.env.example` with local-only values: `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `PLATFORM_DB_PASSWORD`, `DATABASE_ADMIN_URL` (the `postgres` superuser — used only for migrations and test-database setup, never by the running API), `DATABASE_URL` (`app_user`), `DATABASE_PLATFORM_URL` (`app_platform`), `SMTP_URL`, `APP_BASE_URL`, `COOKIE_SECURE=false`
- [X] T006 Create `packages/contracts/package.json` and copy `specs/001-tenant-user-accounts/contracts/openapi.yaml` to `packages/contracts/openapi.yaml`; from now on that file is the single source of truth (plan, Principle V)
- [X] T007 Add `generate` script in `packages/contracts/package.json` running openapi-typescript to `packages/contracts/src/generated.ts`, export it from `packages/contracts/src/index.ts`, and commit the generated file
- [X] T008 [P] Scaffold `apps/api` workspace: `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/src/server.ts` placeholder, and the folders from plan.md (`domain/`, `http/`, `db/`, `platform/`, `email/`, `security/`, `jobs/`, `cli/`)
- [X] T009 [P] Scaffold `apps/web` workspace with Vite + React 19 + React Router: `apps/web/package.json`, `apps/web/vite.config.ts` (server host `0.0.0.0`, port 5173, `/api` proxy to `http://localhost:3000`), `apps/web/index.html`, `apps/web/src/main.tsx`
- [X] T010 Create Jest config with `@swc/jest` in `apps/api/jest.config.ts` and `apps/web/jest.config.ts` (jsdom for web), with coverage thresholds of 90% lines/branches for `apps/api/src/domain/**` and 80% overall (Principle II)
- [X] T011 Create `.github/workflows/ci.yml`: on push and pull request, Node 24, PostgreSQL 17 service container, the same database variables as `.env.example` (CI-only values), run `docker/postgres/init/01-roles.sh` against the service container, `npm ci`, `npm run lint`, `npm run typecheck`, check `packages/contracts/src/generated.ts` is up to date (regenerate and `git diff --exit-code`), `npm run test:coverage`

**Checkpoint**: `npm run lint && npm run typecheck && npm test` succeed on an empty project locally and in CI.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema with RLS, the tenant-scoping layer, security utilities, email,
the HTTP shell with session resolution, and the web app shell. No user story can start before
this phase is complete.

### Tests for Foundational (MANDATORY - write first) ⚠️

- [X] T012 [P] Create the test database helper in `apps/api/tests/support/db.ts`: using `DATABASE_ADMIN_URL`, migrate a template database once per run, create a fresh database per test file from it, drop it afterwards; tests connect to it as `app_user` and `app_platform` so RLS is exercised exactly as in production
- [X] T013 [P] Create test data builders in `apps/api/tests/support/factories.ts` (gym, person, membership, invitation, join link, join request, session) writing directly through the platform connection
- [X] T014 [P] Create `apps/api/tests/support/app.ts`: builds the Fastify app with the in-memory email sender and returns an `inject` wrapper that validates every response against `packages/contracts/openapi.yaml` and fails the test on mismatch
- [X] T015 [P] Unit tests for token generation and hashing (256-bit, base64url 43 chars, SHA-256 hash) in `apps/api/tests/unit/security/tokens.test.ts`
- [X] T016 [P] Unit tests for password hashing and policy (argon2id parameters from research R8; min 12 chars; rejects common passwords case-insensitively, FR-026) in `apps/api/tests/unit/security/passwords.test.ts`
- [X] T017 [P] Integration tests for RLS in `apps/api/tests/integration/db/rls.test.ts`: with `app.gym_id` set to gym A, queries on memberships, invitations, join_links and join_requests return no gym-B rows and inserts with gym B's id fail; with no setting, they return nothing (FR-002)
- [X] T018 [P] Integration tests for `withGymScope` in `apps/api/tests/integration/db/scope.test.ts`: refuses non-members and members of inactive gyms (FR-005, FR-021), applies the role check per call, and sees role changes immediately
- [X] T019 [P] Integration tests for session resolution in `apps/api/tests/integration/http/session.test.ts`: valid cookie and `Bearer` token accepted; expired by absolute limit (`data-model.md sessions.created_at`, 30 days) or idle limit (`data-model.md sessions.last_seen_at`, 7 days) → 401; `last_seen_at` updated at most once per minute (FR-018)
- [X] T020 [P] Integration tests for HTTP boundary rules in `apps/api/tests/integration/http/boundary.test.ts`: invalid body → 400 `VALIDATION_FAILED` with fieldErrors; unknown fields rejected; state-changing request without `Content-Type: application/json` → 415; unknown route → 404 (Principle IV, research R9)
- [X] T021 [P] Unit test for the logger redaction list in `apps/api/tests/unit/http/logger.test.ts`: email, names, password, token and cookie values never appear in log output (FR-032)
- [X] T022 [P] Create the isolation test harness in `apps/api/tests/isolation/harness.ts`: given a gym-scoped operation and a setup function, signs in as an admin of a different gym and asserts `404 NOT_FOUND` with no data (SC-005)
- [X] T023 [P] Create the endpoint test matrix in `apps/api/tests/contract/endpoint-matrix.ts` — for every `operationId` in `packages/contracts/openapi.yaml`, the test files covering success, validation failure, authorization failure and cross-tenant or cross-account access (or `n/a` with a reason, e.g. no request body) — and `apps/api/tests/contract/endpoint-matrix.test.ts`, which fails if any operation is missing from the matrix or a listed test file does not exist. Each story phase adds its operations to the matrix as its tests are written (Constitution Principle II)

### Implementation for Foundational

- [X] T024 Write migration `apps/api/src/db/migrations/0001_core.ts` creating extensions (`citext`, `pgcrypto`), enums and tables `gyms`, `people`, `memberships`, `invitations`, `join_links`, `join_requests`, `sessions`, `email_tokens`, `auth_attempts` with every column, default, foreign key, cascade and unique/partial-unique index from data-model.md — covering `data-model.md gyms.name`, `gyms.status`, `people.email`, `people.first_name`, `people.last_name`, `people.password_hash`, `people.email_confirmed_at`, `people.is_orchestrator`, `people.last_gym_id`, `people.signup_source`, `memberships.gym_id`, `memberships.person_id`, `memberships.role`, `memberships.(gym_id, person_id)` unique, `invitations.gym_id`, `invitations.invited_by`, `join_links.gym_id`, `join_links.created_by`, `join_requests.gym_id`, `join_requests.person_id`, `join_requests.decided_by`, `sessions.person_id`, `email_tokens.person_id`, `invitations.email`, `invitations.role`, `invitations.token_hash`, `invitations.status`, `invitations.expires_at`, `join_links.token_hash`, `join_links.disabled_at`, `join_requests.status`, `sessions.token_hash`, `email_tokens.purpose`, `email_tokens.token_hash`, `email_tokens.new_email`, `email_tokens.expires_at`, `email_tokens.used_at`, `auth_attempts.kind` (FR-001, FR-006, FR-007, FR-028)
- [X] T025 Write migration `apps/api/src/db/migrations/0002_rls.ts`: grant table privileges to `app_user` and `app_platform` (created by `docker/postgres/init/01-roles.sh`, not by migrations, so no passwords live in migrations), enable and force RLS, and add policies from data-model.md "RLS settings" (gym-owned rows by `app.gym_id`; own rows by `app.person_id`; admins read profile columns of people with a membership or confirmed pending join request in `app.gym_id`, FR-031)
- [X] T026 Add `db:migrate` and `db:codegen` scripts in `apps/api/package.json` (Kysely migrator connecting with `DATABASE_ADMIN_URL`; kysely-codegen to `apps/api/src/db/types.ts`) and generate the types
- [X] T027 Implement database connections in `apps/api/src/db/connection.ts` (app pool from `DATABASE_URL`) and `apps/api/src/platform/connection.ts` (platform pool from `DATABASE_PLATFORM_URL`, only importable inside `platform/`; enforce with an ESLint `no-restricted-imports` rule)
- [X] T028 Implement `withPersonScope(personId, fn)` and `withGymScope({ gymId, personId, requiredRole }, fn)` in `apps/api/src/db/scope.ts`: membership + active-gym check, transaction, `set_config('app.gym_id'/'app.person_id', …, true)`; throws `NotFoundError` on any failure (FR-002, FR-005, FR-021)
- [X] T029 [P] Implement `generateToken()` and `hashToken()` in `apps/api/src/security/tokens.ts`
- [X] T030 [P] Implement `hashPassword`, `verifyPassword` and `checkPasswordPolicy` in `apps/api/src/security/passwords.ts`, with the bundled list at `apps/api/src/security/common-passwords.txt` (10,000 entries) (FR-026)
- [X] T031 [P] Implement the `EmailSender` interface, SMTP sender (nodemailer) and in-memory sender in `apps/api/src/email/sender.ts`, plus plain-text templates in `apps/api/src/email/templates.ts` (invitation, reset, confirmation, email change, join approval, already-registered) (research R11)
- [X] T032 [P] Implement domain error types (`NotFoundError`, `ConflictError(code)`, `ValidationError(fieldErrors)`, `UnauthenticatedError`, `ForbiddenError`, `RateLimitedError`) in `apps/api/src/domain/errors.ts`
- [X] T033 Implement session repository (create, find by token hash, touch, delete one/all-for-person/all-except) in `apps/api/src/db/repositories/sessions.ts` using `data-model.md sessions.token_hash`, `sessions.created_at`, `sessions.last_seen_at`
- [X] T034 [P] Implement email token repository in `apps/api/src/db/repositories/email-tokens.ts` (issue invalidating earlier tokens of the same purpose, consume once) using `data-model.md email_tokens.purpose`, `email_tokens.token_hash`, `email_tokens.expires_at` (24 hours for confirmation), `email_tokens.used_at`
- [X] T035 Build the Fastify app in `apps/api/src/http/app.ts`: logger with redaction list (FR-032), `@fastify/cookie`, `@fastify/rate-limit` (in-memory, per source), JSON content-type guard for state-changing methods, `fastify-openapi-glue` bound to `packages/contracts/openapi.yaml` with handler stubs returning 501, and error mapping from domain errors to the contract's `Error` schema
- [X] T036 Implement the authentication hook in `apps/api/src/http/auth.ts`: read `session` cookie or `Bearer` token, resolve and touch the session, enforce expiry (FR-018), attach `request.person` (id, isOrchestrator); operations whose contract `security` allows anonymous access skip it
- [X] T037 Wire `apps/api/src/server.ts` to load config from the environment, build the app, and listen on `0.0.0.0:3000`; add `dev` script with watch mode
- [X] T038 [P] Create the typed API client in `apps/web/src/api/client.ts` using openapi-fetch and `packages/contracts` types, sending credentials and JSON content type
- [X] T039 [P] Create the shared component set in `apps/web/src/components/` (`Page`, `Button`, `TextField`, `PasswordField`, `FormError`, `Notice`, `Link`) with mobile-first CSS Modules (base styles at 360 px, `min-width` media queries) and semantic HTML (Principle VI)
- [X] T040 Create the app shell in `apps/web/src/routes.tsx` and `apps/web/src/auth/AuthProvider.tsx` (loads `GET /v1/me`, exposes person, gyms and sign-out; redirects to sign-in on 401)
- [X] T041 [P] Create web test utilities in `apps/web/tests/support/render.tsx` (render with router and AuthProvider) and `apps/web/tests/support/api.ts` (mock `fetch` responses typed from the contract)

**Checkpoint**: Foundation ready. RLS, scope, session and boundary tests pass; the API answers 501 for every contract operation.

---

## Phase 3: User Story 1 - Sign in and sign out (Priority: P1) 🎯 MVP

**Goal**: A person with an account signs in with email and password, lands in their gym, and signs out.

**Independent Test**: With one gym and one member created by factories, sign in, see the gym, sign out, and confirm protected endpoints return 401.

### Tests for User Story 1 (MANDATORY - write first) ⚠️

- [X] T042 [P] [US1] Integration tests in `apps/api/tests/integration/auth/sign-in.test.ts`: US1-1 correct credentials → 200 `Me` with the gym and a `HttpOnly; Secure; SameSite=Lax` session cookie (FR-015); US1-2 wrong password and unknown email → identical 401 body (FR-016); unconfirmed account (`data-model.md people.email_confirmed_at` null) → same 401; email matched case-insensitively (`data-model.md people.email`)
- [X] T043 [P] [US1] Integration tests in `apps/api/tests/integration/auth/lockout.test.ts`: US1-4 five failures for one email in 15 minutes → 429 with `Retry-After` even with the right password, unblocked after 15 minutes (FR-017, `data-model.md auth_attempts.kind`); per-source limit → 429
- [X] T044 [P] [US1] Integration test in `apps/api/tests/integration/auth/sign-out.test.ts`: US1-3 sign-out → 204, cookie cleared, the old token → 401 on `GET /v1/me`
- [X] T045 [P] [US1] Integration tests in `apps/api/tests/integration/me/get-me.test.ts`: `Me` lists only active gyms with role, `lastGymId`; US1-5 account with no active gym and not orchestrator → `gyms: []`; 401 without a session
- [X] T046 [P] [US1] Unit tests for `SignInService` in `apps/api/tests/unit/accounts/sign-in.test.ts` (lockout window maths, generic failure path, verify called even for unknown emails to keep timing similar)
- [X] T047 [P] [US1] Contract test in `apps/api/tests/contract/auth.test.ts` for `signIn` 400/401/429 and `signOut` 204 error shapes and headers
- [X] T048 [P] [US1] Web tests in `apps/web/tests/pages/SignInPage.test.tsx`: submits credentials, shows the generic error, shows the lockout message, redirects to the gym home on success
- [X] T049 [P] [US1] Web tests in `apps/web/tests/pages/GymHomePage.test.tsx`: shows current gym name, sign-out ends the session and returns to sign-in, "no active gym" message when `gyms` is empty (US1-5)

### Implementation for User Story 1

- [X] T050 [P] [US1] Implement auth attempts repository in `apps/api/src/db/repositories/auth-attempts.ts` (record failure, count in window, purge) using `data-model.md auth_attempts.kind`, `auth_attempts.email`
- [X] T051 [P] [US1] Implement people lookup for sign-in in `apps/api/src/platform/people.ts` (find by email before any scope is known; returns id, hash, confirmed, orchestrator flag only)
- [X] T052 [US1] Implement `SignInService` in `apps/api/src/domain/accounts/sign-in.ts` (FR-015, FR-016, FR-017)
- [X] T053 [US1] Implement `MeService.get` in `apps/api/src/domain/accounts/me.ts` returning profile, orchestrator flag, active gyms with role and `lastGymId` (`data-model.md people.last_gym_id`); invitations and joinRequests return `[]` until US3
- [X] T054 [US1] Implement handlers `signIn`, `signOut`, `getMe` in `apps/api/src/http/handlers/auth.ts` and `apps/api/src/http/handlers/me.ts` (set/clear cookie per research R9)
- [X] T055 [P] [US1] Implement `apps/web/src/pages/SignInPage.tsx`
- [X] T056 [US1] Implement `apps/web/src/pages/GymHomePage.tsx` and `apps/web/src/pages/NoGymPage.tsx` with the current gym name always visible and a sign-out button

**Checkpoint**: US1 tests pass; a factory-created member can sign in and out in the browser.

---

## Phase 4: User Story 2 - Orchestrator manages gyms (Priority: P1)

**Goal**: Orchestrators create, rename, deactivate and reactivate gyms, invite each gym's first admin, and manage other orchestrators. Includes the platform bootstrap and the invitation-acceptance flow the first admin needs.

**Independent Test**: Bootstrap an orchestrator, create a gym with a first admin, accept the invitation as that admin and sign in to the gym, deactivate the gym and confirm the admin loses access.

### Tests for User Story 2 (MANDATORY - write first) ⚠️

- [X] T057 [P] [US2] Integration tests in `apps/api/tests/integration/platform/gyms.test.ts`: US2-1 create gym → 201, `adminCount` 0, invitation email sent to the first admin (FR-003, FR-004); duplicate name case-insensitive → 409 `GYM_NAME_TAKEN` (`data-model.md gyms.name`); US2-2 rename visible to members; US2-3 deactivate → members get 404 on gym endpoints and gym missing from `Me.gyms`, reactivate restores (FR-005, `data-model.md gyms.status`); US2-4 list shows status, admin count and admin emails, no participant data (FR-008); `createGym` and `updateGym` with an empty, whitespace-only or over-long name, an unknown field or an invalid `adminEmail` → 400 `VALIDATION_FAILED` (`data-model.md gyms.name`); US2-6 `inviteGymAdmin` on a gym with no admin → 201 and email sent, on a gym with an admin → 409 `GYM_HAS_ADMIN`, invalid email → 400, unknown gym → 404 (FR-046)
- [X] T058 [P] [US2] Integration tests in `apps/api/tests/integration/platform/access.test.ts`: US2-5 admin and participant → 403 on every `/v1/platform/*` operation
- [X] T059 [P] [US2] Integration tests in `apps/api/tests/integration/platform/orchestrators.test.ts`: add an existing confirmed account (FR-014), unknown email → 404, remove another, removing the last orchestrator → 409 `LAST_ORCHESTRATOR` (FR-013, `data-model.md people.is_orchestrator`)
- [X] T060 [P] [US2] Integration tests in `apps/api/tests/integration/invitations/accept-link.test.ts`: `getInvitation` shows gym, role, email, `accountExists`; new invitee accepts with names and password → account created confirmed, signed in, membership with the invited role (FR-009); existing account must be signed in as the invited email, else 409 `WRONG_ACCOUNT`, and gains membership only on accept (FR-010); decline → no membership; expired, used or revoked token → 404 (FR-011, `data-model.md invitations.status`, `invitations.expires_at`)
- [X] T061 [P] [US2] Integration test in `apps/api/tests/integration/cli/create-orchestrator.test.ts`: bootstrap, given first name, last name and a password that passes the policy (FR-026), creates a confirmed orchestrator only when none exist; refuses when one exists; rejects a weak password (FR-014)
- [X] T062 [P] [US2] Unit tests for `GymService` and `OrchestratorService` in `apps/api/tests/unit/gyms/gyms.test.ts` (name trimming and uniqueness, last-orchestrator rule)
- [X] T063 [P] [US2] Unit tests for `InvitationAcceptanceService` in `apps/api/tests/unit/invitations/accept.test.ts` (new vs existing account branches, wrong-account check, single use)
- [X] T064 [P] [US2] Web tests in `apps/web/tests/pages/platform/GymsPage.test.tsx` (list, create form validation, rename, deactivate/reactivate, re-invite an admin when the gym has none) and `apps/web/tests/pages/AcceptInvitationPage.test.tsx` (sign-up form for new accounts; sign-in prompt for existing; expired link message)

### Implementation for User Story 2

- [X] T065 [P] [US2] Implement platform gym queries in `apps/api/src/platform/gyms.ts` (list with admin count and admin emails only, create, update) using `data-model.md gyms.name`, `gyms.status`
- [X] T066 [P] [US2] Implement platform invitation lookup by token in `apps/api/src/platform/invitations.ts` using `data-model.md invitations.token_hash`, `invitations.status`, `invitations.expires_at`
- [X] T067 [US2] Implement invitation repository (create, mark accepted/declined) in `apps/api/src/db/repositories/invitations.ts` using `data-model.md invitations.email`, `invitations.role`, `invitations.token_hash`, `invitations.expires_at` (created_at + 7 days), one pending per gym and email
- [X] T068 [US2] Implement `GymService` (create gym + first-admin invitation in one transaction, rename, set status, invite an admin only while the gym has none) in `apps/api/src/domain/gyms/gyms.ts` (FR-003, FR-004, FR-005, FR-046)
- [X] T069 [US2] Implement `OrchestratorService` (list, add, remove with row lock for the last-orchestrator rule) in `apps/api/src/domain/gyms/orchestrators.ts` (FR-013, FR-014)
- [X] T070 [US2] Implement `InvitationAcceptanceService` (accept as new account with `data-model.md people.first_name`, `people.last_name`, `people.signup_source` = `invitation`, confirmed on creation; accept as existing account; decline) in `apps/api/src/domain/invitations/accept.ts` (FR-009, FR-010)
- [X] T071 [US2] Implement handlers `listGyms`, `createGym`, `updateGym`, `inviteGymAdmin`, `listOrchestrators`, `addOrchestrator`, `removeOrchestrator` in `apps/api/src/http/handlers/platform.ts` (orchestrator check → 403)
- [X] T072 [US2] Implement handlers `getInvitation`, `acceptInvitation`, `declineInvitation` in `apps/api/src/http/handlers/invitations.ts`
- [X] T073 [US2] Implement the bootstrap CLI in `apps/api/src/cli/create-orchestrator.ts` and `create-orchestrator` script in `apps/api/package.json` (prompts for first name, last name and password with hidden input; no email needed)
- [X] T074 [P] [US2] Implement `apps/web/src/pages/platform/GymsPage.tsx` and `apps/web/src/pages/platform/OrchestratorsPage.tsx`
- [X] T075 [P] [US2] Implement `apps/web/src/pages/AcceptInvitationPage.tsx` (route `/invitations/:token`)

**Checkpoint**: US1 + US2 work together: the platform can be bootstrapped and a gym brought online from nothing.

---

## Phase 5: User Story 3 - Admin manages gym members (Priority: P2)

**Goal**: Admins invite people, approve or reject join-link requests, manage the join link, change roles and remove members; participants can leave a gym.

**Independent Test**: As an admin, invite one participant, approve a second who signed up via the join link, promote one to admin, remove them, and confirm they lose access to that gym only.

### Tests for User Story 3 (MANDATORY - write first) ⚠️

- [X] T076 [P] [US3] Integration tests in `apps/api/tests/integration/gym-admin/invitations.test.ts`: US3-1 invite email + role only → 201 and email sent (FR-009); US3-2 inviting an existing account creates no membership and the list shows only email and status, never the profile (FR-010); already member → 409 `ALREADY_MEMBER`; pending → 409 `ALREADY_INVITED`; resend issues a new token and expiry and the old link → 404 (FR-011); revoke → link 404; email send failure → 502 `EMAIL_FAILED` and nothing saved (research R11)
- [X] T077 [P] [US3] Integration tests in `apps/api/tests/integration/gym-admin/members.test.ts`: US3-3 list shows only this gym's members; US3-4 role change applies on the member's next request (FR-021); US3-5 remove → 404 for that gym, other memberships intact; US3-6 demoting or removing the only admin → 409 `LAST_ADMIN` (FR-012); admin removing self → 409 `CANNOT_REMOVE_SELF`; participant calling admin endpoints → 404
- [X] T078 [P] [US3] Integration tests in `apps/api/tests/integration/join/join-link.test.ts`: US3-11 create link returns a URL; replacing disables the old one immediately; disable → old link 404 (FR-036, `data-model.md join_links.disabled_at`); invalid, replaced, disabled or inactive-gym token → identical 404 (FR-042)
- [X] T079 [P] [US3] Integration tests in `apps/api/tests/integration/join/sign-up.test.ts`: US3-7 new person signs up → 202, unconfirmed account (`data-model.md people.signup_source` = `join_link`), confirmation email; cannot sign in until confirmed; after `confirmEmail` the request is visible to admins (FR-037); unconfirmed requests hidden from admins (Edge Cases); existing email → identical 202, no new account, "sign in to join" email sent; per-source rate limit → 429 (FR-043)
- [X] T080 [P] [US3] Integration tests in `apps/api/tests/integration/join/requests.test.ts`: US3-8 signed-in existing account → 201 pending (FR-038); duplicate pending → 409 `ALREADY_PENDING`; already member → 409 `ALREADY_MEMBER` (FR-041, `data-model.md join_requests.status`); US3-9 pending requester gets 404 on the gym and sees the request in `Me.joinRequests`; US3-10 approve → participant membership and approval email; reject → no membership, no email, shown in `Me.joinRequests` as rejected for 30 days (FR-039, FR-040); rejected person can request again
- [X] T081 [P] [US3] Integration tests in `apps/api/tests/integration/me/invitations-and-leave.test.ts`: in-app accept/decline of a pending invitation to the signed-in email (FR-010); `Me.invitations` lists them; US3-12 participant leaves → 204, membership gone, `lastGymId` cleared if it was that gym (FR-044, `data-model.md people.last_gym_id`); US3-13 admin leaving → 409 `ADMIN_CANNOT_LEAVE`; cross-account: accepting or declining (in app) an invitation addressed to a different email → 404 and nothing changes; `leaveGym` for a gym the caller does not belong to → 404 (FR-002)
- [X] T082 [P] [US3] Integration test in `apps/api/tests/integration/jobs/cleanup.test.ts`: unconfirmed join-link accounts older than 7 days and their requests are deleted; younger ones and invitation accounts are kept; expired sessions, used/expired email tokens and auth attempts older than 24 hours are purged (FR-045)
- [X] T083 [P] [US3] Isolation tests in `apps/api/tests/isolation/gym-admin.test.ts` using the harness for every `/v1/gyms/{gymId}/*` operation (members, invitations, join link, join requests) (FR-002, SC-005)
- [X] T084 [P] [US3] Unit tests in `apps/api/tests/unit/memberships/memberships.test.ts` (last-admin rule, self-removal, leave rules) and `apps/api/tests/unit/join/join.test.ts` (link replace, request state transitions from data-model.md)
- [X] T085 [P] [US3] Contract test in `apps/api/tests/contract/gym-admin.test.ts` for 409 codes and 502 error shape on gym-admin and join operations
- [X] T086 [P] [US3] Web tests in `apps/web/tests/pages/admin/MembersPage.test.tsx` (list, invite form, role change, remove, last-admin error), `apps/web/tests/pages/admin/JoinRequestsPage.test.tsx` (approve, reject), `apps/web/tests/pages/admin/JoinLinkPanel.test.tsx` (turn on, copy, replace, turn off)
- [X] T087 [P] [US3] Web tests in `apps/web/tests/pages/JoinPage.test.tsx` (sign-up form, "check your email", signed-in request, already pending/member messages), `apps/web/tests/pages/ConfirmEmailPage.test.tsx`, and `apps/web/tests/pages/MyGymsPage.test.tsx` (pending invitations accept/decline, awaiting-approval and rejected notices, leave gym, admin cannot leave)

### Implementation for User Story 3

- [X] T088 [P] [US3] Implement membership repository in `apps/api/src/db/repositories/memberships.ts` (list with profile, get, change role, delete, count admins `FOR UPDATE`) using `data-model.md memberships.role`
- [X] T089 [P] [US3] Implement join link repository in `apps/api/src/db/repositories/join-links.ts` using `data-model.md join_links.token_hash`, `join_links.disabled_at` (one active per gym)
- [X] T090 [P] [US3] Implement join request repository in `apps/api/src/db/repositories/join-requests.ts` using `data-model.md join_requests.status` (one pending per gym and person; confirmed requesters only for admin lists)
- [X] T091 [P] [US3] Implement platform lookups in `apps/api/src/platform/join-links.ts` (token → active link of an active gym) and `apps/api/src/platform/people.ts` (create unconfirmed person for sign-up; delete stale unconfirmed people)
- [X] T092 [US3] Implement `MembershipService` (list, get, change role, remove, leave; last-admin and self rules; clear `last_gym_id`) in `apps/api/src/domain/memberships/memberships.ts` (FR-009, FR-012, FR-021, FR-044)
- [X] T093 [US3] Implement `InvitationAdminService` (create with email-send-before-commit, list with derived `expired` status, resend, revoke) in `apps/api/src/domain/invitations/admin.ts` (FR-009, FR-010, FR-011)
- [X] T094 [US3] Implement `JoinLinkService` (status, create/replace, disable) in `apps/api/src/domain/join/join-links.ts` (FR-036, FR-042)
- [X] T095 [US3] Implement `JoinRequestService` (sign up via link, request as existing account, list pending, approve with email, reject) in `apps/api/src/domain/join/join-requests.ts` (FR-035, FR-037–FR-041)
- [X] T096 [US3] Implement `EmailConfirmationService` for sign-up confirmation in `apps/api/src/domain/accounts/email-confirmation.ts` (sets `data-model.md people.email_confirmed_at`)
- [X] T097 [US3] Extend `MeService.get` in `apps/api/src/domain/accounts/me.ts` to return pending invitations to the person's email and join requests (pending, and rejected within 30 days)
- [X] T098 [US3] Implement handlers in `apps/api/src/http/handlers/gym-admin.ts` (`listMembers`, `getMember`, `changeMemberRole`, `removeMember`, `listInvitations`, `createInvitation`, `resendInvitation`, `revokeInvitation`, `getGymJoinLink`, `createGymJoinLink`, `disableGymJoinLink`, `listJoinRequests`, `approveJoinRequest`, `rejectJoinRequest`) — all through `withGymScope(..., requiredRole: 'admin')`
- [X] T099 [US3] Implement handlers in `apps/api/src/http/handlers/join.ts` (`getJoinLink`, `signUpWithJoinLink`, `requestToJoin`) with per-source rate limits (FR-043), `confirmEmail` in `apps/api/src/http/handlers/auth.ts`, and `leaveGym`, `acceptInvitationInApp`, `declineInvitationInApp` in `apps/api/src/http/handlers/me.ts`
- [X] T100 [US3] Implement the hourly cleanup job in `apps/api/src/jobs/cleanup.ts` and start it from `apps/api/src/server.ts` (FR-045; shortcut comment per research R12)
- [X] T101 [P] [US3] Implement `apps/web/src/pages/admin/MembersPage.tsx`, `apps/web/src/pages/admin/JoinRequestsPage.tsx` and `apps/web/src/pages/admin/JoinLinkPanel.tsx`
- [X] T102 [P] [US3] Implement `apps/web/src/pages/JoinPage.tsx` (route `/join/:token`) and `apps/web/src/pages/ConfirmEmailPage.tsx` (route `/confirm-email/:token`)
- [X] T103 [P] [US3] Implement `apps/web/src/pages/MyGymsPage.tsx` (pending invitations, request statuses, leave gym)

**Checkpoint**: Full onboarding works: invitation and join-link-with-approval paths, member management, leaving.

---

## Phase 6: User Story 4 - Switch between gyms (Priority: P2)

**Goal**: People in more than one gym choose and switch the gym they work in; everything shown follows the selected gym.

**Independent Test**: One account is admin in gym A and participant in gym B; switching changes visible data, role and actions.

### Tests for User Story 4 (MANDATORY - write first) ⚠️

- [ ] T104 [P] [US4] Integration tests in `apps/api/tests/integration/me/current-gym.test.ts`: `setCurrentGym` stores `data-model.md people.last_gym_id` for a member gym; non-member or inactive gym → 404 (FR-019, FR-020); US4-1 `Me.lastGymId` returned after sign-in
- [ ] T105 [P] [US4] Integration test in `apps/api/tests/integration/me/switching.test.ts`: US4-2 the same person gets admin results in gym A and participant 404s on admin endpoints in gym B; US4-4 after removal from gym A, gym-A requests → 404 and `Me` no longer lists it (FR-021) (FR-007)
- [ ] T106 [P] [US4] Web tests in `apps/web/tests/components/GymSwitcher.test.tsx` and `apps/web/tests/pages/ChooseGymPage.test.tsx`: US4-1 lands in last-used gym or asks to choose; US4-2 switching updates the URL and calls `setCurrentGym`; US4-3 single-gym person sees the gym name but no switcher; US4-4 a 404 on the current gym moves the person to another gym or the no-gym page; switching takes at most 2 taps (SC-003)

### Implementation for User Story 4

- [ ] T107 [US4] Implement `MeService.setCurrentGym` in `apps/api/src/domain/accounts/me.ts` and the `setCurrentGym` handler in `apps/api/src/http/handlers/me.ts`
- [ ] T108 [US4] Implement gym-scoped routing in `apps/web/src/routes.tsx` (`/g/:gymId/...`), post-sign-in gym selection logic in `apps/web/src/auth/AuthProvider.tsx`, and a 404 handler that re-loads `Me` and redirects (FR-020, US4-4)
- [ ] T109 [P] [US4] Implement `apps/web/src/components/GymSwitcher.tsx` (in the page header, shows the role per gym) and `apps/web/src/pages/ChooseGymPage.tsx`

**Checkpoint**: Multi-gym members can switch freely; single-gym members are unaffected.

---

## Phase 7: User Story 5 - Reset a forgotten password (Priority: P2)

**Goal**: Self-service password reset by email with a single-use, 1-hour link.

**Independent Test**: Request a reset, set a new password from the emailed link, sign in with it; the old password and the same link no longer work.

### Tests for User Story 5 (MANDATORY - write first) ⚠️

- [ ] T110 [P] [US5] Integration tests in `apps/api/tests/integration/auth/password-reset.test.ts`: US5-1 identical 202 for registered and unknown emails (FR-022); US5-2 email sent only for registered accounts with a token expiring in 1 hour (`data-model.md email_tokens.expires_at`, FR-023); US5-3 valid token + valid password → 204, old password fails, all sessions ended (FR-024); password rules enforced (FR-026); US5-4 expired or used token → 400; a newer request invalidates the older token; US5-5 more than 3 requests per email per hour or per-source limit → 429 (FR-025)
- [ ] T111 [P] [US5] Unit tests for `PasswordResetService` in `apps/api/tests/unit/accounts/password-reset.test.ts`
- [ ] T112 [P] [US5] Web tests in `apps/web/tests/pages/ForgotPasswordPage.test.tsx` and `apps/web/tests/pages/ResetPasswordPage.test.tsx` (same message for any email; password rule errors; expired-link message with a way to request again)

### Implementation for User Story 5

- [ ] T113 [US5] Implement `PasswordResetService` (request with per-email limit via `data-model.md auth_attempts.kind` = `reset_request`; complete with `data-model.md email_tokens.purpose` = `password_reset`, `email_tokens.used_at`) in `apps/api/src/domain/accounts/password-reset.ts` (FR-022–FR-026)
- [ ] T114 [US5] Implement handlers `requestPasswordReset` and `resetPassword` in `apps/api/src/http/handlers/auth.ts`
- [ ] T115 [P] [US5] Implement `apps/web/src/pages/ForgotPasswordPage.tsx` and `apps/web/src/pages/ResetPasswordPage.tsx` (route `/reset-password/:token`), with a link from the sign-in page

**Checkpoint**: Forgotten passwords no longer need an admin.

---

## Phase 8: User Story 6 - Manage my profile (Priority: P3)

**Goal**: People edit their first and last name, change email (after confirmation) and password; admins view members' profiles read-only.

**Independent Test**: Edit last name in gym A, switch to gym B, see the same value; an admin of gym A can view it and an admin of an unrelated gym cannot.

### Tests for User Story 6 (MANDATORY - write first) ⚠️

- [ ] T116 [P] [US6] Integration tests in `apps/api/tests/integration/me/profile.test.ts`: US6-1 update first/last name → visible in every gym (FR-027); US6-2 empty, whitespace-only or over-long names → 400 with per-field errors (`data-model.md people.first_name`, `people.last_name`, FR-029) (FR-028)
- [ ] T117 [P] [US6] Integration tests in `apps/api/tests/integration/me/email-change.test.ts`: US6-3 request with correct password → 202, email unchanged until the link is used (`data-model.md email_tokens.new_email`, FR-030); wrong password → 403; new email already registered → confirmation fails without revealing it at request time; confirmation updates `data-model.md people.email`
- [ ] T118 [P] [US6] Integration tests in `apps/api/tests/integration/me/password-change.test.ts`: US6-4 current password required (403 if wrong), new password rules (FR-026), other sessions ended but current kept (FR-024)
- [ ] T119 [P] [US6] Integration tests in `apps/api/tests/integration/gym-admin/member-profile.test.ts`: US6-5 admin `getMember` returns the profile read-only (no write operation exists for it); admin of another gym → 404; orchestrator via platform endpoints never receives names (FR-008, FR-031)
- [ ] T120 [P] [US6] Web tests in `apps/web/tests/pages/ProfilePage.test.tsx` (edit names, field errors, email change notice, password change) and `apps/web/tests/pages/admin/MemberDetailPage.test.tsx` (read-only view)

### Implementation for User Story 6

- [ ] T121 [US6] Implement `ProfileService` (update names, request email change, confirm email change, change password) in `apps/api/src/domain/accounts/profile.ts` (FR-027–FR-030, FR-024)
- [ ] T122 [US6] Extend `EmailConfirmationService` in `apps/api/src/domain/accounts/email-confirmation.ts` to handle `email_change` tokens
- [ ] T123 [US6] Implement handlers `updateProfile`, `requestEmailChange`, `changePassword` in `apps/api/src/http/handlers/me.ts`
- [ ] T124 [P] [US6] Implement `apps/web/src/pages/ProfilePage.tsx` (includes the My gyms section from US3) and `apps/web/src/pages/admin/MemberDetailPage.tsx`

**Checkpoint**: Profiles are self-managed and visible only where the spec allows.

---

## Phase 9: User Story 7 - Delete my account (Priority: P3)

**Goal**: People delete their own account and personal data.

**Independent Test**: Delete an account that belongs to two gyms; it can no longer sign in and no admin can see it.

### Tests for User Story 7 (MANDATORY - write first) ⚠️

- [ ] T125 [P] [US7] Integration tests in `apps/api/tests/integration/me/delete-account.test.ts`: US7-1 correct password → 204, signed out, person, memberships, join requests, sessions and tokens gone, pending invitations to the email revoked, absent from every member list (FR-033); wrong password → 403; US7-2 only admin of an active gym → 409 `ONLY_ADMIN` (FR-034)
- [ ] T126 [P] [US7] Web test in `apps/web/tests/pages/DeleteAccountSection.test.tsx` (confirmation with password, only-admin message)

### Implementation for User Story 7

- [ ] T127 [US7] Implement `AccountDeletionService` in `apps/api/src/domain/accounts/deletion.ts` (lock admin memberships, check FR-034, delete person relying on cascades from data-model.md "Deletion behaviour", revoke invitations by email)
- [ ] T128 [US7] Implement the `deleteAccount` handler in `apps/api/src/http/handlers/me.ts`
- [ ] T129 [P] [US7] Implement `apps/web/src/pages/DeleteAccountSection.tsx` and add it to `apps/web/src/pages/ProfilePage.tsx`

**Checkpoint**: All seven user stories are independently functional.

---

## Phase N: Polish & Cross-Cutting Concerns

**Purpose**: Deployment, documentation and final validation

- [ ] T130 [P] Create `deploy/compose.prod.yml` (api, caddy, postgres with volume, mounting the same `docker/postgres/init/01-roles.sh`), `deploy/Caddyfile` (TLS, static web, `/api` proxy, security headers) and `deploy/README.md` (provision the Akamai instance, request SMTP unblock, set secrets, migrate, bootstrap orchestrator, nightly `pg_dump` to Object Storage) (research R15)
- [ ] T131 [P] Add a multi-stage `apps/api/Dockerfile` and a web build step producing `apps/web/dist` for Caddy
- [ ] T132 [P] Update `README.md` with local setup and test commands pointing to `specs/001-tenant-user-accounts/quickstart.md`
- [ ] T133 Review every acceptance scenario US1-1 … US7-2 and FR-001 … FR-046 against test names, confirm `apps/api/tests/contract/endpoint-matrix.ts` has no gaps; add any missing test (Principles I and II)
- [ ] T134 Run `npm run test:coverage` and close gaps until 90% domain / 80% overall pass
- [ ] T135 Run the quickstart walkthrough in `specs/001-tenant-user-accounts/quickstart.md` from the Windows browser at 390 × 844, timing SC-001, SC-002, SC-004, SC-007, SC-008 and SC-009; record results in the PR description
- [ ] T136 Update spec, plan, data model and `packages/contracts/openapi.yaml` for anything that changed during implementation, so documents match the code

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3+)**: All depend on Foundational phase completion
- **Polish (Final Phase)**: Depends on all desired user stories being complete

### User Story Dependencies

- **US1 Sign in (P1)**: After Foundational. No story dependencies.
- **US2 Orchestrator (P1)**: After Foundational. Uses US1 sign-in for its end-to-end test; its API tests can use factory sessions, so it can be built in parallel with US1.
- **US3 Admin manages members (P2)**: Builds on the invitation repository and acceptance flow from US2.
- **US4 Switch gyms (P2)**: After US1. Independent of US2/US3 (memberships come from factories in tests).
- **US5 Password reset (P2)**: After Foundational. No story dependencies (the email token repository is in Foundational).
- **US6 Profile (P3)**: After US1. Extends `EmailConfirmationService` from US3 and the ProfilePage hosts US3's My gyms section.
- **US7 Delete account (P3)**: After US1; its only-admin rule uses memberships from Foundational schema.

### Within Each User Story

- Tests MUST be written and FAIL before implementation
- Repositories before services, services before handlers, handlers before web pages
- Story complete before moving to the next priority

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel
- All Foundational test-support and test tasks marked [P] can run in parallel; then `security/`, `email/` and `errors.ts` tasks in parallel
- Within each story, all test tasks marked [P] run in parallel, then repositories marked [P], then web pages marked [P] alongside API handlers
- After Foundational: US1, US2 and US4/US5 API work can proceed in parallel by different people

---

## Parallel Example: User Story 3

```bash
# Write all US3 tests together (all [P], separate files):
Task: "Integration tests in apps/api/tests/integration/gym-admin/invitations.test.ts"
Task: "Integration tests in apps/api/tests/integration/gym-admin/members.test.ts"
Task: "Integration tests in apps/api/tests/integration/join/join-link.test.ts"
Task: "Integration tests in apps/api/tests/integration/join/sign-up.test.ts"
Task: "Integration tests in apps/api/tests/integration/join/requests.test.ts"
Task: "Isolation tests in apps/api/tests/isolation/gym-admin.test.ts"

# Then the US3 repositories together:
Task: "Membership repository in apps/api/src/db/repositories/memberships.ts"
Task: "Join link repository in apps/api/src/db/repositories/join-links.ts"
Task: "Join request repository in apps/api/src/db/repositories/join-requests.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL - blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Test User Story 1 independently
5. Deploy/demo if ready

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add US1 (sign in) → test → demo with factory-seeded data
3. Add US2 (orchestrator + first admin) → the platform can be set up from nothing → **minimum usable release**
4. Add US3 (onboarding and members) → the gym can bring in all ~100 participants → **January-ready core**
5. Add US4, US5 → multi-gym and self-service reset
6. Add US6, US7 → profile management and account deletion (deletion required before launch by the constitution)

### Parallel Team Strategy

With multiple developers (or agents):

1. Team completes Setup + Foundational together
2. Once Foundational is done:
   - Developer A: US1 then US4
   - Developer B: US2 then US3
   - Developer C: US5, then US6 and US7
3. Stories complete and integrate independently

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Verify tests fail before implementing
- Commit after each task or logical group, referencing FR IDs
- Stop at any checkpoint to validate story independently
- Avoid: vague tasks, same file conflicts, cross-story dependencies that break independence
