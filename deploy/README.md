# Deploying to Akamai Connected Cloud (Linode)

One instance runs everything with Docker Compose (research R15):

```text
internet ──443──▶ caddy (TLS, web app, security headers) ──/api──▶ api ──▶ postgres (volume)
```

Only Caddy publishes ports. The API and database are reachable only inside the Compose network.

## 1. Before you start

- **Request the SMTP unblock early.** New Linode accounts have outbound SMTP ports blocked until
  a support ticket is approved (research R11). Alternatively, use a provider that offers SMTP
  on a non-standard port (e.g. 2525).
- **A domain** with an `A` record (and `AAAA` if you use IPv6) pointing at the instance.
- **An SMTP account** from a relay provider, and a sender address on your domain with SPF and
  DKIM set up, so invitations and resets don't land in spam.

## 2. Provision the instance

1. Create a Linode: Ubuntu 24.04 LTS, Shared CPU 2 GB is plenty for one gym (~110 people).
2. Add your SSH key, then on the server:

   ```bash
   apt update && apt upgrade -y
   apt install -y docker.io docker-compose-v2 git s3cmd
   ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443 && ufw enable
   ```

3. Clone the repository to `/opt/nutrition-challenge`.

## 3. Configure secrets

```bash
cd /opt/nutrition-challenge
cp deploy/.env.example deploy/.env
chmod 600 deploy/.env
```

Fill in `deploy/.env`. Generate each database password with `openssl rand -hex 24`. The
passwords go into connection URLs, so keep them URL-safe. `deploy/.env` is git-ignored; never
commit it.

## 4. Start, migrate, create the first orchestrator

```bash
C="docker compose -f deploy/compose.prod.yml --env-file deploy/.env"
$C up -d --build --wait
$C run --rm api node apps/api/dist/db/migrate.js
$C run --rm api node apps/api/dist/cli/create-orchestrator.js --email you@yourgym.com
```

The last command prompts for a name and password; run it in an interactive terminal. Then sign
in at `https://<DOMAIN>` and create the gym (US2).

The database roles (`app_user`, `app_platform`) are created on the first start of the database
volume from `docker/postgres/init/01-roles.sh`. If you change their passwords later, run that
script again against the server (see its header).

## 5. Deploy an update

```bash
cd /opt/nutrition-challenge && git pull
$C up -d --build --wait
$C run --rm api node apps/api/dist/db/migrate.js
```

## 6. Nightly backups

1. Create an Object Storage bucket and access key, then run `s3cmd --configure` (endpoint e.g.
   `us-east-1.linodeobjects.com`).
2. Set `BACKUP_BUCKET` in `deploy/.env` (e.g. `s3://nutrition-backups`) and add a lifecycle
   rule on the bucket to expire old backups (e.g. after 30 days).
3. Add to root's crontab (`crontab -e`):

   ```text
   15 3 * * * /opt/nutrition-challenge/deploy/backup.sh >> /var/log/nutrition-backup.log 2>&1
   ```

Restore into an empty database with
`gunzip -c backup.sql.gz | $C exec -T postgres psql -U postgres -d nutrition`.
Test a restore before the challenge starts.

## Notes

- **One API instance.** The hourly cleanup job runs inside the API process (research R12). If
  you ever run more than one API container, move the cleanup to a single scheduled job first.
- **Logs**: `$C logs -f api`. Request logs contain no personal data or tokens (FR-032).
- **Proxy trust**: the API trusts exactly one proxy hop (Caddy) for client addresses used by
  rate limits. Don't publish the API port, and don't put another proxy in front of Caddy without
  changing `trustProxy` in `apps/api/src/http/app.ts`.
