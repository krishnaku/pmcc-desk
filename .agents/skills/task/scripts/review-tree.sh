#!/bin/sh
# From the task root, use a disposable index. Never stage in the user's index.
# capture <reviewed-path>...  -> HEAD and candidate tree
# verify <HEAD> <tree> [approved-spec-path]... -> HEAD and current tree
set -eu
fail() { echo "Blocked: $*" >&2; exit 1; }

[ -z "${GIT_INDEX_FILE:-}" ] || fail "unexpected alternate index"
prefix=$(git rev-parse --show-prefix)
[ -z "$prefix" ] || fail "run from the task root"
head=$(git rev-parse --verify HEAD)
git diff --cached --quiet "$head" -- || fail "preserve the existing staged changes"
mode=${1:?expected capture or verify}
shift
case "$mode" in
  capture) base=$head ;;
  verify)
    [ "$#" -ge 2 ] || fail "missing reviewed HEAD or tree"
    [ "$head" = "$1" ] || fail "HEAD changed since review"
    base=$2
    [ "$(git rev-parse --verify "$base^{tree}")" = "$base" ] || fail "invalid reviewed tree"
    shift 2
    for path do
      case "$path" in
        specs/*.md) ;;
        *) fail "only approved Markdown specs may differ" ;;
      esac
      case "/$path/" in */../*|*/./*) fail "use literal repository-relative paths" ;; esac
      [ -f "$path" ] && [ ! -L "$path" ] || fail "expected a regular specification file"
    done ;;
  *) fail "expected capture or verify" ;;
esac

tmp=$(mktemp -d)
trap 'rm -f "$tmp/index" "$tmp/index.lock" "$tmp/other"; rmdir "$tmp"' EXIT
export GIT_INDEX_FILE="$tmp/index" GIT_LITERAL_PATHSPECS=1
git read-tree "$base"
if [ "$#" -gt 0 ]; then
  git add -- "$@"
fi
git diff --quiet --ignore-submodules=none -- || fail "unexpected changes outside the supplied paths"
git ls-files --others --exclude-standard -z > "$tmp/other"
[ ! -s "$tmp/other" ] || fail "unexpected untracked files"
git diff --cached --check "$base" --
tree=$(git write-tree)
[ "$(git rev-parse HEAD)" = "$head" ] || fail "HEAD moved during fingerprinting"
printf '%s %s\n' "$head" "$tree"
