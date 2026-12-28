#!/usr/bin/env bash
# Usage: check-nuwa-pins.sh: fails unless the deploy workflow calls nuwa at the version and commit package.json installs.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

main() {
  local workflow_pin package_pin
  workflow_pin=$(read_workflow_pin)
  package_pin=$(read_package_pin)
  if [ "$workflow_pin" != "$package_pin" ]; then
    echo "deploy.yml calls nuwa at '$workflow_pin', but package.json installs '$package_pin'." >&2
    exit 1
  fi
  echo "deploy.yml and package.json both pin nuwa at $package_pin"
}

read_workflow_pin() {
  sed -nE 's|^ *uses: gregunderwood/nuwa/[^@]+@([^ ]+) # (.+)$|\2 \1|p' .github/workflows/deploy.yml
}

read_package_pin() {
  local version commit
  version=$(jq -r '.devDependencies.nuwa | split("#")[1]' package.json)
  commit=$(jq -r '.packages["node_modules/nuwa"].resolved | split("#")[1]' package-lock.json)
  echo "$version $commit"
}

main
