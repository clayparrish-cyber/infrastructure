#!/bin/bash
# Mainline build lane (CC 7a2a9776): the launchd entry point on the mini.
# Installed by mainline-lane/install-launchd.sh to
#   ~/Library/Application Support/mainline-lane/run-lane.sh
# and fired by com.mainlineapps.mainline-lane nightly at 22:40, after GT's 22:30 night build
# takes its lock. run.mjs waits for GT to finish (read only) before it builds anything.
#
#   run-lane.sh                 # tonight
#   run-lane.sh --item <id8>    # one item
#   run-lane.sh --dry-run       # gates, pacing and queue only
#
# A launchd job cannot read the Lexar volume, so this runs a clone of the infrastructure repo on
# the internal disk, reset to origin/main every run (reviewed code only).
set -uo pipefail

STATE="$HOME/Library/Application Support/mainline-lane"
RUNNER="$STATE/runner"
REPO_URL="https://github.com/clayparrish-cyber/infrastructure.git"
LOG_DIR="$HOME/Library/Logs/mainline-lane"
mkdir -p "$LOG_DIR" "$STATE/runs" "$STATE/work"
LOG="$LOG_DIR/$(date +%Y-%m-%d).log"
log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG" >&2; }
fail_summary() { echo "Mainline lane $(date +%Y-%m-%d): FAILED before running: $1" > "$STATE/summary.txt"; }

CLAUDE="$HOME/.local/bin/claude"

LOCK="$STATE/lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  OTHER=$(cat "$LOCK/pid" 2>/dev/null || true)
  if [[ -n "$OTHER" ]] && kill -0 "$OTHER" 2>/dev/null; then log "another lane run (pid $OTHER) is running; exiting"; exit 0; fi
  log "clearing a stale lock (pid ${OTHER:-unknown})"
  rm -rf "$LOCK"; mkdir "$LOCK" || { log "ERROR: could not take the lock"; exit 1; }
fi
echo $$ > "$LOCK/pid"
trap 'rm -rf "$LOCK"' EXIT

log "start ($*)"
if ! command -v node >/dev/null 2>&1 && [[ -s "$HOME/.nvm/nvm.sh" ]]; then . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1; fi
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
command -v node >/dev/null 2>&1 || { log "ERROR: node not found"; fail_summary "node not found"; exit 1; }

[[ -s "$STATE/runner.env" ]] || { log "ERROR: runner.env missing. Run mainline-lane/install-launchd.sh"; fail_summary "runner.env missing"; exit 1; }
if [[ ! -d "$RUNNER/.git" ]]; then
  git clone -q --filter=blob:none "$REPO_URL" "$RUNNER" >> "$LOG" 2>&1 || { log "ERROR: git clone failed"; fail_summary "runner clone failed"; exit 1; }
fi
cd "$RUNNER" || exit 1
if git fetch -q origin main >> "$LOG" 2>&1; then
  git checkout -q --detach --force origin/main >> "$LOG" 2>&1 || { log "ERROR: checkout failed"; fail_summary "runner checkout failed"; exit 1; }
else
  log "WARN: git fetch failed; running the checked-out $(git rev-parse --short HEAD)"
fi
git clean -fdq >> "$LOG" 2>&1
log "runner at $(git rev-parse HEAD)"

CC_KEY=$(grep -m1 '^COMMAND_CENTER_API_KEY=' "$STATE/runner.env" | cut -d= -f2- | sed -e 's/^["'"'"']//' -e 's/["'"'"']$//')
[[ -n "$CC_KEY" ]] || { log "ERROR: COMMAND_CENTER_API_KEY missing from runner.env"; fail_summary "CC key missing"; exit 1; }

if [[ ! -x "$CLAUDE" ]] || ! "$CLAUDE" auth status 2>/dev/null | grep -q '"loggedIn": *true'; then
  log "ERROR: claude CLI missing or signed out for launchd jobs"
  fail_summary "claude is signed out on the mini (sign in once in Terminal: claude, then /login)"
  exit 1
fi

COMMAND_CENTER_API_KEY="$CC_KEY" node mainline-lane/run.mjs --runner "$RUNNER" --state "$STATE" --log "$LOG" "$@"
STATUS=$?
if [[ -n "$(git -C "$RUNNER" status --porcelain)" ]]; then
  log "ERROR: the runner clone changed during the run; resetting"
  git -C "$RUNNER" checkout -q --force HEAD && git -C "$RUNNER" clean -fdq
  STATUS=1
fi
log "end (exit $STATUS)"
exit $STATUS
