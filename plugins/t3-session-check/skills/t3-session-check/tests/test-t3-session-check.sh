#!/usr/bin/env bash
# Acceptance tests for the t3-session-check plugin.  They create only a
# throwaway userdata directory and never look at the user's real T3 data.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
SKILL="$HERE/.."
PLUGIN="$SKILL/../.."
ROOT="$PLUGIN/../.."
SCRIPT="$SKILL/scripts/t3_session_check.py"
PASS=0
FAIL=0
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT

ok() { PASS=$((PASS + 1)); printf 'ok    %s\n' "$1"; }
ng() { FAIL=$((FAIL + 1)); printf 'FAIL  %s\n' "$1"; printf '  %s\n' "$why"; }
check() { why=; if "$2"; then ok "$1"; else ng "$1"; fi; }

need_script() {
  if [ ! -f "$SCRIPT" ]; then
    why="missing plugin script: plugins/t3-session-check/skills/t3-session-check/scripts/t3_session_check.py"
    return 1
  fi
}

python3 - "$T/userdata" <<'PY'
import datetime as dt
import json
import os
import sqlite3
import sys

userdata = sys.argv[1]
os.makedirs(os.path.join(userdata, "logs", "provider"))
db = sqlite3.connect(os.path.join(userdata, "statev2.sqlite"))
db.executescript("""
CREATE TABLE orchestration_events (
 sequence INTEGER PRIMARY KEY, event_id TEXT NOT NULL UNIQUE,
 aggregate_kind TEXT NOT NULL, stream_id TEXT NOT NULL, stream_version INTEGER NOT NULL,
 event_type TEXT NOT NULL, occurred_at TEXT NOT NULL, command_id TEXT,
 causation_event_id TEXT, correlation_id TEXT, actor_kind TEXT NOT NULL,
 payload_json TEXT NOT NULL, metadata_json TEXT NOT NULL);
CREATE TABLE projection_projects (
 project_id TEXT PRIMARY KEY, title TEXT NOT NULL, workspace_root TEXT NOT NULL,
 scripts_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT);
CREATE TABLE projection_threads (
 thread_id TEXT PRIMARY KEY, project_id TEXT NOT NULL, title TEXT NOT NULL,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, archived_at TEXT,
 settled_override TEXT, settled_at TEXT, unsettled_at TEXT);
CREATE TABLE projection_thread_pull_requests (
 thread_id TEXT NOT NULL, host TEXT NOT NULL, repository TEXT NOT NULL, number INTEGER NOT NULL,
 url TEXT NOT NULL, source TEXT NOT NULL, linked_at TEXT NOT NULL, snapshot_json TEXT,
 stack_json TEXT, PRIMARY KEY(thread_id, host, repository, number));
""")
now = dt.datetime.now(dt.timezone.utc)
seq = 0
def stamp(seconds):
    return (now - dt.timedelta(seconds=seconds)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
def thread(tid, location="list"):
    deleted = stamp(1) if location == "deleted" else None
    archived = stamp(1) if location == "archived" else None
    settled = "settled" if location == "settled" else None
    settled_at = stamp(1) if settled else None
    db.execute("INSERT INTO projection_threads VALUES (?, 'p1', ?, ?, ?, ?, ?, ?, ?, NULL)",
               (tid, tid, stamp(9000), stamp(9000), deleted, archived, settled, settled_at))
def event(tid, typ, ago, command="", actor="server", payload=None):
    global seq
    seq += 1
    if payload is None:
        payload = {}
    db.execute("INSERT INTO orchestration_events VALUES (?, ?, 'thread', ?, ?, ?, ?, ?, NULL, NULL, ?, ?, '{}')",
               (seq, f"e{seq}", tid, seq, typ, stamp(ago), command, actor, json.dumps(payload)))
def session(tid, status, ago, command=""):
    event(tid, "thread.session-set", ago, command, "provider",
          {"session": {"status": status}})
def pr(tid, source, state):
    db.execute("INSERT INTO projection_thread_pull_requests VALUES (?, 'github', 'example/repo', ?, 'https://example.invalid/pr', ?, ?, ?, NULL)",
               (tid, seq + 1, source, stamp(9000), json.dumps({"state": state})))

db.execute("INSERT INTO projection_projects VALUES ('p1', 'example-project', '/fixture', '[]', ?, ?, NULL)", (stamp(9000), stamp(9000)))
# One representative for each original eight causes, in output order.
thread("merged", "settled"); pr("merged", "agent", "merged"); event("merged", "thread.settled", 7200, "server:auto-settle:merged")
thread("inactive", "settled"); event("inactive", "thread.settled", 6900, "server:auto-settle:inactive")
thread("screen", "settled"); event("screen", "thread.settled", 6600, "screen", "client")
thread("deleted", "deleted"); event("deleted", "thread.deleted", 6300)
thread("archived", "archived"); event("archived", "thread.archived", 6000)
thread("idle"); session("idle", "ready", 5700); session("idle", "stopped", 3900, "provider:idle-event:stop")
thread("interrupted"); event("interrupted", "thread.turn-interrupt-requested", 3600); session("interrupted", "stopped", 3595)
thread("unknown"); session("unknown", "ready", 3300); session("unknown", "stopped", 3000, "provider:unknown-event:stop")
# Unknown-settle branches and the dismissed PR branch.
thread("bad-prefix", "settled"); event("bad-prefix", "thread.settled", 2700, "server:changed-settle")
thread("open-pr", "settled"); pr("open-pr", "agent", "open"); event("open-pr", "thread.settled", 2400, "server:auto-settle:open")
thread("dismissed", "settled"); pr("dismissed", "stack-dismissed", "merged"); event("dismissed", "thread.settled", 2100, "server:auto-settle:dismissed")
# Excluded import, folding beside three terminal events, and repeated stops.
thread("import:old", "settled"); event("import:old", "thread.settled", 1800, "server:auto-settle:import")
thread("fold-settle", "settled"); event("fold-settle", "thread.settled", 1500, "server:auto-settle:fold"); session("fold-settle", "stopped", 1495)
thread("fold-delete", "deleted"); event("fold-delete", "thread.deleted", 1200); session("fold-delete", "stopped", 1195)
thread("fold-archive", "archived"); event("fold-archive", "thread.archived", 900); session("fold-archive", "stopped", 895)
thread("duplicate"); session("duplicate", "ready", 700); session("duplicate", "stopped", 600); session("duplicate", "stopped", 595)
# Both sides of the 29-minute boundary and a task that must not update the session.
thread("idle-29"); session("idle-29", "ready", 2400); session("idle-29", "stopped", 660)
thread("idle-28"); session("idle-28", "ready", 2300); session("idle-28", "stopped", 620)
thread("task-after-session"); session("task-after-session", "ready", 2600); event("task-after-session", "thread.activity-appended", 300, payload={"activity": {"kind": "task.completed"}}); session("task-after-session", "stopped", 120)
db.commit(); db.close()
log = os.path.join(userdata, "logs", "provider", "events.unknown.log")
with open(log, "w", encoding="utf-8") as f:
    f.write('{"type":"session.exited","eventId":"wrong","createdAt":"%s","payload":{"exitKind":"by-time"}}\n' % stamp(3000))
    f.write('SECRET-SHOULD-NOT-REACH-OUTPUT\n')
    f.write('{"type":"session.exited","eventId":"unknown-event","createdAt":"%s","payload":{"exitKind":"graceful"}}\n' % stamp(3000))
PY

run() { python3 "$SCRIPT" --userdata "$T/userdata" "$@"; }
has_row() { printf '%s\n' "$1" | grep -Fq "| example-project | $2 | $3 | $4 | $5 |"; }
count_thread() { printf '%s\n' "$1" | grep -Fc "| $2 |"; }

eight_kinds() {
  need_script || return
  local out previous pos
  out="$(run)" || { why="script exited while reading the fixture"; return 1; }
  has_row "$out" merged 'auto-settle (merged PR)' settled - &&
  has_row "$out" inactive 'auto-settle (inactive)' settled - &&
  has_row "$out" screen 'settled from the screen' settled - &&
  has_row "$out" deleted deleted deleted - &&
  has_row "$out" archived archived archived - &&
  has_row "$out" idle 'idle stop (30 min)' list - &&
  has_row "$out" interrupted interrupted list - &&
  has_row "$out" unknown unknown list graceful || { why="the eight expected rows, columns, or causes differ"; return 1; }
  previous=0
  for pos in $(printf '%s\n' "$out" | grep -nE '\| example-project \| (merged|inactive|screen|deleted|archived|idle|interrupted|unknown) \|' | cut -d: -f1); do
    [ "$pos" -gt "$previous" ] || { why="event rows are not oldest first"; return 1; }; previous=$pos
  done
}

unknown_settles() {
  need_script || return
  local out; out="$(run)" || { why="script exited while reading the fixture"; return 1; }
  has_row "$out" bad-prefix 'unknown (settle)' settled - && has_row "$out" open-pr 'unknown (settle)' settled - && has_row "$out" dismissed 'auto-settle (inactive)' settled - || { why="unknown-settle or dismissed-PR classification differs"; return 1; }
}

folded_and_repeated() {
  need_script || return
  local out; out="$(run)" || { why="script exited while reading the fixture"; return 1; }
  [ "$(count_thread "$out" 'import:old')" = 0 ] && [ "$(count_thread "$out" fold-settle)" = 1 ] && [ "$(count_thread "$out" fold-delete)" = 1 ] && [ "$(count_thread "$out" fold-archive)" = 1 ] && [ "$(count_thread "$out" duplicate)" = 1 ] || { why="imports, folded stops, or duplicate stops produced extra rows"; return 1; }
}

idle_boundary() {
  need_script || return
  local out; out="$(run)" || { why="script exited while reading the fixture"; return 1; }
  has_row "$out" idle-29 'idle stop (30 min)' list - && has_row "$out" idle-28 unknown list unknown && has_row "$out" task-after-session 'idle stop (30 min)' list - || { why="the 29-minute session-update boundary or task activity rule differs"; return 1; }
}

provider_exit_kind() {
  need_script || return
  local out; out="$(run)" || { why="script exited while reading the fixture"; return 1; }
  has_row "$out" unknown unknown list graceful && has_row "$out" idle-28 unknown list unknown && ! printf '%s\n' "$out" | grep -Fq 'SECRET-SHOULD-NOT-REACH-OUTPUT' || { why="provider exitKind matching or log filtering differs"; return 1; }
}

read_only() {
  need_script || return
  local before after out
  before="$(python3 - "$T/userdata" <<'PY'
import hashlib, os, sys
for root, _, files in os.walk(sys.argv[1]):
 for name in sorted(files):
  path=os.path.join(root,name); print(os.path.relpath(path,sys.argv[1]), hashlib.sha256(open(path,'rb').read()).hexdigest())
PY
)"
  out="$(run)" || { why="script exited while reading the fixture"; return 1; }
  after="$(python3 - "$T/userdata" <<'PY'
import hashlib, os, sys
for root, _, files in os.walk(sys.argv[1]):
 for name in sorted(files):
  path=os.path.join(root,name); print(os.path.relpath(path,sys.argv[1]), hashlib.sha256(open(path,'rb').read()).hexdigest())
PY
)"
  [ "$before" = "$after" ] && grep -Fq 'mode=ro' "$SCRIPT" || { why="the fixture changed or the database URI lacks mode=ro"; return 1; }
}

missing_empty_options() {
  need_script || return
  local missing="$T/missing" empty="$T/empty" unreadable="$T/unreadable" output rc
  mkdir -p "$missing" "$empty" "$unreadable"; cp "$T/userdata/statev2.sqlite" "$unreadable/statev2.sqlite"; chmod 000 "$unreadable/statev2.sqlite"
  output="$(python3 "$SCRIPT" --userdata "$missing" 2>&1)"; rc=$?; [ "$rc" = 1 ] && [ "$(printf '%s\n' "$output" | grep -c .)" = 1 ] || { chmod 600 "$unreadable/statev2.sqlite"; why="missing database did not exit 1 with one reason line"; return 1; }
  output="$(python3 "$SCRIPT" --userdata "$unreadable" 2>&1)"; rc=$?; chmod 600 "$unreadable/statev2.sqlite"; [ "$rc" = 1 ] && [ "$(printf '%s\n' "$output" | grep -c .)" = 1 ] || { why="unreadable database did not exit 1 with one reason line"; return 1; }
  output="$(python3 "$SCRIPT" --userdata "$empty" 2>&1)"; rc=$?; [ "$rc" = 1 ] || { why="empty fixture without a database was not refused"; return 1; }
  # A window whose events make no row (session updates without a stop) still says how many events it scanned.
  local quiet="$T/quiet" scanned
  mkdir -p "$quiet"; cp "$T/userdata/statev2.sqlite" "$quiet/statev2.sqlite"
  scanned="$(python3 - "$quiet/statev2.sqlite" <<'PY'
import sqlite3, sys
db = sqlite3.connect(sys.argv[1])
db.execute("DELETE FROM orchestration_events WHERE NOT (event_type = 'thread.session-set' AND payload_json LIKE '%\"ready\"%')")
db.commit()
print(db.execute("SELECT count(*) FROM orchestration_events").fetchone()[0])
db.close()
PY
)"
  output="$(python3 "$SCRIPT" --userdata "$quiet" --hours 24)" || { why="a window without rows was refused"; return 1; }
  ! printf '%s\n' "$output" | grep -Fq '| example-project |' && printf '%s\n' "$output" | grep -Fq "Scanned $scanned events" || { why="a window without rows did not say it scanned $scanned events: $output"; return 1; }
  T3_USERDATA_DIR="$T/userdata" python3 "$SCRIPT" --hours 24 >/dev/null || { why="T3_USERDATA_DIR was not used"; return 1; }
  python3 "$SCRIPT" --userdata "$T/userdata" --hours 0 >/dev/null 2>&1; [ "$?" = 64 ] || { why="--hours 0 did not exit 64"; return 1; }
  python3 "$SCRIPT" --userdata "$T/userdata" --hours x >/dev/null 2>&1; [ "$?" = 64 ] || { why="--hours x did not exit 64"; return 1; }
}

python_only_and_invocable() {
  need_script || return
  python3 - "$SCRIPT" <<'PY'
import ast, sys
tree = ast.parse(open(sys.argv[1], encoding="utf-8").read())
stdlib = getattr(sys, "stdlib_module_names", set()) | {"__future__"}
for node in ast.walk(tree):
    if isinstance(node, ast.Import):
        names = [name.name.split(".")[0] for name in node.names]
    elif isinstance(node, ast.ImportFrom):
        names = [(node.module or "").split(".")[0]]
    else:
        continue
    if any(name and name not in stdlib for name in names): raise SystemExit(1)
source = open(sys.argv[1], encoding="utf-8").read()
raise SystemExit(0 if "subprocess" not in source and "os.system" not in source else 1)
PY
  [ -f "$SKILL/agents/openai.yaml" ] && ! grep -Eq 'allow_implicit_invocation:[[:space:]]*false' "$SKILL/agents/openai.yaml" && ! grep -Eq 'disable-model-invocation:[[:space:]]*true' "$SKILL/SKILL.md" || { why="the skill is not implicitly invocable with only Python"; return 1; }
}

listed_and_documented() {
  need_script || return
  local path
  python3 - "$ROOT/.claude-plugin/marketplace.json" <<'PY'
import json, sys
rows=json.load(open(sys.argv[1], encoding="utf-8")).get("plugins", [])
raise SystemExit(0 if any(row.get("name")=="t3-session-check" and row.get("source")=="./plugins/t3-session-check" for row in rows) else 1)
PY
  [ "$?" = 0 ] || { why="marketplace entry is missing"; return 1; }
  grep -Fq '[t3-session-check](plugins/t3-session-check)' "$ROOT/README.md" && grep -Fq '[t3-session-check](plugins/t3-session-check)' "$ROOT/README.ja.md" || { why="root README links are missing"; return 1; }
  for path in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md CHANGELOG.md; do [ -f "$PLUGIN/$path" ] || { why="missing plugin file $path"; return 1; }; done
  grep -Fq 'statev2.sqlite' "$PLUGIN/README.md" && grep -Fqi 'writes nothing' "$PLUGIN/README.md" && grep -Fq 'statev2.sqlite' "$PLUGIN/README.ja.md" && grep -Eq '書き込まない|書き込みません' "$PLUGIN/README.ja.md" || { why="plugin READMEs do not name statev2.sqlite and the read-only guarantee"; return 1; }
}

check 'each of the eight kinds gets its cause' eight_kinds
check 'events the rules cannot place show as unknown' unknown_settles
check 'imports, folded stops, and repeated stops are not extra rows' folded_and_repeated
check 'the idle stop is measured from the last session update' idle_boundary
check 'an unknown stop shows only the exitKind of its provider log' provider_exit_kind
check 'the script only reads' read_only
check 'missing data, empty windows, and the options' missing_empty_options
check 'the skill needs only Python and can start from the question' python_only_and_invocable
check 'the plugin is listed and documented' listed_and_documented

printf '%d passed, %d failed\n' "$PASS" "$FAIL"
printf 'checks: %d\n' "$((PASS + FAIL))"
[ "$FAIL" -eq 0 ] || exit 1
