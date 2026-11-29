#!/usr/bin/env bash
# agent-guards: Refuses force pushes, reset --hard, --no-verify, clean -f, discarded changes, a push that deletes the
# remote default branch, and a force delete of a branch whose commits are nowhere else, and, with
# AGENT_GUARDS_DEFAULT_BRANCH=on, add, commit, push, merge, and rebase on the default branch.
# Reads one PreToolUse event on stdin and prints a deny decision or nothing. AGENT_GUARDS_GIT=off turns off the git
# check; the hook exits at once when it is off and AGENT_GUARDS_DEFAULT_BRANCH is not on.
case "${AGENT_GUARDS_GIT:-}" in
  [Oo][Ff][Ff]) case "${AGENT_GUARDS_DEFAULT_BRANCH:-}" in [Oo][Nn]) ;; *) exit 0 ;; esac ;;
esac
if ! command -v python3 > /dev/null 2>&1; then
  printf '%s\n' '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"agent-guards (git): python3 is not on PATH, so it cannot judge this call. Install Python 3, or set AGENT_GUARDS_GIT=off and unset AGENT_GUARDS_DEFAULT_BRANCH to turn this hook off."}}'
  exit 0
fi
exec python3 -I "${BASH_SOURCE[0]%/*}/lib/agent_guards.py" git
