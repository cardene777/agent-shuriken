# How T3 Session Check works

English · [日本語](how-it-works.ja.md)

`skills/t3-session-check/scripts/t3_session_check.py` opens T3 Code's `statev2.sqlite` in read-only mode and turns durable thread events into one Markdown report.
It uses only the Python standard library and keeps no state.

## Inputs and access

| Input | What is read |
|---|---|
| `orchestration_events` | Thread event type, time, command, actor, and session status |
| `projection_projects` and `projection_threads` | Display names and the thread's current location |
| `projection_thread_pull_requests` | The source and state needed to distinguish merged-PR and inactivity settling |
| `logs/provider/events.<thread id>.log` | Only `session.exited` records, and only their `eventId`, `createdAt`, and `payload.exitKind` fields are used |

The database URI includes `mode=ro`, and SQLite waits at most five seconds for a busy database.
A missing or unreadable database ends with one error line instead of an empty report, so unreadable data cannot look like no events.

## Classification rules

| Cause | Rule and reason |
|---|---|
| `auto-settle (merged PR)` | The settle command starts with `server:auto-settle:` and a visible linked pull request is merged or closed |
| `auto-settle (inactive)` | The command has that prefix and no visible linked pull request exists, which is T3 Code's inactivity form |
| `settled from the screen` | A non-automatic settle was written by a client; requiring the client actor keeps changed server formats out of this cause |
| `deleted` | A `thread.deleted` event records deletion directly |
| `archived` | A `thread.archived` event records archiving directly |
| `idle stop (30 min)` | No nearby request explains the stop and the previous `thread.session-set` is at least 29 minutes earlier |
| `interrupted` | A `thread.turn-interrupt-requested` event is within the preceding 10 seconds |
| `unknown` | No stop rule matches, so a changed or unfamiliar event form is not mislabeled |
| `unknown (settle)` | A settle is neither a known automatic form nor a client action |

The idle threshold is 29 minutes because T3 Code's reaper uses 30 minutes, while the provider's last-seen time is not kept in the event table.
Only the previous `thread.session-set` moves the session timestamp; task activity does not, so a long task does not hide an idle stop.
The provider's `exitKind` is not a classifier because idle and interrupted stops can both be `graceful`.

## Event folding and exclusions

Thread IDs beginning with `import:` are imported earlier sessions and are excluded.
Pull requests with source `stack-dismissed` are hidden from T3 Code's settle decision and are excluded from the pull request count.
A stop within 10 seconds on either side of a settle, delete, or archive is folded into that terminal event.
When server and provider write two stops for one thread within 10 seconds, only the first is counted.

## Provider exit matching

For an `unknown` stop, the script first extracts the event ID from a command shaped like `provider:<eventId>:...` and matches that ID in a `session.exited` record.
When the command has no matching ID, it matches `createdAt` to the stop time.
No log, no matching record, or no string `payload.exitKind` produces `unknown`.
Other provider records and other fields never reach the report.

## Output

Rows are ordered from oldest to newest and show local time, project, thread, cause, current location, and `exitKind`.
Current location is `list`, `settled`, `archived`, or `deleted`.
Only an `unknown` stop has an `exitKind`; every other row uses `-`.
The table is followed by the total, every cause count, and the number of in-window events scanned, including when no event produces a row.

## What it never does

- Read conversations, `logs/*.trace.ndjson`, or `secrets/`
- Use provider log text other than the matching `payload.exitKind`
- Write a file, change T3 Code, keep state, run an outside command, or use the network
