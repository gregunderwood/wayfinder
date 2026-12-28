#!/usr/bin/env bash
# Usage: compare-infra-with-main.sh [<base commit>]: synthesizes infra/ at the merge base with main and in
# this checkout, and fails if any template or stack setting differs. Reads the pinned AMI, so it needs no AWS access.
set -euo pipefail
repository_root=$(git rev-parse --show-toplevel)
base_commit=$(git -C "$repository_root" rev-parse "${1:-$(git -C "$repository_root" merge-base origin/main HEAD)}")
stack_names=(WayfinderFoundation WayfinderHost WayfinderUptime)

work_directory=$(mktemp -d)
trap 'rm -rf "$work_directory"' EXIT
base_checkout=$work_directory/base

main() {
  export_base_infra
  echo "Comparing infra/ at ${base_commit:0:7} with this checkout at $(git -C "$repository_root" rev-parse --short=7 HEAD)"
  synthesize "$base_checkout/infra" "$work_directory/base.out"
  synthesize "$repository_root/infra" "$work_directory/head.out"
  compare_stacks
}

export_base_infra() {
  mkdir "$base_checkout"
  git -C "$repository_root" archive "$base_commit" infra tsconfig.base.json | tar -x -C "$base_checkout"
  ln -s "$repository_root/node_modules" "$base_checkout/node_modules"
}

synthesize() {
  local infra_directory=$1 output_directory=$2
  if ! (cd "$infra_directory" && "$repository_root/node_modules/.bin/cdk" synth --quiet --no-lookups \
    --output "$output_directory" >"$work_directory/synth.log" 2>&1); then
    cat "$work_directory/synth.log"
    exit 1
  fi
}

compare_stacks() {
  local stack_name differing_stacks=0
  for stack_name in "${stack_names[@]}"; do
    if has_same_template "$stack_name" && has_same_settings "$stack_name"; then
      echo "$stack_name: identical template ($(count_resources "$stack_name") resources), environment and termination protection"
    else
      differing_stacks=$((differing_stacks + 1))
    fi
  done
  [ "$differing_stacks" -eq 0 ]
}

has_same_template() {
  diff_syntheses "$1 template" . "$1.template.json"
}

has_same_settings() {
  diff_syntheses "$1 settings" \
    ".artifacts[\"$1\"] | {environment, displayName, terminationProtection: .properties.terminationProtection, stackName: .properties.stackName}" \
    manifest.json
}

diff_syntheses() {
  local subject=$1 query=$2 file_name=$3
  diff -u --label "base: $subject" --label "head: $subject" \
    <(jq -S "$query" "$work_directory/base.out/$file_name") \
    <(jq -S "$query" "$work_directory/head.out/$file_name")
}

count_resources() {
  jq '.Resources | length' "$work_directory/head.out/$1.template.json"
}

main
