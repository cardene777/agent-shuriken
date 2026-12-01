#!/usr/bin/env python3
"""Report the status and schedule of launchd jobs without changing them."""

from __future__ import annotations

import argparse
from collections import deque
from datetime import date, datetime, timedelta
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import subprocess
import sys
import time
from typing import Any


EXIT_USAGE = 64
TIMEOUT_SECONDS = 5
DATE_FORMAT = "%Y-%m-%d %H:%M"


class UsageParser(argparse.ArgumentParser):
    def error(self, message: str) -> None:
        self.print_usage(sys.stderr)
        self.exit(EXIT_USAGE, f"error: {message}\n")


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = UsageParser(description="Show the status of launchd jobs.")
    parser.add_argument("--prefix", action="append", default=[], metavar="TEXT")
    parser.add_argument("--json", action="store_true", dest="as_json")
    parser.add_argument("--label", metavar="LABEL")
    parser.add_argument("--tail", metavar="LINES")
    args = parser.parse_args(argv)
    if args.tail is not None:
        if args.label is None:
            parser.error("--tail requires --label")
        try:
            args.tail = int(args.tail)
        except ValueError:
            parser.error("--tail must be a positive integer")
        if args.tail < 1:
            parser.error("--tail must be a positive integer")
    return args


def command_output(executable: str, arguments: list[str]) -> tuple[bool, str]:
    try:
        result = subprocess.run(
            [executable, *arguments],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=TIMEOUT_SECONDS,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return False, ""
    return result.returncode == 0, result.stdout


def number_from_output(output: str, key: str) -> int | None:
    match = re.search(rf'["\']?{re.escape(key)}["\']?\s*=\s*(-?\d+)', output)
    return int(match.group(1)) if match else None


def launchctl_status(executable: str, label: str) -> dict[str, Any]:
    listed, output = command_output(executable, ["list", label])
    if not listed:
        return {"loaded": False, "last_exit": None, "pid": None, "runs": None}

    printed, detail = command_output(executable, ["print", f"gui/{os.getuid()}/{label}"])
    return {
        "loaded": True,
        "last_exit": number_from_output(output, "LastExitStatus"),
        "pid": number_from_output(output, "PID"),
        "runs": number_from_output(detail, "runs") if printed else None,
    }


def log_information(plist: dict[str, Any]) -> tuple[float | None, int]:
    paths: set[str] = set()
    for key in ("StandardOutPath", "StandardErrorPath"):
        value = plist.get(key)
        if isinstance(value, str) and value:
            paths.add(os.path.expanduser(value))

    latest: float | None = None
    total = 0
    for path in paths:
        try:
            stat = os.stat(path)
        except OSError:
            continue
        total += stat.st_size
        latest = stat.st_mtime if latest is None else max(latest, stat.st_mtime)
    return latest, total


def formatted_time(timestamp: float | None) -> str | None:
    if timestamp is None:
        return None
    return time.strftime(DATE_FORMAT, time.localtime(timestamp))


def integer_field(schedule: dict[str, Any], key: str, low: int, high: int) -> int | None:
    if key not in schedule:
        return None
    value = schedule[key]
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise ValueError(key)
    return value


def date_matches(schedule: dict[str, Any], day: date) -> bool:
    try:
        month = integer_field(schedule, "Month", 1, 12)
        month_day = integer_field(schedule, "Day", 1, 31)
        weekday = integer_field(schedule, "Weekday", 0, 7)
    except ValueError:
        return False
    if month is not None and day.month != month:
        return False
    if month_day is not None and day.day != month_day:
        return False
    if weekday is not None:
        sunday_zero = (day.weekday() + 1) % 7
        if sunday_zero != (0 if weekday == 7 else weekday):
            return False
    return True


def next_calendar_time(schedule: dict[str, Any], now: float) -> float | None:
    try:
        hour = integer_field(schedule, "Hour", 0, 23)
        minute = integer_field(schedule, "Minute", 0, 59)
    except ValueError:
        return None

    current = datetime.fromtimestamp(now)
    hours = (hour,) if hour is not None else range(24)
    minutes = (minute,) if minute is not None else range(60)
    for offset in range(1500):
        day = current.date() + timedelta(days=offset)
        if not date_matches(schedule, day):
            continue
        for candidate_hour in hours:
            for candidate_minute in minutes:
                candidate = datetime(
                    day.year, day.month, day.day, candidate_hour, candidate_minute
                ).timestamp()
                if candidate > now:
                    return candidate
    return None


def next_run(plist: dict[str, Any], now: float, last_run: float | None) -> float | None:
    calendar = plist.get("StartCalendarInterval")
    schedules: list[dict[str, Any]] = []
    if isinstance(calendar, dict):
        schedules = [calendar]
    elif isinstance(calendar, list):
        schedules = [item for item in calendar if isinstance(item, dict)]
    if schedules:
        candidates = [next_calendar_time(item, now) for item in schedules]
        available = [item for item in candidates if item is not None]
        return min(available) if available else None

    interval = plist.get("StartInterval")
    if (
        last_run is not None
        and isinstance(interval, int)
        and not isinstance(interval, bool)
        and interval > 0
    ):
        intervals = max(1, int((now - last_run) // interval) + 1)
        return last_run + intervals * interval
    return None


def state_for(status: dict[str, Any]) -> str:
    if not status["loaded"]:
        return "not loaded"
    if status["pid"] is not None:
        return "running"
    if status["last_exit"] not in (None, 0):
        return "failed"
    return "ok"


def read_jobs(folder: Path, executable: str, now: float) -> list[dict[str, Any]]:
    jobs: list[dict[str, Any]] = []
    try:
        paths = sorted(folder.glob("*.plist"))
    except OSError:
        paths = []
    for path in paths:
        try:
            with path.open("rb") as source:
                plist = plistlib.load(source)
            if not isinstance(plist, dict):
                raise ValueError("plist root is not a dictionary")
        except (OSError, ValueError, plistlib.InvalidFileException):
            print(f"cannot read {path}", file=sys.stderr)
            continue

        raw_label = plist.get("Label")
        label = raw_label if isinstance(raw_label, str) and raw_label else path.name
        status = launchctl_status(executable, label)
        last_run_value, log_bytes = log_information(plist)
        job = {
            "label": label,
            "loaded": status["loaded"],
            "state": state_for(status),
            "last_exit": status["last_exit"],
            "last_run": formatted_time(last_run_value),
            "next_run": formatted_time(next_run(plist, now, last_run_value)),
            "runs": status["runs"],
            "log_bytes": log_bytes,
            "_plist": plist,
        }
        jobs.append(job)
    return sorted(jobs, key=lambda item: item["label"])


def public_job(job: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in job.items() if not key.startswith("_")}


def printable(value: Any) -> str:
    return "-" if value is None else str(value)


def print_table(jobs: list[dict[str, Any]]) -> None:
    headers = (
        "LABEL",
        "LOADED",
        "STATE",
        "LAST_EXIT",
        "LAST_RUN",
        "NEXT_RUN",
        "RUNS",
        "LOG_BYTES",
    )
    rows = [
        (
            job["label"],
            "yes" if job["loaded"] else "no",
            job["state"],
            printable(job["last_exit"]),
            printable(job["last_run"]),
            printable(job["next_run"]),
            printable(job["runs"]),
            printable(job["log_bytes"]),
        )
        for job in jobs
    ]
    widths = [
        max([len(header), *(len(row[index]) for row in rows)])
        for index, header in enumerate(headers)
    ]

    def formatted_row(row: tuple[str, ...]) -> str:
        return "  ".join(
            value.ljust(width) for value, width in zip(row, widths)
        ).rstrip()

    print(formatted_row(headers))
    if not jobs:
        print("(no jobs)")
        return
    for row in rows:
        print(formatted_row(row))


def program_for(plist: dict[str, Any]) -> str | None:
    arguments = plist.get("ProgramArguments")
    if isinstance(arguments, list) and arguments and isinstance(arguments[0], str):
        return arguments[0]
    program = plist.get("Program")
    return program if isinstance(program, str) else None


def schedule_for(plist: dict[str, Any]) -> Any:
    if "StartCalendarInterval" in plist:
        return plist["StartCalendarInterval"]
    if "StartInterval" in plist:
        return plist["StartInterval"]
    return None


def path_for(plist: dict[str, Any], key: str) -> str | None:
    value = plist.get(key)
    return os.path.expanduser(value) if isinstance(value, str) and value else None


def detail_job(job: dict[str, Any]) -> dict[str, Any]:
    detail = public_job(job)
    plist = job["_plist"]
    detail.update(
        {
            "program": program_for(plist),
            "schedule": schedule_for(plist),
            "stdout": path_for(plist, "StandardOutPath"),
            "stderr": path_for(plist, "StandardErrorPath"),
        }
    )
    return detail


def print_detail(detail: dict[str, Any]) -> None:
    order = (
        "label",
        "loaded",
        "state",
        "last_exit",
        "last_run",
        "next_run",
        "runs",
        "log_bytes",
        "program",
        "schedule",
        "stdout",
        "stderr",
    )
    for key in order:
        value = detail[key]
        if key == "loaded":
            value = "yes" if value else "no"
        elif key == "schedule" and value is not None:
            value = json.dumps(value, ensure_ascii=True, sort_keys=True)
        print(f"{key}: {printable(value)}")


def print_tail(path: str | None, count: int) -> None:
    if path is None:
        print("(no error log)")
        return
    try:
        with open(path, encoding="utf-8", errors="replace") as source:
            lines = deque(source, maxlen=count)
    except OSError:
        print("(no error log)")
        return
    print(f"=== last {count} lines of {path} ===")
    for line in lines:
        print(line, end="" if line.endswith("\n") else "\n")


def environment_now(parser: UsageParser | None = None) -> float:
    value = os.environ.get("LAUNCHD_STATUS_NOW")
    if value is None:
        return time.time()
    try:
        return float(value)
    except ValueError:
        message = "LAUNCHD_STATUS_NOW must be epoch seconds"
        if parser is not None:
            parser.error(message)
        print(message, file=sys.stderr)
        raise SystemExit(EXIT_USAGE)


def main(argv: list[str] | None = None) -> int:
    system = os.environ.get("LAUNCHD_STATUS_SYSTEM", platform.system())
    if system != "Darwin":
        print("launchd exists only on macOS", file=sys.stderr)
        return 2

    args = parse_args(sys.argv[1:] if argv is None else argv)
    folder = Path(
        os.path.expanduser(
            os.environ.get("LAUNCHD_STATUS_PLIST_DIR", "~/Library/LaunchAgents")
        )
    )
    executable = os.environ.get("LAUNCHD_STATUS_LAUNCHCTL", "launchctl")
    jobs = read_jobs(folder, executable, environment_now())
    if args.prefix:
        jobs = [
            job
            for job in jobs
            if any(job["label"].startswith(prefix) for prefix in args.prefix)
        ]

    if args.label is not None:
        selected = next((job for job in jobs if job["label"] == args.label), None)
        if selected is None:
            print(f"unknown label: {args.label}", file=sys.stderr)
            return EXIT_USAGE
        detail = detail_job(selected)
        if args.as_json:
            print(json.dumps(detail, indent=2, sort_keys=True))
        else:
            print_detail(detail)
            if args.tail is not None:
                print_tail(detail["stderr"], args.tail)
        return 0

    if args.as_json:
        print(json.dumps([public_job(job) for job in jobs], indent=2, sort_keys=True))
    else:
        print_table(jobs)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
