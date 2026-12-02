#!/usr/bin/env bash
# agent-guards: Refuses writes to key files, .env files, and the places in secret-paths, writes through a second name
# (hard link) of a file, and keys written into shell startup files, from a shell command, the file tools, or a Codex patch;
# with AGENT_GUARDS_DEFAULT_BRANCH=on or a `default-branch` line in the conventions file, file edits on the default
# branch of a repository; with `no-ci` in the conventions file, writes to CI files; and, with `no-new-deps`, file
# writes whose lines add a new dependency.
# Reads one PreToolUse event on stdin and prints a deny decision or nothing. AGENT_GUARDS_SECRET_WRITE=off,
# AGENT_GUARDS_HARD_LINKS=off, AGENT_GUARDS_STARTUP_KEYS=off, AGENT_GUARDS_CI=off, AGENT_GUARDS_NO_NEW_DEPS=off, and
# AGENT_GUARDS_DEFAULT_BRANCH=off each turn off one check. The hook exits at once when the other five are off and the
# no-new-deps check is off or has no line in the conventions file, and when the first three are off,
# AGENT_GUARDS_DEFAULT_BRANCH is not on, and no conventions file exists.
off() { case "$1" in [Oo][Ff][Ff]) return 0 ;; esac; return 1; }
on() { case "$1" in [Oo][Nn]) return 0 ;; esac; return 1; }
conventions="${XDG_CONFIG_HOME:-$HOME/.config}/agent-guards/conventions"
no_new_deps_idle() { off "${AGENT_GUARDS_NO_NEW_DEPS:-}" || ! grep -qsE '^[[:space:]]*no-new-deps([[:space:]]|$)' "$conventions"; }
if off "${AGENT_GUARDS_SECRET_WRITE:-}" && off "${AGENT_GUARDS_HARD_LINKS:-}" && off "${AGENT_GUARDS_STARTUP_KEYS:-}" \
  && off "${AGENT_GUARDS_CI:-}" && off "${AGENT_GUARDS_DEFAULT_BRANCH:-}" && no_new_deps_idle; then
  exit 0
fi
if off "${AGENT_GUARDS_SECRET_WRITE:-}" && off "${AGENT_GUARDS_HARD_LINKS:-}" && off "${AGENT_GUARDS_STARTUP_KEYS:-}" \
  && ! on "${AGENT_GUARDS_DEFAULT_BRANCH:-}" && [ ! -f "$conventions" ]; then
  exit 0
fi
if ! command -v python3 > /dev/null 2>&1; then
  printf '%s\n' '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"agent-guards (secret-write): python3 is not on PATH, so it cannot judge this call. Install Python 3, or set AGENT_GUARDS_SECRET_WRITE=off, AGENT_GUARDS_HARD_LINKS=off, AGENT_GUARDS_STARTUP_KEYS=off, AGENT_GUARDS_CI=off, AGENT_GUARDS_NO_NEW_DEPS=off, and AGENT_GUARDS_DEFAULT_BRANCH=off to turn this hook off."}}'
  exit 0
fi
exec python3 -I "${BASH_SOURCE[0]%/*}/lib/agent_guards.py" secret-write
