#!/usr/bin/env bash
# agent-guards: Guards Claude Code settings across ConfigChange, SessionStart, and PreToolUse events.
# It never runs in Codex because the Codex manifest points to codex-hooks.json. AGENT_GUARDS_SETTINGS=off turns it off.
case "${AGENT_GUARDS_SETTINGS:-}" in [Oo][Ff][Ff]) exit 0 ;; esac
input="$(cat)"
# Every tool call runs this hook only to hand over a notice a refused change left. With no notice
# waiting, it ends here without starting Python.
case "$input" in
  *'"hook_event_name":"PreToolUse"'* | *'"hook_event_name": "PreToolUse"'*)
    set -- "${XDG_DATA_HOME:-$HOME/.local/share}/agent-guards/settings-notices"/*.json
    [ -e "$1" ] || exit 0
    ;;
esac
printf '%s' "$input" | python3 -I "${BASH_SOURCE[0]%/*}/lib/agent_guards.py" settings
