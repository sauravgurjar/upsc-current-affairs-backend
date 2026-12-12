#!/bin/sh
set -eu
: "${1:?Provide backup file}"
: "${2:?Provide a fresh destination database name}"
docker compose exec -T postgres createdb -U upsc "$2"
docker compose exec -T postgres pg_restore --exit-on-error --single-transaction --no-owner -U upsc -d "$2" < "$1"
