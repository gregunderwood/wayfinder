#!/usr/bin/env bash
# Usage: test-contact-notice-install.sh: deploys with nuwa's own scripts and deploy/nuwa.env onto a stand-in host, and
# checks that the contact notice timer follows the release. Starts no containers and touches no systemd.
set -euo pipefail
scripts_directory=$(dirname "$(readlink -f "$0")")
repository_root=$(readlink -f "$scripts_directory/../..")
# shellcheck source=.github/scripts/contact-notice-test-helpers.sh
. "$scripts_directory/contact-notice-test-helpers.sh"

host=$(mktemp -d)
trap 'rm -rf "$host"' EXIT
export PATH=$scripts_directory/fake-containers:$scripts_directory/fake-host:$scripts_directory/fake-aws:$PATH
export FAKE_S3=$host/s3 FAKE_SNS=$host/notices FAKE_SSM=$host/ssm FAKE_SYSTEMCTL_LOG=$host/systemctl.log
export FAKE_PRUNED=$host/pruned
export APP_DIRECTORY=$host/app DATA_DIRECTORY=$host/data
export HOST_CONFIG_DIRECTORY=$host/etc SYSTEMD_DIRECTORY=$host/systemd
unset COMPOSE_FILE WEB_IMAGE API_IMAGE
timer_unit=$SYSTEMD_DIRECTORY/wayfinder-contact-notice.timer
service_unit=$SYSTEMD_DIRECTORY/wayfinder-contact-notice.service
run_log=$host/run.log

main() {
  cd "$repository_root"
  mkdir -p "$DATA_DIRECTORY" "$SYSTEMD_DIRECTORY" "$FAKE_SSM" "$host/state"
  : >"$FAKE_SNS"
  export -f run_timer_once
  export service_unit host run_log

  it_keeps_reloading_caddy_after_a_release
  it_installs_the_timer_with_a_deploy
  it_announces_nothing_when_the_api_prints_something_else
  it_waits_while_a_release_is_running
  it_keeps_the_timer_when_a_release_fails
  it_forgets_a_release_that_was_cut_off
  it_removes_the_timer_after_a_rollback
  it_installs_the_timer_again_with_the_next_deploy
  it_keeps_a_release_whose_timer_cannot_be_installed
  it_keeps_a_working_timer_when_the_disk_is_full
  it_fails_a_release_whose_caddy_cannot_reload
  echo "The contact notice timer follows the release."
}

deploy() {
  REGISTRY=stand-in-registry IMAGE_TAG=$1 NUWA_CONFIG=${2:-deploy/nuwa.env} \
    node_modules/nuwa/host/deploy-to-host.sh >"$host/deploy.log" 2>&1
}

# Runs what the installed service runs, with the environment systemd would give it.
run_timer_once() {
  (
    set -a
    # shellcheck source=/dev/null
    . "$(sed -n 's/^EnvironmentFile=//p' "$service_unit")"
    # shellcheck disable=SC2034 # Exported by set -a, for announce.sh.
    STATE_DIRECTORY=$host/state
    cd "$(sed -n 's/^WorkingDirectory=//p' "$service_unit")"
    "$(sed -n 's/^ExecStart=//p' "$service_unit")"
  ) >"$run_log" 2>&1
}

nuwas_after_release_command() {
  (
    unset AFTER_RELEASE_COMMAND
    # shellcheck disable=SC2030,SC2034 # load_nuwa_config reads it.
    host_directory=$repository_root/node_modules/nuwa/host
    NUWA_CONFIG=$host/nuwa-defaults.env
    echo APP_NAME=wayfinder >"$NUWA_CONFIG"
    # shellcheck source=/dev/null
    . "$host_directory/nuwa-config.sh"
    load_nuwa_config
    echo "$AFTER_RELEASE_COMMAND"
  )
}

it_keeps_reloading_caddy_after_a_release() {
  grep -qF "AFTER_RELEASE_COMMAND=$(nuwas_after_release_command) && " deploy/nuwa.env ||
    fail "deploy/nuwa.env no longer runs nuwa's own after-release command first"
  pass "a release still reloads Caddy first, as nuwa does by default"
}

it_installs_the_timer_with_a_deploy() {
  deploy with-notices || { cat "$host/deploy.log"; fail 'the deploy failed'; }
  grep -qx 'enable --now wayfinder-contact-notice.timer' "$FAKE_SYSTEMCTL_LOG" || fail 'the timer was not enabled'
  if grep -q '@[A-Z_]*@' "$timer_unit" "$service_unit"; then fail 'a unit has an unfilled setting'; fi
  systemd-analyze verify "$timer_unit" "$service_unit" || fail 'systemd refuses the units'
  run_timer_once || { cat "$run_log"; fail 'the installed service failed'; }
  expect_notices 1
  pass "an ordinary deploy installs the timer, and it announces a message"
}

it_announces_nothing_when_the_api_prints_something_else() {
  if FAKE_API_PRINTS='Ada Example wrote to you' run_timer_once; then fail 'the timer did not report what the API printed'; fi
  grep -q 'something other than message ids' "$run_log" || { cat "$run_log"; fail 'the run failed for another reason'; }
  if grep -q 'Ada Example' "$run_log" "$FAKE_SNS"; then fail 'what the API printed got out'; fi
  expect_notices 1
  pass "anything but message ids from the API is neither announced nor logged"
}

it_waits_while_a_release_is_running() {
  FAKE_DURING_RELEASE='run_timer_once' deploy with-notices-too || { cat "$host/deploy.log"; fail 'the deploy failed'; }
  grep -q 'A release is in progress' "$run_log" || { cat "$run_log"; fail 'the timer did not wait for the release'; }
  expect_notices 1
  pass "the timer waits while a release is running"
}

it_keeps_the_timer_when_a_release_fails() {
  if deploy unhealthy "$(config_before_notices)"; then fail 'the unhealthy release went ahead'; fi
  grep -q '^Rolled back: restored' "$host/deploy.log" || { cat "$host/deploy.log"; fail 'the previous release was not restored'; }
  [ -f "$timer_unit" ] || fail 'the timer went, though the release that needs it is still serving'
  run_timer_once || { cat "$run_log"; fail 'the timer no longer works'; }
  expect_notices 2
  pass "a failed release that rolls itself back leaves the timer working"
}

it_forgets_a_release_that_was_cut_off() {
  touch "$APP_DIRECTORY/.env.previous"
  RELEASE_MAX_MINUTES=0 run_timer_once || { cat "$run_log"; fail 'the timer failed'; }
  rm "$APP_DIRECTORY/.env.previous"
  expect_notices 3
  pass "a deploy that was cut off does not silence the timer for good"
}

it_removes_the_timer_after_a_rollback() {
  deploy before-notices "$(config_before_notices)" || { cat "$host/deploy.log"; fail 'the rollback failed'; }
  run_timer_once || { cat "$run_log"; fail 'the timer failed instead of removing itself'; }
  grep -qx 'disable --now wayfinder-contact-notice.timer' "$FAKE_SYSTEMCTL_LOG" || fail 'the timer was not disabled'
  [ ! -e "$timer_unit" ] && [ ! -e "$service_unit" ] || fail 'a unit was left behind'
  [ ! -e "$HOST_CONFIG_DIRECTORY/contact-notice.env" ] || fail 'the settings were left behind'
  expect_notices 3
  pass "rolling back to a release without notices removes the timer, quietly"
}

it_installs_the_timer_again_with_the_next_deploy() {
  deploy with-notices || { cat "$host/deploy.log"; fail 'the deploy failed'; }
  [ -f "$timer_unit" ] || fail 'the timer did not come back'
  pass "the next release that has notices installs the timer again"
}

it_keeps_a_release_whose_timer_cannot_be_installed() {
  rm -f "$FAKE_PRUNED"
  expect_deploy_to_warn FAKE_SYSTEMD_REFUSES=contact-notice
  grep -q 'fake systemctl: refused' "$FAKE_SSM/errors" || fail 'the deploy does not show why'
  [ -e "$FAKE_PRUNED" ] || fail 'the old images were not pruned'
  expect_notices 4
  tail -n 1 "$FAKE_SNS" | grep -q -- '--subject wayfinder contact notices are not installed' || fail 'the email does not say what is wrong'
  pass "a timer that cannot be installed leaves the deploy successful, with a warning and an email"

  expect_deploy_to_warn FAKE_SYSTEMD_REFUSES=contact-notice FAKE_SNS_REFUSES=1
  expect_notices 4
  pass "the deploy still succeeds when that email is refused"
}

expect_deploy_to_warn() {
  # shellcheck disable=SC2163 # Each argument is a whole NAME=value.
  (export "$@" && deploy with-notices) || { cat "$host/deploy.log"; fail 'the live release was reported as failed'; }
  grep -q '^::warning::Email notices are not installed' "$FAKE_SSM/output" || { cat "$host/deploy.log"; fail 'the deploy did not warn'; }
}

# Writing to /dev/full fails as it does on a full disk.
it_keeps_a_working_timer_when_the_disk_is_full() {
  local installed_file notices_before
  deploy with-notices || { cat "$host/deploy.log"; fail 'the deploy failed'; }
  for installed_file in "$HOST_CONFIG_DIRECTORY/contact-notice.env" "$timer_unit" "$service_unit"; do
    cp "$installed_file" "$host/before"
    ln -s /dev/full "$installed_file.new"
    expect_deploy_to_warn FAKE_SNS_REFUSES=1
    cmp -s "$host/before" "$installed_file" || fail "$(basename "$installed_file") was damaged"
    [ ! -L "$installed_file.new" ] || fail 'an unfinished file was left behind'
  done
  notices_before=$(wc -l <"$FAKE_SNS")
  run_timer_once || { cat "$run_log"; fail 'the timer no longer works'; }
  expect_notices "$((notices_before + 1))"
  pass "a full disk leaves the installed timer working"
}

it_fails_a_release_whose_caddy_cannot_reload() {
  if FAKE_CADDY_REFUSES=1 deploy with-notices; then fail 'a refused Caddyfile did not fail the deploy'; fi
  if grep -q 'Email notices are not installed' "$host/deploy.log"; then fail 'it blamed the timer'; fi
  pass "a Caddyfile that cannot be loaded still fails the deploy"
}

config_before_notices() {
  local older_config=$host/nuwa-before-notices.env
  grep -v '^RELEASE_FILES=\|^AFTER_RELEASE_COMMAND=' deploy/nuwa.env >"$older_config"
  echo "$older_config"
}

main
