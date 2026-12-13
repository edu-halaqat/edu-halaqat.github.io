#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
node --check sanabil-live-v12.js
for test in \
 tests/sanabil-quick-outcomes.cjs \
 tests/sanabil-plan-workflows-20261024.cjs \
 tests/sanabil-plan-circle-dark-regression.cjs \
 tests/sanabil-attendance-duplicate-late.cjs \
 tests/sanabil-attendance-error-contract.cjs \
 tests/sanabil-one-touch.cjs \
 tests/sanabil-scoring.cjs \
 tests/sanabil-background-reads.cjs; do
  node "$test"
done
node tests/verify-agent-save-race.cjs
