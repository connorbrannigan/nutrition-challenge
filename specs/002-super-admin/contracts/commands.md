# Command Contract: Super-Admin Accounts

The API contract (sign-in, sessions and gyms) is in
[packages/contracts/openapi.yaml](../../../packages/contracts/openapi.yaml). This file covers the
operator's command, the only way to manage super-admin accounts (FR-004, FR-006, FR-007).

## How to run it

| Where | Command |
|-------|---------|
| Local, repository root | `npm run super-admin -- <subcommand> [options]` |
| Server, repository root | `docker compose exec api node src/cli/super-admin.ts <subcommand> [options]` |

The password is never an option. When the terminal is interactive the command asks for it twice
without showing it; otherwise it reads one line from standard input. Every subcommand exits `0` on
success and `1` on failure, and never prints a password or connection URL (FR-005, FR-018).
Passwords follow FR-005: 12 to 128 characters with an uppercase letter, a lowercase letter and a
number; letters, numbers, hyphens and `! @ # $ % ^ & * _ + = . ? , : ; ~` only.

## Subcommands

| Subcommand | Options | Does | Requirement |
|------------|---------|------|-------------|
| `create` | `--first-name <name> --last-name <name> --email <address>` | Creates a super-admin with the password it asks for | FR-001, FR-002, FR-004, FR-005 |
| `reset-password` | `--email <address>` | Sets a new password and ends the account's sessions | FR-005, FR-007 |
| `remove` | `--email <address>` | Removes the account and ends its sessions; refuses the last one | FR-006, FR-013 |

## Output

| Case | Output | Exit |
|------|--------|------|
| `create` succeeds | `Super-admin <email> created.` | 0 |
| `reset-password` succeeds | `Password changed for <email>. Their sessions have ended.` | 0 |
| `remove` succeeds | `Super-admin <email> removed. Their sessions have ended.` | 0 |
| Unknown subcommand, missing option | How to use the command | 1 |
| A name, email or password breaks a rule | Every broken rule, by field name | 1 |
| The two typed passwords differ | `The passwords don't match.` | 1 |
| `create` with an email already used | `A super-admin with that email already exists.` | 1 |
| `reset-password` or `remove` with an unknown email | `No super-admin has that email.` | 1 |
| `remove` of the last super-admin | `This is the only super-admin, so it can't be removed.` | 1 |
| Database unreachable or setting missing | The reason, without values | 1 |

The email in the success lines is the operator's own input echoed back to their terminal; it is
not written to any log.
