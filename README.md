# nutrition-challenge

A multi-tenant web app for running time-boxed gym nutrition challenges, built as a hands-on
learning project in **Spec-Driven Development (SDD)** with AI-assisted tooling
([Spec Kit](https://github.com/github/spec-kit) and Claude Code).

## Why this project exists

This repository has two jobs:

1. **Learn and demonstrate SDD.** Every feature goes from a written spec to working, tested
   code, with a traceable trail at each step: spec → plan → tasks → tests → code → commits.
2. **Ship a real tool.** One gym (about 100 participants and 10 admins) will use it to run its
   January nutrition challenge.

When the two goals conflict, quality wins. Scope is cut to meet the deadline; standards are not.

## Why a real client instead of a practice project

Most learning projects are invented to fit the lesson. Their requirements are tidy, nobody
depends on the result, and when something gets hard you can quietly redefine the problem. That
hides exactly what SDD is meant to deal with.

Building for a real gym changes that:

- **Requirements come from someone else.** The gym owner and staff have needs, gaps and
  changes of mind that weren't planned for. Turning them into clear, testable specs is the
  core skill of SDD, and it can't be practised against requirements you wrote yourself.
- **There is a real deadline.** The challenge starts in January. That forces honest choices
  about scope, and shows whether the spec → plan → tasks workflow holds up under time pressure.
- **Real data has real consequences.** Participants record personal body measurements, so
  privacy, security and data isolation are actual requirements, not exercises.
- **Real users judge the result.** Participants will mostly use the app on their phones at the
  gym or at home. If the main flows are awkward on a phone, people will say so.
- **Real decisions get made.** Choices about the database, auth and hosting must be justified
  against the real constraints in a plan, not picked for novelty.

The result is a repository that shows SDD working on a real problem, with real requirements and
real solutions, from first conversation to production.

## How it's built

The rules for this project are set out in the
[constitution](.specify/memory/constitution.md). In short:

- **Spec first.** No code without a spec; every requirement has an ID (e.g. `FR-012`) that the
  plan, tasks, tests and commits reference.
- **Test first.** TDD with Jest is mandatory, with coverage floors and CI on GitHub Actions.
- **Multi-tenant from day one.** Even with one gym, tenant isolation is enforced centrally
  and proved by tests.
- **Privacy and security by default.** Collect only what the challenge needs, and keep it out
  of logs.
- **API first.** A Node.js API with versioned OpenAPI contracts; the React web app has no
  special access.
- **Mobile first.** Designed for phones, then scaled up.
- **Simple, readable code.** Build only what a spec asks for, following SOLID principles.

Each feature follows the Spec Kit workflow:

```text
/speckit-specify → /speckit-clarify → /speckit-plan → /speckit-tasks → /speckit-implement
```

Specs, plans and tasks are committed alongside the code, so you can follow any feature from
the original requirement to the line that implements it.

## Getting started

You need Node.js 24 (24.12 or later), Git and Docker with Compose. The full list, with
versions, is in the [spec's dependency list](specs/001-service-foundation/spec.md#dependencies).

- **On your computer:** [run it locally](specs/001-service-foundation/quickstart.md#part-1-run-it-locally)
- **On a server:** [set it up on an Akamai (Linode) server](specs/001-service-foundation/quickstart.md#part-2-set-it-up-on-a-server)

The quick version, for running it locally:

```bash
cp .env.example .env
npm install
npm run db:up && npm run db:migrate
npm run dev        # web app on http://localhost:5173
```

### Main commands

| Command                                | What it does                                                   |
| -------------------------------------- | -------------------------------------------------------------- |
| `npm run db:up` / `npm run db:down`    | Start or stop the local database and test inbox (data is kept) |
| `npm run db:migrate`                   | Bring the database up to date                                  |
| `npm run db:reset`                     | Wipe local data and start fresh                                |
| `npm run dev`                          | Run the API and web app, reloading on changes                  |
| `npm run email:test -- --to <address>` | Send a test email (locally it lands in http://localhost:8025)  |
| `npm run super-admin -- create ...`    | Create a super-admin; also `reset-password` and `remove`       |
| `npm run lint` / `npm run typecheck`   | Check style and types                                          |
| `npm test` / `npm run test:coverage`   | Run the tests, with or without coverage floors                 |
| `npm run test:stack`                   | Build and smoke-test the production setup                      |

## Status

**Service foundation (feature 001): done and running live.** It runs locally with one command
set, CI checks every change, and it is deployed on an Akamai server with HTTPS. The page only
reports whether the API and database are working; there are no participant features yet.

Still open:

- **Real email.** The server uses a temporary private inbox until outgoing email is approved
  and an email provider is set up. Real email is required before anyone else uses the service.
- **Final consistency check** for feature 001 (task T035), after real email works.

**Super-admins managing gyms (feature 002): done and running live.** Super-admins are created on
the server with `npm run super-admin` (see the server guide), sign in at `/super-admin`, manage
their own details and password, and add, remove and restore gyms in one table. Every gym change is
recorded with who made it and when.

Still open for feature 002: timing the first setup and adding a gym on a phone (SC-001, SC-002),
and a look at every super-admin page on a real phone-sized screen.

Next: adding gym admins and members to a gym (the next feature).
