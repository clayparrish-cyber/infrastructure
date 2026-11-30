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
3. Pacing: a one-turn haiku call prints Claude's `rate_limit_event` (seven-day utilization and reset). Behind pace within 48 h of the reset = surge (8 items); on pace = 3; ahead = 1; past the ceiling (80%, 85% in the last 24 h) = hold. Overage in use = hold. Unreadable = a fixed 2. During each model run every `rate_limit_event` is watched: overage in use stops the run at once and the item goes back in the queue. After each item the build log's own event is checked again. Codex usage comes from the newest `~/.codex/sessions` rollout; its calls stop at 80% (95% in the last 24 h) and 8 a night.
4. Housekeeping: questions waiting more than 14 days expire to `deferred`; `in_progress` leftovers go back to `approved`.
5. Sandbox probe, before the first item: `probe.mjs` runs once through the model's Bash tool (same settings as the builds) and once under the runner's test Seatbelt profile. Each must show a secret read, a write outside the clone, the network, and writes to `.git/config` and `.git/hooks` all blocked. If either fails, nothing is built, the run exits 1 and a CC alert goes to Clay. A dry run always does the Seatbelt half; add `--probe` for the model half.
6. Per item: fresh clone from GitHub, `npm ci --ignore-scripts` (clean environment, no CC key), then the install scripts via `npm rebuild` under the test Seatbelt profile; optional ChatGPT memo and images; `claude -p` (opus, sandboxed, no network, 150 turns, 90 min); the runner's own test run under Seatbelt; secret scan; push; `gh pr create`. Never merges. Two failures park an item.
   - After the model run the clone is untrusted. If `.git/config`, `.git/hooks` or any file that changes how git reads the repo (alternates, info/attributes, grafts, a non-empty worktrees or modules dir, refs/replace) changed, no git runs on it: the clone moves to `held/` and Clay gets an alert.
   - The runner's own git is hermetic (`gitsafe.mjs`): no system or global config, hooks and fsmonitor off, https only, explicit gh credential helper, clean env. The push goes to `https://github.com/<repo>.git` built from `config.json`, as the commit SHA the runner resolved, which must descend from main. `gh` runs outside the clone.
   - A diff that changes `.github/workflows/`, `.github/actions/`, `.gitattributes` or `.gitmodules` is held on the mini (`held/<night>-<id8>`, not pushed) and the item goes to `triaged` with a note saying why: a workflow the lane wrote would run with the repo's secrets before review.
   - Every subprocess has a timeout and its own process group, so a timeout or stop kills grandchildren too. A watchdog kills everything 30 min after the hard stop and writes a FAILED summary.
7. Report: `latest.md`, one line in `summary.txt` for start-day, `history.jsonl` for the week totals.

Fail loudly: if valid items ran and none produced a PR or a question, the run exits 1 and files a CC alert to Clay. "Done" with nothing committed counts as failed. Items held 3 nights in a row also raise an alert. If the next night starts while an earlier run still holds the lock, run-lane.sh writes a FAILED summary and exits 1.

## Install (not done yet)

```
cd <infrastructure checkout on main>
bash mainline-lane/install-launchd.sh --stage-only   # copies run-lane.sh, writes runner.env (CC key only)
bash mainline-lane/install-launchd.sh                # loads com.mainlineapps.mainline-lane
launchctl kickstart gui/$(id -u)/com.mainlineapps.mainline-lane   # test through launchd, not ssh
```
Remove: `bash mainline-lane/install-launchd.sh --remove`. Dry run any time (no build, no CC writes; it does make the one-turn usage call): `node mainline-lane/run.mjs --runner <clone> --state <dir> --dry-run --no-wait [--probe]`. Beside a live lane, also set `MAINLINE_LANE_TMP=<own dir>` so it does not wipe the live run's `/private/tmp/mainline-lane`.

`run-lane.sh` is a staged copy: after changing it, re-stage with `bash mainline-lane/install-launchd.sh --stage-only` (no reload needed; the plist did not change). `run.mjs`, `lib.mjs` and the rest are read from the runner clone, reset to origin/main each night.

## ChatGPT helper for day sessions

```
node mainline-lane/codex.mjs image --out public/img --name hero.png "<brief>"   # effort low
node mainline-lane/codex.mjs strategy --out memo.md "<plan>"                   # effort medium
node mainline-lane/codex.mjs strategy --day30 "<results>"                      # effort high
node mainline-lane/codex.mjs usage                                             # weekly usage JSON
```

Tests: `npm run test:mainline-lane`.
