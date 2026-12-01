# Launchd Status

See whether each launchd job on your Mac ran, how it ended, and when it runs next, without changing anything.

English · [日本語](README.ja.md)

The plugin reads the launch agent plists in your user folder and asks launchd about each label.
It combines that status with the log times, log sizes, and schedules in the plist, then shows one table.

## Install

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install launchd-status@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add launchd-status@agent-shuriken

copilot plugin marketplace add cardene777/agent-shuriken # GitHub Copilot CLI
copilot plugin install launchd-status@agent-shuriken

gemini skills install https://github.com/cardene777/agent-shuriken.git --path plugins/launchd-status/skills/launchd-status   # Gemini CLI
```

In other agents that read `SKILL.md`, unzip the skill zip attached to each release into the agent's skills folder, as [Getting started](../../docs/getting-started.md#install-without-the-marketplace) shows.

## Use

The plugin starts when you ask whether a scheduled job ran, why it failed, what runs on a schedule, or when it runs next.
You can also run `/launchd-status:launchd-status` in Claude Code, or type `$` and pick **Launchd Status** in Codex.

| Request | What it shows |
|---|---|
| "Did my scheduled jobs run?" | Every plist, whether it is loaded, its state, last exit and log time, next run, run count, and log size |
| "When does `com.example.backup` run next?" | That job's program, schedule, paths, status, and next run |
| "Why did `com.example.backup` fail?" | The job details and, after the agent tells you what it will read, the requested number of lines from its error log |

The default table has this shape.

```text
LABEL               LOADED  STATE   LAST_EXIT  LAST_RUN          NEXT_RUN          RUNS  LOG_BYTES
com.example.backup  yes     ok      0          2033-05-18 02:33  2033-05-18 09:30  12    120
com.example.report  no      not loaded  -      -                 2033-05-19 08:00  -     0
```

## Requirements

| Tool | When it is needed |
|---|---|
| macOS | Always. launchd is a macOS service manager |
| Python 3 | Always. The script uses only the standard library |

## What it reads, runs, and sends

[How it works](docs/how-it-works.md) explains each field and how the next run is calculated.

- It reads the plists directly inside `~/Library/LaunchAgents`, or the folder set with `LAUNCHD_STATUS_PLIST_DIR`
- It runs only `launchctl list <label>` and `launchctl print gui/<uid>/<label>`, with a five-second timeout for each call
- It reads the modified times and sizes of the output and error log files named by each plist
- It reads error log text only with `--tail`, after the user asks why a job failed
- It writes nothing, changes no job, stores nothing, and sends nothing

## License

[MIT](LICENSE)
