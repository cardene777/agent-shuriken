# How Skill Usage works

English · [日本語](how-it-works.ja.md)

This page describes the files Skill Usage reads, which records count, how the summaries are calculated, and how the selection measure judges a run.
The summaries are done by `skills/skill-usage/scripts/skill_usage.sh` with Bash, `jq`, and `date`.
The selection measure is done by `skills/skill-usage/scripts/skill_selection.py` with the Python 3 standard library, Claude Code, and `git`.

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
| `SKILL_USAGE_CLAUDE_BIN` | The Claude Code command `skill_selection.py` starts; `claude` when unset |

## Measuring skill selection

`skill_selection.py` sends each request of the `--requests` file once to Claude Code and appends one row per request to the `--results` file.
It runs only in Claude Code, and the agent shows the number of requests and asks before every run.

### Requests

Each line of the requests file is one JSON object.

```json
{"id": "progress-1", "kind": "skill", "expected": "repo-progress:repo-progress", "accepts": [], "prompt": "Where does each of my repositories stand?"}
```

| Field | Rule |
|---|---|
| `id` | Text, used once in the file |
| `kind` | `skill` when one skill should load, `none` when no skill should |
| `expected` | For `skill`, the name the agent calls, as `--installed` lists it |
| `accepts` | Optional list of other names that also count as right |
| `prompt` | Text sent as the request |

Before anything starts, the script exits with status 2 and a message on standard error when `--requests` or `--results` is missing, `--settings` is not a JSON object, a request breaks a rule above, or no `claude` command is found.

### What each run starts

Each run starts this command in a throwaway folder made with Python's `tempfile`, holding a `README.md`, a small `calc.py`, and an empty repository from `git init`, so a run that looks around finds an ordinary project.
The runs of one call share the folder, which is removed when the script ends.

```text
claude -p <prompt> --output-format stream-json --verbose --no-session-persistence --strict-mcp-config --max-turns <turns> --settings <settings> --tools Skill,Read,Grep,Glob [--model <name>]
```

| Flag | Why |
|---|---|
| `--output-format stream-json --verbose` | Prints each event as one JSON line, so the script sees the first tool call as it happens |
| `--no-session-persistence` | Keeps the run out of the session records |
| `--strict-mcp-config` | Starts no MCP server, since no `--mcp-config` is given |
| `--settings` | The `--settings` value with `"disableAllHooks": true` added, so no hook runs and nothing reaches the logs this skill reads |
| `--tools Skill,Read,Grep,Glob` | Allows only the `Skill` tool and read tools |
| `--max-turns` | The `--turns` value, 3 by default |
| `--model` | Only when `--model` is given |

The run gets the script's environment without `CLAUDECODE` and `CLAUDE_CODE_ENTRYPOINT`, so it starts as a fresh Claude Code rather than one nested in the current session.
Its standard input is empty and its standard error is discarded.
Up to `--jobs` runs, 4 by default, go at the same time.

### How a run is judged

The script reads the events line by line.

| Event | Effect |
|---|---|
| The first `tool_use` named `Skill` | Its `input.skill` is the first skill and `input.args` its arguments; the run is stopped here with its process group, so the skill never runs; the row is `ok` |
| A `tool_use` with another name before it | Its name is added to `tools_before` |
| A `result` that finished, or ended at the turn limit | The row is `ok` with no first skill |
| A `result` that reports another error, such as a usage limit or a failed sign-in | The row is `unknown` |
| No `Skill` call and no `result`, such as a run stopped after `--timeout` seconds | The row is `unknown` |

Each row holds `id`, `kind`, `expected`, `accepts`, `first_skill`, `skill_args`, `tools_before`, `status`, and `duration_sec`.
The results file and, when missing, its folder are made readable only by the person, and an existing results file is set to mode 600.

### Rates

The report uses the latest row of each `id` in the results file.
A row is right when `first_skill` equals `expected` or is one of `accepts`.

| Line | Calculation |
|---|---|
| `ran N, not judged M` | `N` ids, of which `M` have an `unknown` latest row |
| `wrong pick X/Y (P%)` | `Y` judged `skill` rows, of which `X` are not right; split into `another skill` and `no skill` |
| `needless load X/Y (P%)` | `Y` judged `none` rows, of which `X` loaded a skill |

A rate with no judged rows is printed as `X/0 (not measured)`.
Rows marked `unknown` count in neither rate, since counting them as no skill would report a pick that was never measured.
After the three lines comes one line per wrong request: `another skill: <expected> -> <first_skill>`, `no skill: <expected>`, or `needless load: <id> -> <first_skill>`.

### When a run stops

A row is appended as soon as each run ends, so a stopped run keeps the rows it finished, and a line cut short is skipped when the file is read.
Running the same command again skips every request whose `id` already has an `ok` row and runs the rest, including `unknown` ones, appending new rows.
When the person stops a run with Ctrl-C, the script stops every running Claude Code, writes no row for them, and exits with status 130.

## What it never does

`skill_usage.sh` never writes, rotates, truncates, or removes a log.
It does not run another plugin, call a network service, or send any record elsewhere.
It keeps no settings or other state.

`skill_selection.py` never lets a skill run, since each run stops at the first `Skill` call.
It writes only the `--results` file, its folder when missing, and the throwaway folder, and starts only Claude Code and `git`.
It sends nothing itself; the request texts reach Anthropic through the person's own Claude Code, like any prompt.
