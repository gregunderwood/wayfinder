#!/usr/bin/env bash
# Usage: [API_IMAGE=<image>] test-contact-notice.sh: runs the host's announce.sh against the real API and Postgres, in a
# Compose project of its own with no published ports, and a stand-in alerts topic. Builds the API image when none is named.
set -euo pipefail
scripts_directory=$(dirname "$(readlink -f "$0")")
repository_root=$(readlink -f "$scripts_directory/../..")
# shellcheck source=.github/scripts/contact-notice-test-helpers.sh
. "$scripts_directory/contact-notice-test-helpers.sh"

current_image=${API_IMAGE:-wayfinder-api:contact-notice-test}
image_before_notices=wayfinder-api:before-contact-notices
sender_name='Ada Example'
sender_email=ada@example.com
sender_message='Could you build a booking app for our hall?'
messages_url=https://site.example/admin/messages

host=$(mktemp -d)
export PATH=$scripts_directory/fake-host:$scripts_directory/fake-aws:$PATH
export FAKE_SNS=$host/notices FAKE_SYSTEMCTL_LOG=$host/systemctl.log
export APP_NAME=wayfinder AWS_REGION=ca-central-1 ALERTS_TOPIC_ARN=stand-in-topic MESSAGES_URL=$messages_url
export STATE_DIRECTORY=$host/state SYSTEMD_DIRECTORY=$host/systemd SETTINGS_FILE=$host/contact-notice.env
export COMPOSE_PROJECT_NAME=wayfinder-contact-notice-test COMPOSE_FILE=docker-compose.yml
run_log=$host/run.log
every_run_log=$host/every-run.log
senders=0

main() {
  trap clean_up EXIT
  prepare_host
  start_api "$current_image"

  it_announces_two_messages_once
  it_does_not_repeat_a_notice_it_could_not_mark
  it_leaves_a_release_alone
  it_holds_back_a_flood
  it_takes_turns
  it_reports_an_api_that_stays_down_once
  it_reveals_nothing_about_the_senders
  it_removes_the_timer_when_the_release_has_no_notices
  echo "Contact notices are sent once, retried and private."
}

prepare_host() {
  mkdir -p "$STATE_DIRECTORY" "$SYSTEMD_DIRECTORY"
  : >"$FAKE_SNS"
  touch "$SYSTEMD_DIRECTORY/wayfinder-contact-notice.timer" "$SYSTEMD_DIRECTORY/wayfinder-contact-notice.service" "$SETTINGS_FILE"
  cp "$repository_root/docker-compose.yml" "$host/"
  if [ -z "${API_IMAGE:-}" ]; then
    docker build --quiet -f "$repository_root/Dockerfile.server" -t "$current_image" "$repository_root" >/dev/null
  fi
  build_release_before_notices
  cd "$host"
}

# The command goes by a name the API does not know, which is how a release from before it answers.
build_release_before_notices() {
  docker build --quiet -t "$image_before_notices" - >/dev/null <<DOCKERFILE
FROM $current_image
USER root
RUN sed -i 's/contact-notice:/never-a-command:/g' main.js
USER node
DOCKERFILE
}

start_api() {
  cat >.env <<ENV
API_IMAGE=$1
WEB_IMAGE=unused
SITE_DOMAIN=unused
DATABASE_PASSWORD=test-only
JWT_SECRET=test-only-jwt-secret-at-least-32-characters
DATA_ENCRYPTION_KEY=000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f
ENV
  unset API_IMAGE WEB_IMAGE SITE_DOMAIN DATABASE_PASSWORD JWT_SECRET DATA_ENCRYPTION_KEY
  docker compose up -d --wait --quiet-pull postgres 2>>"$host/compose.log"
  docker compose run --rm -T api node main.js migrate:run >>"$host/compose.log" 2>&1
  docker compose up -d --wait api 2>>"$host/compose.log" || { cat "$host/compose.log"; fail 'the API did not start'; }
}

clean_up() {
  docker compose logs >"$host/containers.log" 2>&1 || true
  docker compose down --volumes >/dev/null 2>&1 || true
  docker image rm "$image_before_notices" >/dev/null 2>&1 || true
  rm -rf "$host"
}

# Each comes from a visitor of its own, so the form's rate limit stays out of the way.
receive_message() {
  senders=$((senders + 1))
  docker compose exec -T api node -e '
    const [name, email, message, visitor] = process.argv.slice(1);
    fetch("http://localhost:3000/api/contact-messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": visitor },
      body: JSON.stringify({ name, email, message }),
    }).then((response) => process.exit(response.status === 201 ? 0 : 1));
  ' "$sender_name" "$sender_email" "$sender_message" "192.0.2.$senders" || fail 'the API refused a message'
}

run_timer_once() {
  local exit_code=0
  "$repository_root/deploy/contact-notice/announce.sh" >"$run_log" 2>&1 || exit_code=$?
  cat "$run_log" >>"$every_run_log"
  return "$exit_code"
}

expect_run_to_succeed() {
  run_timer_once || { cat "$run_log"; fail 'the run failed'; }
}

expect_run_to_fail() {
  if run_timer_once; then cat "$run_log"; fail 'the run did not report its failure'; fi
}

query_database() {
  docker compose exec -T postgres psql -U wayfinder -d wayfinder -tAc "$1"
}

count_waiting() {
  query_database 'SELECT count(*) FROM contact_messages WHERE announced_at IS NULL'
}

expect_waiting() {
  local waiting
  waiting=$(count_waiting)
  [ "$waiting" -eq "$1" ] || fail "expected $1 messages still waiting, got $waiting"
}

expect_last_notice() {
  local expected="sns publish --region ca-central-1 --topic-arn stand-in-topic --subject $1 --message $2"
  [ "$(tail -n 1 "$FAKE_SNS")" = "$expected" ] || { cat "$FAKE_SNS"; fail 'the email does not read as expected'; }
}

it_announces_two_messages_once() {
  receive_message
  receive_message
  FAKE_SNS_REFUSES=1 expect_run_to_fail
  expect_notices 0
  expect_waiting 2
  pass "a refused notice fails the run and leaves both messages waiting"

  expect_run_to_succeed
  expect_notices 1
  expect_waiting 0
  expect_last_notice 'wayfinder: 2 new contact messages' "2 new contact messages. Read at $messages_url"
  pass "the next run sends one email for both: $(tail -n 1 "$FAKE_SNS" | sed 's/.*--message //')"

  expect_run_to_succeed
  expect_notices 1
  pass "a further run sends nothing"
}

it_does_not_repeat_a_notice_it_could_not_mark() {
  receive_message
  FAKE_SNS_ONCE_ACCEPTED='docker compose stop api 2>/dev/null' expect_run_to_fail
  expect_notices 2
  expect_waiting 1
  docker compose start --wait api 2>/dev/null
  expect_run_to_succeed
  expect_notices 2
  expect_waiting 0
  expect_last_notice 'wayfinder: 1 new contact message' "1 new contact message. Read at $messages_url"
  pass "a notice accepted just before the API stopped is marked later, not sent again"
}

it_leaves_a_release_alone() {
  receive_message
  touch .env.previous
  expect_run_to_succeed
  expect_notices 2
  expect_waiting 1
  rm .env.previous
  expect_run_to_succeed
  expect_notices 3
  pass "a run during a release does nothing, and the message is announced after it"
}

it_holds_back_a_flood() {
  for _ in 1 2 3 4 5; do receive_message; done
  expect_run_to_succeed
  expect_notices 3
  expect_waiting 5
  query_database "UPDATE contact_messages SET announced_at = announced_at - interval '1 hour'" >/dev/null
  expect_run_to_succeed
  expect_notices 4
  expect_waiting 0
  expect_last_notice 'wayfinder: 5 new contact messages' "5 new contact messages. Read at $messages_url"
  pass "after three emails in an hour the rest wait, then go out as one"
}

# Without turns, the second run would find the message still unmarked while the first is sending.
it_takes_turns() {
  local first_run
  receive_message
  FAKE_SNS_ONCE_ACCEPTED="touch '$host/accepted'; sleep 5" "$repository_root/deploy/contact-notice/announce.sh" \
    >>"$every_run_log" 2>&1 &
  first_run=$!
  until [ -e "$host/accepted" ]; do
    kill -0 "$first_run" || fail 'the first run stopped before sending'
    sleep 0.1
  done
  expect_run_to_succeed
  wait "$first_run" || fail 'the first run failed'
  expect_notices 5
  expect_waiting 0
  pass "a run started during another waits its turn, and the message is announced once"
}

it_reports_an_api_that_stays_down_once() {
  docker compose stop api 2>/dev/null
  expect_run_to_fail
  expect_notices 5
  minutes_pass_since 16 "$STATE_DIRECTORY/failing-since"
  FAKE_SNS_REFUSES=1 expect_run_to_fail
  expect_run_to_fail
  expect_notices 6
  tail -n 1 "$FAKE_SNS" | grep -q -- '--subject wayfinder contact notices are failing' || fail 'the email does not say what is wrong'
  expect_run_to_fail
  expect_notices 6
  docker compose start --wait api 2>/dev/null
  expect_run_to_succeed
  [ ! -e "$STATE_DIRECTORY/failing-since" ] || fail 'it still counts as failing'
  pass "an API that is down for 15 minutes leads to one email saying so"
}

it_reveals_nothing_about_the_senders() {
  local typed
  docker compose logs >"$host/containers.log" 2>&1
  for typed in "$sender_name" "$sender_email" "$sender_message"; do
    if grep -qF "$typed" "$FAKE_SNS" "$every_run_log" "$host/containers.log"; then
      fail 'something a sender typed got out'
    fi
  done
  pass "no email, command line or log holds anything a sender typed"
}

it_removes_the_timer_when_the_release_has_no_notices() {
  start_api "$image_before_notices"
  expect_run_to_succeed
  grep -qx 'disable --now wayfinder-contact-notice.timer' "$FAKE_SYSTEMCTL_LOG" || fail 'the timer was not disabled'
  [ -z "$(ls "$SYSTEMD_DIRECTORY")" ] || fail 'a unit was left behind'
  pass "after a rollback to a release without notices, the timer removes itself"
}

main
