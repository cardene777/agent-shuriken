#!/usr/bin/env bash
# agent-guards: Guards Claude Code settings across ConfigChange and SessionStart events.
# AGENT_GUARDS_SETTINGS=off turns it off.
case "${AGENT_GUARDS_SETTINGS:-}" in [Oo][Ff][Ff]) exit 0 ;; esac
# Codex sets PLUGIN_ROOT when it starts a plugin hook and Claude Code never does; Codex reads the
# same hooks file, ignores the ConfigChange key it does not support, and would otherwise run the
# start-of-session check on Claude Code's settings.
[ "${PLUGIN_ROOT+x}" = x ] && exit 0
input="$(cat)"
printf '%s' "$input" | python3 -I "${BASH_SOURCE[0]%/*}/lib/agent_guards.py" settings
