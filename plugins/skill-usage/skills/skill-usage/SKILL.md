---
name: skill-usage
description: Shows how often each skill and MCP tool is called, how long calls take, and which fail, from the logs of the agent-notices plugin. Use it when the user asks which skills they use or never use, which calls fail or are slow, or wants candidates to remove.
---

# Skill Usage

Summarize the read-only call logs written by the agent-notices plugin over the last day, week, and month.
Talk to the user in the language they write in.

Let `S` stand for the `scripts/` folder next to this file.
Run the shell command `bash "$S/skill_usage.sh"` with the arguments that match the request.

| Argument | Result |
|---|---|
| none | Tables for the last 24 hours, 7 days, and 30 days |
| `--mcp` | Summarize MCP tools instead of skills |
| `--period 24h\|7d\|30d` | Show one period |
| `--skill <name>` | Show one skill across all periods and its last 30 calls |
| `--installed` | Show installed skills with description length, 30-day calls, and closest descriptions |
| `--sort calls\|length\|overlap\|name` | Sort `--installed` rows |
| `--dir <folder>` | Add an installed-skill folder; repeatable |
| `--json` | Print compact JSON; combine it with the other arguments |
| `--help` | Show the command help |

When the script reports that the log is missing, tell the user to install agent-notices and set `AGENT_NOTICES_SKILL_LOG=on`, or `AGENT_NOTICES_MCP_LOG=on` for MCP calls, in the environment the agent starts with.
Only calls made after logging is enabled are counted.

Use `--installed` when the user asks which skills to remove, shorten, or merge.
Its table includes skills with zero calls and measures description length and overlap directly.
The skill log covers only Claude Code because Codex has no skill call event; MCP call logging covers the agents supported by agent-notices.

It only reads the logs; it writes nothing, runs no other program, and sends nothing.
