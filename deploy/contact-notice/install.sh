#!/usr/bin/env bash
# Usage: install.sh, as root, from the app directory once a release is healthy, as AFTER_RELEASE_COMMAND in nuwa.env.
set -euo pipefail
notice_directory=$(dirname "$(readlink -f "$0")")
# load_nuwa_config reads nuwa.env from here.
host_directory=$PWD/host
# shellcheck source=/dev/null
. "$host_directory/nuwa-config.sh"
load_nuwa_config

main() {
  write_settings
  install_units
  echo "$APP_NAME-contact-notice.timer is installed."
}

write_settings() {
  mkdir -p "$HOST_CONFIG_DIRECTORY"
  printf '%s=%s\n' \
    APP_NAME "$APP_NAME" \
    AWS_REGION "$AWS_REGION" \
    ALERTS_TOPIC_ARN "$ALERTS_TOPIC_ARN" \
    MESSAGES_URL "https://$SITE_DOMAIN/admin/messages" \
    SETTINGS_FILE "$HOST_CONFIG_DIRECTORY/contact-notice.env" \
    SYSTEMD_DIRECTORY "$SYSTEMD_DIRECTORY" \
    >"$HOST_CONFIG_DIRECTORY/contact-notice.env"
}

install_units() {
  local unit_template
  for unit_template in "$notice_directory"/systemd/*; do
    render_unit "$unit_template" >"$SYSTEMD_DIRECTORY/$APP_NAME-$(basename "$unit_template")"
  done
  systemctl daemon-reload
  systemctl enable --now "$APP_NAME-contact-notice.timer"
}

main
