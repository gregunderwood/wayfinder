#!/usr/bin/env bash
# Usage: announce.sh, as root, from <app>-contact-notice.service. Emails how many contact messages have arrived, through
# the alerts topic, and marks them announced once the topic accepts the notice. A failed run is retried by the next one.
set -euo pipefail
: "${APP_NAME:?}" "${AWS_REGION:?}" "${ALERTS_TOPIC_ARN:?}" "${MESSAGES_URL:?}"
: "${SETTINGS_FILE:?}" "${SYSTEMD_DIRECTORY:?}" "${STATE_DIRECTORY:?}"

# SSM stops a deploy after 15 minutes, so an older sign of one is left over from a deploy that was cut off.
release_max_minutes=${RELEASE_MAX_MINUTES:-20}
# Long enough that a restore or a restart is not reported as a failure.
failure_alert_after_minutes=15
failure_alert_repeat_minutes=1440
command_timeout_seconds=45
message_id_pattern='[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}'

prepared_notice=$STATE_DIRECTORY/prepared-notice
accepted_notice=$STATE_DIRECTORY/accepted-notice
api_errors=$STATE_DIRECTORY/api-errors
failing_since=$STATE_DIRECTORY/failing-since
failure_alerted=$STATE_DIRECTORY/failure-alerted

main() {
  take_turns
  if is_release_in_progress; then
    echo "A release is in progress; waiting for the next run."
  elif announce_waiting_messages; then
    rm -f "$failing_since" "$failure_alerted"
  elif is_release_in_progress; then
    echo "A release began during this run; waiting for the next one."
  elif release_has_no_notices; then
    remove_timer
  else
    report_failure
    exit 1
  fi
}

take_turns() {
  exec {run_lock}>"$STATE_DIRECTORY/lock"
  flock "$run_lock"
}

# nuwa keeps the previous .env from before a release starts until it is healthy or rolled back.
is_release_in_progress() {
  [ -n "$(find . -maxdepth 1 -name .env.previous -cmin "-$release_max_minutes")" ]
}

# Bash ignores `set -e` in a function called as a condition, so each step says what its failure does.
announce_waiting_messages() {
  : >"$api_errors" || return 1
  mark_accepted_notice || return 1
  run_in_api contact-notice:waiting </dev/null >"$prepared_notice" || return 1
  if [ ! -s "$prepared_notice" ]; then
    echo "No messages to announce now."
    return 0
  fi
  holds_only_message_ids "$prepared_notice" || return 1
  publish_notice "$(wc -l <"$prepared_notice")" || return 1
  mv -f "$prepared_notice" "$accepted_notice" || return 1
  mark_accepted_notice
}

# The accepted notice stays on disk until it is marked, so a failure in between does not announce it again.
mark_accepted_notice() {
  [ -f "$accepted_notice" ] || return 0
  run_in_api contact-notice:announced <"$accepted_notice" >/dev/null || return 1
  rm -f "$accepted_notice"
}

run_in_api() {
  timeout "$command_timeout_seconds" docker compose exec -T api node main.js "$1" 2>>"$api_errors" && return 0
  cat "$api_errors" >&2
  return 1
}

holds_only_message_ids() {
  ! grep -qvxE "$message_id_pattern" "$1" && return 0
  echo "The API printed something other than message ids, so nothing was announced." >&2
  return 1
}

publish_notice() {
  local message_count=$1 arrived="$1 new contact messages"
  [ "$message_count" -ne 1 ] || arrived="1 new contact message"
  publish "$APP_NAME: $arrived" "$arrived. Read at $MESSAGES_URL" || return 1
  echo "Announced $arrived."
}

publish() {
  timeout "$command_timeout_seconds" aws sns publish --region "$AWS_REGION" --topic-arn "$ALERTS_TOPIC_ARN" \
    --subject "$1" --message "$2" >/dev/null
}

# A release from before contact notices runs an API that has no such command.
release_has_no_notices() {
  grep -q 'Unknown command "contact-notice:' "$api_errors"
}

remove_timer() {
  echo "This release has no contact notices, so their timer is removed. The next release that has them installs it again."
  systemctl disable --now "$APP_NAME-contact-notice.timer"
  rm -f "$SYSTEMD_DIRECTORY/$APP_NAME-contact-notice.timer" "$SYSTEMD_DIRECTORY/$APP_NAME-contact-notice.service" \
    "$SETTINGS_FILE" "$failing_since" "$failure_alerted"
  systemctl daemon-reload
}

report_failure() {
  echo "The notice failed; the next run tries again." >&2
  [ -f "$failing_since" ] || touch "$failing_since"
  is_older_than "$failure_alert_after_minutes" "$failing_since" || return 0
  if [ -f "$failure_alerted" ] && ! is_older_than "$failure_alert_repeat_minutes" "$failure_alerted"; then
    return 0
  fi
  if publish "$APP_NAME contact notices are failing" "New contact messages may be waiting without an email. \
Read them at $MESSAGES_URL. On the host, see: journalctl -u $APP_NAME-contact-notice"; then
    touch "$failure_alerted"
  fi
}

is_older_than() {
  [ -n "$(find "$2" -mmin "+$1")" ]
}

main
