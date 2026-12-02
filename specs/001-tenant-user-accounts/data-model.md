# Data Model: Gym Tenants and User Accounts

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md) | **Date**: 2026-11-30

PostgreSQL 17. All ids are UUIDs. All times are `timestamptz` in UTC. "Gym-owned" tables carry
`gym_id` and are protected by row-level security (RLS) as described in research R7.

## Overview

```mermaid
erDiagram
    GYM ||--o{ MEMBERSHIP : has
    PERSON ||--o{ MEMBERSHIP : holds
    GYM ||--o{ INVITATION : issues
    GYM ||--o| JOIN_LINK : "has at most one active"
    GYM ||--o{ JOIN_REQUEST : receives
    PERSON ||--o{ JOIN_REQUEST : makes
    PERSON ||--o{ SESSION : "signs in with"
    PERSON ||--o{ EMAIL_TOKEN : "is sent"
```

## Entities

### Gym (`gyms`) — tenant root

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| name | text | required, 1–100 chars, unique case-insensitively (FR-001) |
| status | enum `active` \| `inactive` | default `active` (FR-001, FR-005) |
| created_at, updated_at | timestamptz | |

**State**: `active` ⇄ `inactive` (orchestrator only, FR-003). Inactive gyms block all member
access but keep data (FR-005). Not RLS-protected; read and written only through the `platform`
module (orchestrators) and through membership lookups.

### Person (`people`) — account and profile (global, not gym-owned)

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| email | citext | required, unique, case-insensitive (Edge Cases), valid email format, max 254 |
| first_name | text | required, 1–100 chars after trimming (FR-029) |
| last_name | text | required, 1–100 chars after trimming (FR-029) |
| password_hash | text | argon2id hash (research R8); never returned by the API |
| email_confirmed_at | timestamptz | null until confirmed (sign-up link, or completing a password reset); unconfirmed accounts cannot sign in |
| is_orchestrator | boolean | default false (FR-006) |
| last_gym_id | uuid → gyms | nullable; gym used most recently (FR-020); set null on membership end |
| signup_source | enum `invitation` \| `join_link` \| `bootstrap` | drives FR-045 cleanup |
| created_at, updated_at | timestamptz | |

The profile (FR-027, FR-028) is exactly `first_name`, `last_name`, `email` on this row; there is no
separate profile table. RLS: a person can read and update only their own row (`id =
app.person_id`), except that admins can read the profile columns of people who have a
membership or pending join request in the current gym (FR-031). Orchestrators never read
profile columns through the API (FR-008).

**Invariants**

- At least one person with `is_orchestrator = true` must exist (FR-013); enforced in the service
  layer inside a transaction with a row lock.
- Unconfirmed accounts with `signup_source = join_link` older than 7 days are deleted by the
  hourly job, cascading to their join requests (FR-045).
- Accounts created by accepting an invitation are confirmed on creation (the invitation link
  proves the email).

### Membership (`memberships`) — gym-owned

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| gym_id | uuid → gyms | required; RLS key |
| person_id | uuid → people | required; cascade delete with person (FR-033) |
| role | enum `admin` \| `participant` | required (FR-006, FR-007) |
| created_at, updated_at | timestamptz | |

**Constraints**: unique (`gym_id`, `person_id`) — one role per gym.

**Invariants** (service layer, in a transaction locking the gym's admin memberships):

- Once a gym has an admin, it always keeps ≥ 1 (FR-012); a new gym has none until its first
  admin accepts the invitation (FR-004, FR-010). Blocks: demoting or removing the last admin,
  deleting the account of a gym's only admin (FR-034).
- Admins cannot remove themselves; participants can leave (FR-044).
- RLS: rows visible when `gym_id = app.gym_id`, or when `person_id = app.person_id` (so people
  can list their own gyms).

### Invitation (`invitations`) — gym-owned

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| gym_id | uuid → gyms | required; RLS key |
| email | citext | required; invitee address |
| role | enum `admin` \| `participant` | required |
| token_hash | bytea | SHA-256 of a random 256-bit token; unique |
| invited_by | uuid → people | nullable (null when created by an orchestrator: new gym, FR-004, or re-invite, FR-046) |
| status | enum `pending` \| `accepted` \| `declined` \| `revoked` | default `pending` |
| expires_at | timestamptz | created_at + 7 days (FR-011) |
| created_at, responded_at | timestamptz | |

**Constraints**: at most one `pending` invitation per (`gym_id`, `email`) (partial unique index).

**State transitions**

```text
pending ──accept──▶ accepted   (creates membership; FR-010 requires invitee action)
pending ──decline─▶ declined
pending ──revoke──▶ revoked    (admin)
pending ──resend──▶ pending    (new token, new expires_at; old token stops working)
pending + expired  = treated as expired; admin may resend (FR-011)
```

Before acceptance the gym's admins see only the email and status — never the invitee's profile,
even if an account exists (FR-010).

### Join link (`join_links`) — gym-owned

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| gym_id | uuid → gyms | required; RLS key |
| token_hash | bytea | SHA-256 of a random 256-bit token; unique (FR-042) |
| created_by | uuid → people | |
| created_at | timestamptz | |
| disabled_at | timestamptz | null while active |

**Constraints**: at most one row per gym with `disabled_at IS NULL` (partial unique index,
FR-036). Replacing = disable current + insert new in one transaction. The plain token is shown to
admins only when created; afterwards admins can replace it to get a new one.

### Join request (`join_requests`) — gym-owned

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| gym_id | uuid → gyms | required; RLS key |
| person_id | uuid → people | required; cascade delete with person |
| status | enum `pending` \| `approved` \| `rejected` | default `pending` |
| decided_by | uuid → people | nullable |
| created_at, decided_at | timestamptz | |

**Constraints**: at most one `pending` request per (`gym_id`, `person_id`) (partial unique index,
FR-041). A request cannot be created if a membership already exists (service check, FR-041).

**State transitions**

```text
pending ──approve──▶ approved   (creates participant membership; emails requester, FR-039)
pending ──reject───▶ rejected   (no email; shown in app at next sign-in, FR-039)
rejected → person may create a new pending request (Edge Cases)
```

Pending requests from unconfirmed accounts are hidden from admins (Edge Cases).

### Session (`sessions`) — person-owned

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| person_id | uuid → people | required; cascade delete |
| token_hash | bytea | SHA-256 of the cookie token; unique |
| created_at | timestamptz | absolute expiry = created_at + 30 days (FR-018) |
| last_seen_at | timestamptz | idle expiry = last_seen_at + 7 days (FR-018); updated at most once per minute |

### Email token (`email_tokens`) — person-owned

One table for single-use emailed links that belong to an existing person.

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| person_id | uuid → people | required; cascade delete |
| purpose | enum `password_reset` \| `email_confirmation` \| `email_change` | |
| token_hash | bytea | unique |
| new_email | citext | only for `email_change` (FR-030) |
| expires_at | timestamptz | reset: +1 hour (FR-023); confirmation/change: +24 hours |
| used_at | timestamptz | single use |
| created_at | timestamptz | |

Issuing a new token of the same purpose invalidates earlier unused ones for that person.

### Sign-in and reset attempts (`auth_attempts`) — security counters

| Field | Type | Rules |
|-------|------|-------|
| id | bigint | PK |
| kind | enum `sign_in_failure` \| `reset_request` | |
| email | citext | the email typed in (may not match an account) |
| created_at | timestamptz | |

Used for per-account limits: 5 failed sign-ins in 15 minutes → 15-minute block (FR-017); 3 reset
requests per email per hour (FR-025). Rows older than 24 hours are purged by the hourly job.
Per-source (IP) limits are handled in memory (research R10).

## Deletion behaviour

| Action | Effect |
|--------|--------|
| Delete own account (FR-033) | Deletes person → cascades memberships, join requests, sessions, email tokens. Pending invitations to that email are revoked. Blocked if the only admin of any active gym (FR-034). |
| Remove member / leave gym (FR-009, FR-044) | Deletes the membership only. Leaving clears the person's `last_gym_id` if it pointed at that gym; after a removal by an admin (who cannot write another person's row under RLS), `Me` simply ignores a `last_gym_id` that is no longer one of the person's gyms. |
| Deactivate gym (FR-005) | No deletion; status change only. |
| Unconfirmed join-link account > 7 days (FR-045) | Deletes person and its pending request. |

## RLS settings (per request transaction)

| Setting | Set from | Used by |
|---------|----------|---------|
| `app.person_id` | the signed-in session | people, sessions, email_tokens, own memberships and join requests |
| `app.gym_id` | the `{gymId}` path parameter, after membership check | memberships, invitations, join_links, join_requests, admin profile reads |
