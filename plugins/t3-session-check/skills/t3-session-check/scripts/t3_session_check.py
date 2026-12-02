#!/usr/bin/env python3
"""Explain why T3 Code threads left the list or their sessions stopped."""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sqlite3
import stat
import sys
from typing import Any, Iterable
from urllib.parse import quote


EXIT_USAGE = 64
NEAR_SECONDS = 10
IDLE_SECONDS = 29 * 60
CAUSES = (
    "auto-settle (merged PR)",
    "auto-settle (inactive)",
    "settled from the screen",
    "deleted",
    "archived",
    "idle stop (30 min)",
    "interrupted",
    "unknown",
    "unknown (settle)",
)
REQUEST_TYPES = {
    "thread.session-stop-requested",
    "thread.turn-interrupt-requested",
    "thread.deleted",
    "thread.archived",
}
TERMINAL_TYPES = {"thread.settled", "thread.deleted", "thread.archived"}
SAFE_THREAD_ID = re.compile(r"^[A-Za-z0-9._-]+$")
PROVIDER_COMMAND = re.compile(r"^provider:([^:]+):")


class UsageParser(argparse.ArgumentParser):
    def error(self, message: str) -> None:
        self.print_usage(sys.stderr)
        self.exit(EXIT_USAGE, f"error: {message}\n")


def positive_integer(value: str) -> int:
    if not re.fullmatch(r"[1-9][0-9]*", value):
        raise argparse.ArgumentTypeError("must be a positive integer")
    return int(value)


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = UsageParser(description="Explain recent T3 Code thread exits.")
    parser.add_argument("--hours", type=positive_integer, default=24, metavar="N")
    parser.add_argument("--userdata", metavar="DIR")
    return parser.parse_args(argv)


def parse_time(value: str) -> datetime | None:
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed


def read_json(value: str) -> dict[str, Any]:
    try:
        parsed = json.loads(value)
    except (TypeError, json.JSONDecodeError):
        return {}
    return parsed if isinstance(parsed, dict) else {}


@dataclass(frozen=True)
class Event:
    sequence: int
    thread_id: str
    event_type: str
    occurred_at: str
    when: datetime
    command_id: str
    actor_kind: str
    payload: dict[str, Any]

    @property
    def is_stopped(self) -> bool:
        if self.event_type != "thread.session-set":
            return False
        session = self.payload.get("session")
        return isinstance(session, dict) and session.get("status") == "stopped"


@dataclass(frozen=True)
class OutputRow:
    event: Event
    cause: str


def load_events(connection: sqlite3.Connection) -> list[Event]:
    rows = connection.execute(
        """
        SELECT sequence, stream_id, event_type, occurred_at,
               coalesce(command_id, ''), actor_kind, payload_json
        FROM orchestration_events
        WHERE aggregate_kind = 'thread' AND substr(stream_id, 1, 7) <> 'import:'
        ORDER BY sequence
        """
    )
    events: list[Event] = []
    for row in rows:
        when = parse_time(row[3])
        if when is None:
            continue
        events.append(
            Event(
                sequence=row[0],
                thread_id=row[1],
                event_type=row[2],
                occurred_at=row[3],
                when=when,
                command_id=row[4],
                actor_kind=row[5],
                payload=read_json(row[6]),
            )
        )
    return events


def scope_sequences(connection: sqlite3.Connection, hours: int) -> set[int]:
    modifier = f"-{hours} hours"
    rows = connection.execute(
        """
        SELECT sequence
        FROM orchestration_events
        WHERE aggregate_kind = 'thread'
          AND substr(stream_id, 1, 7) <> 'import:'
          AND julianday(occurred_at) >= julianday('now', ?)
        """,
        (modifier,),
    )
    return {row[0] for row in rows}


def pull_request_facts(connection: sqlite3.Connection) -> dict[str, tuple[bool, bool]]:
    facts: dict[str, tuple[bool, bool]] = {}
    grouped: dict[str, list[str | None]] = defaultdict(list)
    for thread_id, source, snapshot_json in connection.execute(
        "SELECT thread_id, source, snapshot_json FROM projection_thread_pull_requests"
    ):
        if source is None or source == "stack-dismissed":
            continue
        state = read_json(snapshot_json).get("state")
        grouped[thread_id].append(state if isinstance(state, str) else None)
    for thread_id, states in grouped.items():
        facts[thread_id] = (True, any(state in {"merged", "closed"} for state in states))
    return facts


def classify_settle(event: Event, pr_facts: dict[str, tuple[bool, bool]]) -> str:
    if event.command_id.startswith("server:auto-settle:"):
        has_pr, terminal = pr_facts.get(event.thread_id, (False, False))
        if terminal:
            return "auto-settle (merged PR)"
        if not has_pr:
            return "auto-settle (inactive)"
        return "unknown (settle)"
    if event.actor_kind == "client":
        return "settled from the screen"
    return "unknown (settle)"


def seconds_between(left: Event, right: Event) -> float:
    return (left.when - right.when).total_seconds()


def terminal_near(stop: Event, events: Iterable[Event]) -> bool:
    return any(
        event.thread_id == stop.thread_id
        and event.event_type in TERMINAL_TYPES
        and abs(seconds_between(event, stop)) <= NEAR_SECONDS
        for event in events
    )


def repeated_stop(stop: Event, events: Iterable[Event]) -> bool:
    return any(
        event.thread_id == stop.thread_id
        and event.sequence < stop.sequence
        and event.is_stopped
        and seconds_between(event, stop) >= -NEAR_SECONDS
        for event in events
    )


def nearby_request(stop: Event, events: Iterable[Event]) -> bool | None:
    candidates = [
        event
        for event in events
        if event.thread_id == stop.thread_id
        and event.event_type in REQUEST_TYPES
        and seconds_between(event, stop) >= -NEAR_SECONDS
        and (event.when <= stop.when or event.sequence < stop.sequence)
    ]
    if not candidates:
        return None
    return any(event.event_type == "thread.turn-interrupt-requested" for event in candidates)


def previous_session(stop: Event, events: Iterable[Event]) -> Event | None:
    previous = [
        event
        for event in events
        if event.thread_id == stop.thread_id
        and event.event_type == "thread.session-set"
        and event.sequence < stop.sequence
    ]
    return max(previous, key=lambda event: event.sequence, default=None)


def classify_stop(stop: Event, events: list[Event]) -> str:
    request = nearby_request(stop, events)
    if request is True:
        return "interrupted"
    previous = previous_session(stop, events)
    if (
        request is None
        and previous is not None
        and seconds_between(stop, previous) >= IDLE_SECONDS
    ):
        return "idle stop (30 min)"
    return "unknown"


def build_rows(
    events: list[Event], in_scope: set[int], pr_facts: dict[str, tuple[bool, bool]]
) -> list[OutputRow]:
    rows: list[OutputRow] = []
    for event in events:
        if event.sequence not in in_scope:
            continue
        if event.event_type == "thread.settled":
            rows.append(OutputRow(event, classify_settle(event, pr_facts)))
        elif event.event_type == "thread.deleted":
            rows.append(OutputRow(event, "deleted"))
        elif event.event_type == "thread.archived":
            rows.append(OutputRow(event, "archived"))
        elif event.is_stopped:
            if repeated_stop(event, events) or terminal_near(event, events):
                continue
            rows.append(OutputRow(event, classify_stop(event, events)))
    return sorted(rows, key=lambda row: (row.event.when, row.event.sequence))


def load_projections(
    connection: sqlite3.Connection,
) -> tuple[dict[str, str], dict[str, tuple[Any, ...]]]:
    projects = {
        project_id: title
        for project_id, title in connection.execute(
            "SELECT project_id, title FROM projection_projects"
        )
    }
    threads = {
        thread_id: (project_id, title, deleted_at, archived_at, settled_override, settled_at)
        for thread_id, project_id, title, deleted_at, archived_at, settled_override, settled_at
        in connection.execute(
            """
            SELECT thread_id, project_id, title, deleted_at, archived_at,
                   settled_override, settled_at
            FROM projection_threads
            """
        )
    }
    return projects, threads


def location_for(thread: tuple[Any, ...] | None) -> str:
    if thread is None:
        return "list"
    if thread[2] is not None:
        return "deleted"
    if thread[3] is not None:
        return "archived"
    if thread[4] == "settled" and thread[5] is not None:
        return "settled"
    return "list"


def provider_files(provider_dir: Path, thread_id: str) -> list[Path]:
    if not SAFE_THREAD_ID.fullmatch(thread_id):
        return []
    base = provider_dir / f"events.{thread_id}.log"
    paths = [base]
    try:
        paths.extend(sorted(provider_dir.glob(f"events.{thread_id}.log.*")))
    except OSError:
        pass
    return paths


def provider_records(paths: Iterable[Path]) -> Iterable[dict[str, Any]]:
    for path in paths:
        try:
            source = path.open(encoding="utf-8", errors="replace")
        except OSError:
            continue
        with source:
            for line in source:
                record = read_json(line)
                if record.get("type") == "session.exited":
                    yield record


def record_exit_kind(record: dict[str, Any]) -> str:
    payload = record.get("payload")
    if not isinstance(payload, dict):
        return "unknown"
    value = payload.get("exitKind")
    return value if isinstance(value, str) and value else "unknown"


def same_time(left: Any, right: str) -> bool:
    if not isinstance(left, str):
        return False
    if left == right:
        return True
    parsed_left = parse_time(left)
    parsed_right = parse_time(right)
    return parsed_left is not None and parsed_right is not None and parsed_left == parsed_right


def exit_kind_for(provider_dir: Path, event: Event) -> str:
    match = PROVIDER_COMMAND.match(event.command_id)
    event_id = match.group(1) if match else None
    by_time: dict[str, Any] | None = None
    for record in provider_records(provider_files(provider_dir, event.thread_id)):
        if event_id is not None and record.get("eventId") == event_id:
            return record_exit_kind(record)
        if by_time is None and same_time(record.get("createdAt"), event.occurred_at):
            by_time = record
    return record_exit_kind(by_time) if by_time is not None else "unknown"


def markdown(value: Any) -> str:
    return str(value).replace("\t", " ").replace("\r", " ").replace("\n", " ").replace("|", r"\|")


def local_time(value: datetime) -> str:
    return value.astimezone().strftime("%Y-%m-%d %H:%M:%S")


def print_report(
    rows: list[OutputRow],
    scanned: int,
    hours: int,
    projects: dict[str, str],
    threads: dict[str, tuple[Any, ...]],
    provider_dir: Path,
) -> None:
    print("| time | project | thread | cause | where now | exitKind |")
    print("|---|---|---|---|---|---|")
    for row in rows:
        thread = threads.get(row.event.thread_id)
        project = projects.get(thread[0], "unknown") if thread is not None else "unknown"
        title = thread[1] if thread is not None else "unknown"
        exit_kind = (
            exit_kind_for(provider_dir, row.event) if row.cause == "unknown" else "-"
        )
        print(
            "| {} | {} | {} | {} | {} | {} |".format(
                local_time(row.event.when),
                markdown(project),
                markdown(title),
                row.cause,
                location_for(thread),
                markdown(exit_kind),
            )
        )
    counts = Counter(row.cause for row in rows)
    print()
    print(f"Total: {len(rows)}")
    for cause in CAUSES:
        print(f"- {cause}: {counts[cause]}")
    print(f"Scanned {scanned} events in the last {hours} hours.")


def one_line(message: object) -> str:
    return str(message).replace("\r", " ").replace("\n", " ")


def database_connection(path: Path) -> sqlite3.Connection:
    mode = path.stat().st_mode
    if stat.S_ISREG(mode) and mode & 0o444 == 0:
        raise PermissionError("the database is not readable")
    uri = f"file:{quote(str(path), safe='/')}?mode=ro"
    connection = sqlite3.connect(uri, uri=True, timeout=5.0)
    connection.execute("PRAGMA busy_timeout = 5000")
    return connection


def main(argv: list[str] | None = None) -> int:
    args = parse_args(sys.argv[1:] if argv is None else argv)
    userdata_value = args.userdata or os.environ.get("T3_USERDATA_DIR") or "~/.t3/userdata"
    userdata = Path(os.path.expanduser(userdata_value)).resolve()
    database = userdata / "statev2.sqlite"
    if not database.is_file():
        print(f"cannot read T3 Code database: {database} does not exist", file=sys.stderr)
        return 1
    try:
        connection = database_connection(database)
        with connection:
            in_scope = scope_sequences(connection, args.hours)
            events = load_events(connection)
            projects, threads = load_projections(connection)
            rows = build_rows(events, in_scope, pull_request_facts(connection))
        connection.close()
    except (OSError, sqlite3.Error) as error:
        print(f"cannot read T3 Code database: {one_line(error)}", file=sys.stderr)
        return 1
    print_report(
        rows,
        len(in_scope),
        args.hours,
        projects,
        threads,
        userdata / "logs" / "provider",
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
