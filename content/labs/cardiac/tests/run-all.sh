#!/usr/bin/env bash
# Phase 8 — Run all validation tests
# Usage: bash tests/run-all.sh
set -e
cd "$(dirname "$0")/.."
PASS=0; FAIL=0

echo "════════════════════════════════════════════════════════════"
echo "  Phase 8 — Validation Suite"
echo "════════════════════════════════════════════════════════════"

run() {
  echo ""
  echo "▶ $1"
  echo "────────────────────────────────────────────────────────────"
  if shift; then
    "$@"
    if [ $? -eq 0 ]; then
      echo "✓ PASSED"
      PASS=$((PASS+1))
    else
      echo "✗ FAILED"
      FAIL=$((FAIL+1))
    fi
  else
    "$@"
    if [ $? -eq 0 ]; then
      echo "✓ PASSED"
      PASS=$((PASS+1))
    else
      echo "✗ FAILED"
      FAIL=$((FAIL+1))
    fi
  fi
}

run "Content validation"    node tests/content.test.mjs
run "Clinical validity"    node tests/clinical-validity.test.mjs
run "View sweep"            python3 tests/views.test.py
run "Accessibility"         python3 tests/a11y.test.py
run "Storage / localStorage" python3 tests/storage.test.py

echo ""
echo "════════════════════════════════════════════════════════════"
echo "  Results: $PASS passed, $FAIL failed"
echo "════════════════════════════════════════════════════════════"
[ $FAIL -eq 0 ] && echo "✅ All validation tests passed." || echo "❌ Some tests failed."
exit $FAIL
