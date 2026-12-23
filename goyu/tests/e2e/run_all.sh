#!/usr/bin/env bash
# Browser tests for Goyu (headless Chrome via Playwright for Python).
# Usage: from the repo root: bash goyu/tests/e2e/run_all.sh
# Serves the repo root on :8765 and runs every suite against /goyu.html.
set -u
cd "$(dirname "$0")/../../.."
mkdir -p /tmp/goyu-e2e
(curl -s -o /dev/null http://localhost:8765/goyu.html) || { python3 -m http.server 8765 >/dev/null 2>&1 & sleep 2; }
here=goyu/tests/e2e
# cutout.py makes the synthetic photos the upload tests use, so it runs first.
for t in cutout upload_retry flow phase2 polish cal share forward migrate inspiration sync_sim photos aiphoto autodemo swap tour hub dayintro wiggle doors easier family dupes extras video noshoes photocheck layering welcome tidy camera; do
  printf '%-14s ' "$t"; timeout 600 python3 "$here/$t.py" "${@}" 2>&1 | grep -E "^SUMMARY|^FAIL" | tr '\n' ' '; echo
done
printf "%-14s " "tip jar (off)"; timeout 600 python3 "$here/tip.py" off 2>&1 | grep -E "^SUMMARY|^FAIL" | tr "\n" " "; echo
