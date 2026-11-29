#!/usr/bin/env bash
# A disposable, socket-only cluster. Never connect to a developer or production DB.
set -euo pipefail
export PATH="$(pg_config --bindir):$PATH"
scratch=$(mktemp -d /tmp/corvus-pg.XXXXXXXX)
trap 'pg_ctl -D "$scratch/data" -m immediate stop >/dev/null 2>&1 || :; rm -rf -- "$scratch"' EXIT
initdb -D "$scratch/data" -U postgres -A trust --no-locale -E UTF8 >/dev/null
pg_ctl -D "$scratch/data" -o "-k $scratch -h ''" -l "$scratch/postgres.log" start >/dev/null
export PGHOST="$scratch" PGDATABASE=postgres PGUSER=postgres
psql -Xq -v ON_ERROR_STOP=1 -f db/001-intake.sql
psql -Xq -v ON_ERROR_STOP=1 <<'SQL'
CREATE ROLE intake_test LOGIN IN ROLE corvus_intake;
CREATE ROLE triage_test LOGIN IN ROLE corvus_triage;
SQL
export DATABASE_URL="postgresql://intake_test@localhost/postgres?host=$scratch"
export TRIAGE_DATABASE_URL="postgresql://triage_test@localhost/postgres?host=$scratch"
export TEST_OWNER_URL="postgresql://postgres@localhost/postgres?host=$scratch"
"$@"
