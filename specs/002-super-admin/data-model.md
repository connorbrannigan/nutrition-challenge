# Data Model: Super-Admins Manage Gyms

One migration, `0001_super_admins_and_gyms`, creates five tables. IDs are UUIDs from PostgreSQL's
`gen_random_uuid()`. Times are `timestamptz`. Grants to the API's role are in
[research.md R11](./research.md#r11-database-grants).

## SuperAdmin (`super_admins`)

A person who runs the platform. Belongs to no gym (FR-003).

| Field | Type | Rules |
|-------|------|-------|
| `id` | uuid | primary key |
| `first_name` | text | required; 1 to 100 characters after trimming and NFC (FR-001) |
| `last_name` | text | same as `first_name` (FR-001) |
| `email` | text | required; stored trimmed and lower-case; at most 254 characters; valid format; **unique** (FR-002) |
| `password_hash` | text | argon2id PHC string; the password itself is never stored (FR-005) |
| `created_at` | timestamptz | set when created |

- Created, given a new password and removed only by the command (FR-004, FR-006, FR-007).
- The last row can never be removed (FR-013).
- Database checks repeat the length rules and that `email = lower(btrim(email))`.

## SuperAdminSession (`super_admin_sessions`)

Proof that a super-admin is signed in (FR-011).

| Field | Type | Rules |
|-------|------|-------|
| `token_hash` | bytea | primary key; SHA-256 of the cookie's token |
| `super_admin_id` | uuid | references `super_admins(id)`, **deleted with it** |
| `created_at` | timestamptz | sign-in time |
| `expires_at` | timestamptz | `created_at` + 12 hours |

- Lifecycle: created at sign-in → valid until `expires_at` → deleted at sign-out, password reset,
  account removal, or the next sign-in after it expires.

## SignInFailure (`sign_in_failures`)

One row per failed sign-in per key, for throttling (FR-010).

| Field | Type | Rules |
|-------|------|-------|
| `key_hash` | bytea | SHA-256 of `email:<normalized email>` or `source:<address>` |
| `failed_at` | timestamptz | when it failed |

- Indexed on (`key_hash`, `failed_at`). Rows older than 15 minutes are deleted at each attempt; a
  successful sign-in deletes that email's rows.
- No primary key: rows are only counted and deleted in bulk.

## Gym (`gyms`)

An organization that runs challenges; the tenant. Gym accounts belong to it from the next feature.

| Field | Type | Rules |
|-------|------|-------|
| `id` | uuid | primary key |
| `name` | text | required; 1 to 100 characters after trimming and NFC; **unique ignoring case, across active and removed gyms** (unique index on `lower(name)`) (FR-015) |
| `created_at` | timestamptz | "date added" in the list (FR-016) |
| `removed_at` | timestamptz, nullable | empty = active; set = removed at that time (FR-014) |

- States: **active** ⇄ **removed**. Remove sets `removed_at`; restore clears it. Nothing else
  changes, and a gym is never deleted (the API's role has no `DELETE` on this table).
- Main list: active gyms by name (case-insensitive). Removed list: removed gyms by name.
- Every state change writes a `gym_state_changes` row in the same transaction (FR-021).

## GymStateChange (`gym_state_changes`)

The audit log: one permanent row per gym state change (FR-021).

| Field | Type | Rules |
|-------|------|-------|
| `id` | bigint | primary key, generated in order |
| `gym_id` | uuid | references `gyms(id)`; gyms are never deleted, so this never dangles |
| `changed_by` | uuid | the super-admin's ID. **Not a foreign key**, so the record survives the account's removal |
| `old_state` | text, nullable | `active` or `removed`; empty when the gym was added |
| `new_state` | text | `active` or `removed`; never equal to `old_state` |
| `changed_at` | timestamptz | the time of the change; the same value as the gym's `created_at` or `removed_at` for that change |

- Written only alongside a change: add (none → active), remove (active → removed), restore
  (removed → active). Refused or cancelled changes write nothing.
- Append-only: the API's role may only insert and read rows (R11), so the code can't change or
  delete history.
- Indexed on (`gym_id`, `changed_at`) for reading one gym's history.

## Not stored

- When a super-admin signed in, or what the server commands did (spec: Assumptions).
- Any readable email or address in the session and failure tables.
