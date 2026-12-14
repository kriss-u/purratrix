#!/bin/sh
# Runs once, when the Postgres volume is first created: gives Keycloak its own database and role, so a bug in one service cannot read the
# other's tables. An install whose volume predates this script must run the same statements by hand (see docs/deploy.md).
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v kc_password="$KEYCLOAK_DB_PASSWORD" <<'SQL'
CREATE ROLE keycloak LOGIN PASSWORD :'kc_password';
CREATE DATABASE keycloak OWNER keycloak;
REVOKE ALL ON DATABASE keycloak FROM PUBLIC;
SQL
