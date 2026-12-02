# Changelog

Releases of the skill-usage plugin, newest first.
Versions follow semantic versioning: a major release changes how the plugin is called, a minor release adds behavior, and a patch release fixes behavior.

## [Unreleased]

## [0.3.0] - 2026-12-02

- Added `skill_selection.py`, which measures in Claude Code how often the right skill loads for a set of requests and how often a skill loads when none should, asking before each run

## [0.2.0] - 2026-12-02

- Added `--installed`, sorting, and extra skill folders for finding unused, long, or overlapping skills

## [0.1.0] - 2026-12-01

- The plugin was added with read-only summaries of skill and MCP tool call counts, mean duration, success rates, and latest calls over the last day, week, and month

First public release.

[Unreleased]: https://github.com/cardene777/agent-shuriken/compare/skill-usage--v0.3.0...HEAD
[0.3.0]: https://github.com/cardene777/agent-shuriken/releases/tag/skill-usage--v0.3.0
[0.2.0]: https://github.com/cardene777/agent-shuriken/releases/tag/skill-usage--v0.2.0
[0.1.0]: https://github.com/cardene777/agent-shuriken/releases/tag/skill-usage--v0.1.0
