#!/usr/bin/env bash
# agent-guards: Refuses force pushes, reset --hard, --no-verify, clean -f, discarded changes, a push that deletes the
# remote default branch, and a force delete of a branch whose commits are nowhere else; with
# AGENT_GUARDS_DEFAULT_BRANCH=on or a `default-branch` line in the conventions file, add, commit, push, merge, and
# rebase on the default branch; and, with a conventions file, installs by another package manager, commit subjects
# without a listed prefix, and git hook manager setups.
# Reads one PreToolUse event on stdin and prints a deny decision or nothing. AGENT_GUARDS_GIT=off,
# AGENT_GUARDS_PACKAGE_MANAGER=off, AGENT_GUARDS_COMMIT_SUBJECT=off, AGENT_GUARDS_CI=off, and
# AGENT_GUARDS_DEFAULT_BRANCH=off each turn off one check. The hook exits at once when all five are off, and when the
# git check is off, AGENT_GUARDS_DEFAULT_BRANCH is not on, and no conventions file exists.
off() { case "$1" in [Oo][Ff][Ff]) return 0 ;; esac; return 1; }
on() { case "$1" in [Oo][Nn]) return 0 ;; esac; return 1; }
if off "${AGENT_GUARDS_GIT:-}" && off "${AGENT_GUARDS_PACKAGE_MANAGER:-}" && off "${AGENT_GUARDS_COMMIT_SUBJECT:-}" \
  && off "${AGENT_GUARDS_CI:-}" && off "${AGENT_GUARDS_DEFAULT_BRANCH:-}"; then
  exit 0
fi
if off "${AGENT_GUARDS_GIT:-}" && ! on "${AGENT_GUARDS_DEFAULT_BRANCH:-}" \
  && [ ! -f "${XDG_CONFIG_HOME:-$HOME/.config}/agent-guards/conventions" ]; then
  exit 0
fi
if ! command -v python3 > /dev/null 2>&1; then
  printf '%s\n' '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"agent-guards (git): python3 is not on PATH, so it cannot judge this call. Install Python 3, or set AGENT_GUARDS_GIT=off, AGENT_GUARDS_PACKAGE_MANAGER=off, AGENT_GUARDS_COMMIT_SUBJECT=off, AGENT_GUARDS_CI=off, and AGENT_GUARDS_DEFAULT_BRANCH=off to turn this hook off."}}'
  exit 0
fi
exec python3 -I "${BASH_SOURCE[0]%/*}/lib/agent_guards.py" git
