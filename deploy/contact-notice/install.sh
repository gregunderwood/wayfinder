#!/usr/bin/env bash
# Usage: install.sh, as root, from the app directory once a release is healthy, as AFTER_RELEASE_COMMAND in nuwa.env.
set -euo pipefail
notice_directory=$(dirname "$(readlink -f "$0")")
# load_nuwa_config reads nuwa.env from here.
host_directory=$PWD/host
# shellcheck source=/dev/null
. "$host_directory/nuwa-config.sh"
load_nuwa_config

settings_file=$HOST_CONFIG_DIRECTORY/contact-notice.env
timer_unit=$SYSTEMD_DIRECTORY/$APP_NAME-contact-notice.timer
service_unit=$SYSTEMD_DIRECTORY/$APP_NAME-contact-notice.service
installed_files=("$settings_file" "$timer_unit" "$service_unit")

# Every file is written in full before any is replaced, so a full disk leaves the installed timer as it was.
main() {
  trap discard_new_files EXIT
  mkdir -p "$HOST_CONFIG_DIRECTORY"
  print_settings >"$settings_file.new"
  render_unit "$notice_directory/systemd/contact-notice.timer" >"$timer_unit.new"
  render_unit "$notice_directory/systemd/contact-notice.service" >"$service_unit.new"
  put_new_files_in_place
  systemctl daemon-reload
  systemctl enable --now "$APP_NAME-contact-notice.timer"
  echo "$APP_NAME-contact-notice.timer is installed."
}

print_settings() {
  printf '%s=%s\n' \
    APP_NAME "$APP_NAME" \
    AWS_REGION "$AWS_REGION" \
    ALERTS_TOPIC_ARN "$ALERTS_TOPIC_ARN" \
    MESSAGES_URL "https://$SITE_DOMAIN/admin/messages" \
    SETTINGS_FILE "$settings_file" \
    SYSTEMD_DIRECTORY "$SYSTEMD_DIRECTORY"
}

put_new_files_in_place() {
  local installed_file
  for installed_file in "${installed_files[@]}"; do
    mv -f "$installed_file.new" "$installed_file"
  done
}

discard_new_files() {
  rm -f "${installed_files[@]/%/.new}"
}

main
