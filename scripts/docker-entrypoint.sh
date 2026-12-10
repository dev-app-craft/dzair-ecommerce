#!/bin/sh
set -eu

if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
  if [ ! -x ./node_modules/.bin/prisma ]; then
    echo "[entrypoint] RUN_MIGRATIONS=true but the prisma CLI is missing" >&2
    exit 1
  fi
  echo "[entrypoint] applying database migrations"
  ./node_modules/.bin/prisma migrate deploy
fi

exec node server.js
