#!/usr/bin/env bash
# The weekly refreshes' publish of the company boxes' file: pipeline/directory_publish_safe.sh [command...]
#
# Runs `python -m pipeline.company_directory publish` (or the command given, for the test). The step never fails:
# when the publish does, web/data/companies.json goes back to the committed copy (a half-written file never ships),
# summary/directory.txt says so with the end of the error, and the refresh and its pull request go on. The pull
# request's summary prints that file. A publish that succeeds leaves no file.
set -u

file="web/data/companies.json"
note="summary/directory.txt"
mkdir -p summary
rm -f "$note"
[ "$#" -gt 0 ] || set -- python -m pipeline.company_directory publish

out=$("$@" 2>&1)
status=$?
printf '%s\n' "$out"
[ "$status" = 0 ] && exit 0

if git checkout -q -- "$file" 2>/dev/null; then kept="the committed $file is kept, unchanged"
else kept="$file could not be put back from git: look at it before merging"; fi
{
  echo "The company boxes' file was not republished (exit $status): $kept."
  echo "The postings flags in it are those of the last publish. The refresh itself is not affected."
  echo
  printf '%s\n' "$out" | tail -15
} > "$note"
echo "::warning::company directory publish failed (exit $status); $kept"
exit 0
