#!/bin/sh
set -eu

# Check main even when invoked from a linked task worktree.
worktrees=$(git worktree list --porcelain)
main=$(printf '%s\n' "$worktrees" | awk '
  /^worktree / { path = substr($0, 10) }
  $0 == "branch refs/heads/main" { print path }
')
if [ -z "$main" ] || [ "$(git -C "$main" symbolic-ref -q HEAD)" != refs/heads/main ]; then
  echo "Blocked: main must be checked out in a single accessible worktree." >&2
  exit 1
fi
base=$(git -C "$main" rev-parse --verify 'HEAD^{commit}')
changes=$(git --no-optional-locks -C "$main" status --porcelain=v1 --untracked-files=all --ignore-submodules=none)
if [ -n "$changes" ]; then
  echo "Blocked: main has uncommitted changes in $main" >&2
  printf '%s\n' "$changes" >&2
  exit 1
fi
printf '%s\n' "$base"
