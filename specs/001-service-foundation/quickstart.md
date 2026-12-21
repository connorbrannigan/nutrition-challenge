# Quickstart

How to run Nutrition Challenge [on your machine](#part-1-run-it-locally) and
[on an Akamai (Linode) server](#part-2-set-it-up-on-a-server).

> **Status**: Part 1 was followed on a fresh clone, and Part 2 on a new Debian 13 Linode, on
> 2026-12-20. Part 2 used the temporary inbox; sending through a real email provider hasn't been
> tried yet.

## Part 1: Run it locally

### What you need

| Tool | Version | Check |
|------|---------|-------|
| WSL 2 (Debian or Ubuntu) | any current | `wsl -l -v` in a Windows terminal |
| Node.js, with npm | 24 LTS (24.12 or later) | `node -v` |
| Docker, with Compose | Compose v2 or later | `docker compose version` |
| Git | any current | `git --version` |

PostgreSQL 17 and Mailpit run in Docker, so you don't install them.

**Node**: install [nvm](https://github.com/nvm-sh/nvm), then run `nvm install 24`.

**Docker**: use either

- Docker Desktop on Windows, with *Settings → Resources → WSL integration* on for your distro; or
- [Docker Engine](https://docs.docker.com/engine/install/) inside WSL. Then run
  `sudo usermod -aG docker $USER`, run `wsl --shutdown` from a Windows terminal, and reopen WSL.

### First run

```bash
git clone https://github.com/connorbrannigan/nutrition-challenge.git && cd nutrition-challenge
cp .env.example .env      # local settings, ready to use
npm install
npm run db:up             # returns when PostgreSQL and Mailpit are ready
npm run db:migrate        # "Migrations are up to date."
npm run dev               # keeps running; Ctrl+C stops it
```

In your Windows browser, open:

- <http://localhost:5173>: the page says the API and database are working.
- <http://localhost:8025>: Mailpit, the local inbox. It is empty.

In a second terminal, send a test email. It appears in Mailpit and goes nowhere else.

```bash
npm run email:test -- --to someone@example.com
```

### Run the checks

With `npm run db:up` running:

```bash
npm run lint
npm run typecheck
npm run test:coverage     # fails if coverage is below the floor
npm run test:stack        # builds and tests the production setup; needs ports 18080, 18443 and 18025 free
```

The tests create and remove their own databases. Your local data is not touched.

### Stop or reset

```bash
npm run db:down           # stops PostgreSQL and Mailpit, keeps your data
npm run db:reset          # DELETES your local data and starts fresh
```

### If something goes wrong

| Problem | Fix |
|---------|-----|
| `npm install` reports an unsupported engine | Run `nvm install 24`, then `nvm use 24` |
| `permission denied` from Docker | Your user isn't in the `docker` group yet: see **Docker** above |
| Port 5433 is in use | In `.env`, change the port in `POSTGRES_PORT` and both database URLs |
| Port 3000, 5173, 1025 or 8025 is in use | Stop the other program using it |
| Password errors, or data from an older version | `npm run db:reset` (deletes local data) |

## Part 2: Set it up on a server

One Linode runs everything. Only the web server can be reached from the internet:

```text
internet ──HTTPS──▶ Caddy (web app) ──/api──▶ API ──▶ PostgreSQL
```

### 1. Do these first

They can take days:

- **Ask Akamai to allow outgoing email.** Ports 25, 465 and 587 may be blocked on your account.
  Open a support ticket with your name, what the emails are for, how you avoid unwanted email, and
  your sending domain ([what to include](https://techdocs.akamai.com/cloud-computing/docs/send-email)).
  Or choose an email provider that offers another port, such as 2525.
- **Get a domain name.**
- **Open an account with an SMTP provider**, and add the SPF and DKIM records it gives you to your
  domain's DNS, so your emails don't go to spam.

You don't have to wait for email: until it is ready, the server can keep emails in a private inbox
(step 5).

### 2. Create the server

In [Cloud Manager](https://cloud.linode.com):

1. Create a Linode: **Debian 13**, **Shared CPU, 2 GB**, with your SSH public key added.
2. Create a Cloud Firewall and attach it to the Linode. Set the default inbound policy to **Drop**,
   and accept inbound TCP ports **22**, **80** and **443**. Leave outbound on **Accept**.

Use Cloud Firewall rather than `ufw`: Docker's published ports bypass `ufw`.

### 3. Point the domain at it

Add an `A` record for your domain with the Linode's IPv4 address. Don't add an `AAAA` record unless
it points at this Linode too. On the server, these two should print the same address:

```bash
getent ahostsv4 challenge.example.com | head -1
ip -4 -br addr show eth0
```

HTTPS certificates can't be issued until they match.

### 4. Secure it and install Docker

Connect with `ssh root@<server address>`, then update, and turn on automatic security updates
(answer **Yes**):

```bash
apt update && apt full-upgrade -y
apt install -y sudo git curl ca-certificates unattended-upgrades
dpkg-reconfigure -plow unattended-upgrades
```

Create the user you will work as. `~/.ssh/authorized_keys` must hold your public key, or the next
steps lock you out:

```bash
cat ~/.ssh/authorized_keys                       # must not be empty
adduser deploy                                   # choose a strong password; sudo asks for it
usermod -aG sudo deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
install -m 600 -o deploy -g deploy ~/.ssh/authorized_keys /home/deploy/.ssh/
```

**Keep this window open.** In a new one, check that `ssh deploy@<server address>` works and that
`sudo whoami` prints `root`. Only then turn off root and password logins, from the first window:

```bash
printf 'PermitRootLogin no\nPasswordAuthentication no\n' > /etc/ssh/sshd_config.d/00-hardening.conf
sshd -t && systemctl restart ssh
```

From now on, work as `deploy`. Install Docker from
[Docker's own packages](https://docs.docker.com/engine/install/debian/), which include Compose v2:

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
sudo tee /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/debian
Suites: $(. /etc/os-release && echo "$VERSION_CODENAME")
Components: stable
Signed-By: /etc/apt/keyrings/docker.asc
EOF
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker deploy
```

Log out and back in, then check that `docker run --rm hello-world` works. Membership of the
`docker` group is equivalent to root, so guard the `deploy` login.

### 5. Get the code and add your settings

As `deploy`:

```bash
git clone https://github.com/connorbrannigan/nutrition-challenge.git && cd nutrition-challenge
docker compose version                           # v2 or later
cp deploy/.env.example .env && chmod 600 .env
openssl rand -hex 24                             # run once for each database password
nano .env
```

| Setting | Value |
|---------|-------|
| `COMPOSE_FILE` | Leave as it is |
| `DOMAIN` | Your domain, e.g. `challenge.example.com` |
| `POSTGRES_PASSWORD`, `APP_DB_PASSWORD` | Two different values from `openssl` |
| `SMTP_URL` | e.g. `smtps://user:password@smtp.provider.example:465`. Percent-encode special characters in the user name and password |
| `EMAIL_FROM` | A sender address on your domain |

Never commit `.env`. Keep a copy of it in a password manager.

**No email provider yet?** Use the temporary inbox instead: in `.env`, swap in the two commented-out
lines at the bottom (`COMPOSE_FILE` and `SMTP_URL`). Emails then stay on the server, where only you
can read them, through SSH (step 7). Switch to your provider before anyone else uses the service.

### 6. Start it

```bash
docker compose build                             # a few minutes the first time
docker compose run --rm migrate                  # "Migrations are up to date."
docker compose up -d --wait
```

### 7. Check it

```bash
curl https://challenge.example.com/api/v1/health # {"api":"ok","database":"ok"}
docker compose exec api node src/cli/send-test-email.ts --to you@example.com
```

Open `https://challenge.example.com` on your phone: the page says the API and database are working.
The test email should reach your inbox; check the spam folder too.

**Using the temporary inbox?** From your own computer, run
`ssh -L 8025:localhost:8025 deploy@<server address>`, then open <http://localhost:8025> while that
connection stays open. The test email is there.

Reboot once with `sudo reboot`. The page should be back within 3 minutes.

**Create the first super-admin** (feature 002). It asks for the password twice without showing it:

```bash
docker compose exec api node src/cli/super-admin.ts create \
  --first-name <first> --last-name <last> --email <your email>
```

Then open `https://challenge.example.com/super-admin` on your phone and sign in. The same command
resets a password (`reset-password --email <address>`) or removes an account
(`remove --email <address>`); see
[its contract](../002-super-admin/contracts/commands.md).

### 8. Deploy an update

```bash
git pull
docker compose pull postgres                     # newest PostgreSQL 17 security fixes
docker compose build --pull                      # new code, on the newest Node and Caddy images
docker compose run --rm migrate
docker compose up -d --wait
```

Expect a few seconds of downtime. If `migrate` fails, stop there: the old version is still serving
and the data is unchanged.

Run this at least **once a month, even if the code hasn't changed**, to get security fixes. Debian's
automatic updates don't cover what runs inside containers.

**What happens to your data**: it is in a Docker volume on the server's disk, not inside the
PostgreSQL container, so it survives updates, restarts and replaced containers. Only these put it
at risk:

- `docker compose down -v` deletes it. **Never run that on the server.** Without `-v` it is safe.
- A migration that succeeds but does the wrong thing. Going back to older code doesn't undo it.
- Changing PostgreSQL's major version (17 to 18). The new version can't read the old files, so plan
  a dump and restore.
- Losing the server. Only backups stored elsewhere protect against that.

### 9. Look at the logs

```bash
docker compose ps                                # what is running
docker compose logs -f api                       # or caddy, postgres
```

| Problem | Likely cause |
|---------|--------------|
| Browser shows a certificate error | DNS doesn't point at the server yet, or port 80 or 443 is closed: see `docker compose logs caddy` |
| `docker compose build` stops with `Killed`, or exit code 137 | Not enough memory. Add 1 GB of swap (below), then build again |
| Test email times out | Akamai is still blocking the port: see step 1, or use the temporary inbox (step 5) |
| Page says the database is unavailable | See `docker compose logs postgres`. If you changed a password in `.env` after the first start, change it back: the database keeps its original one |

To add 1 GB of swap:

```bash
sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### Before storing real people's data

Backups are not set up yet. They need their own spec, with a tested restore, before participants
use the service.

## Validation

How each user story is shown to be done:

| Story | Automated | By hand |
|-------|-----------|---------|
| US1 Run locally | Health check, page states, test email, migrations, settings checks | Follow Part 1 on a fresh clone and time it (SC-001); view the page at 360 px |
| US2 Prove changes | CI on every push | Push a failing test once and see CI fail |
| US3 Server | `npm run test:stack`: HTTPS, redirect, health, restart, update with data kept, published ports | Follow Part 2 and time it (SC-002); real email; reboot (SC-003); `nmap -Pn -p- <server address>` from another machine shows only 22, 80 and 443 (SC-005) |
