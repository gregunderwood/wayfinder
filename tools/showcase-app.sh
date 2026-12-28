#!/usr/bin/env bash
# Usage: showcase-app.sh start|stop, run by ptah with its PTAH_ variables set, as ptah.config.json says.
# Serves the API and the server-rendered site from PTAH_CHECKOUT, on a throwaway database holding only the seeded projects.
set -euo pipefail

readonly USAGE="Usage: showcase-app.sh start|stop, run by ptah with its PTAH_ variables set"
readonly TOOLS_DIRECTORY=$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")
readonly CHECKOUT=${PTAH_CHECKOUT:?$USAGE}
readonly SERVER_PORT=${PTAH_SERVER_PORT:?$USAGE}
readonly WEB_PORT=${PTAH_WEB_PORT:?$USAGE}
readonly API_URL="http://127.0.0.1:$SERVER_PORT/api"
readonly API_POLL_SECONDS=0.5
readonly DATABASE_PROJECT="wayfinder-showcase-$SERVER_PORT"
readonly DATABASE_READY_TIMEOUT_SECONDS=120
readonly POSTGRES_PORT=5432
readonly STAND_IN_DATABASE_PASSWORD=showcase-only

main() {
  case "${1:-}" in
    start) start_app ;;
    stop) remove_database ;;
    *)
      echo "$USAGE" >&2
      exit 2
      ;;
  esac
}

start_app() {
  trap remove_database EXIT
  cd "$CHECKOUT"
  build_app
  start_empty_database
  configure_api
  node dist/apps/server/main.js migrate:run
  serve_until_either_stops
}

build_app() {
  NX_WORKSPACE_ROOT_PATH=$CHECKOUT NX_DAEMON=false NX_NO_CLOUD=true \
    npx nx run-many -t build -p server,web --parallel=2
}

# An interrupted run can leave its database behind, and its rows would show in the next capture.
start_empty_database() {
  remove_database
  compose_database up -d --wait --wait-timeout "$DATABASE_READY_TIMEOUT_SECONDS" postgres
}

remove_database() {
  compose_database down --volumes
}

# Every setting is given here, because the API fills in a missing one from the checkout's .env.
configure_api() {
  local database_address
  database_address=$(compose_database port postgres "$POSTGRES_PORT")
  export DATABASE_HOST=${database_address%:*}
  export DATABASE_PORT=${database_address##*:}
  export DATABASE_USER=wayfinder
  export DATABASE_NAME=wayfinder
  export DATABASE_PASSWORD=$STAND_IN_DATABASE_PASSWORD
  JWT_SECRET=$(openssl rand -hex 32)
  DATA_ENCRYPTION_KEY=$(openssl rand -hex 32)
  export JWT_SECRET DATA_ENCRYPTION_KEY
}

# The site is ready to photograph only once its pages can read the API; until then they leave the projects out.
serve_until_either_stops() {
  PORT=$SERVER_PORT node dist/apps/server/main.js &
  wait_until_api_answers $!
  PORT=$WEB_PORT API_INTERNAL_URL="$API_URL" node dist/apps/web/server/server.mjs &
  wait -n || true
  fail "the API or the site stopped by itself"
}

wait_until_api_answers() {
  local api_process=$1
  until curl --silent --fail --output /dev/null "$API_URL/projects"; do
    kill -0 "$api_process" 2>/dev/null || fail "the API stopped while starting"
    sleep "$API_POLL_SECONDS"
  done
}

fail() {
  echo "showcase-app: $1" >&2
  exit 1
}

# The compose file needs every variable set, though only postgres runs.
compose_database() {
  WEB_IMAGE=unused API_IMAGE=unused SITE_DOMAIN=unused JWT_SECRET=unused DATA_ENCRYPTION_KEY=unused \
    DATABASE_PASSWORD=$STAND_IN_DATABASE_PASSWORD \
    docker compose --project-name "$DATABASE_PROJECT" --env-file /dev/null \
    --file "$CHECKOUT/docker-compose.yml" --file "$TOOLS_DIRECTORY/showcase-postgres.yml" "$@"
}

main "$@"
