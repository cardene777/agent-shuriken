# T3 Session Check

Explain why recent T3 Code threads left the list or their sessions stopped, without changing anything.

English · [日本語](README.ja.md)

The plugin reads `statev2.sqlite`, T3 Code's durable local event database, and classifies automatic and manual settling, deletion, archiving, idle stops, interruptions, and unknown stops.
For an unknown stop, it can add only the matching provider `exitKind`.

## Install

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install t3-session-check@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add t3-session-check@agent-shuriken

copilot plugin marketplace add cardene777/agent-shuriken # GitHub Copilot CLI
copilot plugin install t3-session-check@agent-shuriken

gemini skills install https://github.com/cardene777/agent-shuriken.git --path plugins/t3-session-check/skills/t3-session-check   # Gemini CLI
```

In other agents that read `SKILL.md`, unzip the skill zip attached to each release into the agent's skills folder, as [Getting started](../../docs/getting-started.md#install-without-the-marketplace) shows.

## Use

The plugin starts when you ask why a T3 Code thread disappeared, why a session stopped, or where a thread is now.
You can also run `/t3-session-check:t3-session-check` in Claude Code, or type `$` and pick **T3 Session Check** in Codex.

| Request | What it shows |
|---|---|
| "Why did my T3 Code threads disappear?" | Each settle, delete, archive, or stop in the last 24 hours, oldest first |
| "Why did this T3 Code session stop?" | The cause, current location, and provider `exitKind` when the cause is unknown |
| "Check the last 48 hours" | The same report with `--hours 48` |

The report has this shape.

```text
| time | project | thread | cause | where now | exitKind |
|---|---|---|---|---|---|
| 2033-05-18 09:30:00 | example | update docs | auto-settle (merged PR) | settled | - |
```

## Requirements

| Tool | When it is needed |
|---|---|
| Python 3 | Always. The script uses only the standard library, including its SQLite module |
| T3 Code userdata | The default is `~/.t3/userdata`; `--userdata` or `T3_USERDATA_DIR` can name another folder |

## What it reads, runs, and sends

[How it works](docs/how-it-works.md) explains every cause and why the rules use their time boundaries.

- It opens `<userdata>/statev2.sqlite` in SQLite read-only mode with a five-second busy timeout
- It reads thread events, current project and thread projections, and visible linked pull request states
- For an unknown stop only, it reads `session.exited` records from that thread's provider event log and takes only `payload.exitKind`
- It never reads conversations, `logs/*.trace.ndjson`, or `secrets/`
- It runs only its Python script and uses no outside command or network connection
- It writes nothing, changes nothing in T3 Code, stores nothing, and sends nothing

## License

[MIT](LICENSE)
