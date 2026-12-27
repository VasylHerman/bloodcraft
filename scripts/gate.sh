#!/usr/bin/env bash
# Run before every commit.
set -euo pipefail
source "$(dirname "$0")/env.sh"
blood check
blood lint
blood test
scripts/build.sh
pids=()
for t in tests/*.mjs; do node "$t" & pids+=($!); done
fail=0
for p in "${pids[@]}"; do wait "$p" || fail=1; done
[ "$fail" = 0 ] && echo 'gate: ok'
exit "$fail"
