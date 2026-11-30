# Changelog

Releases of the socratic-tutor plugin, newest first.
Versions follow semantic versioning: a major release changes how the plugin is called or what it stores, a minor release adds behavior, and a patch release fixes behavior.

## [Unreleased]

## [0.1.0] - 2026-11-30

- Teaches a topic by asking one question at a time, from a short diagnostic through a skill map, spaced review, and a final mixed assessment
- Tracks four to ten subskills at levels 0 to 5 and raises a level only after two independent checks, including unprompted recall
- Follows Jane Street's `socratic-tutor` skill copied without changes and checked against its fingerprints
- Reads and writes no files and connects to nothing. Code written for an exercise runs only after the user agrees
- Starts when you ask to be taught, tutored, quizzed, or drilled on a topic, or when you call it. It runs in Claude Code, Codex, GitHub Copilot CLI, Gemini CLI, and other agents that read `SKILL.md`

[Unreleased]: https://github.com/cardene777/agent-shuriken/compare/socratic-tutor--v0.1.0...HEAD
[0.1.0]: https://github.com/cardene777/agent-shuriken/releases/tag/socratic-tutor--v0.1.0
