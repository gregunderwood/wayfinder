#!/usr/bin/env bash
# Usage: test-wrong-key-release.sh, in CI's container job, against a stack that is serving with an admin account.
set -euo pipefail
readonly SITE=https://localhost
readonly REFUSAL='DATA_ENCRYPTION_KEY does not match the stored data'
readonly ADMIN_CREDENTIALS='{"email":"admin@example.com","password":"ci-only-admin-password"}'
readonly CONTACT_MESSAGE='{"name":"Ada Example","email":"ada@example.com","message":"Hello"}'
readonly API_EXIT_TIMEOUT_SECONDS=60
output=$(mktemp)
session=$(mktemp)

main() {
  a_release_with_a_wrong_key_stops_before_the_switch
  the_api_does_not_start_with_a_wrong_key
  the_right_key_starts_beside_one_damaged_message
}

a_release_with_a_wrong_key_stops_before_the_switch() {
  local serving_container
  serving_container=$(docker compose ps -q api)
  if with_wrong_key node_modules/nuwa/host/release.sh ci-wrong-key "$WEB_IMAGE" "$API_IMAGE" >"$output" 2>&1; then
    fail 'the release went ahead'
  fi
  assert_refused_without_secrets
  [ "$(docker compose ps -q api)" = "$serving_container" ] || fail 'the API was replaced'
  [ "$(post auth/login "$ADMIN_CREDENTIALS")" = 204 ] || fail 'sign-in stopped working'
  [ "$(post contact-messages "$CONTACT_MESSAGE")" = 201 ] || fail 'the contact form stopped working'
  [ "$(count_messages true)" = 1 ] || fail 'the message sent afterwards cannot be read'
  report 'A release with a wrong key stops, and the current one still signs in and takes messages.'
}

the_api_does_not_start_with_a_wrong_key() {
  local exit_code=0
  with_wrong_key timeout --foreground "$API_EXIT_TIMEOUT_SECONDS" docker compose run --rm --no-deps -T api >"$output" 2>&1 || exit_code=$?
  [ "$exit_code" = 1 ] || fail "the API ended with $exit_code instead of refusing to start"
  assert_refused_without_secrets
  report 'The API does not start with a wrong key.'
}

the_right_key_starts_beside_one_damaged_message() {
  query "UPDATE contact_messages SET encrypted_name = 'damaged', encrypted_email = 'damaged', encrypted_message = 'damaged'"
  docker compose up -d --wait --force-recreate --no-deps api || fail 'one damaged message stopped the API'
  [ "$(count_messages false)" = 1 ] || fail 'the damaged message is not listed as unreadable'
  query 'DELETE FROM contact_messages'
  echo 'The right key starts beside one damaged message, which is listed as unreadable.'
}

with_wrong_key() {
  env DATA_ENCRYPTION_KEY="$WRONG_DATA_ENCRYPTION_KEY" "$@"
}

assert_refused_without_secrets() {
  local secret
  grep -q "$REFUSAL" "$output" || fail 'the log does not say that the key is wrong'
  for secret in "$DATA_ENCRYPTION_KEY" "$WRONG_DATA_ENCRYPTION_KEY" 'v1:'; do
    if grep -q "$secret" "$output"; then fail 'the log shows a key or a stored value'; fi
  done
}

post() {
  curl -sk -o /dev/null -w '%{http_code}' -b "$session" -c "$session" \
    -H 'Content-Type: application/json' -d "$2" "$SITE/api/$1"
}

count_messages() {
  curl -sk -b "$session" "$SITE/api/admin/contact-messages" |
    jq --argjson isReadable "$1" '[.[] | select(.isReadable == $isReadable)] | length'
}

query() {
  docker compose exec -T postgres psql -U wayfinder -d wayfinder --quiet -c "$1"
}

report() {
  echo "$1 It logged:"
  grep "$REFUSAL" "$output"
}

fail() {
  cat "$output"
  echo "$1"
  exit 1
}

main
