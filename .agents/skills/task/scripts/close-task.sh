#!/bin/sh
# Preview by default. Remove only a merged task checkout with disposable or duplicate files.
set -eu
fail() { printf 'Blocked: %s\n' "$*" >&2; exit 1; }

[ "$#" -ge 1 ] && [ "$#" -le 2 ] || fail "usage: close-task.sh <task-number> [--apply]"
task=$1
mode=${2:---dry-run}
case "$task" in ''|*[!0-9.]*|.*|*.|*..*) fail "invalid task number" ;; esac
case "$mode" in --dry-run|--apply) ;; *) fail "expected --dry-run or --apply" ;; esac

[ "$(git symbolic-ref -q HEAD)" = refs/heads/main ] || fail "run from the main checkout"
scripts=$(cd "$(dirname "$0")" && pwd)
if [ "$mode" = --apply ]; then
  history_cli="$(git rev-parse --show-toplevel)/scripts/task-history/cli.mjs"
  close_visit="close-$(date -u +%s)-$$"
  record_close() {
    if ! message=$(node "$history_cli" event "$task" close "$@" 2>&1); then
      printf 'Task history coverage gap: %s\n' "$message" >&2
    fi
  }
  record_close start --visit "$close_visit"
  trap 'status=$?; trap - EXIT; if [ "$status" -ne 0 ]; then
    record_close end --visit "$close_visit" --outcome failed
  fi; exit "$status"' EXIT
fi
trees=$(git worktree list --porcelain)
checkout=$(printf '%s\n' "$trees" | awk -v prefix="branch refs/heads/task/$task-" '
  /^worktree / { path = substr($0, 10) }
  index($0, prefix) == 1 { print path; matches++ }
  END { if (matches != 1) exit 1 }
') || fail "expected exactly one registered worktree for task $task"

ref=$(git -C "$checkout" symbolic-ref -q HEAD)
case "$ref" in "refs/heads/task/$task-"?*) ;; *) fail "task branch changed" ;; esac
tip=$(git -C "$checkout" rev-parse --verify HEAD)
base=$(git rev-parse --verify refs/heads/main)
printf 'Worktree: %s\nBranch: %s\n' "$checkout" "${ref#refs/heads/}"
git merge-base --is-ancestor "$tip" "$base" || fail "the task tip is not in main's history"

if [ "$mode" = --dry-run ]; then
  node "$scripts/close-task-files.mjs" "$checkout" "$base" "$mode"
fi

if [ "$mode" = --dry-run ]; then
  printf 'Ready to close. Rerun with --apply to remove this worktree and its local branch.\n'
  exit 0
fi

[ "$(git rev-parse "$ref")" = "$tip" ] || fail "task tip changed"
[ "$(git rev-parse refs/heads/main)" = "$base" ] || fail "main changed"
if ! message=$(node "$history_cli" observe-merge "$task" --revision "$tip" 2>&1); then
  printf 'Task history coverage gap: %s\n' "$message" >&2
fi
node "$scripts/close-task-files.mjs" "$checkout" "$base" "$mode"
git worktree remove -- "$checkout"
# Delete only the ref we verified, and only if it still has the reviewed tip.
git update-ref -d "$ref" "$tip"
if ! message=$(node "$history_cli" finish-close "$task" --visit "$close_visit" 2>&1); then
  printf 'Task history coverage gap: %s\n' "$message" >&2
fi
printf 'Closed task %s.\n' "$task"
