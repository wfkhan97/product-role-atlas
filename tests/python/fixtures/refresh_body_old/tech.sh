{
  echo "Tech role set refresh of $DATE by the refresh-tech workflow: [the run]($RUN_URL). Opened by the job, and merged by it when the set's evals and the blocking checks pass (REFRESH_AUTO_MERGE=off leaves it open); otherwise a draft for the owner. The editorial checks (taxonomy eval, class picker eval) are reported and never hold the postings. The set is not shown until CONFIG.TECH_ENABLED."
  echo
  echo "Evals: $EVALS_OK. Blocking checks in the job: $CHECKS_OK. Editorial checks: $EDITORIAL_OK."
  [ "$EDITORIAL_OK" = success ] || { echo; echo "**The editorial checks failed.** The postings are sound and merge; the hand-written content needs a fix (editorial.txt below), and CI on main fails on it until then."; }
  [ ! -f summary/directory.txt ] || { echo; echo "**The company directory was not republished.** The old web/data/companies.json is kept; the postings are not affected (directory.txt below)."; }
  for name in evals.txt checks.txt editorial.txt directory.txt; do
    [ -f "summary/$name" ] || continue
    echo; echo "<details><summary>$name</summary>"; echo; echo '```'; tail -25 "summary/$name"; echo '```'; echo; echo "</details>"
  done
}
