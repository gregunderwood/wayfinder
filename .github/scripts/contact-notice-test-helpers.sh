# shellcheck shell=bash
# Sourced by the contact notice tests.

pass() {
  echo "ok: $1"
}

fail() {
  echo "FAILED: $1" >&2
  exit 1
}

expect_notices() {
  local sent
  sent=$(wc -l <"$FAKE_SNS")
  [ "$sent" -eq "$1" ] || { cat "$FAKE_SNS"; fail "expected $1 emails so far, got $sent"; }
}

minutes_pass_since() {
  touch -d "$1 minutes ago" "$2"
}
