#!/bin/sh
set -eu

sh "$(dirname "$0")/check-main.sh" >/dev/null

# Run from the assigned checkout. Compare task IDs literally, including dots.
task=${1:?Supply a task number}
branch=$(git symbolic-ref --quiet --short HEAD) || {
  echo "Blocked: no active Git branch in the assigned checkout." >&2
  exit 1
}
case "$branch" in
  "task/$task-"?*) ;;
  *) echo "Blocked: expected task/$task-<slug>, found $branch." >&2; exit 1 ;;
esac
if [ "$#" -gt 1 ] && [ "$branch" != "$2" ]; then
  echo "Blocked: assigned branch is $2, found $branch." >&2
  exit 1
fi
printf '%s\n' "$branch"
