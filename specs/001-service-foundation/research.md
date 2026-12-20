# Research: Service Foundation

Decisions marked **tested** were tried in a throwaway project on 2026-12-20 with Node 24.23 and
Docker Compose 5.8. "PR #2" is the closed pull request that the spec allows as reference material.

## R1. Run the API's TypeScript directly on Node 24 — tested

- **Decision**: No compile step and no `tsx`. Node 24 strips the types when it loads a file;
  `tsc --noEmit` does type checking. Modules are ES modules with `.ts` in import paths, and
  `erasableSyntaxOnly` blocks syntax that Node can't strip. Require Node 24.12 or later.
- **Rationale**: The same files run in development, tests and production, with one tool and one
  build stage fewer than PR #2.
- **Alternatives**: `tsc` to `dist/` plus `tsx` in development (PR #2): works, but more parts.

## R2. API: Fastify, with a hand-registered route

- **Decision**: Fastify 5. The one route is registered in code and typed from the generated
  contract types; tests check its responses against `openapi.yaml`.
- **Rationale**: PR #2 generated its routes from the contract with a plugin. That pays off with many
  operations, not with one.
- **Alternatives**: Express (weaker typing and no built-in test injection); Node's `http` alone (the
  next spec needs routing and validation anyway).

## R3. One shared Compose base, one overlay per environment — tested

- **Decision**: `compose.yaml` defines PostgreSQL. `compose.dev.yaml` adds local ports and Mailpit;
  `compose.prod.yaml` adds the API, migrations and Caddy. `COMPOSE_FILE` in each environment's
  `.env` picks the overlay, so plain `docker compose …` is right everywhere. CI uses the local one.
- **Rationale**: The PostgreSQL version and health check are written once. PR #2 repeated them in
  three files.
- **Local ports** bind to `127.0.0.1` (FR-010). WSL forwards localhost to Windows.
- **Versions**: PostgreSQL 17 and Mailpit 1.27 live only in Compose files. Node's appears in
  `.nvmrc`, `package.json` and `Dockerfile`, so a test checks that those agree.

## R4. Database access: Kysely, with a restricted role

- **Decision**: Kysely over `pg`. The API connects as `app_user`, which is neither a superuser nor
  able to bypass row-level security. Only migrations and test setup use the admin role. An init
  script creates `app_user` when the database volume is first created.
- **Rationale**: Type-safe SQL that stays close to SQL, with a built-in migrator. PR #2 showed that
  it suits PostgreSQL row-level security.
- **Must handle**: the pool emits an error when the database goes away, which crashes Node unless
  it is listened for. Connecting and the health check each give up after 2 seconds. The limit is
  on the health check, not on every query, so a slow migration isn't cut off. With this, the API
  returned 503 while PostgreSQL was stopped and recovered without a restart (**tested**).
- **Alternatives**: Prisma (own schema language, awkward with row-level security); raw `pg` (needs a
  separate migration tool).

## R5. Migrations: a runner with no migrations yet — tested

- **Decision**: Ship the migrate command and an empty ordered list. Tests pass their own example
  migrations to prove applying, re-running and rollback.
- **Rationale**: No requirement here needs a table, and inventing one would be untraceable code.
  Kysely runs pending PostgreSQL migrations in one transaction: in the trial, a failure in the
  second migration also undid the first.
- **On the server**, migrations run as a separate one-off container, so the running API never holds
  the admin password.

## R6. Email

- **Decision**: nodemailer over SMTP, with 10-second timeouts. Locally it talks to Mailpit, on the
  server to the operator's provider; only `SMTP_URL` changes. Tests send to Mailpit and read the
  message back through its API, using a unique address per test.
- **Failures** print the error code and the mail server's reply, never the SMTP URL. A timeout adds
  a hint about blocked ports.
- **Akamai**: ports 25, 465 and 587 may be blocked on newer accounts. Support lifts this on request
  and asks for a name, use case, sending practices and domains
  ([Akamai: Send email](https://techdocs.akamai.com/cloud-computing/docs/send-email)).

## R7. Health check

- **Decision**: `GET /api/v1/health` returns `200` when the database is reachable and `503` when it
  isn't, with the same body shape. The page treats no answer, or an answer that isn't a health
  report, as "API unavailable". That covers the proxy's own error pages.
- **Alternatives**: separate liveness and readiness endpoints: useful with an orchestrator such as
  Kubernetes, which this doesn't use.

## R8. Tests and the development database

- **Decision**: Each API test run creates its own randomly named databases on the local PostgreSQL
  server and drops them afterwards. The development database is used only as the place to connect
  from (FR-012).
- **Cleanup**: the next run drops databases left by an interrupted one. PR #2 left 25 behind.
- **Alternatives**: a second PostgreSQL container (more to run, no benefit); Testcontainers (another
  dependency for what Compose already does).

## R9. Server: one Linode, Docker Compose and Caddy

- **Decision**: Caddy serves the built web app, forwards `/api` to the API, and gets and renews
  certificates by itself. `restart: unless-stopped` covers crashes and reboots. Data lives in named
  volumes. Installing and updating follow the same order: build, migrate, start.
- **Firewall**: Akamai Cloud Firewall, which filters before traffic reaches the server and has no
  extra charge
  ([Akamai: Cloud Firewall](https://techdocs.akamai.com/cloud-computing/docs/cloud-firewall)).
  Not `ufw`: ports published by Docker bypass it
  ([Docker: Packet filtering](https://docs.docker.com/engine/network/packet-filtering-firewalls/)).
  As a second barrier, only Caddy publishes ports.
- **Containers rather than services installed on the server**, PostgreSQL included: the same images
  run locally, in CI and live, so CI can test the production stack, and a server can be rebuilt
  from the repository. At this size the speed difference is negligible.
- **The cost of containers**: security fixes arrive only when images are pulled and rebuilt, so the
  update steps do both and the guide says to run them monthly. Major PostgreSQL upgrades need a
  dump and restore. `docker compose down -v` deletes the data.
- **Alternatives**: PostgreSQL installed on the server with the rest in containers (two setups to
  maintain); Akamai's managed database (the first upgrade to consider if the data becomes critical,
  at a higher monthly cost); Kubernetes (complexity one gym doesn't need); Nginx
  with Certbot (more to configure for the same result).
- **Confirmed on the real server** (2026-12-20): a 2 GB instance with its default 512 MB of swap
  builds the images. The guide still says how to add swap if a later build runs out of memory.

## R10. Kept back on purpose

React Router, `openapi-fetch`, contract-driven routing, rate limiting, sessions, backups and the
second database role from PR #2. None is needed by a requirement in this spec.

TypeScript stays on 5.9, the version proven in PR #2, rather than 7.x. Moving is a separate change,
once the lint tooling is confirmed to support it.
