#!/bin/sh
set -eu
make test
node tests/calc.mjs
tmp=$(mktemp -d)
BRANCH_DB="$tmp/test.sqlite" python3 server.py >"$tmp/server.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -rf "$tmp"' EXIT
sleep 1
kill -0 "$pid"
python3 tests/browser.py
