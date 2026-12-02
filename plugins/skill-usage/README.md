# Skill Usage

See how often each skill and MCP tool is called, how long calls take, and which fail, without changing anything.

English · [日本語](README.ja.md)

Skill Usage turns the call logs written by agent-notices into summaries for the last day, week, and month.
It helps find frequently used skills, slow or failing calls, and installed skills that never appear in the log.

## Install

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install skill-usage@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add skill-usage@agent-shuriken

copilot plugin marketplace add cardene777/agent-shuriken # GitHub Copilot CLI
copilot plugin install skill-usage@agent-shuriken

gemini skills install https://github.com/cardene777/agent-shuriken.git --path plugins/skill-usage/skills/skill-usage   # Gemini CLI
```

In other agents that read `SKILL.md`, unzip the skill zip attached to each release into the agent's skills folder, as [Getting started](../../docs/getting-started.md#install-without-the-marketplace) shows.

## Use

The plugin starts when you ask which skills you use, which calls fail or are slow, or which skills may be unused.
You can also call it: run `/skill-usage:skill-usage` in Claude Code, or type `$` and pick **Skill Usage** in Codex.
In GitHub Copilot CLI, write `/skill-usage` in your request, and in Gemini CLI, describe the task.

The default report looks like this.

```text
=== last 24h ===
NAME                              COUNT  MEAN_SEC  SUCCESS  LAST_CALL
diagram-composer                      5        18      80%  2033-05-18 09:42:10
repo-progress                         2         4     100%  2033-05-18 08:20:03
```

| Argument | Result |
|---|---|
| none | Tables for the last 24 hours, 7 days, and 30 days |
| `--mcp` | MCP servers and tools instead of skills |
| `--period 24h\|7d\|30d` | One period |
| `--skill <name>` | One skill across all periods and its last 30 calls |
| `--installed` | Installed skills with description length, 30-day calls, and closest description |
| `--sort calls\|length\|overlap\|name` | Sort an `--installed` report; the default is `calls` |
| `--dir <folder>` | Add an installed-skill folder; repeat for more folders |
| `--json` | Compact JSON, combined with the other arguments when needed |
| `--help` | Command help |

The installed-skills report includes skills with no logged calls.

```text
NAME                              SOURCE                                            DESC_CHARS  CALLS_30D  CLOSEST                          OVERLAP
repo-progress                     /skills/repo                                             156          0  techdebt                              18%
```

## Requirements

| Tool or setting | When it is needed |
|---|---|
| Bash | Always |
| `jq` | Always |
| The agent-notices plugin with `AGENT_NOTICES_SKILL_LOG=on` | For skill calls |
| `AGENT_NOTICES_MCP_LOG=on` | For MCP calls |

Only calls made after the matching setting is enabled are counted.
Skill calls cover Claude Code because Codex has no skill call event.

## What it reads, runs, and sends

[How it works](docs/how-it-works.md) gives the exact input rules and calculations.

- It reads `skill-calls.jsonl.1` and then `skill-calls.jsonl`, or `mcp-calls.jsonl.1` and then `mcp-calls.jsonl`, under the agent-notices log folder
- With `--installed`, it reads `SKILL.md` files from the user Claude Code, Claude plugin cache, Codex, and shared agent skill folders; the current folder's `.claude/skills`; and every folder passed with `--dir`
- It runs only `jq` and `date`
- It writes nothing and keeps no state
- It sends nothing to any service

## License

[MIT](LICENSE)
