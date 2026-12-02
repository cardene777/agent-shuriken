# How Skill Usage works

English · [日本語](how-it-works.ja.md)

This page describes the files Skill Usage reads, which records count, and how the summaries are calculated.
Everything here is done by `skills/skill-usage/scripts/skill_usage.sh` with Bash, `jq`, and `date`.

## Which files it reads

The script chooses one log folder and reads the rotated file before the current file.
Agent-notices moves a current log larger than 1 MB to `.1`.

| Mode | First file | Second file |
|---|---|---|
| Skills | `skill-calls.jsonl.1` | `skill-calls.jsonl` |
| MCP tools | `mcp-calls.jsonl.1` | `mcp-calls.jsonl` |

If neither file exists, the report names the path, the setting that enables the log, and the agent-notices plugin.
An existing log with no valid calls is reported as empty.

With `--installed`, the script also reads `SKILL.md` one folder below each of these locations.
Missing folders are skipped.

| Source | Folder |
|---|---|
| Claude Code user skills | `$HOME/.claude/skills` |
| Claude plugin skills | The newest version folder for each plugin under `$HOME/.claude/plugins/cache/<marketplace>/<plugin>` |
| Codex user skills | `$HOME/.codex/skills` |
| Shared agent skills | `$HOME/.agents/skills` |
| Project skills | `./.claude/skills` |
| Extra skills | Each folder passed with `--dir` |

## Which lines count

Each line is parsed separately as JSON.
Malformed JSON and records that do not match the selected mode are skipped silently.

```json
{"v":1,"skill":"repo-progress","start":"2033-05-18T09:42:10.123Z","end":"2033-05-18T09:42:14.123Z","duration_ms":4000,"ok":true}
```

| Rule | Skills | MCP tools |
|---|---|---|
| Format version | `v` is `1` | `v` is `1` |
| Time | `start` is a string and parses as an ISO 8601 UTC time after milliseconds are removed | The same |
| Name | `skill` is a string | `server` and `tool` are strings |

## How each column is computed

| Column | Calculation |
|---|---|
| `NAME` | `skill`, or `server/tool` in MCP mode |
| `COUNT` | Valid calls whose start falls in the period |
| `MEAN_SEC` | Mean of numeric, non-negative `duration_ms` values, divided by 1000 and rounded down; 0 when there are none |
| `SUCCESS` | Calls with `ok` equal to `true` divided by all valid calls, shown as a rounded percentage in tables |
| `LAST_CALL` | Latest `start`, with milliseconds removed |

Rows are sorted by count descending and then by name.

The `--installed` table uses these measures.

| Column | Calculation |
|---|---|
| `NAME` | The skill folder name, prefixed with `<plugin>:` for a plugin skill |
| `SOURCE` | The skills folder containing the skill |
| `DESC_CHARS` | Characters in the frontmatter `description`, including the YAML line breaks produced by folded `>` or literal `\|` blocks |
| `CALLS_30D` | Valid skill calls in the last 30 days whose `skill` field exactly equals `NAME` |
| `CLOSEST` | The other listed skill with the greatest description overlap |
| `OVERLAP` | Jaccard overlap of the two description word sets, as a rounded percentage |

Each word set contains lowercased ASCII letter-and-digit runs of at least three characters after common English stop words are removed.
It also contains every adjacent character pair inside Chinese, Japanese, or Korean character runs.
Jaccard overlap is the shared set size divided by the combined unique set size; identical sets are 100% and disjoint sets are 0%.

## Periods

| Label | Window ending at the current clock |
|---|---|
| `24h` | 86,400 seconds |
| `7d` | 604,800 seconds |
| `30d` | 2,592,000 seconds |

The current clock comes from `SKILL_USAGE_NOW` for repeatable tests, or from `date +%s` otherwise.

## Modes

| Mode | Output |
|---|---|
| No arguments | Three tables for `24h`, `7d`, and `30d` |
| `--mcp` | Uses the MCP log and groups by `server/tool` |
| `--period 24h\|7d\|30d` | One table, or one JSON array with `--json` |
| `--skill <name>` | One skill's three summaries and up to its last 30 valid calls, oldest first |
| `--installed` | Installed skills and their description length, 30-day calls, and closest description |
| `--sort calls\|length\|overlap\|name` | Installed rows by fewest calls, longest description, greatest overlap, or alphabetical name |
| `--dir <folder>` | Adds a folder to `--installed`; repeatable |
| `--json` | Compact JSON instead of tables |

`--skill` cannot be combined with `--mcp`.
Unknown arguments and invalid periods exit with status 64.
An invalid `--sort` value also exits with status 64.

## Environment variables

| Variable | Effect |
|---|---|
| `SKILL_USAGE_LOG_DIR` | Uses this folder directly |
| `XDG_DATA_HOME` | Uses `$XDG_DATA_HOME/agent-notices` when the direct folder is not set |
| `HOME` | Uses `$HOME/.local/share/agent-notices` when neither override is set |
| `SKILL_USAGE_NOW` | Uses this epoch-second value as the end of every period |

## What it never does

The script never writes, rotates, truncates, or removes a log.
It does not run another plugin, call a network service, or send any record elsewhere.
It keeps no settings or other state.
