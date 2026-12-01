# How Launchd Status works

English · [日本語](how-it-works.ja.md)

`skills/launchd-status/scripts/launchd_status.py` reads each plist and asks launchd for the status of its label.
It uses only the Python standard library and does not keep state.

## Fields and sources

| Field | Source |
|---|---|
| `label` | `Label` in the plist, or the plist file name when the field is missing |
| `loaded` | Whether `launchctl list <label>` succeeds |
| `state` | The loaded result, process ID, and last exit status |
| `last_exit` | `LastExitStatus` from `launchctl list <label>` |
| `last_run` | The newer modified time of `StandardOutPath` and `StandardErrorPath` |
| `next_run` | `StartCalendarInterval`, or the first `StartInterval` boundary after the current time, counted from `last_run` |
| `runs` | `runs` from `launchctl print gui/<uid>/<label>` |
| `log_bytes` | The total size of the distinct output and error log paths |

Each launchctl call has a five-second timeout.
A failed or timed-out `list` call means the job is not loaded.
A failed or timed-out `print` call leaves `runs` unknown.

## States

| State | Meaning |
|---|---|
| `not loaded` | The plist exists, but `launchctl list` did not find its label |
| `running` | The job is loaded and `launchctl list` reports a process ID |
| `failed` | The job is loaded, has no process ID, and its last exit status is not zero |
| `ok` | The job is loaded and none of the other states apply |

## How the next run is found

For `StartCalendarInterval`, the script accepts one dictionary or a list of dictionaries.
It checks local calendar minutes strictly after the current time and returns the earliest match within 1,500 days.
Missing `Minute`, `Hour`, `Day`, `Weekday`, or `Month` fields match every value, and weekday 0 or 7 means Sunday.

For `StartInterval`, the script advances from `last_run` by whole intervals and returns the first time after the current time.
It leaves `next_run` empty when neither log file exists because there is no known starting time.

## Environment variables

| Variable | Use |
|---|---|
| `LAUNCHD_STATUS_PLIST_DIR` | Folder of plists. The default is `~/Library/LaunchAgents` |
| `LAUNCHD_STATUS_LAUNCHCTL` | Executable used instead of `launchctl`, for tests |
| `LAUNCHD_STATUS_NOW` | Fixed epoch seconds used as the current time, for tests |
| `LAUNCHD_STATUS_SYSTEM` | System name used instead of the detected platform, for tests |

## What it never does

- Run a launchctl subcommand other than `list` or `print`
- Load, unload, start, stop, enable, or disable a job
- Write, move, or delete a plist or log file
- Store data or send data over a network
