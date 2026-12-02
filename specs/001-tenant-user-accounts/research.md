# Research: Gym Tenants and User Accounts

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-11-30

This is the first feature, so it also fixes the platform-wide stack that the constitution leaves
to `/speckit-plan` (database, data access, auth, hosting). Each decision lists what was chosen,
why, and what was rejected.

## R1. Language and runtime

- **Decision**: TypeScript (strict mode) on Node.js 24 LTS for the API, the web app and shared
  packages.
- **Rationale**: The constitution requires Node and React and requires shared request/response
  types from one source (Principle V). One language lets the contract's generated types be used
  by both apps and keeps type checks part of the merge gate (Principle VII).
- **Alternatives considered**: Plain JavaScript with JSDoc types (weaker guarantees and harder to
  share contract types).

## R2. Monorepo tooling

- **Decision**: npm workspaces with three workspaces: `apps/api`, `apps/web`,
  `packages/contracts`.
- **Rationale**: Ships with Node; no extra tool to learn or configure. Three packages do not need
  a task runner or build cache.
- **Alternatives considered**: pnpm, Turborepo, Nx (useful at larger scale; extra setup and
  concepts for a learning repo with three packages).

## R3. API contract and shared types

- **Decision**: A hand-written OpenAPI 3.1 document (`packages/contracts/openapi.yaml`) is the
  single source of truth. `openapi-typescript` generates TypeScript types from it for both apps.
  The API validates requests against the same document at runtime, and contract tests check
  every response against it. The web app calls the API through `openapi-fetch`, typed from the
  generated types.
- **Rationale**: Principle V requires the contract to exist before implementation and types to
  come from one place. Generating types *from* the contract (rather than the contract from code)
  makes the contract the real source and stops code and contract drifting apart.
- **Alternatives considered**: Code-first (Zod schemas → generated OpenAPI) — the contract
  becomes a by-product of code, which inverts the spec-first story the project demonstrates.

## R4. API framework

- **Decision**: Fastify 5, with `fastify-openapi-glue` to bind routes and request validation
  directly from `openapi.yaml`, `@fastify/cookie` for session cookies and `@fastify/rate-limit`
  for per-source limits.
- **Rationale**: Fastify is schema-driven (JSON Schema/Ajv), so it can validate input straight
  from the OpenAPI document (Principle IV: validate at the boundary). `inject()` lets
  integration tests run requests without opening a port, which keeps tests fast and headless.
- **Alternatives considered**: Express (no built-in schema validation; would need extra
  middleware), NestJS (heavy framework and decorators; against Principle VII's simplicity).

## R5. Database

- **Decision**: PostgreSQL 17.
- **Rationale**: Relational data with strict uniqueness rules (one membership per person per
  gym, one active join link per gym) fits SQL constraints. PostgreSQL's row-level security
  (RLS) gives a central, database-enforced tenant boundary (see R7). Widely available as a
  managed service and in Docker for local and CI use.
- **Alternatives considered**: SQLite (no RLS, weaker fit for multi-tenant concurrency), MySQL
  (no native row-level security).

## R6. Data access

- **Decision**: Kysely (type-safe SQL query builder) with its built-in migration runner. Database
  types are generated from the live schema with `kysely-codegen`.
- **Rationale**: RLS needs each request to run inside a transaction that first sets the tenant
  (`set_config(..., true)`); Kysely makes that explicit and simple. It stays close to SQL, which
  is easier to read for someone learning, and adds no runtime model layer.
- **Alternatives considered**: Prisma (works with RLS only through extra extensions and
  workarounds; its generated client hides SQL), Drizzle (viable, but less mature migration
  story at the time of writing), raw `pg` (no type safety).

## R7. Tenant isolation (Principle III)

- **Decision**: Two layers, both central:
  1. **Database RLS** on every gym-owned table. Policies compare the row's `gym_id` with the
     session setting `app.gym_id`; person-owned rows compare `person_id` with `app.person_id`.
     The API's normal database role cannot bypass RLS.
  2. **One `withGymScope(gymId, personId, fn)` helper** in the API. It checks the caller's
     current membership and role (FR-021), opens a transaction, sets `app.gym_id` and
     `app.person_id`, and runs `fn`. Repositories only receive the scoped transaction, never
     the raw connection.
  A small, named set of cross-tenant operations (token lookups for invitations and join links,
  "list my gyms", orchestrator gym listing) run through a separate `platform` module that uses
  a second database role with `BYPASSRLS`. That module is the only place this role is used and
  it never returns profile data to orchestrators (FR-008).
- **Rationale**: RLS means a forgotten `WHERE gym_id = ...` cannot leak data — the database
  refuses. The helper gives one place to enforce membership checks. Integration tests prove
  isolation for every gym-owned resource (SC-005).
- **Alternatives considered**: Application-only scoping (one missed filter leaks data; weaker
  showcase), database-per-tenant or schema-per-tenant (much more operational work for one gym).

## R8. Passwords

- **Decision**: argon2id via the `argon2` package with OWASP-recommended parameters
  (19 MiB memory, 2 iterations, 1 degree of parallelism). Minimum 12 characters; rejected if in
  a bundled list of the 10,000 most common passwords, compared case-insensitively (FR-026).
- **Rationale**: Required by Principle IV. The bundled list avoids calling an outside service
  with password data.
- **Alternatives considered**: bcrypt (allowed by the constitution, but limited to 72 bytes and
  older), Have I Been Pwned range API (external dependency and network failure mode).

## R9. Sessions

- **Decision**: Server-side sessions stored in PostgreSQL. The browser holds a random 256-bit
  opaque token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie; only a SHA-256 hash of the
  token is stored. Sessions end after 30 days absolute or 7 days idle (FR-018). Signing out,
  resetting or changing a password deletes sessions (FR-024). The same token can later be sent
  as a `Bearer` header by a native app (Principle V).
- **Rationale**: Server-side sessions can be revoked immediately, which the spec requires;
  signed tokens (JWT) cannot without a deny-list. Hashing the token means a database leak does
  not hand out live sessions.
- **CSRF**: `SameSite=Lax` plus requiring `Content-Type: application/json` on every state-changing
  request (browsers cannot send that cross-site without a CORS preflight, which the API rejects).
- **Alternatives considered**: JWT access/refresh tokens (revocation is complex), an auth library
  such as Lucia or Auth.js (Lucia is deprecated; Auth.js targets framework-specific stacks and
  hides the flows this project wants to show).

## R10. Rate limiting and lockout

- **Decision**: Per-source limits with `@fastify/rate-limit` (in-memory store). Per-account
  limits (FR-017 sign-in lockout, FR-025 reset requests) are stored in PostgreSQL so they
  survive restarts and cannot be bypassed by changing IP address.
- **Rationale**: The expected load (one API instance) does not need a shared store for
  per-source limits. Per-account limits are security-relevant and must be durable.
- **Shortcut**: in-memory per-source limits reset on restart and are per process; move to a
  shared store (e.g. PostgreSQL or Redis) if the API ever runs more than one instance.

## R11. Email

- **Decision**: `nodemailer` over SMTP, behind a one-method `EmailSender` interface. Local
  development and CI use Mailpit (an SMTP server with a web inbox, reachable from the Windows
  browser at `http://localhost:8025`); tests use an in-memory fake. Production uses an
  SMTP relay provider chosen at deployment.
- **Rationale**: Every flow in the spec depends on email (invitations, resets, confirmations,
  approvals). SMTP keeps the provider swappable without code changes.
- **Risk**: Akamai/Linode blocks outbound SMTP ports on new accounts until a support request is
  approved. Request this early, or use a provider that offers SMTP on a non-standard port.
- **Failure handling**: if sending fails, the API returns success to the user for
  enumeration-safe flows (FR-016, FR-022) but logs the failure without the address (FR-032);
  for admin-initiated invitations, the API returns an error so the admin can retry.
  *Implemented as*: `502 EMAIL_FAILED` with nothing saved for creating a gym, inviting an admin
  or member, resending an invitation, approving a join request and requesting an email change
  (the email is sent inside the database transaction, before commit). Join-link sign-up and
  password-reset requests answer `202` either way; a failed sign-up email also saves nothing,
  so the person can simply try again.
- **Alternatives considered**: Provider-specific HTTP SDKs (vendor lock-in for this stage).

## R12. Background jobs

- **Decision**: An hourly in-process job in the API deletes unconfirmed join-link accounts older
  than 7 days (FR-045) and purges expired sessions, tokens and invitations.
- **Shortcut**: in-process scheduling runs once per API process; if the API runs more than one
  instance, move it to a single scheduled job (e.g. cron or a PostgreSQL advisory lock).
- **Alternatives considered**: A job queue such as BullMQ (needs Redis; not justified for one
  hourly job).

## R13. Web app

- **Decision**: React 19 + Vite, React Router for routes, `openapi-fetch` for typed API calls, and
  plain CSS Modules with a small shared component set in `apps/web/src/components`
  (Principle VI). Mobile-first CSS: base styles target a 360 px wide screen, then `min-width`
  media queries scale up. Dev server binds to `0.0.0.0` so the Windows browser can reach it.
- **Rationale**: The constitution sets React; Vite is the standard React build tool. A
  hand-built component set is small for this feature and avoids adopting a design-system
  dependency before the UI needs it.
- **Alternatives considered**: Next.js (server rendering and its own routing are not needed;
  the API is the only backend), a component library such as MUI (large dependency; can be
  adopted later by amendment if the component set grows).

## R14. Testing

- **Decision**: Jest 30 everywhere, with `@swc/jest` to compile TypeScript.
  - **API unit tests**: domain services with in-memory fakes.
  - **API integration tests**: Fastify `inject()` against a real PostgreSQL test database
    (Docker Compose locally, a service container in GitHub Actions). Each test file gets its own
    database created from a migrated template, so tests are isolated and parallel-safe.
  - **Contract tests**: every response in the integration suite is validated against
    `openapi.yaml`.
  - **Tenant isolation tests**: one shared test helper that, for each gym-owned endpoint, tries
    access from a member of another gym and expects `404` (SC-005).
  - **Web tests**: React Testing Library + jsdom, with the API mocked at the `fetch` level.
  - Browser checks on a phone-sized viewport happen manually from the Windows host, per the
    constitution's definition of done; they do not block the headless suite.
- **Rationale**: Meets Principle II (deterministic, headless, CI) and keeps the suite fast.
- **Alternatives considered**: Vitest (natural with Vite, but the constitution names Jest),
  Testcontainers (needs Docker-in-test plumbing; a shared Compose service is simpler).

## R15. Hosting and deployment (Akamai)

- **Decision**: One Akamai Connected Cloud (Linode) instance running Docker Compose: the API
  container, Caddy (serves the built web app, reverse-proxies `/api`, gets TLS certificates
  automatically), and PostgreSQL with a mounted volume and nightly `pg_dump` backups to Linode
  Object Storage. Deployment files live in `deploy/`.
- **Rationale**: Meets the constitution (Akamai, config in repo, reproducible) at the expected
  load of about 110 people, with the fewest moving parts.
- **Implemented as**: `deploy/compose.prod.yml`, `deploy/Caddyfile` (TLS, security headers,
  SPA fallback), `deploy/backup.sh`, and two images built from the repository root
  (`apps/api/Dockerfile`; `apps/web/Dockerfile`, which bakes the built web app into Caddy). The
  API trusts exactly one proxy hop, so per-source rate limits see the real client address and
  cannot be dodged with a forged `X-Forwarded-For`. Only Caddy publishes ports.
- **Alternatives considered**: Akamai Managed Database + Linode Kubernetes Engine (more
  resilient, but far more cost and setup than one gym needs; can be adopted by amendment later).

## R16. Settled spec gaps from clarification

- **Email send failures**: see R11.
- **Language**: English only for this feature; text lives in the web app's components (no
  translation framework until a spec needs one).
- **"Current gym" in the API**: the API takes the gym explicitly in the path
  (`/v1/gyms/{gymId}/...`) and checks membership on every request (FR-021). The web app keeps
  the selected gym in the URL and also stores it as the person's last-used gym (FR-020) via
  `PUT /v1/me/current-gym`. This keeps the API stateless about the current gym and works the
  same for a future native app.
