---

description: "Task list for super-admins managing gyms"
---

# Tasks: Super-Admins Manage Gyms

**Input**: Design documents from `/specs/002-super-admin/`

**Prerequisites**: plan.md, spec.md, research.md (R1–R14), data-model.md, contracts/commands.md,
quickstart.md, `packages/contracts/openapi.yaml` (already updated)

**Tests**: Mandatory and written first (Constitution Principle II). See
[Scenario coverage](#scenario-coverage) for where each acceptance scenario is tested.

**Reference**: PR #2's files can be read with
`git show origin/001-tenant-user-accounts:<path>`. Bring over only what a task asks for.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story from spec.md

---

## Phase 1: Setup

**Purpose**: Dependencies, scripts and a contract check that understands formats.

- [X] T001 Add `cookie` to `apps/api/package.json` dependencies and `ajv-formats` to its dev dependencies; add the `super-admin` script to `apps/api/package.json` (`node --env-file=../../.env src/cli/super-admin.ts`) and to the root `package.json` (`npm run super-admin --workspace apps/api --`) (FR-004)
- [X] T002 [P] Use `ajv-formats` in `apps/api/tests/support/contract.ts` so `uuid` and `date-time` are checked and the "unknown format" warnings stop; the health tests still pass (FR-020)

**Checkpoint**: `npm install`, lint, type checks and the existing tests pass.

---

## Phase 2: Foundational

**Purpose**: The schema, the error shape and the app wiring that every story uses.

- [X] T003 Write failing tests in `apps/api/tests/integration/schema.test.ts`: after migrating, the five tables exist; the database refuses rows that break data-model.md's rules (a gym name differing only in case, an untrimmed or upper-case email, names over 100 characters, a state change with equal old and new state or an unknown state); sessions are deleted with their super-admin; a state change row survives its super-admin's deletion; connected as `app_user`, deleting a gym and updating or deleting a state change are refused, while the grants in research.md R11 work (FR-003, FR-014, FR-021)
- [X] T004 Implement `apps/api/src/db/migrations/0001_super_admins_and_gyms.ts`, list it in `apps/api/src/db/migrations.ts` and add the table types to `Schema` in `apps/api/src/db/connection.ts`, to pass T003. Tables, keys, checks and indexes from data-model.md `SuperAdmin.id`, `SuperAdmin.first_name`, `SuperAdmin.last_name`, `SuperAdmin.email`, `SuperAdmin.password_hash`, `SuperAdmin.created_at`, `SuperAdminSession.token_hash`, `SuperAdminSession.super_admin_id`, `SuperAdminSession.created_at`, `SuperAdminSession.expires_at`, `SignInFailure.key_hash`, `SignInFailure.failed_at`, `Gym.id`, `Gym.name`, `Gym.created_at`, `Gym.removed_at`, `GymStateChange.id`, `GymStateChange.gym_id`, `GymStateChange.changed_by`, `GymStateChange.old_state`, `GymStateChange.new_state`, `GymStateChange.changed_at`; grants from research.md R11 (FR-001, FR-002, FR-014, FR-015, FR-021)
- [X] T005 [P] Write failing tests in `apps/api/tests/integration/errors.test.ts`, adding throwaway routes to a built app: a domain error answers with its status and the contract's `Error` body; a database connection failure answers `503` `unavailable` with no details; any other error answers `500` `internal`; the log holds the error code but not the error's message (FR-018, R10)
- [X] T006 Implement `apps/api/src/domain/errors.ts` (error codes, statuses, optional field messages) and `apps/api/src/routes/errors.ts` (the error handler) to pass T005. Change `buildApp` in `apps/api/src/app.ts` to take the database, set `trustProxy: true` (R4) and use the error handler; update `apps/api/src/server.ts` and `apps/api/tests/integration/health.test.ts` to match

**Checkpoint**: `npm run db:migrate` creates the schema, and errors have one shape.

---

## Phase 3: User Story 1 - Super-admin signs in and out (Priority: P1) 🎯 MVP

**Goal**: The operator creates a super-admin with the command, and that super-admin signs in and
out on a phone.

**Independent Test**: On a fresh database, create a super-admin with the command, sign in at
360 px, see the super-admin home, sign out, and confirm the home needs a new sign-in.

### Tests for User Story 1 (write first, see them fail) ⚠️

- [X] T007 [P] [US1] Write unit tests in `apps/api/tests/unit/domain/accounts.test.ts`: names trimmed, NFC-normalized, 1 to 100 code points, accents, apostrophes, hyphens and non-Latin letters accepted; emails trimmed and lower-cased, format and 254-character limit; passwords 12 to 128 characters; parsing a body reports every broken rule by field, and no message contains the input (FR-001, FR-002, FR-005)
- [X] T008 [P] [US1] Write unit tests in `apps/api/tests/unit/domain/throttle.test.ts`: not blocked at 4 email or 19 source failures in 15 minutes; blocked at 5 or 20; failures older than 15 minutes don't count; the retry time counts from the oldest failure in the window (FR-010)
- [X] T009 [P] [US1] Write unit tests in `apps/api/tests/unit/passwords.test.ts`: the hash is an argon2id PHC string with R1's parameters; the right password verifies and a wrong one doesn't; two hashes of one password differ; a malformed stored hash fails verification instead of throwing (FR-005, R1)
- [X] T010 [P] [US1] Write unit tests in `apps/api/tests/unit/prompt.test.ts` with fake streams: interactive input asks twice without echoing and refuses passwords that don't match; non-interactive input reads one line (FR-005, R9)
- [X] T011 [P] [US1] Write command tests in `apps/api/tests/integration/super-admin-command.test.ts`, piping the password through standard input: `create` succeeds and the account can sign in; the same email in other letter case is refused and the account is unchanged; every broken rule is listed; `reset-password` makes only the new password work and ends sessions; `remove` ends sessions, and the last super-admin can't be removed; unknown emails; usage messages; the password never appears in the output. Outputs as in contracts/commands.md (US1-1, US1-7, US1-8, US1-9, FR-004 to FR-007, FR-013)
- [X] T012 [P] [US1] Write API tests in `apps/api/tests/integration/super-admin-session.test.ts`: sign-in returns `200`, the super-admin and a cookie with R2's attributes; a wrong password and an unknown email get identical `401` bodies; bad input gets `400`; after 5 failures for one email even the right password gets `429` with `Retry-After`, and after 20 from one source too, unknown emails included; a success clears that email's failures; `GET` the session gives `200`, or `401` with no cookie, an expired session, after sign-out, after a password reset and after the account is removed; sign-out gives `204` with or without a session and clears the cookie; an unreachable database gives `503`; every response matches the contract (US1-2 to US1-6, FR-008 to FR-012)
- [X] T013 [P] [US1] Write a timing test in `apps/api/tests/integration/sign-in-timing.test.ts`: 10 wrong-password and 10 unknown-email sign-ins, with average times under 100 ms apart (FR-009, SC-005, R5)
- [X] T014 [P] [US1] Write page tests in `apps/web/tests/App.test.tsx` and `apps/web/tests/super-admin/SignInPage.test.tsx`: `/` shows the status page and `/super-admin` the super-admin area; signed out shows the sign-in form; a successful sign-in shows the super-admin's name and a sign-out button; the `401`, `429`, `400` and `503` answers each show their message; sign-out returns to the form (US1-2 to US1-5, FR-008, FR-019)

### Implementation for User Story 1

- [X] T015 [P] [US1] Implement `apps/api/src/domain/accounts.ts` to pass T007, following data-model.md `SuperAdmin.first_name`, `SuperAdmin.last_name` and `SuperAdmin.email`, plus FR-005's password rule (R7)
- [X] T016 [P] [US1] Implement `apps/api/src/domain/throttle.ts` to pass T008 (R4)
- [X] T017 [P] [US1] Implement `apps/api/src/auth/passwords.ts` with `node:crypto` argon2 to pass T009, storing data-model.md `SuperAdmin.password_hash` (R1)
- [X] T018 [US1] Set a 90% floor for lines, branches, functions and statements on `./src/domain/` in `apps/api/jest.config.cjs` (Constitution II)
- [X] T019 [US1] Implement `apps/api/src/cli/prompt.ts`, `apps/api/src/super-admins/store.ts` and `apps/api/src/cli/super-admin.ts` to pass T010 and T011. `remove` locks every super-admin row before counting, so the last one is never removed (FR-004, FR-006, FR-007, FR-013, R9)
- [X] T020 [US1] Implement `apps/api/src/auth/sessions.ts` (data-model.md `SuperAdminSession.token_hash`, `SuperAdminSession.expires_at`), `apps/api/src/auth/throttle-store.ts` (data-model.md `SignInFailure.key_hash`, `SignInFailure.failed_at`), `apps/api/src/auth/sign-in.ts` (dummy hash for unknown emails, R5) and `apps/api/src/routes/super-admin-session.ts` with a reusable "require a super-admin" check; register the routes in `apps/api/src/app.ts`; pass T012 and T013 (FR-008 to FR-012, R2 to R5)
- [X] T021 [US1] Implement the shared `apps/web/src/components/Field.tsx`, `Button.tsx` and `Notice.tsx`, the typed helper `apps/web/src/api.ts`, `apps/web/src/App.tsx` (chooses the area by path; `main.tsx` renders it), `apps/web/src/super-admin/SuperAdminApp.tsx` and `apps/web/src/super-admin/SignInPage.tsx`, styled at 360 px first in `apps/web/src/styles.css`, to pass T014 (FR-008, FR-019, R12)
- [X] T022 [US1] Add "Create the first super-admin" to Part 2 of `specs/001-service-foundation/quickstart.md`, and the `super-admin` command to `specs/001-service-foundation/contracts/commands.md` and the README's command table (SC-001)
- [X] T023 [US1] Follow steps 1 to 3, 6 and 7 of `specs/002-super-admin/quickstart.md` locally at 360 px in Windows Chrome and correct the guide where needed
  - **2026-12-20, locally:** the command created a super-admin and refused the same email in capitals; a wrong password and an unknown email got the same message; sign-in set the cookie with every attribute in R2; sign-out ended the session; `reset-password` ended an open session; `remove` refused the only super-admin. The sign-in page fits a 360 px frame in Windows Chrome (headless Chrome won't lay out narrower than about 500 px, so the page was framed). **Still for you by hand:** the signed-in view, the error messages and the 5-failure block in a real phone-sized browser.

### Added 2026-12-20: own account and password rules (US1-10 to US1-14, FR-005, FR-022 to FR-024)

- [X] T039 [P] [US1] Extend `apps/api/tests/unit/domain/accounts.test.ts` for FR-005's new rules (each required kind of character missing, every allowed symbol accepted, spaces, quotes, backslash, `<`, `>` and accented letters refused) and for parsing a profile and a password change; update every test password in `apps/api/tests/` to meet them
- [X] T040 [P] [US1] Write API tests in `apps/api/tests/integration/super-admin-account.test.ts`: changing own details saves them and the new email signs in; another super-admin's email in other letter case gets `409` `email_taken`; bad details get `400`; a password change with the right current password gives `204`, ends other sessions but not this one, and only the new password signs in; a wrong current password gives `400` and counts toward the block, reaching `429`; a new password breaking FR-005 gives `400`; both operations give `401` without a valid session; every response matches the contract (US1-11 to US1-14, FR-023, FR-024)
- [X] T041 [P] [US1] Write page tests in `apps/web/tests/components/Field.test.tsx` (Show and Hide switch the input's type; starts hidden; `aria-pressed`) and `apps/web/tests/super-admin/AccountPage.test.tsx` (saving details updates the header name; `409` and field messages show; changing the password needs both fields, shows the API's messages, and clears the fields on success) (US1-10 to US1-14, FR-019, FR-022)
- [X] T042 [US1] Update FR-005's rule in `apps/api/src/domain/accounts.ts` and add `parseProfile` and `parsePasswordChange`, to pass T039 (R1)
- [X] T043 [US1] Implement own details and password in `apps/api/src/super-admins/store.ts`, `apps/api/src/auth/sessions.ts` (end other sessions), `apps/api/src/auth/change-password.ts` (throttled like sign-in, R4) and `apps/api/src/routes/super-admin-account.ts`; register the routes in `apps/api/src/app.ts`; pass T040 (FR-023, FR-024, R15)
- [X] T044 [US1] Add Show/Hide to `apps/web/src/components/Field.tsx`, add `apps/web/src/super-admin/AccountPage.tsx` and a **Your account** view in `SuperAdminApp.tsx`, and use the revealable field on every password field, to pass T041 (FR-022 to FR-024)
- [X] T045 [US1] Follow step 6 of `specs/002-super-admin/quickstart.md` at 360 px and correct the guide where needed
  - **2026-12-20, locally:** the command refused a password with spaces and printed the rule; a password set before the rule still signed in; changing the first name saved and came back in the answer; a new password without a number was refused with the rule; a good change answered `204`, kept this session and ended a second one. The sign-in page shows **Show** inside the password field at 360 px. **Still for you by hand:** Show/Hide, **Your account** and its messages in a real phone-sized browser.

**Checkpoint**: A super-admin can sign in and out and manage their own account locally. This is the MVP.

---

## Phase 4: User Story 2 - Super-admin adds gyms (Priority: P1)

**Goal**: A signed-in super-admin sees the gyms and adds new ones.

**Independent Test**: Signed in, add two gyms, see both in name order, and see a third with an
existing name in other letter case refused.

### Tests for User Story 2 (write first, see them fail) ⚠️

- [X] T024 [P] [US2] Write unit tests in `apps/api/tests/unit/domain/gyms.test.ts`: gym names trimmed, NFC-normalized, 1 to 100 code points; parsing a body reports the broken rule without echoing the input; an unknown `status` filter is refused (FR-015, FR-016)
- [X] T025 [P] [US2] Write API tests in `apps/api/tests/integration/gyms-add-list.test.ts`: adding gives `201` and the gym is listed at once; " iron works " after "Iron Works" gets `409` `gym_name_taken`; an empty or 101-character name gets `400`; the list is by name ignoring case, with `createdAt`, and holds only active gyms; two adds of one name at once give one `201` and one `409`; each add writes one state change from none to active with the session's super-admin ID and `changed_at` equal to `createdAt`; a refused add writes none; both operations give `401` without a valid session; every response matches the contract (US2-1 to US2-5, FR-012, FR-015, FR-016, FR-021)
- [X] T026 [P] [US2] Write page tests in `apps/web/tests/super-admin/GymsPage.test.tsx` (adding and listing): the list shows names and dates; a successful add appears in the list; the name-taken and validation messages show; an empty list says so (US2-1 to US2-4, FR-019)

### Implementation for User Story 2

- [X] T027 [P] [US2] Implement `apps/api/src/domain/gyms.ts` to pass T024, following data-model.md `Gym.name` (R7)
- [X] T028 [US2] Implement adding and listing in `apps/api/src/gyms/store.ts`, writing data-model.md `GymStateChange.gym_id`, `GymStateChange.changed_by`, `GymStateChange.old_state`, `GymStateChange.new_state` and `GymStateChange.changed_at` in the same transaction as the gym (data-model.md `Gym.created_at`), with the super-admin ID taken from the session (R14). Add the `GET` and `POST` routes in `apps/api/src/routes/super-admin-gyms.ts`, register them in `apps/api/src/app.ts`, and pass T025 (FR-015, FR-016, FR-021)
- [X] T029 [US2] Implement `apps/web/src/super-admin/GymsPage.tsx` (adding and listing) and show it from `SuperAdminApp.tsx` when signed in, to pass T026 (FR-016, FR-019)
- [X] T030 [US2] Follow step 4 of `specs/002-super-admin/quickstart.md` at 360 px and time adding a gym (SC-002)
  - **2026-12-21, locally through the web proxy:** " Iron Works " was added as `Iron Works` (`201`, 14 ms); "iron works" was refused with `409` `gym_name_taken`; the list came back by name with both gyms and their dates; without a session the list answered `401`. **Still for you by hand:** the gyms page at 360 px in a real phone-sized browser, and timing adding a gym from the page (SC-002).

**Checkpoint**: Gyms can be added and listed.

---

## Phase 5: User Story 3 - Super-admin removes and restores gyms (Priority: P2)

**Goal**: A signed-in super-admin removes a gym after confirming, sees removed gyms and restores
them.

**Independent Test**: Add a gym, cancel a removal, remove it, find it under Removed, restore it.

### Tests for User Story 3 (write first, see them fail) ⚠️

- [X] T031 [P] [US3] Write API tests in `apps/api/tests/integration/gyms-remove-restore.test.ts`: removing gives `200` with `removedAt` set, and the gym leaves the active list and joins the removed list; removing again gives `409` `gym_already_removed`; restoring gives `200` with the gym unchanged apart from `removedAt`; restoring an active gym gives `409` `gym_already_active`; an unknown ID or one that isn't a UUID gives `404`; adding a removed gym's name gives `409` `gym_name_taken_by_removed_gym`; remove then restore writes two state changes in order with the acting super-admins' IDs and `changed_at` equal to the removal time; refused changes write none; both operations give `401` without a valid session; every response matches the contract (US3-3 to US3-7, FR-012, FR-014, FR-021)
- [X] T032 [P] [US3] Extend `apps/web/tests/super-admin/GymsPage.test.tsx`: removing asks for confirmation naming the gym; cancelling sends nothing; confirming moves the gym to Removed with its date; Removed lists gyms with a restore button that moves them back; "already removed" shows a message and refreshes the list; the removed-name message suggests restoring (US3-1, US3-2, US3-5, US3-6, FR-017, FR-019)

### Implementation for User Story 3

- [X] T033 [US3] Implement removing and restoring in `apps/api/src/gyms/store.ts` (data-model.md `Gym.removed_at`; state changes as in T028, R8, R14) and the two `POST` routes in `apps/api/src/routes/super-admin-gyms.ts`, to pass T031 (FR-014, FR-021)
- [X] T034 [US3] Add confirmation, the Removed view and restoring to `apps/web/src/super-admin/GymsPage.tsx`, to pass T032 (FR-014, FR-017, FR-019)
- [X] T035 [US3] Follow step 5 of `specs/002-super-admin/quickstart.md` at 360 px, including the audit log query
  - **2026-12-21, locally through the web proxy:** removing "Barbell Club" answered `200` with its removal time; removing it again `409` `gym_already_removed`; adding "barbell club" `409` `gym_name_taken_by_removed_gym` with the restore suggestion; it was in the removed list; restoring answered `200`; a made-up ID `404`. The audit query showed three records in order (none → active, active → removed, removed → active), each with the super-admin's ID, the removal record at the removal time. **Still for you by hand:** confirm, cancel, Removed gyms and Restore on the page at 360 px in a real phone-sized browser.

### Added 2026-12-21: one paginated gym table (US2-1, US2-4, US3-3, FR-016, FR-017, FR-025)

- [X] T046 [P] [US2] Extend `apps/api/tests/unit/domain/gyms.test.ts`: the list query takes `status`, `page` (whole number from 1, default 1) and an optional `gymId` (a UUID); anything else in them is refused with a field message (FR-016, research.md R16)
- [X] T047 [P] [US2] Extend `apps/api/tests/integration/gyms-add-list.test.ts`: 26 active gyms give 25 on page 1 and 1 on page 2, in name order; a page past the end gives the last page; `gymId` gives the page holding that gym; the answer carries `page`, `pageSize` 25 and both counts, which follow removals; every answer matches the contract (US2-4, FR-016)
- [X] T048 [P] [US2] Rewrite `apps/web/tests/super-admin/GymsPage.test.tsx` for the table: rows with the name, the date beneath and the buttons; **Active** and **Removed** counts switch the view; **Previous** and **Next** page through; **Add gym** opens a window that adds, closes and opens the new gym's page, keeps a refusal inside the window, and closes on Cancel or Escape with focus back on the button; the removal question shows over the row; success messages go after 5 seconds and refusals stay (US2-1 to US2-4, US3-1 to US3-6, FR-016, FR-017, FR-019, FR-025)
- [X] T049 [US2] Implement the list query in `apps/api/src/domain/gyms.ts`, paging and counts in `apps/api/src/gyms/store.ts` (data-model.md `Gym.name`, `Gym.removed_at`) and the route in `apps/api/src/routes/super-admin-gyms.ts`, to pass T046 and T047 (FR-016, R16)
- [X] T050 [US2] Rebuild `apps/web/src/super-admin/GymsPage.tsx` as the table, with an `AddGymDialog`, to pass T048 (FR-016, FR-017, FR-019, FR-025)
- [X] T051 [US2] Follow steps 4 and 5 of `specs/002-super-admin/quickstart.md` at 360 px
  - **2026-12-21, locally through the web proxy:** after adding 26 test gyms, page 1 held 25 in name order with both counts and page 2 the rest; a new "Zenith Fitness" was found on page 2 through `gymId`; page 99 came back as the last page; `page=0` was refused with `400`. **Still for you by hand:** the table, counters, Add gym window, row question, page buttons and the 5-second messages at 360 px in a real phone-sized browser.

**Checkpoint**: The feature is complete locally.

---

### Added 2026-12-28: Radix Themes, and light and dark (US1-15, US1-16, FR-026)

- [X] T052 [P] Write `apps/web/tests/theme.test.tsx`: with no choice, the theme follows the device and changes when the device does; a choice of Light or Dark wins and is kept in `localStorage`; Match device clears it; an unknown stored value is ignored (FR-026, research.md R17)
- [X] T053 [P] Extend `apps/web/tests/super-admin/AccountPage.test.tsx`: **Your account** offers Light, Dark and Match device, shows the current one, and choosing one switches the theme at once (US1-16, FR-026)
- [X] T054 Install `@radix-ui/themes`; add `apps/web/src/theme.tsx` (choice, device setting, `<Theme>`) and wrap the app in `apps/web/src/main.tsx`, to pass T052 (FR-026)
- [X] T055 Rebuild `Field`, `Button` and `Notice` in `apps/web/src/components/`, the status page, sign-in, **Your account** (with the theme choice, to pass T053), the gym table and the Add gym dialog on Radix Themes; trim `apps/web/src/styles.css` to layout with Radix colour variables; every existing page test still passes (FR-019, FR-026)
- [X] T056 Add `style-src 'self' 'unsafe-inline'` to the Content-Security-Policy in `deploy/Caddyfile` (research.md R17)
- [X] T057 Check every page at 360 px in light and dark, and with the production build behind Caddy so the security policy applies (US1-15, US1-16, FR-019, FR-026)
  - **2026-12-28, locally:** the production stack (`deploy/smoke-test.sh`) builds with Radix and passes every check, including a new one that the security policy allows inline styles but doesn't loosen scripts. The sign-in page at 360 px shows in light on a light device and dark on a dark one, with **Show** inside the password field. **Still for you by hand:** the signed-in pages (gym table, Add gym window, row question, **Your account** with the theme choice) in both themes at 360 px; headless Chrome can't sign in.

## Phase 6: Polish

- [X] T036 Write `apps/api/tests/integration/logs.test.ts`: with a logger writing to memory, run every API operation and the error paths, then check the log holds none of the test's names, emails or passwords; fix anything it finds (FR-018, SC-004, R13)
  - **2026-12-21:** the log test runs every operation and refusal (`200`, `201`, `204`, `400`, `401`, `404`, `409` and `429` all appear) and finds no name, email, password, gym name or session token. Each log line holds only the method, address and status. Nothing needed fixing.
- [X] T037 **With the user**: deploy to the server with the usual update, create the first super-admin with the command, sign in on a phone and add a gym; time it from a fresh deployment (SC-001)
  - **2026-12-21, on the server at `nutrition-challenge.theherdsoftware.com`, as reported by the user:** a fully rebuilt server to signed in as the first super-admin took about 46 minutes. That covers the whole server install as well as the super-admin step; SC-001 counts only from a deployed server, and that part wasn't timed on its own. Feature 001's install alone took 45 minutes (its T033), so the super-admin step looks to be a few minutes, within SC-001's 5, but that is an estimate. Adding a gym on a phone took 23 seconds, including typing the email and password and signing in (SC-002 ✅, under 1 minute). Every super-admin page looked right on the phone (FR-019 ✅).
- [X] T038 Confirm that spec, plan, research, data model and contract match the code; that every FR is named in at least one test or recorded manual check; and update the README's **Status**
  - **2026-12-21:** the contract's 9 super-admin operations match the routes, and every one is checked by its tests; the data model matches the migration; research gained R16 for the table. The plan's file list was brought up to date (`change-password.ts`, `AddGymDialog.tsx`, the table). Every FR from FR-001 to FR-025 is named in a test or a recorded check; FR-020 is now named on the contract check every operation's tests use. The README's **Status** covers feature 002.

---

## Scenario coverage

| Scenario | Automated | By hand |
|----------|-----------|---------|
| US1-1 Command creates the first super-admin | T011 | T023 |
| US1-2 Correct details sign in | T012, T014 | T023 |
| US1-3 One message for wrong password and unknown email | T012, T013, T014 | T023 |
| US1-4 Repeated failures are blocked | T008, T012, T014 | T023 |
| US1-5 Sign-out ends the session | T012, T014 | T023 |
| US1-6 Not signed in is refused | T012, T025, T031 | |
| US1-7 Duplicate email refused by the command | T011 | T023 |
| US1-8 Password reset by command | T011, T012 | T023 |
| US1-9 Remove by command; last one kept | T011, T012 | T023 |
| US1-10 Show and hide a typed password | T041 | T045 |
| US1-11 Change own details | T039, T040, T041 | T045 |
| US1-12 Another super-admin's email refused | T040, T041 | T045 |
| US1-13 Change own password | T040, T041 | T045 |
| US1-14 Wrong current or weak new password refused | T039, T040, T041 | T045 |
| US2-1 Added gym appears at once | T025, T026 | T030 |
| US2-2 Duplicate name refused | T024, T025, T026 | T030 |
| US2-3 Empty or too-long name refused | T024, T025, T026 | |
| US2-4 List by name with date added | T025, T026 | T030 |
| US2-5 Adding is recorded | T025 | T035 |
| US3-1 Removal asks for confirmation | T032 | T035 |
| US3-2 Cancel changes nothing | T032 | T035 |
| US3-3 Removed gym moves to Removed | T031, T032 | T035 |
| US3-4 Restore brings it back | T031, T032 | T035 |
| US3-5 Already removed | T031, T032 | |
| US3-6 Removed gym's name refused, restore suggested | T031, T032 | T035 |
| US3-7 Removing and restoring are recorded | T031 | T035 |

## Dependencies & Execution Order

- **Setup → Foundational → US1 → US2 → US3 → Polish.** The stories build on each other: adding
  gyms needs a signed-in super-admin, and removing needs gyms. Each still ends with a working,
  shippable increment and its own pull request.
- **Foundational**: T003 before T004; T005 before T006; T004 and T006 before any story.
- **Within US1**: T015 to T017 before T019 and T020; T018 after T015 and T016; T020 before T021.
- **Within US2 and US3**: API tasks before page tasks; T033 extends T028's file, T034 extends
  T029's.
- **T037** was done with the user on 2026-12-21.

### Parallel opportunities

- **Setup**: T002 alongside T001
- **Foundational**: T005 alongside T003
- **US1 tests**: T007 to T014 together; **US1 code**: T015, T016, T017 together
- **US2 tests**: T024 to T026 together
- **US3 tests**: T031 and T032 together

## Implementation Strategy

1. **MVP**: Phases 1 to 3, then a pull request: super-admins exist and can sign in.
2. **Gyms**: Phase 4, then a pull request.
3. **Removal**: Phase 5 and Polish, then a pull request and the server deployment.

Commit after each task or small group, naming its FR IDs.
