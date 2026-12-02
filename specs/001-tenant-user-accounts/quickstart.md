# Quickstart: Gym Tenants and User Accounts

**Feature**: [spec.md](./spec.md) | **Contract**: [contracts/openapi.yaml](./contracts/openapi.yaml)
| **Data model**: [data-model.md](./data-model.md)

How to run the feature locally and prove it works end to end. Commands assume the repository
layout in [plan.md](./plan.md) once implemented.

## Prerequisites

`npm install` installs every project library. These system tools must be installed first:

| Tool | Version | Why |
|------|---------|-----|
| WSL 2 (Debian or Ubuntu) | — | Development environment (constitution) |
| Node.js + npm | 24 LTS (`.nvmrc`) | API, web app, tests, scripts |
| Docker Engine + Compose | Compose v2 or later | Runs PostgreSQL 17 and Mailpit |
| git | any recent | Source control |
| Browser on the Windows host | any modern | Using the app; the WSL CLI has no browser |

Not needed locally: a PostgreSQL server or `psql` (the database runs in a container), or any
global npm packages.

### Install

**Node 24** with [nvm](https://github.com/nvm-sh/nvm) (reads the repo's `.nvmrc`):

```bash
nvm install 24 && nvm alias default 24
```

**Docker**, either:

- **Docker Desktop on Windows** — turn on *Settings → Resources → WSL integration* for your
  distro; container ports reach the Windows browser automatically; or
- **Docker Engine inside WSL** — follow Docker's install guide for your distro
  (docs.docker.com/engine/install), then let your user run Docker without `sudo`:

  ```bash
  sudo usermod -aG docker $USER
  ```

  Group changes apply only to new logins: run `wsl --shutdown` from a Windows terminal and
  reopen WSL.

### Verify

```bash
node -v                       # v24.x
docker compose version        # v2 or later
docker run --rm hello-world   # prints "Hello from Docker!"
```

`permission denied while trying to connect to the docker API` means your user is not in the
`docker` group yet, or WSL has not been restarted since it was added.

## Setup

```bash
npm install
cp .env.example .env              # local defaults; no real secrets
npm run db:up                     # PostgreSQL 17 on :5433, Mailpit on :1025 (SMTP) / :8025 (web inbox)
npm run db:migrate --workspace apps/api
npm run create-orchestrator --workspace apps/api -- --email you@example.com
```

The first `db:up` creates two database users from `.env`: `app_user`, which the API uses and
which row-level security applies to, and `app_platform`, used only by the API's `platform` module.
Migrations and the test suite connect as the `postgres` admin user (`DATABASE_ADMIN_URL`); the
running API never does.

`create-orchestrator` is the one-time platform bootstrap (FR-014). It asks for your first name,
last name and password (hidden input) and creates a confirmed orchestrator account; it refuses to
run if an orchestrator already exists.

## Automated checks (headless, from WSL)

```bash
npm run lint
npm run typecheck
npm test                          # all workspaces: unit, integration, contract, isolation
npm run test:coverage             # fails below 90% domain / 80% overall (Principle II)
```

Expected: everything passes. The integration suite needs the Compose PostgreSQL running.
Notable suites:

| Suite | Proves |
|-------|--------|
| `apps/api/tests/contract` | Every response matches `openapi.yaml` |
| `apps/api/tests/isolation` | A member of gym B gets `404` on every gym-A resource (SC-005, FR-002) |
| `apps/api/tests/integration/auth.*` | Sign-in, lockout, sign-out, reset, sessions (US1, US5) |
| `apps/api/tests/integration/joining.*` | Invitations and join links with approval (US3) |

## Run the app

```bash
npm run dev                       # API on 0.0.0.0:3000, web on 0.0.0.0:5173
```

Open `http://localhost:5173` in the Windows browser (WSL forwards localhost). Open
`http://localhost:8025` in another tab to read the emails the app sends.

## Manual end-to-end walkthrough

Use the browser's device toolbar at a phone size (e.g. 390 × 844) for every step (SC-006,
constitution definition of done).

1. **Orchestrator creates a gym (US2)** — Sign in as the orchestrator. Create gym "Demo Gym"
   with first admin `admin@example.com`. Expected: gym listed as active with 0 admins until the
   invitation is accepted; an invitation email appears in Mailpit.
2. **First admin accepts (US3-1)** — Open the invitation link, enter first name, last name and a
   12+ character password. Expected: signed in, in "Demo Gym" as admin.
3. **Admin invites a participant (US3-1)** — Invite `pat@example.com` as participant (email only).
   Accept from Mailpit in a private window. Expected: Pat is in the member list.
4. **Join link with approval (US3-7…11)** — As admin, turn on the join link and copy it. In a
   private window, sign up as `sam@example.com` via the link. Confirm the email from Mailpit.
   Expected: Sam signs in and sees "awaiting approval" and no gym data; admin sees Sam's
   request, approves it; Sam receives an approval email and can now see the gym.
5. **Multi-gym switching (US4)** — As orchestrator, create "Second Gym" with admin
   `pat@example.com`. Pat accepts in the app (signed-in invitation). Expected: Pat sees a gym
   switcher; Pat is participant in Demo Gym and admin in Second Gym; switching changes the
   visible data and actions. The current gym name is always visible.
6. **Isolation spot check (FR-002)** — As Pat in Second Gym, paste a Demo Gym admin URL
   (e.g. its member list). Expected: "not found", no Demo Gym data.
7. **Password reset (US5)** — Sign out; use "Forgot password" for `pat@example.com`. Expected:
   same message for a made-up email; real reset link works once, old password fails, other
   sessions are signed out.
8. **Lockout (FR-017)** — Enter a wrong password 5 times. Expected: sixth attempt is blocked
   with a "try again later" message.
9. **Profile (US6)** — Change last name in Demo Gym, switch to Second Gym. Expected: new name
   shown. Change email: nothing changes until the Mailpit confirmation link is used.
10. **Leave and delete (US7, FR-044)** — As Sam, leave Demo Gym from **My gyms**; as Pat, try to
    leave Second Gym (admin). Expected: Sam leaves; Pat is refused. Delete Sam's account.
    Expected: Sam can no longer sign in and is gone from every member list. (Delete is at the
    bottom of **Profile**.)
11. **Deactivate (US2-3)** — As orchestrator, deactivate Demo Gym. Expected: its members can no
    longer reach it; reactivating restores access with data intact.

### Timings to record

Time these with a stopwatch during the walkthrough and put the results in the pull request
description (T135). Each starts when the person first sees the screen named.

| Criterion | Measure | Target | Result |
|-----------|---------|--------|--------|
| SC-001 | Sign-in page → gym home, returning member | < 30 s | |
| SC-002 | Invitation email opened → signed in, new participant (step 3) | < 3 min | |
| SC-003 | Taps to switch gym from any screen (step 5) | ≤ 2 | |
| SC-004 | "Forgot your password?" → signed in with the new password (step 7) | < 5 min | |
| SC-007 | Admin invites 10 participants (or approves 10 join requests) | < 5 min | |
| SC-008 | Join link opened → request submitted, new participant (step 4) | < 3 min | |
| SC-009 | Slowest account action seen in the browser's Network tab | < 2 s | |

## Reset local data

```bash
npm run db:reset                  # deletes the database volume, recreates users, re-runs migrations
```

Stop the services without losing data with `npm run db:down`.
