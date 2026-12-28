#!/usr/bin/env bash
# Builds and checks the production stack on this machine (User Story 3), with the temporary
# Mailpit inbox for email. It runs as its own Compose project with throwaway settings, so it never
# touches local development data, and it removes only what it created.
# Needs ports 18080, 18443 and 18025 free.
set -euo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_PROJECT_NAME=nutrition-smoke
settings=$(mktemp)
cat > "$settings" <<SETTINGS
COMPOSE_FILE=compose.yaml:compose.prod.yaml:compose.mailpit.yaml
DOMAIN=localhost
POSTGRES_PASSWORD=$(openssl rand -hex 24)
APP_DB_PASSWORD=$(openssl rand -hex 24)
SMTP_URL=smtp://mailpit:1025
EMAIL_FROM=Nutrition Challenge <no-reply@localhost>
MAILPIT_UI_PORT=18025
HTTP_PORT=18080
HTTPS_PORT=18443
SETTINGS
compose() { docker compose --env-file "$settings" "$@"; }
cleanup() {
  compose --profile tools down --volumes --remove-orphans >/dev/null 2>&1 || true
  rm -f "$settings"
}
trap cleanup EXIT

pass() { echo "ok - $*"; }
fail() {
  echo "FAILED - $*" >&2
  exit 1
}
sql() { compose exec -T postgres psql -U postgres -d nutrition -Atc "$1"; }
# Waits up to 60 seconds for Caddy, which issues its local certificate on first start.
fetch() {
  for _ in $(seq 60); do
    if curl -sk --max-time 5 "$@"; then return; fi
    sleep 1
  done
  return 1
}
deploy() {
  compose build --quiet
  compose run --rm migrate
  compose up -d --wait
}

deploy
pass "builds, migrates and starts"

[ "$(fetch https://localhost:18443/api/v1/health)" = '{"api":"ok","database":"ok"}' ] ||
  fail "health over HTTPS"
pass "health over HTTPS"

page=$(fetch https://localhost:18443/some/page)
grep -q 'id="root"' <<<"$page" || fail "web app served for any page path"
pass "web app served for any page path"

headers=$(fetch -I https://localhost:18443/)
grep -qi '^strict-transport-security:' <<<"$headers" || fail "security headers"
pass "security headers"
# Radix Themes sets inline styles; scripts must stay limited to the site's own files (R17).
grep -qi "^content-security-policy:.*style-src 'self' 'unsafe-inline'" <<<"$headers" ||
  fail "security policy allows inline styles"
grep -qi "^content-security-policy:.*script-src" <<<"$headers" &&
  fail "security policy must not loosen scripts"
pass "security policy allows inline styles, not scripts"

redirect=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' http://localhost:18080/)
# Caddy redirects to the standard HTTPS port; it can't see that the smoke test moved it.
[[ "$redirect" == 30[18]\ https://localhost/ ]] || fail "HTTP redirects to HTTPS (got $redirect)"
pass "HTTP redirects to HTTPS"

ports=$(docker ps --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME" \
  --format '{{.Ports}}' | tr ',' '\n' | grep -o '^ *[^ ]*->' | tr -d ' ' | sort -u | tr '\n' ' ')
expected='0.0.0.0:18080-> 0.0.0.0:18443-> 127.0.0.1:18025-> [::]:18080-> [::]:18443-> '
[ "$ports" = "$expected" ] || fail "published ports (got: $ports)"
pass "only the two web ports public; inbox on 127.0.0.1"

[ "$(compose exec -T api id -u)" != 0 ] || fail "API runs as root"
compose exec -T api printenv DATABASE_ADMIN_URL POSTGRES_PASSWORD >/dev/null &&
  fail "API can see the admin password"
pass "API is not root and has no admin password"

to="smoke-$(openssl rand -hex 6)@example.com"
compose exec -T api node src/cli/send-test-email.ts --to "$to" | grep -q "sent to $to" ||
  fail "test email command"
inbox=$(curl -s "http://127.0.0.1:18025/api/v1/search?query=to:$to")
grep -q '"messages_count":1' <<<"$inbox" || fail "test email in the inbox"
pass "test email delivered to the inbox"

for service in postgres api caddy mailpit; do
  policy=$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$(compose ps -q "$service")")
  [ "$policy" = unless-stopped ] || fail "$service restart policy is '$policy'"
done
pass "every service restarts by itself"

sql 'CREATE TABLE smoke_marker (); INSERT INTO smoke_marker DEFAULT VALUES' >/dev/null
compose restart >/dev/null 2>&1
compose up -d --wait >/dev/null 2>&1
[ "$(sql 'SELECT count(*) FROM smoke_marker')" = 1 ] || fail "data after a restart"
fetch https://localhost:18443/api/v1/health >/dev/null || fail "health after a restart"
pass "data and service survive a restart"

deploy >/dev/null 2>&1
[ "$(sql 'SELECT count(*) FROM smoke_marker')" = 1 ] || fail "data after an update"
pass "data survives an update"

echo "All production stack checks passed."
