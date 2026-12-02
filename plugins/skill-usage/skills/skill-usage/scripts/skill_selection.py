#!/usr/bin/env python3
"""Measures how often Claude Code picks the right skill for a request.

Each request in the --requests file is sent once to `claude -p` in a throwaway folder, with hooks,
session records, and MCP servers off and only read tools allowed. The first `Skill` call in the
stream is the agent's pick, and the process is stopped there, so the skill itself never runs.

One row per request is appended to the --results file. Running the same command again skips the
requests that already have a judged row, so a stopped run continues where it ended.

The report has three lines:
  ran N, not judged M      runs that ended without a Skill call or a result are not judged
  wrong pick X/Y (P%)      skill requests whose first skill was another one, or none
  needless load X/Y (P%)   requests that need no skill but loaded one

Every request starts Claude Code once and uses the person's plan. Only the Python standard library
is used, and the only programs started are Claude Code (SKILL_USAGE_CLAUDE_BIN, default `claude`)
and `git`, which makes the throwaway folder a repository.
"""
import argparse
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

NAME = "skill_selection"
TOOLS = "Skill,Read,Grep,Glob"
# Variables that tell a child it runs inside Claude Code; removing them lets each run start fresh.
NESTED_ENV = ("CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT")


class InputError(Exception):
    """A problem with the arguments or the requests file, found before anything starts."""


def count(minimum):
    def parse(text):
        try:
            value = int(text)
        except ValueError:
            raise argparse.ArgumentTypeError("%r is not a whole number" % text)
        if value < minimum:
            raise argparse.ArgumentTypeError("%d is below %d" % (value, minimum))
        return value

    return parse


def parse_args(argv):
    parser = argparse.ArgumentParser(
        prog="skill_selection.py",
        description="Measure how often Claude Code picks the right skill for each request.",
    )
    parser.add_argument("--requests", required=True, help="requests to send, one JSON object per line")
    parser.add_argument("--results", required=True, help="file the rows are appended to; made private")
    parser.add_argument("--settings", default="{}", help='settings to compare as JSON, e.g. \'{"skillListingMaxDescChars":120}\'')
    parser.add_argument("--model", default="", help="model for every run; the person's own default when left out")
    parser.add_argument("--jobs", type=count(1), default=4, help="runs at the same time (default 4)")
    parser.add_argument("--turns", type=count(1), default=3, help="--max-turns of each run (default 3)")
    parser.add_argument("--limit", type=count(0), default=0, help="send only the first N requests; 0 sends all (default)")
    parser.add_argument("--timeout", type=count(1), default=240, help="seconds before a run is stopped (default 240)")
    return parser.parse_args(argv)


def read_settings(text):
    try:
        settings = json.loads(text)
    except ValueError as error:
        raise InputError("--settings is not JSON: %s" % error)
    if not isinstance(settings, dict):
        raise InputError("--settings must be a JSON object, such as '{\"skillListingMaxDescChars\":120}'")
    settings["disableAllHooks"] = True
    return json.dumps(settings)


def read_requests(path, limit):
    try:
        with open(path, encoding="utf-8") as handle:
            lines = handle.read().splitlines()
    except (OSError, UnicodeDecodeError) as error:
        raise InputError("--requests cannot be read: %s" % error)
    requests, seen = [], set()
    for number, line in enumerate(lines, 1):
        if not line.strip():
            continue
        where = "%s:%d" % (path, number)
        try:
            request = json.loads(line)
        except ValueError as error:
            raise InputError("--requests %s is not JSON: %s" % (where, error))
        if not isinstance(request, dict):
            raise InputError("--requests %s is not a JSON object" % where)
        problem = request_problem(request)
        if problem:
            raise InputError("--requests %s %s" % (where, problem))
        if request["id"] in seen:
            raise InputError("--requests %s repeats the id %r" % (where, request["id"]))
        seen.add(request["id"])
        requests.append(request)
    if not requests:
        raise InputError("--requests %s holds no requests" % path)
    return requests[:limit] if limit else requests


def request_problem(request):
    if not isinstance(request.get("id"), str) or not request["id"]:
        return "needs a text id"
    if request.get("kind") not in ("skill", "none"):
        return 'needs kind "skill" or "none"'
    if not isinstance(request.get("prompt"), str) or not request["prompt"].strip():
        return "needs a text prompt"
    if request["kind"] == "skill" and (not isinstance(request.get("expected"), str) or not request["expected"]):
        return 'of kind "skill" needs the expected skill as "<plugin>:<skill>"'
    accepts = request.get("accepts", [])
    if not isinstance(accepts, list) or not all(isinstance(name, str) for name in accepts):
        return "has accepts that is not a list of skill names"
    return ""


def read_rows(path):
    """Rows of the results file; a line cut short by a stopped run is skipped."""
    if not os.path.exists(path):
        return []
    rows = []
    try:
        with open(path, encoding="utf-8", errors="replace") as handle:
            lines = handle.readlines()
    except OSError as error:
        raise InputError("--results cannot be read: %s" % error)
    for line in lines:
        try:
            row = json.loads(line)
        except ValueError:
            continue
        if isinstance(row, dict) and isinstance(row.get("id"), str):
            rows.append(row)
    return rows


def open_results(path):
    """Makes the results file, and its folder when missing, readable only by the person."""
    folder = os.path.dirname(os.path.abspath(path))
    try:
        os.makedirs(folder, mode=0o700, exist_ok=True)
        os.close(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600))
        os.chmod(path, 0o600)
    except OSError as error:
        raise InputError("--results cannot be written: %s" % error)


def make_workspace(folder):
    """A small git folder, so a run that looks around finds an ordinary project."""
    with open(os.path.join(folder, "README.md"), "w", encoding="utf-8") as handle:
        handle.write("# sample\n\nA small calculator.\n")
    with open(os.path.join(folder, "calc.py"), "w", encoding="utf-8") as handle:
        handle.write("def add(a, b):\n    return a + b\n")
    try:
        subprocess.run(["git", "init", "-q", folder], stdin=subprocess.DEVNULL,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    except OSError:
        pass


class Runs:
    """Starts the runs and stops every one of them, with the programs it started, when asked."""

    def __init__(self, args, claude, settings, workspace):
        self.args = args
        self.claude = claude
        self.settings = settings
        self.workspace = workspace
        self.env = {key: value for key, value in os.environ.items() if key not in NESTED_ENV}
        self.lock = threading.Lock()
        self.live = set()
        self.stopping = threading.Event()

    def command(self, prompt):
        command = [
            self.claude, "-p", prompt,
            "--output-format", "stream-json", "--verbose",
            "--no-session-persistence",
            "--strict-mcp-config",
            "--max-turns", str(self.args.turns),
            "--settings", self.settings,
            "--tools", TOOLS,
        ]
        if self.args.model:
            command += ["--model", self.args.model]
        return command

    def kill(self, proc):
        # Called only while proc is in self.live, so it has not been waited for and its id is not reused.
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except OSError:
            try:
                proc.kill()
            except OSError:
                pass

    def stop_all(self):
        self.stopping.set()
        with self.lock:
            for proc in list(self.live):
                self.kill(proc)

    def timed_out(self, proc):
        with self.lock:
            if proc in self.live:
                self.kill(proc)

    def measure(self, request):
        started = time.time()
        proc = subprocess.Popen(
            self.command(request["prompt"]), cwd=self.workspace, env=self.env,
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            text=True, encoding="utf-8", errors="replace", start_new_session=True,
        )
        with self.lock:
            self.live.add(proc)
            if self.stopping.is_set():
                self.kill(proc)
        timer = threading.Timer(self.args.timeout, self.timed_out, (proc,))
        timer.daemon = True
        timer.start()
        first_skill = skill_args = None
        called = judged = False
        tools_before = []
        stdout = proc.stdout
        assert stdout is not None  # started with stdout=PIPE
        try:
            for line in iter(stdout.readline, ""):
                try:
                    event = json.loads(line)
                except ValueError:
                    continue
                if not isinstance(event, dict):
                    continue
                if event.get("type") == "assistant":
                    content = (event.get("message") or {}).get("content") or []
                    for part in content if isinstance(content, list) else []:
                        if not isinstance(part, dict) or part.get("type") != "tool_use":
                            continue
                        if part.get("name") == "Skill":
                            given = part.get("input") or {}
                            first_skill, skill_args = given.get("skill"), given.get("args")
                            called = True
                            break
                        tools_before.append(part.get("name"))
                    if called:
                        break
                elif event.get("type") == "result":
                    # A run that ended in an error, such as a usage limit or a failed sign-in, picked
                    # nothing; only a finished run or one that used all its turns counts as no skill.
                    judged = not event.get("is_error") or event.get("subtype") == "error_max_turns"
        finally:
            timer.cancel()
            with self.lock:
                self.kill(proc)
                self.live.discard(proc)
            proc.wait()
            stdout.close()
        return {
            "id": request["id"],
            "kind": request["kind"],
            "expected": request.get("expected"),
            "accepts": request.get("accepts", []),
            "first_skill": first_skill,
            "skill_args": skill_args,
            "tools_before": tools_before,
            "status": "ok" if (called or judged) else "unknown",
            "duration_sec": round(time.time() - started, 1),
        }


def run_all(todo, args, claude, settings):
    write_lock = threading.Lock()
    finished = [0]
    with tempfile.TemporaryDirectory(prefix="skill-selection-") as workspace:
        make_workspace(workspace)
        runs = Runs(args, claude, settings, workspace)

        def one(request):
            if runs.stopping.is_set():
                return
            row = runs.measure(request)
            if runs.stopping.is_set():
                return
            with write_lock:
                with open(args.results, "a", encoding="utf-8") as handle:
                    handle.write(json.dumps(row, ensure_ascii=False) + "\n")
                finished[0] += 1
                print("%d/%d %s %s" % (finished[0], len(todo), row["id"], row["status"]), file=sys.stderr, flush=True)

        pool = ThreadPoolExecutor(max_workers=args.jobs)
        futures = [pool.submit(one, request) for request in todo]
        try:
            for future in as_completed(futures):
                future.result()
        except KeyboardInterrupt:
            runs.stop_all()
            pool.shutdown(wait=True)
            print("%s: stopped; run the same command again to continue" % NAME, file=sys.stderr)
            return False
        except BaseException:
            runs.stop_all()
            pool.shutdown(wait=True)
            raise
        pool.shutdown(wait=True)
    return True


def rate(hit, total):
    if not total:
        return "%d/0 (not measured)" % hit
    return "%d/%d (%.1f%%)" % (hit, total, hit * 100.0 / total)


def report(rows):
    latest = {}
    for row in rows:
        latest[row["id"]] = row
    rows = list(latest.values())
    judged = [row for row in rows if row.get("status") == "ok"]
    skill = [row for row in judged if row.get("kind") == "skill"]
    none = [row for row in judged if row.get("kind") == "none"]

    def right(row):
        return row.get("first_skill") == row.get("expected") or row.get("first_skill") in (row.get("accepts") or [])

    other = sorted((row for row in skill if row.get("first_skill") and not right(row)), key=lambda row: row["id"])
    missed = sorted((row for row in skill if not row.get("first_skill")), key=lambda row: row["id"])
    needless = sorted((row for row in none if row.get("first_skill")), key=lambda row: row["id"])

    print("ran %d, not judged %d" % (len(rows), len(rows) - len(judged)))
    print("wrong pick %s: another skill %d, no skill %d" % (rate(len(other) + len(missed), len(skill)), len(other), len(missed)))
    print("needless load %s" % rate(len(needless), len(none)))
    for row in other:
        print("another skill: %s -> %s" % (row.get("expected"), row.get("first_skill")))
    for row in missed:
        print("no skill: %s" % row.get("expected"))
    for row in needless:
        print("needless load: %s -> %s" % (row["id"], row.get("first_skill")))


def main(argv=None):
    args = parse_args(argv)
    try:
        settings = read_settings(args.settings)
        requests = read_requests(args.requests, args.limit)
        done = {row["id"] for row in read_rows(args.results) if row.get("status") == "ok"}
        todo = [request for request in requests if request["id"] not in done]
        claude = os.environ.get("SKILL_USAGE_CLAUDE_BIN") or "claude"
        if todo and not shutil.which(claude):
            raise InputError("%s was not found; install Claude Code or set SKILL_USAGE_CLAUDE_BIN" % claude)
        open_results(args.results)
    except InputError as error:
        print("%s: %s" % (NAME, error), file=sys.stderr)
        return 2
    try:
        if todo and not run_all(todo, args, claude, settings):
            return 130
        rows = read_rows(args.results)
    except (OSError, InputError) as error:
        print("%s: stopped: %s" % (NAME, error), file=sys.stderr)
        return 1
    report(rows)
    return 0


if __name__ == "__main__":
    sys.exit(main())
