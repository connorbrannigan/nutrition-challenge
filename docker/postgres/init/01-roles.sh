#!/usr/bin/env bash
# Creates the two application login roles. Runs automatically on the first start of the
# postgres container, and can be run by hand against any server (CI, production):
#   PGHOST=... PGUSER=postgres PGPASSWORD=... APP_DB_PASSWORD=... PLATFORM_DB_PASSWORD=... ./01-roles.sh
# Safe to run more than once: existing roles get their attributes and passwords reset.
set -euo pipefail
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is required}"
: "${PLATFORM_DB_PASSWORD:?PLATFORM_DB_PASSWORD is required}"

psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-${PGUSER:-postgres}}" --dbname "${POSTGRES_DB:-${PGDATABASE:-postgres}}" \
  -v app_pw="$APP_DB_PASSWORD" -v platform_pw="$PLATFORM_DB_PASSWORD" <<'SQL'
SELECT 'CREATE ROLE app_user LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_user') \gexec
SELECT 'CREATE ROLE app_platform LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_platform') \gexec
-- app_user: everything the API normally does; row-level security always applies.
ALTER ROLE app_user WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD :'app_pw';
-- app_platform: only the API's platform/ module; bypasses row-level security.
ALTER ROLE app_platform WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS PASSWORD :'platform_pw';
SQL
