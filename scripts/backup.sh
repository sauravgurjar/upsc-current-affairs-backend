#!/bin/sh
set -eu
umask 077
file="${1:-upsc-$(date +%Y%m%d%H%M%S).dump}"
set -C
docker compose exec -T postgres pg_dump -U upsc -Fc upsc > "$file"
