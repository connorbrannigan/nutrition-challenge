# Quickstart: Super-Admins Manage Gyms

How to check feature 002 works. Setup is unchanged from feature 001's
[local guide](../001-service-foundation/quickstart.md#part-1-run-it-locally) and
[server guide](../001-service-foundation/quickstart.md#part-2-set-it-up-on-a-server). The command
is described in [contracts/commands.md](./contracts/commands.md) and the API in
[openapi.yaml](../../packages/contracts/openapi.yaml).

## Automated checks

```bash
npm run db:up && npm run db:migrate
npm run test:coverage     # includes the 90% floor on apps/api/src/domain
npm run lint && npm run typecheck
```

## Locally, by hand

1. Create a super-admin. It asks for the password twice and doesn't show it. Use one like
   `Correct-Horse-42` (FR-005):

   ```bash
   npm run super-admin -- create --first-name Ada --last-name Lovelace --email ada@example.com
   ```

   Expected: `Super-admin ada@example.com created.` Running it again with `ADA@example.com` is
   refused.

2. `npm run dev`, then open <http://localhost:5173/super-admin> in Windows Chrome with the
   device toolbar at 360 px wide.
3. **Sign in (US1)**: a wrong password and an unknown email show the same message. The right
   details show the gyms page with your name. After 5 wrong passwords for one email, even the
   right one is refused for 15 minutes.
4. **Add gyms (US2)**: with **Add gym** (above the table, at the right), add "Iron Works" and
   "Barbell Club"; each time the window closes, the gym is in the table with today's date under
   its name, **Active** counts it, and "… added." disappears after 5 seconds. Adding
   " iron works " is refused in the window as already used. For pages, add 26 gyms with the
   loop below; the table shows 25, and **Next** shows the rest.

   ```bash
   for i in $(seq -w 1 26); do curl -s -b cookies.txt -H 'content-type: application/json' \
     -d "{\"name\":\"Test Gym $i\"}" http://localhost:5173/api/v1/super-admin/gyms >/dev/null; done
   ```
5. **Remove and restore (US3)**: remove "Barbell Club"; the question shows over its row. Cancel,
   and check it's still listed. Remove it again and confirm; **Active** goes down by one and
   **Removed** up by one, and **Removed** shows it with today's date. Adding "Barbell Club" is
   refused with a suggestion to restore it. Restore it; it's back under **Active**.
   **Audit log (FR-021)**: three records for "Barbell Club" (added, removed, restored), each with
   your ID, and nothing for the cancelled removal:

   ```bash
   docker compose exec postgres psql -U postgres nutrition -c \
     "SELECT g.name, c.old_state, c.new_state, c.changed_at, c.changed_by
        FROM gym_state_changes c JOIN gyms g ON g.id = c.gym_id ORDER BY c.id"
   ```
6. **Your account**: on the sign-in page, **Show** reveals the password and **Hide** masks it.
   Signed in, open **Your account**: change your first name and see it in the header; change your
   email to another super-admin's and see it refused. Change your password: a wrong current
   password is refused, a new one without a number is refused, and a good one works. A second
   browser signed in as you is signed out; this one isn't.
7. **Sign out**: the sign-in page returns, and reloading doesn't sign you back in.
8. **Command, other cases**:

   ```bash
   npm run super-admin -- reset-password --email ada@example.com   # signed-in browser is signed out
   echo 'has spaces in it 1A' | npm run super-admin -- reset-password --email ada@example.com  # refused
   npm run super-admin -- remove --email ada@example.com           # refused: the only super-admin
   ```

## On the server

After the usual update (pull, build, migrate, start: server guide step 8), the same step 7 of the
server guide adds the first super-admin:

```bash
docker compose exec api node src/cli/super-admin.ts create \
  --first-name <first> --last-name <last> --email <your email>
```

Then open `https://<your domain>/super-admin` on your phone, sign in and add a gym. SC-001: from a
freshly deployed server to signed in should take under 5 minutes.
