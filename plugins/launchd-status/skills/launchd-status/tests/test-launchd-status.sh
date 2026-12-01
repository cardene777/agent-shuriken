#!/usr/bin/env bash
# Tests for launchd_status.py with a stand-in launchctl and throwaway plists.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
PLUGIN="$HERE/../../.."
ROOT="$PLUGIN/../.."
SCRIPT="$HERE/../scripts/launchd_status.py"
PASS=0
FAIL=0
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT

ok() { PASS=$((PASS + 1)); printf 'ok    %s\n' "$1"; }
ng() {
  FAIL=$((FAIL + 1))
  printf 'FAIL  %s\n' "$1"
  [ -z "${why:-}" ] || printf '  %s\n' "$why"
}
check() { why=; if "$2"; then ok "$1"; else ng "$1"; fi; }

export HOME="$T/home"
export T
export TZ=UTC
export LAUNCHD_STATUS_NOW=2000000000
export LAUNCHD_STATUS_SYSTEM=Darwin
export LAUNCHD_STATUS_PLIST_DIR="$T/agents"
export LAUNCHD_STATUS_LAUNCHCTL="$T/bin/launchctl"
mkdir -p "$HOME" "$T/agents" "$T/bin" "$T/mock" "$T/logs"

python3 -c '
import os, plistlib, sys
t = sys.argv[1]
logs = os.path.join(t, "logs")
agents = os.path.join(t, "agents")
jobs = {
  "com.example.daily": {
    "Label": "com.example.daily", "ProgramArguments": ["/usr/bin/true", "--token", "SECRET-ARG"],
    "StartCalendarInterval": {"Hour": 9, "Minute": 30},
    "StandardOutPath": os.path.join(logs, "daily.out"), "StandardErrorPath": os.path.join(logs, "daily.err"),
  },
  "com.example.weekly": {
    "Label": "com.example.weekly",
    "StartCalendarInterval": [{"Weekday": 1, "Hour": 4, "Minute": 0}, {"Weekday": 7, "Hour": 23, "Minute": 0}],
  },
  "com.example.interval": {
    "Label": "com.example.interval", "StartInterval": 3600,
    "StandardOutPath": os.path.join(logs, "interval.out"),
  },
  "com.example.never": {"Label": "com.example.never", "StartCalendarInterval": {"Month": 2, "Day": 31}},
  "org.other.job": {"Label": "org.other.job", "StartCalendarInterval": {"Minute": 0}},
}
for label, data in jobs.items():
    with open(os.path.join(agents, label + ".plist"), "wb") as f:
        plistlib.dump(data, f, fmt=plistlib.FMT_BINARY if label == "com.example.weekly" else plistlib.FMT_XML)
open(os.path.join(agents, "broken.plist"), "wb").write(b"not a plist")
open(os.path.join(logs, "daily.out"), "wb").write(b"x" * 100)
open(os.path.join(logs, "daily.err"), "wb").write(b"noise\nline-a\nline-b\n")
open(os.path.join(logs, "interval.out"), "wb").write(b"interval")
now = 2000000000
os.utime(os.path.join(logs, "daily.out"), (now - 3600, now - 3600))
os.utime(os.path.join(logs, "daily.err"), (now - 7200, now - 7200))
os.utime(os.path.join(logs, "interval.out"), (now - 5400, now - 5400))
' "$T"

printf '"LastExitStatus" = 0;\n' > "$T/mock/com.example.daily.list"
printf 'runs = 12\n' > "$T/mock/com.example.daily.print"
printf '"LastExitStatus" = 256;\n' > "$T/mock/com.example.weekly.list"
printf '"PID" = 4242;\n' > "$T/mock/com.example.interval.list"
printf 'service = good\n' > "$T/mock/org.other.job.list"

apply_launchctl() {
  local args="$*" label file
  printf '%s\n' "$args" >> "$T/launchctl.log"
  if [ "$1" = list ] && [ "$#" = 2 ]; then
    label="$2"; file="$T/mock/$label.list"
  elif [ "$1" = print ] && [ "$#" = 2 ]; then
    label="${2##*/}"; file="$T/mock/$label.print"
  else
    return 99
  fi
  [ -f "$file" ] || return 113
  cat "$file"
}
export -f apply_launchctl
cat > "$T/bin/launchctl" <<'SH'
#!/usr/bin/env bash
apply_launchctl "$@"
SH
chmod +x "$T/bin/launchctl"

run() { python3 "$SCRIPT" "$@"; }
exits_64() { run "$@" >/dev/null 2>&1; [ "$?" = 64 ]; }

table_lists_each_plist() {
  local table err rows json prefixes rc
  table="$(run 2>"$T/table.err")"; rc=$?; err="$(cat "$T/table.err")"
  [ "$rc" = 0 ] || { why="default run exited $rc"; return 1; }
  printf '%s\n' "$table" | grep -Eq '^LABEL +LOADED +STATE +LAST_EXIT +LAST_RUN +NEXT_RUN +RUNS +LOG_BYTES' || { why="header fields are missing"; return 1; }
  rows="$(printf '%s\n' "$table" | awk 'NR > 1 && NF {print $1}' | tr '\n' ' ')"
  [ "$rows" = 'com.example.daily com.example.interval com.example.never com.example.weekly org.other.job ' ] || { why="labels were not sorted or complete: $rows"; return 1; }
  printf '%s\n' "$err" | grep -q 'cannot read .*broken.plist' || { why="broken plist was not reported"; return 1; }
  json="$(run --json 2>/dev/null)" || { why="JSON run failed"; return 1; }
  printf '%s' "$json" | python3 -c 'import json,sys; row=next(x for x in json.load(sys.stdin) if x["label"]=="com.example.daily"); good=(row["loaded"] is True and row["state"]=="ok" and row["last_exit"]==0 and row["last_run"]=="2033-05-18 02:33" and row["next_run"]=="2033-05-18 09:30" and row["runs"]==12 and row["log_bytes"]==120); sys.exit(0 if good else 1)' || { why="daily JSON fields differ"; return 1; }
  prefixes="$(run --prefix com.example. 2>/dev/null)" || { why="prefix run failed"; return 1; }
  printf '%s\n' "$prefixes" | grep -q '^org.other.job ' && { why="prefix retained other job"; return 1; }
  [ "$(printf '%s\n' "$prefixes" | awk 'NR > 1 && NF {print $1}' | wc -l | tr -d ' ')" = 4 ] || { why="prefix did not retain four example jobs"; return 1; }
}

state_follows_launchctl() {
  local json
  json="$(run --json 2>/dev/null)" || { why="JSON run failed"; return 1; }
  printf '%s' "$json" | python3 -c 'import json,sys; r={x["label"]:x for x in json.load(sys.stdin)}; good=(r["com.example.daily"]["state"]=="ok" and r["com.example.weekly"]["state"]=="failed" and r["com.example.weekly"]["last_exit"]==256 and r["com.example.weekly"]["runs"] is None and r["com.example.interval"]["state"]=="running" and r["com.example.never"]["state"]=="not loaded" and r["com.example.never"]["loaded"] is False and r["com.example.never"]["last_exit"] is None and r["org.other.job"]["state"]=="ok" and r["org.other.job"]["last_exit"] is None); sys.exit(0 if good else 1)' || { why="states did not follow launchctl output"; return 1; }
}

next_run_follows_schedule() {
  local json extra="$T/nolog-agents"
  json="$(run --json 2>/dev/null)" || { why="JSON run failed"; return 1; }
  printf '%s' "$json" | python3 -c 'import json,sys; r={x["label"]:x for x in json.load(sys.stdin)}; good=(r["com.example.weekly"]["next_run"]=="2033-05-22 23:00" and r["com.example.interval"]["next_run"]=="2033-05-18 04:03" and r["com.example.never"]["next_run"] is None and r["org.other.job"]["next_run"]=="2033-05-18 04:00"); sys.exit(0 if good else 1)' || { why="calendar or interval schedules differ"; return 1; }
  mkdir -p "$extra"
  python3 -c 'import plistlib,sys; plistlib.dump({"Label":"com.example.nolog","StartInterval":600}, open(sys.argv[1], "wb"))' "$extra/com.example.nolog.plist"
  json="$(LAUNCHD_STATUS_PLIST_DIR="$extra" run --json 2>/dev/null)" || { why="no-log run failed"; return 1; }
  printf '%s' "$json" | python3 -c 'import json,sys; x=json.load(sys.stdin)[0]; sys.exit(0 if x["last_run"] is None and x["next_run"] is None else 1)' || { why="interval without a log has a next run"; return 1; }
  rm -rf "$extra"
}

label_tail_prefix_json_and_arguments() {
  local detail tailed weekly json rc
  detail="$(run --label com.example.daily 2>/dev/null)" || { why="daily detail failed"; return 1; }
  printf '%s\n' "$detail" | grep -q '^program: /usr/bin/true$' && printf '%s\n' "$detail" | grep -q '^schedule: .*"Hour"' && printf '%s\n' "$detail" | grep -Fq "stderr: $T/logs/daily.err" && printf '%s\n' "$detail" | grep -q '^state: ok$' || { why="detail fields differ"; return 1; }
  ! printf '%s\n' "$detail" | grep -qE 'SECRET-ARG|line-b' || { why="detail leaked an argument or log text"; return 1; }
  tailed="$(run --label com.example.daily --tail 2 2>/dev/null)" || { why="tail run failed"; return 1; }
  printf '%s\n' "$tailed" | grep -q '^=== last 2 lines of ' && [ "$(printf '%s\n' "$tailed" | tail -2 | tr '\n' ' ')" = 'line-a line-b ' ] || { why="tail did not end with the requested lines"; return 1; }
  weekly="$(run --label com.example.weekly --tail 3 2>/dev/null)" || { why="weekly tail failed"; return 1; }
  printf '%s\n' "$weekly" | grep -Fxq '(no error log)' || { why="missing error log was not reported"; return 1; }
  json="$(run --label com.example.daily --json 2>/dev/null)" || { why="detail JSON failed"; return 1; }
  printf '%s' "$json" | python3 -c 'import json,sys; x=json.load(sys.stdin); sys.exit(0 if x["program"]=="/usr/bin/true" and x["runs"]==12 else 1)' || { why="detail JSON fields differ"; return 1; }
  exits_64 --bogus || { why="--bogus did not exit 64"; return 1; }
  exits_64 --label || { why="--label did not exit 64"; return 1; }
  exits_64 --prefix || { why="--prefix did not exit 64"; return 1; }
  exits_64 --tail 2 || { why="--tail 2 did not exit 64"; return 1; }
  exits_64 --label com.example.daily --tail 0 || { why="--tail 0 did not exit 64"; return 1; }
  exits_64 --label com.example.daily --tail x || { why="--tail x did not exit 64"; return 1; }
  exits_64 --label com.example.missing || { why="unknown label did not exit 64"; return 1; }
  run --help >/dev/null 2>&1; rc=$?
  [ "$rc" = 0 ] || { why="help exited $rc"; return 1; }
}

another_system_is_refused() {
  local rc err
  : > "$T/launchctl.log"
  LAUNCHD_STATUS_SYSTEM=Linux run >"$T/linux.out" 2>"$T/linux.err"; rc=$?; err="$(cat "$T/linux.err")"
  [ "$rc" = 2 ] && printf '%s\n' "$err" | grep -q 'launchd exists only on macOS' && [ ! -s "$T/launchctl.log" ] || { why="non-macOS was not refused before launchctl"; return 1; }
}

script_only_reads() {
  local before after forbidden
  before="$(find "$T/agents" "$T/logs" -type f -exec cksum {} + | LC_ALL=C sort)"
  run >/dev/null 2>/dev/null && run --json >/dev/null 2>/dev/null && run --label com.example.daily --tail 2 >/dev/null 2>/dev/null || { why="read-only scenarios did not run"; return 1; }
  after="$(find "$T/agents" "$T/logs" -type f -exec cksum {} + | LC_ALL=C sort)"
  [ "$before" = "$after" ] || { why="plist or log content changed"; return 1; }
  grep -Eq '^(list |print gui/)' "$T/launchctl.log" && ! grep -Ev '^(list |print gui/)' "$T/launchctl.log" | grep -q . || { why="launchctl received a command outside its read-only interface"; return 1; }
  forbidden='os\.remove|unlink\(|rmtree|"load"|"unload"|"bootstrap"|"bootout"|"kickstart"|"enable"|"disable"|open\([^)]*,[[:space:]]*"[wa]'
  ! grep -E "$forbidden" "$SCRIPT" >/dev/null 2>&1 || { why="script contains a write or launchd mutation"; return 1; }
}

plugin_is_listed_and_documented() {
  local path
  python3 -c 'import json,sys; rows=json.load(open(sys.argv[1])).get("plugins", []); sys.exit(0 if any(x.get("name")=="launchd-status" and x.get("source")=="./plugins/launchd-status" for x in rows) else 1)' "$ROOT/.claude-plugin/marketplace.json" || { why="marketplace entry is missing"; return 1; }
  grep -Fq '[launchd-status](plugins/launchd-status)' "$ROOT/README.md" && grep -Fq '[launchd-status](plugins/launchd-status)' "$ROOT/README.ja.md" || { why="root README links are missing"; return 1; }
  for path in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md CHANGELOG.md LICENSE .claude-plugin/plugin.json .codex-plugin/plugin.json assets/icon.svg skills/launchd-status/agents/openai.yaml; do
    [ -f "$PLUGIN/$path" ] || { why="missing plugin file $path"; return 1; }
  done
  grep -Fq 'It only reads; it never loads, unloads, starts, or edits a job.' "$PLUGIN/skills/launchd-status/SKILL.md" || { why="SKILL.md does not state the read-only guarantee"; return 1; }
}

check 'the table lists each plist with its eight fields' table_lists_each_plist
check 'the state follows launchctl' state_follows_launchctl
check 'the next run follows the schedule in the plist' next_run_follows_schedule
check '--label, --tail, --prefix, and --json work and bad arguments exit 64' label_tail_prefix_json_and_arguments
check 'another system is refused with exit 2' another_system_is_refused
check 'the script only reads' script_only_reads
check 'the plugin is listed and documented' plugin_is_listed_and_documented

printf '%d passed, %d failed\n' "$PASS" "$FAIL"
printf 'checks: %d\n' "$((PASS + FAIL))"
[ "$FAIL" -eq 0 ] || exit 1
