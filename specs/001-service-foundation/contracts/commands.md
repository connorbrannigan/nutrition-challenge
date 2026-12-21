# Command Contract: Service Foundation

Every command exits with `0` on success and non-zero on failure, and never prints a password or
connection URL.

## Local, from the repository root

| Command | Does | Requirement |
|---------|------|-------------|
| `npm run db:up` | Starts PostgreSQL and Mailpit; returns once both are ready | FR-009 |
| `npm run db:down` | Stops them and keeps the data | FR-009 |
| `npm run db:reset` | **Deletes local data**, starts again and applies migrations | FR-009 |
| `npm run db:migrate` | Applies pending migrations; safe to repeat | FR-004 |
| `npm run dev` | Starts the API (3000) and web app (5173), reloading on change | FR-011 |
| `npm run email:test -- --to <address>` | Sends a test email | FR-005 |
| `npm run super-admin -- <subcommand>` | Creates, resets or removes a super-admin ([contract](../../002-super-admin/contracts/commands.md)) | 002: FR-004 |
| `npm run lint` | ESLint and Prettier | FR-013 |
| `npm run typecheck` | Type checks every workspace | FR-013 |
| `npm test` | All Jest tests | FR-012 |
| `npm run test:coverage` | The same, with coverage floors | FR-013 |
| `npm run test:stack` | Builds and smoke-tests the production stack, isolated from local data; needs ports 18080, 18443 and 18025 free | US3 |

## Server, from the repository root

| Command | Does | Requirement |
|---------|------|-------------|
| `docker compose pull postgres` | Fetches the newest PostgreSQL 17 image | FR-014 |
| `docker compose build --pull` | Builds the API and web images on the newest base images | FR-014 |
| `docker compose run --rm migrate` | Applies pending migrations | FR-004 |
| `docker compose up -d --wait` | Starts or updates the service | FR-014 |
| `docker compose exec api node src/cli/send-test-email.ts --to <address>` | Sends a test email | FR-005 |
| `docker compose exec api node src/cli/super-admin.ts <subcommand>` | Creates, resets or removes a super-admin | 002: FR-004 |

## Output of the test email command

| Case | Output | Exit code |
|------|--------|-----------|
| Accepted by the mail server | `Test email sent to <address>.` | 0 |
| `--to` missing or not an email address | How to use the command | 1 |
| Setting missing or invalid | The setting's name | 1 |
| Mail server refused or unreachable | Error code and the server's reply; on a timeout, a hint about blocked SMTP ports | 1 |
