#!/bin/sh
# Read-only lookup. Print the absolute worktree and task paths on separate lines.
set -eu
task=${1:?Supply a task number}
case "$task" in
  *[!0-9.]*|.*|*.|*..*) echo "Invalid task number" >&2; exit 1 ;;
esac
scripts=$(cd "$(dirname "$0")" && pwd)
sh "$scripts/check-main.sh" >/dev/null
trees=$(git worktree list --porcelain)
checkout=$(printf '%s\n' "$trees" | awk -v prefix="branch refs/heads/task/$task-" '
  /^worktree / { path = substr($0, 10) }
  index($0, prefix) == 1 { print path; matches++ }
  END { if (matches != 1) exit 1 }
') || {
  echo "Blocked: expected one existing worktree for task $task. Check git worktree list." >&2
  exit 1
}
cd "$checkout"
set -- "$checkout/specs/tasks/Task-$task-"*.md
if [ "$#" -ne 1 ] || [ ! -f "$1" ]; then
  echo "Blocked: expected one task $task spec in $checkout." >&2
  exit 1
fi
sh "$scripts/check-branch.sh" "$task" >/dev/null
printf '%s\n' "$checkout" "$1"
