---
name: skill-usage
description: Shows how often each skill and MCP tool is called, how long calls take, and which fail, from the logs of the agent-notices plugin, lists the installed skills with their description length and closest overlap, and measures in Claude Code whether the agent picks the right skill for a request. Use it when the user asks which skills they use or never use, which calls fail or are slow, wants candidates to remove, or wants to check that skills are still picked correctly after changing descriptions or the listing settings.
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

The call counts and `--installed` come from `skill_usage.sh`.
It only reads the logs; it writes nothing, runs no other program, and sends nothing.

## Measure skill selection

Use this when the user asks whether the agent loads the right skill for a request, or wants to compare a setting such as a shorter skill listing.
The selection measure is the one part of this skill that starts Claude Code and writes files.
It runs only in Claude Code; in any other agent, tell the user it cannot measure there and stop.

`python3 "$S/skill_selection.py"` sends each request once to `claude -p` in a throwaway folder, with hooks, session records, and MCP servers off and only read tools, and records the first skill the agent loads.
It stops each run at that first skill call, so the skill itself never runs.

### Requests

The requests live in `~/.local/share/skill-usage/selection/requests.jsonl`, one JSON object per line.

```json
{"id": "progress-1", "kind": "skill", "expected": "repo-progress:repo-progress", "prompt": "Where does each of my repositories stand?"}
{"id": "plain-1", "kind": "none", "prompt": "Rename the variable x to total in calc.py."}
```

| Field | Meaning |
|---|---|
| `id` | A name used once in the file |
| `kind` | `skill` when one skill should load, `none` when no skill should |
| `expected` | For `skill`, the name `--installed` lists, which is the name the agent calls |
| `accepts` | For `skill`, other skills that also count as right, such as a parent skill that is the entry point; optional |
| `prompt` | The request as the person would type it |

When the person has no requests file, draft rows from the installed skills' descriptions.
Run `bash "$S/skill_usage.sh" --installed --json` for the names and folders, and read the `description` of each `SKILL.md` under those folders.
Word each request the way the person would ask, not with the description's own words.
Add requests for the skills with the highest overlap, where wrong picks happen, and a few ordinary requests that should load no skill.
Create the folder with `mkdir -p ~/.local/share/skill-usage/selection && chmod 700 ~/.local/share/skill-usage/selection`, write the rows to `requests.jsonl`, and run `chmod 600` on it.
Then show them to the person to correct, and change the file as they say.

### Run

Before every run, show the number of requests, say that each one starts Claude Code once and uses the person's plan, and ask whether to start.
Run only after the person agrees.
Write the results of each setting compared to its own file, `~/.local/share/skill-usage/selection/<label>.jsonl`.

```bash
D=~/.local/share/skill-usage/selection
python3 "$S/skill_selection.py" --requests "$D/requests.jsonl" --results "$D/default.jsonl"
python3 "$S/skill_selection.py" --requests "$D/requests.jsonl" --results "$D/desc-120.jsonl" --settings '{"skillListingMaxDescChars":120}'
```

| Argument | Result |
|---|---|
| `--settings '<json>'` | Settings to try, added to the person's own; hooks are always turned off |
| `--model <name>` | The model of every run; the person's default when left out |
| `--jobs N` | Runs at the same time; the default is 4 |
| `--turns N` | Turns each run may take; the default is 3 |
| `--limit N` | Send only the first N requests |
| `--timeout SECONDS` | Stop a run after this long; the default is 240 |

A run takes minutes, so run it as a background shell command when the agent can.
When a run stops, run the same command again: it skips the requests that already have a judged row and continues.

### Report

```text
ran 6, not judged 0
wrong pick 2/4 (50.0%): another skill 1, no skill 1
needless load 1/2 (50.0%)
another skill: repo-progress:repo-progress -> techdebt:techdebt
no skill: compare-report:compare-report
needless load: plain-1 -> techdebt:techdebt
```

`wrong pick` counts the `skill` requests whose first skill was another one or none, and `needless load` counts the `none` requests that loaded a skill.
Runs that ended without a skill call or an answer, such as a timeout or a usage limit, are not judged and count in neither rate.
Results vary between runs of the same setting, so small differences between two settings are not evidence.
