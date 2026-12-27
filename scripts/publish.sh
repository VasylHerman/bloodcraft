#!/usr/bin/env bash
# Gate, copy web/ to the Mac host, check the public copy.
set -euo pipefail
source "$(dirname "$0")/env.sh"
host="${BLOODCRAFT_HOST:-air@192.168.111.98}"
site="${BLOODCRAFT_SITE:-https://mineblood.prettysolution.com}"
[ -z "$(git status --porcelain)" ] || { echo 'publish: commit first' >&2; exit 1; }
# shared Caddy: report drift, never overwrite
ssh "$host" 'cat .config/caddy/bloodcraft.caddy' | diff deploy/mac/bloodcraft.caddy - ||
  { echo 'publish: caddy config differs on the host' >&2; exit 1; }
scripts/gate.sh
rsync -a --delete --exclude .DS_Store web/ "$host:.local/share/bloodcraft/web/"
fail=0
for f in web/*; do
  curl -fsS --max-time 30 "$site/${f#web/}" | cmp -s "$f" - || { echo "publish: $f differs" >&2; fail=1; }
done
[ "$fail" = 0 ] && echo "publish: $site is $(git rev-parse --short HEAD)"
exit "$fail"
