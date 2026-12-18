# The self-hosted runners on the Mac mini

The refresh workflows' scrape jobs run on the Mac mini for every family named in the repository variable
`REFRESH_SELF_HOSTED` (Settings > Secrets and variables > Actions > Variables), comma-separated. The gate job of each
refresh workflow gives those families' jobs `"runner": ["self-hosted", "macOS"]`; everything else in the workflow
stays, and the build job stays on `ubuntu-latest` (it needs Node 22 and nothing from the Mac). Why: Workday answers
most of a hosted runner's requests with a challenge and fewer from a home address (about three boards in four
challenged on 2026-11-28; a challenged board is skipped, then read from its front end or its sitemap, README
"Scheduled jobs"), and other sites refuse datacenter ranges more often than a residential one.

## What is set now

- **The variable**: `amazon,apple,ashby,avature,bofa_servlet,eightfold,google,greenhouse,gs_graphql,jibe,kpmg,lever,mckinsey,mcloud,meta,oracle_hcm,paradox,phenom,radancy,smartrecruiters,successfactors,talnet,workday,yello`:
  every family of the three workflows but `icims`, which stays on GitHub's runners.
- **The backup rule**: the GitHub-hosted line of each family is kept in the workflows. Taking a family out of the
  variable sends its jobs back to `ubuntu-latest` at the next run; emptying the variable sends every family back.
  Nothing else changes. Do that when the Mac is down for longer than a refresh can wait.
- **Four runners**, so four scrape jobs run at once (one job per runner; a family split in shards runs its shards
  side by side when runners are free):

  | Runner | Folder | Labels |
  |---|---|---|
  | `mac-mini` | `~/actions-runner` | `self-hosted`, `macOS`, `ARM64` |
  | `mac-mini-2` | `~/actions-runner-2` | the same |
  | `mac-mini-3` | `~/actions-runner-3` | the same |
  | `mac-mini-4` | `~/actions-runner-4` | the same |

  Each in the home folder of the macOS user `agents`, with its own `_work/` checkout.
- **Started by launchd as LaunchAgents** (`~/Library/LaunchAgents/actions.runner.wfkhan97-product-role-atlas.mac-mini*.plist`,
  written by `./svc.sh install`). A LaunchAgent runs only while `agents` is logged in: after a reboot the runners
  are offline until that user logs in. Automatic login for `agents` is set (System Settings > Users & Groups) and
  FileVault is off, which automatic login needs; a reboot has not yet shown that the runners come back on their own.
  The Mac must not sleep: `pmset -g` shows `sleep 0` (never) and `autorestart 1` (it starts again after a power
  failure, then waits for the automatic login).
- **Python for `actions/setup-python`**: a Mac runner looks only in `/Users/runner/hostedtoolcache` and installs
  there with `sudo`, which a runner service cannot answer. The folder is owned by `agents` and holds one Python 3.12
  environment, made from Homebrew's `python@3.12`:
  `/Users/runner/hostedtoolcache/Python/3.12.16/arm64` (a venv) and the marker file
  `/Users/runner/hostedtoolcache/Python/3.12.16/arm64.complete`. The jobs' `pip install` goes into it. A Homebrew
  upgrade within 3.12 keeps it working (the venv points at `/opt/homebrew/opt/python@3.12`); a move to another minor
  version means a new folder named for it.

## Adding a runner (GitHub's steps)

1. On GitHub: the repository > Settings > Actions > Runners > New self-hosted runner > macOS, arm64. The page shows
   the download and configure commands with a fresh registration token (it expires in an hour).
2. On the Mac mini, in Terminal, as `agents`, in a new folder (`~/actions-runner-5` for a fifth):

```bash
mkdir -p ~/actions-runner-5 && cd ~/actions-runner-5
# the curl and tar lines from the page (the runner's tarball, its checksum)
./config.sh --url https://github.com/wfkhan97/product-role-atlas --token <from the page> --name mac-mini-5 --labels macOS --unattended
./svc.sh install && ./svc.sh start && ./svc.sh status
```

   Settings > Actions > Runners then shows it Idle. The Python folder above is shared; nothing else to install.
3. A first install on another Mac also needs the Python folder once:

```bash
sudo mkdir -p /Users/runner/hostedtoolcache && sudo chown -R "$USER" /Users/runner
V=$(/opt/homebrew/opt/python@3.12/bin/python3.12 -c 'import platform; print(platform.python_version())')
/opt/homebrew/opt/python@3.12/bin/python3.12 -m venv /Users/runner/hostedtoolcache/Python/$V/arm64
touch /Users/runner/hostedtoolcache/Python/$V/arm64.complete
```

Add a family to `REFRESH_SELF_HOSTED` only while a runner shows Idle: a job whose labels no online runner has waits
in the queue (up to a day) and holds the refresh's build job with it.

## What the runners need from the Mac, and what they do not

- No `.env`: the jobs read the Supabase values from the repository's Actions secrets, on the Mac exactly as on a
  hosted runner. The runners' `_work/` folders are their own checkouts and never see the Mac's `.env` or its clone
  of the repository; a hand run on the Mac does not interfere with a job.
- The network address is the Mac's home address, which is the point.

## When something goes wrong

- A job stays queued with "Waiting for a runner": the runners are offline (the Mac rebooted and `agents` is not
  logged in, the Mac is asleep, or a service stopped: `./svc.sh status`, `./svc.sh start` in each folder), or the
  labels do not match. Any runner registered with the same labels that is offline can also hold a job: remove a
  runner that is gone from Settings > Actions > Runners.
- If the Mac cannot be brought back before the refresh, empty `REFRESH_SELF_HOSTED` (the backup rule above) and
  cancel the waiting run; the next run goes to GitHub's runners.
- The runner updates itself; `./svc.sh stop && ./svc.sh start` after an update that did not restart.
- To remove one: `./svc.sh stop && ./svc.sh uninstall`, then `./config.sh remove --token <a removal token from the
  Runners page>`.

GitHub's reference: Settings > Actions > Runners > the runner's page, and docs.github.com, "Adding self-hosted
runners" and "Configuring the self-hosted runner application as a service".
