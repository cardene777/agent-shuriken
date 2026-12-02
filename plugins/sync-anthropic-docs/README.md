# Sync Anthropic Docs

Track changes in Anthropic's public documentation and report which agent instructions may need updates, without changing or filing anything unless asked.

English · [日本語](README.ja.md)

The plugin records a baseline on its first run.
Later runs report new Claude Code changelog versions, added, changed, or removed Claude Code documentation pages, added or removed Claude API documentation pages, and new Claude blog posts.
With `--api-pages`, it also reports changed Claude API documentation pages.

## Install

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install sync-anthropic-docs@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add sync-anthropic-docs@agent-shuriken

copilot plugin marketplace add cardene777/agent-shuriken # GitHub Copilot CLI
copilot plugin install sync-anthropic-docs@agent-shuriken

gemini skills install https://github.com/cardene777/agent-shuriken.git --path plugins/sync-anthropic-docs/skills/sync-anthropic-docs   # Gemini CLI
```

In other agents that read `SKILL.md`, unzip the skill zip attached to each release into the agent's skills folder, as [Getting started](../../docs/getting-started.md#install-without-the-marketplace) shows.

## Use

The plugin starts when you ask whether Anthropic's public documentation changed or whether your agent instructions need updates for recent Anthropic guidance.
You can also run `/sync-anthropic-docs:sync-anthropic-docs` in Claude Code, or type `$` and pick **Sync Anthropic Docs** in Codex.

| Request | What it does |
|---|---|
| "Check Anthropic's docs for changes" | Fetches the four public sources, records or compares them, then reports affected instruction files |
| "Also compare every API docs page" | Adds `--api-pages` so page content changes in the API documentation are detected |

The first run says only that it recorded the baseline.
The agent reads later changed items and compares them with `CLAUDE.md`, `AGENTS.md`, skills, rules, and hooks.
It reports exact affected files and proposed edits, but changes, files, and sends nothing unless asked.

## Requirements

| Tool | When it is needed |
|---|---|
| Python 3 | Always. The script uses only the standard library |
| Network access | When checking the four public Anthropic sources |

## What it reads, runs, stores, and sends

[How it works](docs/how-it-works.md) describes the parsing, comparison, and failure behavior.

- It reads `https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md`
- It reads `https://code.claude.com/docs/llms.txt` and each documentation page linked from that index
- It reads `https://platform.claude.com/llms.txt`; with `--api-pages`, it also reads each page linked from that index
- It reads `https://claude.com/blog/rss.xml` and records the link of each item in the feed
- It sends a plain `User-Agent: sync-anthropic-docs` and follows redirects, with a 20-second timeout for each request
- It runs only its Python script and no outside command
- It stores only source addresses, page SHA-256 hashes, versions, blog item links, and the latest report in `state.json`, readable only by the user
- It sends no information about the person, their files, or their agent instructions to any source
- It changes no instruction, files no issue, and sends no message unless the user asks

## License

[MIT](LICENSE)
