#!/usr/bin/env bash
# Usage: check-nuwa-pins.sh: fails unless every nuwa reference in the workflows names the commit and version package.json installs.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

main() {
  local expected_pin workflow_references mismatched_references
  expected_pin=$(read_package_pin)
  workflow_references=$(list_workflow_references)
  if [ -z "$workflow_references" ]; then
    echo "No workflow calls nuwa, so there is no pin to check." >&2
    exit 1
  fi
  mismatched_references=$(grep -vE "@$expected_pin\$" <<<"$workflow_references" || true)
  if [ -n "$mismatched_references" ]; then
    printf 'package.json installs nuwa @%s, but a workflow calls:\n%s\n' "$expected_pin" "$mismatched_references" >&2
    exit 1
  fi
  echo "Every workflow that calls nuwa pins it @$expected_pin, as package.json does"
}

list_workflow_references() {
  grep -rnioE 'gregunderwood/nuwa/.*' .github/workflows || true
}

read_package_pin() {
  local version commit
  version=$(jq -r '.devDependencies.nuwa | split("#")[1]' package.json)
  commit=$(jq -r '.packages["node_modules/nuwa"].resolved | split("#")[1]' package-lock.json)
  echo "$commit # $version"
}

main
