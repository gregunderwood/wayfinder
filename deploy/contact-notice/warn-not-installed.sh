#!/usr/bin/env bash
# Usage: warn-not-installed.sh, from the app directory when install.sh failed. Warns in the deploy's output and by email.
set -uo pipefail
host_directory=$PWD/host
publish_timeout_seconds=30

main() {
  echo '::warning::Email notices are not installed, so new contact messages may send no email.' \
    'The release itself is serving. See the error output below.'
  email_warning || echo 'The alerts topic did not accept a warning either.' >&2
}

email_warning() {
  # shellcheck source=/dev/null
  . "$host_directory/nuwa-config.sh" && load_nuwa_config || return 1
  timeout "$publish_timeout_seconds" aws sns publish --region "$AWS_REGION" --topic-arn "$ALERTS_TOPIC_ARN" \
    --subject "$APP_NAME contact notices are not installed" \
    --message "New contact messages may send no email. Read them at https://$SITE_DOMAIN/admin/messages, and see the Deploy run for why." \
    >/dev/null
}

main
