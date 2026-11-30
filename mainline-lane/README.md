# Mainline build lane (CC 7a2a9776)

A nightly runner on the mac mini that spends unused weekly Claude and ChatGPT capacity on Mainline items, after GT's night build is done. GT keeps first call. Modeled on GT's night build (gt-ims `scripts/night-build/`), which it only reads.

## The queue

A Command Center item runs when it is:
- in a Mainline project (`config.json` `projects`),
- assigned to `mainline-build`, status `approved`,
- with metadata:

| key | required | meaning |
|---|---|---|
| `repo` | yes | a key in `config.json` `repos` (e.g. `afoot`) |
| `decisions` | yes, non-empty | decisions already made |
| `acceptance` | yes, non-empty | what done means |
| `scope`, `out_of_scope` | no | lists |
| `test_command` | when the repo has no `npm test` | the check, e.g. `npx vitest run`, `npm --prefix site/x test` |
| `workdir` | no | subfolder for `npm ci` and the check |
| `strategy_gate` | no | `launch` or `day30`: ChatGPT memo first (effort medium; day30 high) |
| `images` | no | `[{path, brief}]`: ChatGPT makes each image (effort low) before the build |

Example:
```
cc wi create --title "Afoot: Stripe test-mode checkout" --project afoot --assigned-to mainline-build \
  --metadata '{"repo":"afoot","decisions":["$4.99 per case","Stripe test mode only"],"acceptance":["Checkout page renders","vitest passes"]}'
cc wi update --id <id> --status approved
```

Every item needs an owner (`mainline-build`) and a check (its test command). An item without one goes back to `triaged` with a note.

## A night

1. 22:40, launchd starts `run-lane.sh`: lock, reset the runner clone of this repo to origin/main, check the claude sign-in.
2. GT first (read only): wait while GT's lock in `~/Library/Application Support/gt-ops/night-build/` is held, and until GT has run tonight (its `latest.md`). Skip the night if any approved `night-build` item is still queued that GT has not handled tonight. Stop between items if GT starts again.
3. Pacing: a one-turn haiku call prints Claude's `rate_limit_event` (seven-day utilization and reset). Behind pace within 48 h of the reset = surge (8 items); on pace = 3; ahead = 1; past the ceiling (80%, 85% in the last 24 h) = hold. Overage in use or a `rejected` status = hold. No usage event at all = hold (never a guess). During each model run every `rate_limit_event` is watched: `isUsingOverage` true or status `rejected` stops the run at once and the item goes back in the queue; a warning status does not. **The only real guarantee against paid overage is turning extra usage off on the Claude account**; the lane can only react once an event shows it. After each item the build log's own event is checked again. Codex usage comes from the newest `~/.codex/sessions` rollout; its calls stop at 80% (95% in the last 24 h) and 8 a night.
4. Housekeeping: questions waiting more than 14 days expire to `deferred`; `in_progress` leftovers go back to `approved`.
5. Sandbox probe, before the first item: `probe.mjs` runs once through the model's Bash tool (same settings as the builds) and once under the runner's test Seatbelt profile. Each must show a secret read, a write outside the clone, the network, and writes to `.git/config` and `.git/hooks` all blocked. The model also tries its Write tool on a file in the state dir and its Edit tool on a stand-in pristine-repo config; the runner checks on disk that both were refused. If anything fails, nothing is built, the run exits 1 and a CC alert goes to Clay. A dry run always does the Seatbelt half; add `--probe` for the model half. The model's Edit and Write are allowed only inside its working directory (`Edit(./**)`, `Write(./**)`); a bare `Edit`/`Write` let it write anywhere the user can (tested 11/30).
6. Per item: fresh clone from GitHub, `npm ci --ignore-scripts` (clean environment, no CC key), then the install scripts via `npm rebuild` under the test Seatbelt profile; optional ChatGPT memo and images; `claude -p` (opus, sandboxed, no network, 150 turns, 90 min); the runner's own test run under Seatbelt; secret scan; push; `gh pr create`. Never merges. Two failures park an item.
   - After the model run the clone is untrusted. The rule: nothing the model wrote is executed, or has its config read, by an unsandboxed process (`gitsafe.mjs`, `work.mjs`).
     1. First every process with a cwd or open file in the clone or the item's tmp is killed (lsof): a model process that called setsid() escaped the group kill. Then, filesystem only, no git: `.git/config`, `.git/hooks`, `.git/info/exclude` and the files that change how git reads a repo (alternates, info/attributes, grafts, a non-empty worktrees or modules dir, refs/replace) must be unchanged, and a walk of the whole tree must find nothing git could treat as a nested repository: no entry whose name folds to `.git` under git's own HFS/NTFS rules (case, Unicode ignorables, trailing dots and spaces, `git~1`), no file of any name starting with `gitdir:`, no dir with HEAD + objects + refs (any case). Any hit: no git runs, the clone moves to `held/`, Clay gets an alert. The walk also takes a fingerprint of the tree.
     2. The runner's local git on the clone (status, add, commit, rev-parse, commit-tree, bundle) runs under the Seatbelt profile (no network, no secrets, writes only in the clone, the item's tmp and `runs/<run>/out-<id8>`) with `GIT_DIR`/`GIT_WORK_TREE` fixed. It squashes the model's commits into one commit on main and bundles it into `out-<id8>`, which the model's sandbox cannot write. Then the tree is walked again: if it changed since the fingerprint, the item is held. Squashing means the pushed history is one commit whose tree is exactly what was scanned; a secret or workflow added and later removed never leaves the mini.
     3. Everything unsandboxed runs in the pristine repo, a bare clone the runner made from GitHub before the model ran (`runs/<run>/pristine-<id8>.git`): the bundle is opened with O_NOFOLLOW, must be a regular file, and is copied to a runner-only path before `git fetch` (fsck on); then ancestry, diff with `-a` so binary files are scanned too (a scan cut short is held, never passed), gitlinks (held), and the push to `https://github.com/<repo>.git` from `config.json` as the squash SHA, refused if the pristine repo's config, hooks or info changed since its clone. `gh` runs from the run dir. `.ml/result.json` is read only if it is a regular file inside the clone. If the work cannot be taken out (bad bundle, a blob the blob:none clone never had), that is a counted failure: the clone is kept under `held/` and a CC note says why, so it cannot loop.
     Runner git is hermetic everywhere: no system or global config, hooks and fsmonitor off, no submodule recursion, https only, explicit gh credential helper, clean env.
   - A diff that changes `.github/workflows/`, `.github/actions/`, `.gitattributes`, `.gitmodules`, `.claude/`, `.mcp.json`, `.npmrc` or `.husky/`, or adds a gitlink, is held on the mini (`held/<night>-<id8>`, not pushed) and the item goes to `triaged` with a note saying why. A workflow the lane wrote would run with the repo's secrets before review. `.claude/` and `.mcp.json` are loaded by the next night's `claude -p --setting-sources project` outside the sandbox (hooks), and `.npmrc` by the next night's unsandboxed `npm ci`, so those wait for a person too. Changes to `package.json` scripts (`preinstall`, `install`, `postinstall`, `prepare`) are not held: the lane runs `npm ci --ignore-scripts`, and those scripts only ever run in the sandboxed `npm rebuild` and test run. They stay flagged as a dependency-manifest change; a reviewer should not run `npm install` on an unread PR.
   - Every subprocess has a timeout and its own process group, so a timeout or stop kills grandchildren too; when a leader exits, the call ends within 5 s with its real exit code even if a descendant that left the group holds the pipes. The watchdog is a separate process (`watchdog.mjs`): 30 min after the hard stop it kills the run and every child group and writes a FAILED summary, even if run.mjs is stuck in a sync call.
   - Each run, and each item within it, has its own tmp dir (`/private/tmp/mainline-lane-run-XXXXXX`, mkdtemp), used as TMPDIR and in the Seatbelt profiles, removed when done. Runs and items never share or wipe each other's.
7. Report: `latest.md`, one line in `summary.txt` for start-day, `history.jsonl` for the week totals.

Fail loudly: if valid items ran and none produced a PR or a question, the run exits 1 and files a CC alert to Clay. "Done" with nothing committed counts as failed. Items held 3 nights in a row also raise an alert. If the next night starts while an earlier run still holds the lock, run-lane.sh writes a FAILED summary and exits 1.

## Install (not done yet)

```
cd <infrastructure checkout on main>
bash mainline-lane/install-launchd.sh --stage-only   # copies run-lane.sh, writes runner.env (CC key only)
bash mainline-lane/install-launchd.sh                # loads com.mainlineapps.mainline-lane
launchctl kickstart gui/$(id -u)/com.mainlineapps.mainline-lane   # test through launchd, not ssh
```
Remove: `bash mainline-lane/install-launchd.sh --remove`. Dry run any time (no build, no CC writes; it does make the one-turn usage call): `node mainline-lane/run.mjs --runner <clone> --state <dir> --dry-run --no-wait [--probe]`.

`run-lane.sh` is a staged copy: after changing it, re-stage with `bash mainline-lane/install-launchd.sh --stage-only` (no reload needed; the plist did not change). `run.mjs`, `lib.mjs` and the rest are read from the runner clone, reset to origin/main each night.

## ChatGPT helper for day sessions

```
node mainline-lane/codex.mjs image --out public/img --name hero.png "<brief>"   # effort low
node mainline-lane/codex.mjs strategy --out memo.md "<plan>"                   # effort medium
node mainline-lane/codex.mjs strategy --day30 "<results>"                      # effort high
node mainline-lane/codex.mjs usage                                             # weekly usage JSON
```

Tests: `npm run test:mainline-lane`.
