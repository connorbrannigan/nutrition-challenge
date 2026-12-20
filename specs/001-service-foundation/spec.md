# Feature Specification: Service Foundation

**Feature Branch**: `001-service-foundation`

**Created**: 2026-12-20

**Status**: Draft

**Input**: User description: "Spec out requirements to get the service up and running, highlighting dependencies (Node version, Postgres etc.), Docker with Mailpit and Postgres for local dev and testing, and a quickstart guide for setting the service up on an Akamai/Linode server"

## Overview

The smallest version of the service that runs end to end: a web page, an API, a database and
outgoing email, on a developer's machine and on a public server. It has no product features.
Accounts, gyms and challenges come in later specs and build on this one.

## Dependencies

These versions are fixed for this feature. Local development, CI and the server must all use the
same major versions. Where a version has to be written in more than one file, an automated check
must fail if the copies disagree.

### Local development

| Dependency | Version | Used for |
|------------|---------|----------|
| WSL 2 (Debian or Ubuntu) | any current | Development environment (constitution) |
| Node.js, with its bundled npm | 24 LTS | API, web app, tests, scripts |
| Docker Engine or Docker Desktop, with Compose | Compose v2 or later | Runs PostgreSQL and Mailpit |
| PostgreSQL (container) | 17 | Database for development and tests |
| Mailpit (container) | 1.x, pinned | Catches outgoing email and shows it in a web inbox |
| Git | any current | Source control |
| Browser on the Windows host | any current | Viewing the app and the inbox |

PostgreSQL, `psql` and global npm packages do **not** need to be installed on the machine.

### Server

| Dependency | Version | Used for |
|------------|---------|----------|
| Akamai (Linode) instance | 2 GB shared CPU, Ubuntu 24.04 LTS | Runs the whole service |
| Docker Engine with Compose | Compose v2 or later | Runs every part of the service |
| PostgreSQL (container) | 17 | Database, stored on a persistent volume |
| Domain name | — | Public address; needed for HTTPS |
| SMTP provider account | — | Sends real email |
| Mailpit (container), temporary | as locally | Private inbox until real email works |

Node.js is not installed on the server itself; it runs inside the service's containers.

**Long lead time**: Akamai may block outgoing SMTP ports on new accounts until a support request
is approved. Raise that request first, or choose a provider that offers another port (e.g. 2525).
Until real email works, the server can catch email in a private Mailpit inbox (FR-021).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Run the service locally (Priority: P1)

A developer clones the repository, follows the quickstart and sees the service running in their
Windows browser, with a local database and a local email inbox.

**Why this priority**: Nothing else can be built or tested until this works.

**Independent Test**: On a machine with only the listed dependencies, follow the local quickstart
and open the web page and the email inbox.

**Acceptance Scenarios**:

1. **Given** a fresh clone and the listed dependencies, **When** the developer follows the local
   quickstart, **Then** the web page opens in the Windows browser and shows that the API and
   database are working.
2. **Given** the local service is running, **When** the developer sends a test email with the
   documented command, **Then** it appears in the local inbox and is not delivered to anyone.
3. **Given** data in the local database, **When** the developer stops and restarts the local
   services, **Then** the data is still there.
4. **Given** data in the local database, **When** the developer runs the documented reset command,
   **Then** the database is recreated empty with the current schema.

---

### User Story 2 - Prove that changes work (Priority: P2)

A developer runs every check with a few commands, and the same checks run on every push.

**Why this priority**: The constitution makes testing and CI mandatory, so they must exist before
the first product feature.

**Independent Test**: Run the checks locally, then push a branch with a deliberately failing test
and see CI fail.

**Acceptance Scenarios**:

1. **Given** the local services are running, **When** the developer runs the test suite, **Then** it
   passes without a browser, using a real PostgreSQL database and Mailpit.
2. **Given** data in the local development database, **When** the test suite runs, **Then** that data
   is unchanged.
3. **Given** a push or pull request, **When** CI runs, **Then** it reports lint, type, test and
   coverage results, and fails if any of them fail.

---

### User Story 3 - Set the service up on an Akamai server (Priority: P3)

An operator follows the server quickstart and gets the service running at a public HTTPS address.

**Why this priority**: The service must be live for January, but this depends on the first two
stories.

**Independent Test**: Follow the server quickstart on a new instance and open the public address
on a phone.

**Acceptance Scenarios**:

1. **Given** a new instance, a domain and an SMTP account, **When** the operator follows the server
   quickstart, **Then** the web page opens over HTTPS on a phone and shows that the API and
   database are working.
2. **Given** the service is running on the server, **When** the operator sends a test email with the
   documented command, **Then** it arrives in a real inbox.
3. **Given** the service is running on the server, **When** the server reboots, **Then** the service
   comes back without manual steps and with its data intact.
4. **Given** a newer version in the repository, **When** the operator follows the update steps,
   **Then** the new version is live and existing data is intact.
5. **Given** the service is running on the server, **When** someone on the internet tries to reach the
   database or the API directly, **Then** the connection fails; only the web address responds.

### Edge Cases

- **Wrong Node.js version**: installing dependencies fails with a message naming the required
  version.
- **Missing setting**: the service refuses to start and names the missing setting, without
  printing any secret values.
- **Database unavailable**: the API keeps running and reports itself as not ready; it recovers by
  itself when the database returns.
- **Email can't be sent**: the test email command fails with a clear reason and without showing
  the SMTP password.
- **Port already in use locally**: the quickstart explains how to change the database port, which
  by default avoids PostgreSQL's usual one.
- **Database set up by an older version of the project**: the quickstart points to the reset
  command, with a warning that it deletes local data.
- **Schema update fails**: it is rolled back, the command reports the failure, and data is
  unchanged.

## Requirements *(mandatory)*

### Functional Requirements

**Running service**

- **FR-001**: The service MUST consist of a web app and an API in one repository, with the web app
  getting everything it shows from the API.
- **FR-002**: The API MUST offer a health check, described in the API contract, that reports whether
  the API is running and whether it can reach the database. It MUST NOT reveal versions,
  addresses or error details.
- **FR-003**: The web app MUST show one page, usable at 360 px wide, with the result of the health
  check, including a clear message when the API or database is unavailable.
- **FR-004**: Database schema changes MUST be versioned in the repository and applied by one
  documented command that is safe to run again.
- **FR-005**: A documented command MUST send a test email to a given address, both locally and on
  the server. It MUST NOT be possible to trigger it over the web.

**Dependencies and configuration**

- **FR-006**: The repository MUST enforce the Node.js version and pin the PostgreSQL and Mailpit
  versions listed under Dependencies.
- **FR-007**: All settings that differ between environments MUST come from environment
  configuration. Example files MUST list every setting, with working values for local use and no
  real secrets.
- **FR-008**: The service MUST check its settings at startup and refuse to start if a required one is
  missing.

**Local development and testing**

- **FR-009**: One command MUST start PostgreSQL and Mailpit in Docker and return only once both are
  ready. Further single commands MUST stop them and reset the database.
- **FR-010**: Local PostgreSQL and Mailpit MUST be reachable from the developer's own machine
  (WSL and Windows) but not from other devices on the network.
- **FR-011**: One command MUST start the API and web app for development, reachable from the Windows
  host browser, and pick up code changes without a manual restart.
- **FR-012**: Automated tests MUST run against real PostgreSQL and Mailpit instances, without
  touching the development database.
- **FR-013**: CI MUST run lint, type checks, tests and the constitution's coverage limits on every
  push and pull request, using the same major versions as local development.

**Server**

- **FR-014**: Everything needed to run the service on one Akamai (Linode) instance MUST be in the
  repository, except secrets.
- **FR-015**: The server MUST serve the web app and API over HTTPS on one domain, get and renew its
  certificates automatically, and redirect HTTP to HTTPS.
- **FR-016**: Only the web ports and SSH MUST be reachable from the internet. The database and the
  API's own port MUST NOT be.
- **FR-017**: The service MUST restart by itself after a crash or reboot, and its data MUST survive
  restarts and updates.
- **FR-021**: Until real email works, the operator MAY switch on a Mailpit inbox on the server
  through settings alone. Its inbox MUST be reachable only through an SSH connection to the server,
  never from the internet. Real email MUST replace it before anyone but the operator uses the
  service.

**Quickstart guides**

- **FR-018**: A local quickstart MUST cover installing the dependencies, checking their versions,
  first run, running the tests, and stopping or resetting the services.
- **FR-019**: A server quickstart MUST cover, in order: the SMTP unblock request, creating and
  securing the instance, pointing the domain at it, settings and secrets, first start, applying the
  schema, checking health, sending a test email, deploying an update, and viewing logs.
- **FR-020**: Both quickstarts MUST give commands that can be copied as written, with the expected
  result of each step, and MUST be linked from the README.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With the dependencies installed, a developer goes from a fresh clone to the page in
  their browser in under 10 minutes, using at most 6 commands.
- **SC-002**: An operator with a domain and working SMTP account goes from a new instance to a live
  HTTPS page in under 60 minutes, using only the server quickstart.
- **SC-003**: After a server reboot, the service is available again within 3 minutes with no manual
  steps.
- **SC-004**: The full set of checks finishes in CI in under 10 minutes.
- **SC-005**: A scan of the server from the internet finds only the web and SSH ports open.

## Assumptions

- The closed pull request #2 is reference material only. Its setup choices can be reused, but each
  piece is brought in only if a requirement here needs it.
- One instance is enough for the expected load (about 110 people); short downtime during an update
  is acceptable.
- The domain name and SMTP provider are chosen by the operator when deploying. The temporary
  Mailpit inbox (FR-021) lets the server be set up before the SMTP provider is ready, but it can't
  satisfy User Story 3 scenario 2, which needs delivery to a real inbox.
- Updates are deployed by hand from the quickstart.

## Out of Scope

- Accounts, sign-in, gyms, roles and any personal data. Tenant isolation (constitution III) starts
  with the first spec that stores gym-owned data.
- Automatic deployment from CI, staging environments, multiple servers, monitoring.
- Database backups. This feature stores no personal data, but backups and a tested restore MUST be
  specified and in place **before** real participant data is stored on the server.
