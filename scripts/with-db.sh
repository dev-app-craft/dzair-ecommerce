#!/usr/bin/env bash
# Ensures the local development database is running, then runs the given
# command with DATABASE_URL exported. Used by the package scripts so no .env
# file has to be written into the repository.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
URL="$(bash "$ROOT/scripts/db-up.sh" | tail -n 1)"
URL="${URL#DATABASE_URL=}"
export DATABASE_URL="${DATABASE_URL:-$URL}"
export DIRECT_URL="${DIRECT_URL:-$DATABASE_URL}"

if [ "$#" -eq 0 ]; then
  echo "$DATABASE_URL"
  exit 0
fi

exec "$@"
