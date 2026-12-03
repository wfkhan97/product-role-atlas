#!/usr/bin/env bash
# An editorial check in CI (.github/workflows/ci.yml): evals/editorial_ci.sh <command...>
#
# The editorial checks (the taxonomy eval, the class picker eval) read the postings, so a data refresh can fail them on
# main with no code changed. On main the command's own exit code stands. On a pull request a failure holds the pull
# request only when the same command passes on the base branch: a failure the base already has is the base's to fix,
# so it is a warning here and the step passes.
set -u

"$@" && exit 0
[ "${GITHUB_EVENT_NAME:-}" = pull_request ] || exit 1

base="${GITHUB_BASE_REF:-main}"
dir="${RUNNER_TEMP:-/tmp}/editorial-base"
if [ ! -d "$dir" ]; then
  git fetch -q --depth 1 origin "$base" && git worktree add -q --detach "$dir" FETCH_HEAD \
    || { echo "::error::$*: failed here, and $base could not be checked out to compare"; exit 1; }
fi
echo "::group::the same check on $base"
(cd "$dir" && "$@")
status=$?
echo "::endgroup::"
if [ "$status" = 0 ]; then
  echo "::error::$*: fails on this pull request and passes on $base"
  exit 1
fi
echo "::warning::$*: fails here and on $base alike, so it is not held against this pull request; the fix belongs on $base"
exit 0
