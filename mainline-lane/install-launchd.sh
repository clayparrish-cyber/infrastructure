#!/bin/bash
# Install the Mainline build lane's launchd agent on the mini (CC 7a2a9776).
#   bash mainline-lane/install-launchd.sh               # stage and load (nightly 22:40)
#   bash mainline-lane/install-launchd.sh --stage-only  # stage everything; do NOT load
#   bash mainline-lane/install-launchd.sh --remove      # unload and delete the agent
# Run from an infrastructure checkout in Terminal or over ssh. Copies run-lane.sh to
# ~/Library/Application Support/mainline-lane/ and writes runner.env there (mode 600) holding only
# COMMAND_CENTER_API_KEY, from ~/.claude/.env. The model runs never see it.
# Test after install: launchctl kickstart gui/$(id -u)/com.mainlineapps.mainline-lane
# (ssh cannot see the keychain sign-in, so test through launchd, as with GT's night build).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
LABEL=com.mainlineapps.mainline-lane
STATE="$HOME/Library/Application Support/mainline-lane"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
MODE=install
case "${1:-}" in
  --stage-only) MODE=stage ;;
  --remove) MODE=remove ;;
  "") ;;
  *) echo "unknown argument $1" >&2; exit 64 ;;
esac

if [[ $MODE == remove ]]; then
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"
  echo "Removed $LABEL (state left in $STATE)"
  exit 0
fi

mkdir -p "$STATE" "$HOME/Library/Logs/mainline-lane"
chmod 700 "$STATE"
install -m 0755 "$HERE/run-lane.sh" "$STATE/run-lane.sh"

KEY_LINE=$(grep -h -m1 '^COMMAND_CENTER_API_KEY=' "$HOME/.claude/.env" 2>/dev/null || true)
[[ -n "$KEY_LINE" ]] || { echo "No COMMAND_CENTER_API_KEY in ~/.claude/.env" >&2; exit 1; }
( umask 077; printf '%s\n' "$KEY_LINE" > "$STATE/runner.env" )
chmod 600 "$STATE/runner.env"

[[ -x /Applications/ChatGPT.app/Contents/Resources/codex ]] || echo "WARN: codex not found; image and strategy hooks will be skipped" >&2

if [[ $MODE == stage ]]; then
  sed "s|__HOME__|$HOME|g" "$HERE/$LABEL.plist" > "$STATE/$LABEL.plist"
  plutil -lint "$STATE/$LABEL.plist"
  echo "Staged $LABEL in $STATE (not loaded). Enable: bash mainline-lane/install-launchd.sh"
  exit 0
fi

mkdir -p "$HOME/Library/LaunchAgents"
sed "s|__HOME__|$HOME|g" "$HERE/$LABEL.plist" > "$PLIST"
plutil -lint "$PLIST"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Installed $LABEL. Runs nightly 22:40 after GT's night build. Report: $STATE/latest.md  Summary: $STATE/summary.txt"
