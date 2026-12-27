#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/env.sh"
blood build pkg/wasm --emit cdylib --target wasm32-unknown-unknown -o web/game.wasm "$@"
printf 'wasm: %s bytes, %s gzipped\n' "$(wc -c < web/game.wasm | tr -d ' ')" "$(gzip -9 -n -c web/game.wasm | wc -c | tr -d ' ')"
