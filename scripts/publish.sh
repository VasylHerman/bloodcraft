#!/usr/bin/env bash
# Gate, copy the page and the server to the Mac host, check both in public.
set -euo pipefail
source "$(dirname "$0")/env.sh"
host="${BLOODCRAFT_HOST:-air@192.168.111.98}"
site="${BLOODCRAFT_SITE:-https://mineblood.prettysolution.com}"
[ -z "$(git status --porcelain)" ] || { echo 'publish: commit first' >&2; exit 1; }
# shared Caddy: report drift, never overwrite
ssh "$host" 'cat .config/caddy/bloodcraft.caddy' | diff deploy/mac/bloodcraft.caddy - ||
  { echo 'publish: caddy config differs on the host' >&2; exit 1; }
scripts/gate.sh
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
mkdir "$stage/web"
cp -R deploy/server/. server "$stage/"
cp web/{wasm,commands,names}.js web/game.wasm "$stage/web/"
rsync -a --delete --exclude .DS_Store web/ "$host:.local/share/bloodcraft/web/"
# .env holds the database login and stays there
rsync -rlpc --delete --exclude .env --exclude .DS_Store "$stage/" "$host:.local/share/bloodcraft/server/"
# restarts only when something changed
ssh "$host" 'cd .local/share/bloodcraft/server && export PATH="/usr/local/bin:$PATH" && docker compose up -d --build --wait --quiet-pull' ||
  { echo 'publish: the server did not start' >&2; exit 1; }
fail=0
for f in web/*; do
  curl -fsS --max-time 30 "$site/${f#web/}" | cmp -s "$f" - || { echo "publish: $f differs" >&2; fail=1; }
done
want="$(shasum -a 256 web/game.wasm | cut -c1-16)"
curl -fsS --max-time 30 "$site/api/status" | grep -q "\"ok\":true.*\"version\":\"$want\"" || { echo 'publish: the server is not running this version' >&2; fail=1; }
[ "$fail" = 0 ] && echo "publish: $site is $(git rev-parse --short HEAD)"
exit "$fail"
