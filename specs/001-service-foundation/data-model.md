# Data Model: Service Foundation

This feature stores no data of its own and creates no tables. Kysely adds two bookkeeping tables
once the first migration exists.

## Health report (FR-002)

Returned by the API, never stored. Defined in [openapi.yaml](../../packages/contracts/openapi.yaml).

| Field | Values | Meaning |
|-------|--------|---------|
| `api` | `ok` | The API answered |
| `database` | `ok`, `unavailable` | Whether a trivial query succeeded within the time limit |

The page shows one of four states:

| State | When |
|-------|------|
| Checking | No answer yet |
| All working | `database` is `ok` |
| Database unavailable | `database` is `unavailable` |
| API unavailable | No answer, or an answer that isn't a health report |

## Settings (FR-007, FR-008)

Each program checks the settings it uses at startup and names any that are missing or invalid,
without showing the value.

| Setting | Used by | Required | Local default |
|---------|---------|----------|---------------|
| `DATABASE_URL` | API | yes | `app_user` on `localhost:5433` |
| `SMTP_URL` | API, test email | yes | `smtp://localhost:1025` |
| `EMAIL_FROM` | API, test email | yes | `Nutrition Challenge <no-reply@localhost>` |
| `DATABASE_ADMIN_URL` | migrations, tests | yes | `postgres` on `localhost:5433` |
| `COMPOSE_FILE` | Docker Compose | yes | `compose.yaml:compose.dev.yaml` |
| `POSTGRES_PASSWORD` | PostgreSQL | yes | local-only value |
| `APP_DB_PASSWORD` | PostgreSQL | yes | local-only value |
| `POSTGRES_PORT` | Docker Compose (local) | no | `5433` |
| `DOMAIN` | Caddy (server) | on the server | not used |
| `MAILPIT_UI_PORT` | Temporary server inbox | no | `8025`; the smoke test uses `18025` |
| `HTTP_PORT`, `HTTPS_PORT` | Caddy | no | `80` and `443`; only the smoke test changes them |

On the server, Compose builds both database URLs from the passwords, so the operator sets only
`COMPOSE_FILE`, `DOMAIN`, the two passwords, `SMTP_URL` and `EMAIL_FROM`.

The API checks the email settings even though it sends nothing yet, so a bad configuration shows
up at startup and not when the first email is due.

## Database roles

| Role | Used by | Rights |
|------|---------|--------|
| `postgres` | migrations, test setup | Superuser |
| `app_user` | API | Log in only; not a superuser, can't bypass row-level security |
