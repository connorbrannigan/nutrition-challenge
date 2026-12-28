# Research: Super-Admins Manage Gyms

Decisions for feature 002. The stack itself (Node 24, Fastify, Kysely, PostgreSQL, React, Jest) is
unchanged from [feature 001](../001-service-foundation/research.md). The closed PR #2 is
reference material: its session and rate-limit designs are reused here in simpler form.

## R1. Password hashing

- **Decision**: argon2id from Node's built-in `node:crypto` (`crypto.argon2`, added in Node 24.7,
  release candidate), with OWASP's parameters: 19 MiB memory, 2 passes, parallelism 1, a random
  16-byte salt and a 32-byte hash. Stored as a standard PHC string
  (`$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>`), so the parameters can be raised later and old
  hashes still verify. Compared with `timingSafeEqual`. A hash takes about 30 ms on the
  development machine.
- **Rules** (FR-005, as clarified): 12 to 128 characters, at least one of each of `A–Z`, `a–z`
  and `0–9`, and only those plus `-` and `! @ # $ % ^ & * _ + = . ? , : ; ~`. Spaces, quotes,
  backslashes, `<`, `>` and non-ASCII letters are refused, so a password types the same on any
  keyboard and can't break shell quoting when piped to the command. Checked only when a password
  is set; sign-in just compares, so older passwords keep working. No common-password list: the
  spec doesn't ask for one and super-admins are 1 to 3 known people.
- **Alternatives considered**: the `argon2` package (a native add-on and a new dependency for the
  same algorithm); bcrypt (allowed by the constitution, but cuts passwords at 72 bytes).

## R2. Sessions

- **Decision**: server-side sessions in `super_admin_sessions`. At sign-in the API makes a random
  32-byte token, stores only its SHA-256 hash with an expiry 12 hours ahead, and sends the token
  in a cookie: `__Host-nc_super_admin`, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`,
  `Max-Age=43200`. Every super-admin request looks the hash up and refuses it if missing or
  expired. Sign-out deletes the row; resetting a password deletes the account's rows; removing an
  account deletes them through the foreign key. Expired rows are deleted at each sign-in.
  The `cookie` package reads and writes the cookie. (`@fastify/cookie` was tried first, but it
  loads `cookie` with a dynamic `import()`, which Jest can't run without an experimental Node
  flag; one cookie doesn't need a plugin.)
- **Rationale**: FR-011, FR-006 and FR-007 need sessions to end at once, which a database row
  gives and a signed token can't. A stolen copy of the table holds no usable tokens.
- **Local development**: browsers treat `http://localhost` as secure, so the `Secure` cookie works
  in Windows Chrome through the Vite proxy.
- **Alternatives considered**: JWTs (can't be ended early without a deny-list); `@fastify/session`
  (needs a PostgreSQL store package and hides what this project wants to show).

## R3. Cross-site requests

- **Decision**: `SameSite=Strict` on the cookie, no CORS headers, and request bodies accepted only
  as `application/json`. A page on another site can't send the cookie, and can't send a JSON body
  without a preflight the API never approves.
- **Alternatives considered**: CSRF tokens (extra state and code for no added protection here).

## R4. Sign-in throttling (FR-010)

- **Decision**: each failed sign-in adds two rows to `sign_in_failures`: one keyed by the email,
  one by the source address. Keys are SHA-256 hashes of `email:<normalized email>` and
  `source:<address>`, so the table holds no readable emails or addresses. Before checking a
  password, the API counts rows for both keys in the last 15 minutes: 5 or more for the email, or
  20 or more for the source, blocks the attempt with `429` and a `Retry-After` header. A
  successful sign-in deletes that email's rows. Rows older than 15 minutes are deleted at each
  attempt. The decision itself is a pure function in `domain/throttle.ts`.
- **Source address**: Caddy replaces any client-sent `X-Forwarded-For` with the real address, and
  the API's port is not public, so Fastify runs with `trustProxy: true`.
- **Rationale**: one mechanism for both limits; survives restarts; works the same for unknown
  emails, so a block reveals nothing.
- **Alternatives considered**: `@fastify/rate-limit` (in memory, resets on deploy, per source only,
  so a second mechanism would still be needed per email).

## R5. Equal answers for wrong password and unknown email (FR-009, SC-005)

- **Decision**: both get `401` with the same body. For an unknown email the API still verifies the
  password against a fixed dummy hash made with the same parameters, so both cases do one argon2
  computation and record failures the same way. An integration test signs in 10 times each way
  and checks the averages differ by under 100 ms.

## R6. Separate accounts (FR-003)

- **Decision**: super-admins have their own table. Gym accounts (next feature) will have another.
  An email is unique only within each table, and the super-admin sign-in route reads only
  `super_admins`. A session row points at a super-admin, so it can never act as a gym account.
- **Rationale**: the user asked for it, and it makes "a super-admin is never a gym member" a
  property of the schema rather than a check that could be forgotten.

## R7. Normalizing and checking input

- **Decision**: rules live in `domain/` and are shared by the command and the API.
  - **Email**: surrounding spaces removed, lower-cased, at most 254 characters, matching
    `^[^\s@]+@[^\s@]+\.[^\s@]+$`. Stored normalized, so the unique constraint enforces FR-002.
  - **Names and gym names**: surrounding spaces removed, Unicode NFC, 1 to 100 characters counted
    as code points.
  - **Gym name uniqueness**: a unique index on `lower(name)` across active and removed gyms. When
    two adds race, the database refuses the second and the API answers `409`.
- **Request shape**: each route passes its body to a `parse…` function in `domain/` that returns
  the clean value or a message per field (`400`). The contract tests check those responses.
- **Alternatives considered**: Fastify JSON schemas copied from the contract (the rules would
  then live in two places, and the command would still need its own).

## R8. Removing and restoring gyms (FR-014)

- **Decision**: `gyms.removed_at` is empty for an active gym and holds the removal time otherwise.
  Remove and restore are single `UPDATE`s that only match a gym in the opposite state; when none
  match, the API checks whether the gym exists to answer `404` or `409`. Adding a name used by a
  removed gym gets its own error code, so the page can suggest restoring it.

## R9. The super-admin command (FR-004, FR-006, FR-007)

- **Decision**: one script, `src/cli/super-admin.ts`, with three subcommands:
  `create --first-name --last-name --email`, `reset-password --email` and `remove --email`. The
  password is asked twice without being shown when the terminal is interactive, and read from
  standard input otherwise (used by the tests). It is never an argument. Locally:
  `npm run super-admin -- create …`; on the server:
  `docker compose exec api node src/cli/super-admin.ts create …`. It connects as the API's
  restricted role.
- **The last super-admin (FR-013)**: `remove` runs in a transaction that locks every super-admin
  row, counts them and refuses to delete the last one, so two removals at once can't both pass.
- **Alternatives considered**: a sign-up page guarded by a setup token (more code, and a public
  page that must never be left open); reading the password from an environment variable (it
  stays in the shell's history and the container's settings).

## R10. Errors

- **Decision**: every error answer has the shape `{ "error": { "code", "message", "fields"? } }`.
  Messages are written for the page and never contain submitted values. A database that can't be
  reached gives `503` with code `unavailable`; any other unexpected error gives `500` with code
  `internal`, and only its error code (not its message) is logged.

## R11. Database grants

- **Decision**: the migration grants the API's `app_user` role only what it needs:

  | Table | Granted |
  |-------|---------|
  | `super_admins` | SELECT, INSERT, UPDATE, DELETE |
  | `super_admin_sessions` | SELECT, INSERT, DELETE |
  | `sign_in_failures` | SELECT, INSERT, DELETE |
  | `gyms` | SELECT, INSERT, UPDATE |
  | `gym_state_changes` | SELECT, INSERT |

  With no `DELETE` on `gyms`, the rule that removed gyms are never deleted is enforced by the
  database, not just the code. With only `SELECT` and `INSERT` on `gym_state_changes`, the audit
  log is append-only in the same way.

## R12. Web app

- **Decision**: no router. `main.tsx` shows the status page at `/` and the super-admin area for
  paths under `/super-admin`; Caddy's existing SPA fallback and Vite's dev server already serve the
  page for those paths. Inside the area, state decides between the sign-in page and the gyms page,
  which has one table switched between "Active" and "Removed" by counters in its header (R16).
  Removal is confirmed over the gym's row ("Remove Iron Works? Yes, remove / Cancel"). **Add gym**
  opens a small window of our own (`role="dialog"`, `aria-modal`, focus on the name, Escape or
  Cancel closes it and returns focus to the button).
  A small `api.ts` wraps `fetch` with types from the contract. Shared `Field`, `Button` and
  `Notice` components start `apps/web/src/components/`.
- **Alternatives considered**: React Router (a dependency for two screens); a `<dialog>` modal
  (jsdom doesn't support `showModal`).

## R13. Keeping personal data out of logs (FR-018, SC-004)

- **Decision**: requests stay logged by method and URL only (gym IDs, never names). Error logs carry
  the error code only. An integration test sends every operation with a logger writing to memory,
  then checks the log contains none of the test's names, emails or passwords.

## R14. Audit log of gym state changes (FR-021)

- **Decision**: a `gym_state_changes` table, written by `gyms/store.ts` in the same transaction as
  the change it records, so a gym and its history can't disagree. `changed_at` uses the
  transaction's `now()`, the same value written to the gym. The super-admin's ID comes from the
  session, never from the request body. `changed_by` has no foreign key, so removing a
  super-admin keeps their history. The API's role can only insert and read it (R11).
- **Rationale**: the user asked for who, old state, new state and time. One table written by the
  only code that changes gyms is the smallest way to make that complete and trustworthy.
- **Not built**: a page or API operation to read the log, which no spec asks for yet. The rows
  can be read in the database.
- **Alternatives considered**: a database trigger (it can't see which super-admin acted without
  passing the ID through a session setting, which hides the rule from the code); a generic audit
  table for every entity (nothing else needs auditing yet).

## R15. Managing your own account (FR-022 to FR-024)

- **Decision**:
  - **Show password**: the shared `Field` gets a Show/Hide button for password fields
    (`aria-pressed`, starts hidden). It switches the input between `password` and `text`; nothing
    is stored or sent differently.
  - **Own details**: `PUT /super-admin/profile` with first name, last name and email, checked by
    the same rules as the command (R7). An email another super-admin uses gives `409`
    `email_taken`. The session stays valid, because it points at the account, not the email.
  - **Own password**: `POST /super-admin/password` with the current and new password. The current
    password is checked through the same throttle as sign-in (R4), keyed by the account's email
    and the source, so the page can't be used to guess passwords faster than sign-in allows. A
    wrong current password gives `400` with a `currentPassword` field message. On success the
    hash is replaced and every other session of the account is deleted in one transaction; the
    one making the change is kept.
- **Alternatives considered**: asking for the password to change the email (email isn't used to
  recover the account in this feature, so it protects little); signing the person out after a
  password change (more friction, no added safety once other sessions have ended).

## R16. One paginated gym table (FR-016)

- **Decision**: `GET /super-admin/gyms` takes `status` (`active` or `removed`), `page` (from 1)
  and an optional `gymId`. It answers with that page of 25 gyms, sorted by lower-cased name, then
  name, then ID, so the order is stable; the page actually shown; the page size; and the counts
  of active and removed gyms for the header. A `page` past the end shows the last page, so
  removing the last gym on a page doesn't leave an empty table. With `gymId`, the answer is the
  page that holds that gym, which is how the table opens on a gym just added. Success messages
  are hidden by a 5-second timer in the page (FR-025).
- **Alternatives considered**: loading every gym and paging in the browser (slows down as gyms
  grow, and the counts would need every removed gym too); cursor pages (no page numbers to show,
  and no way to open the page holding a gym).

## R17. Radix Themes, and light and dark (FR-026)

- **Decision**: the web app uses Radix Themes (`@radix-ui/themes`) for its look and parts: one
  `<Theme>` around the app, and its Button, TextField, Table, Dialog, Callout, Card and
  SegmentedControl. Our shared `Field`, `Button` and `Notice` keep their props and become thin
  wrappers, so pages change little. The Add gym window becomes a Radix `Dialog`, which brings
  focus trapping. Tables are named with a hidden `<caption>`, because Radix puts `aria-label` on
  a wrapper, not the table. Our own CSS keeps only layout, and uses Radix colour variables, so
  both themes work.
- **Light and dark**: the choice is `light`, `dark` or `device`, kept in `localStorage`
  (`nc-theme`); `device` follows `prefers-color-scheme`, and changes with it. It is offered on
  **Your account** only; every page reads it. Moving it to the profile later replaces only where
  it is kept.
- **Security policy**: Radix sets inline styles (and adds `<style>` elements, e.g. for scroll
  areas), which the server's Content-Security-Policy blocked. It gains
  `style-src 'self' 'unsafe-inline'`. Scripts stay limited to the site's own files, so the
  injection risk stays with styles, which can't run code.
- **Alternatives considered**: Radix Colors only, keeping our own components (less of the Radix
  look, and no Dialog focus trapping); a CSS-in-JS theme switch (another dependency for what a
  class on the root does).
