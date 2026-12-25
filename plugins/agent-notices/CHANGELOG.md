# Changelog

Releases of the agent-notices plugin, newest first.
Versions follow semantic versioning: a major release changes how the plugin is called or what it stores, a minor release adds behavior, and a patch release fixes behavior.

## [Unreleased]

- format formats an edited file only when the file was already in the formatter's shape before the edit. A file the project never formatted is left as the agent wrote it, with one line that says it was skipped, so a small edit no longer rewrites the whole file

## [0.4.0] - 2026-12-02

- css-vars tells the agent when tracked style, markup, or script files keep the old value of a CSS custom property changed by a commit, and `AGENT_NOTICES_CSS_VARS=off` turns it off

## [0.3.0] - 2026-12-01

- symlink tells the agent when a commit left uncommitted changes in a place a tracked symbolic link in the same repository points to, and `AGENT_NOTICES_SYMLINK=off` turns it off

## [0.2.0] - 2026-11-27

- edit-loop tells the agent when it has edited the same file five times in a session, and at every fifth edit after it, to reproduce the failure and find the root cause before the next fix. `AGENT_NOTICES_EDIT_LOOP_EVERY` changes the count, `AGENT_NOTICES_EDIT_LOOP_SKILL` names your own debugging skill in the notice, and files git ignores and files in the temporary directory get no notice
- sequential tells the agent in Claude Code when ten tool calls in a row each came in a message of their own, to make calls that do not need each other's results together. `AGENT_NOTICES_SEQUENTIAL_AFTER` changes the count

## [0.1.0] - 2026-11-24

- Eleven hooks for Claude Code and Codex that add a notice for the agent and never stop a call: pipefail-grep, nohup, grep-binary, branch, env-example, tmp-space, security, format, presence, skill-log, and mcp-log
- The pipefail-grep, nohup, and grep-binary hooks point out a pipe into `grep -q` under `pipefail`, a `nohup` command sent to the background, and a Grep that skipped a binary file holding the pattern
- The branch hook points out a `git switch` or `git checkout` that left the repository on another branch, and a `git commit` on a branch the session did not switch to
- The env-example hook points out a read of an environment variable in JavaScript, TypeScript, Python, Go, Ruby, or Rust that `.env.example` does not list, and the tmp-space hook a temporary directory with less free space than `AGENT_NOTICES_TMP_MIN_GB`
- The security hook adds the reminders of the patterns of Anthropic's `security-guidance` plugin, whose `patterns.py` is copied unmodified under the Apache License 2.0
- The format hook runs the project's own Biome, Prettier, Ruff, Black, `gofmt`, or `rustfmt` on each edited file and installs nothing
- The presence hook creates the file `CLAUDE_CLIENT_PRESENCE_FILE` names at session start and removes it at session end
- The skill and MCP logs, off unless `AGENT_NOTICES_SKILL_LOG=on` or `AGENT_NOTICES_MCP_LOG=on`, write names, times, durations, and outcomes, never arguments or results
- Each hook turns off with its own `AGENT_NOTICES_*` variable

[Unreleased]: https://github.com/cardene777/agent-shuriken/compare/agent-notices--v0.4.0...HEAD
[0.4.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-notices--v0.4.0
[0.3.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-notices--v0.3.0
[0.2.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-notices--v0.2.0
[0.1.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-notices--v0.1.0
