---
name: launchd-status
description: Shows whether each launchd job on the user's Mac ran, how it ended, and when it runs next. Use when the user asks whether a scheduled job ran, why one failed, what runs on a schedule, or when a job runs next.
---

# Launchd status

This skill reads the launch agent plists on a Mac and asks launchd for each job's current status and run count.
It reports the last exit, the newest log time, and the next time the plist schedule matches.

Talk to the user in the language they write in.
This skill works only on macOS.

All commands live in `scripts/` next to this `SKILL.md`.
Below, `S` stands for the absolute path of that folder.

```bash
S=<skill folder>/scripts; python3 "$S/launchd_status.py"
```

Use these arguments when the request needs them.

| Argument | Use |
|---|---|
| `--prefix <text>` | Keep labels that start with the text. Repeat it to include more prefixes |
| `--json` | Print the same fields as JSON |
| `--label <label>` | Show one job, including its program, schedule, and log paths |
| `--tail <lines>` | With `--label`, show the last lines of the job's error log |

`--tail` shows text from a job's error log.
Use it only when the user asks why a job failed, and say which error log and how many lines it will show before running it.

Read the states this way.

- `failed` means the last exit code is not zero. Include that exit code in the answer
- `not loaded` means the plist is in the folder, but launchd has not loaded it
- `running` means launchd reports a process ID for the job
- `ok` means the job is loaded and has no current process or nonzero last exit

This skill reports problems but does not fix jobs.
When the user wants to load a job, tell them to run `launchctl bootstrap gui/$(id -u) <plist>` themselves.
When they want to start one, tell them to run `launchctl kickstart gui/$(id -u)/<label>` themselves.
Do not run either command for them.

It only reads; it never loads, unloads, starts, or edits a job.
