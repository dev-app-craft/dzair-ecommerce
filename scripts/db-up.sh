#!/usr/bin/env bash
# Starts a user-owned PostgreSQL 15 instance for local development and makes
# sure the dzair_dev database exists. No secrets are written to the repository.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PGBIN="${PGBIN:-/usr/lib/postgresql/15/bin}"
PORT="${DZAIR_PG_PORT:-5433}"
DATA="$ROOT/.data/pg"
SOCK="$ROOT/.data/sock"
DB="${DZAIR_PG_DB:-dzair_dev}"

mkdir -p "$ROOT/.data" "$SOCK"

if [ ! -x "$PGBIN/initdb" ]; then
  echo "PostgreSQL 15 binaries not found at $PGBIN" >&2
  exit 1
fi

if [ ! -f "$DATA/PG_VERSION" ]; then
  echo "==> initialising local cluster in .data/pg"
  "$PGBIN/initdb" -D "$DATA" -U "$(id -un)" --auth=trust --encoding=UTF8 --locale=C.UTF-8 >/dev/null
  cat >>"$DATA/postgresql.conf" <<CONF
port = $PORT
listen_addresses = '127.0.0.1'
unix_socket_directories = '$SOCK'
fsync = off
synchronous_commit = off
full_page_writes = off
CONF
fi

if ! "$PGBIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1; then
  echo "==> starting postgres on port $PORT"
  "$PGBIN/pg_ctl" -D "$DATA" -l "$ROOT/.data/pg.log" -w start >/dev/null
else
  echo "==> postgres already running"
fi

if ! "$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U "$(id -un)" -d postgres -tAc \
  "SELECT 1 FROM pg_database WHERE datname = '$DB'" | grep -q 1; then
  echo "==> creating database $DB"
  "$PGBIN/createdb" -h 127.0.0.1 -p "$PORT" -U "$(id -un)" "$DB"
fi

echo "DATABASE_URL=postgresql://$(id -un)@127.0.0.1:$PORT/$DB?schema=public"
