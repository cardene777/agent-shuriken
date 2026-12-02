#!/usr/bin/env bash
# Tests for the skill selection measure against a stand-in claude.
# The stand-in answers by the words in each prompt, so no model is called and no usage is spent.
set -u

HERE="$(cd "$(dirname "$0")" && pwd -P)"
SKILL_DIR="$HERE/.."
PLUGIN="$HERE/../../.."
SCRIPT="$HERE/../scripts/skill_selection.py"
TEST_CWD="$(pwd -P)"
PASS=0
FAIL=0
T="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$T"' EXIT

ok() { PASS=$((PASS + 1)); printf 'ok    %s\n' "$1"; }
ng() { FAIL=$((FAIL + 1)); printf 'FAIL  %s\n' "$1"; printf '  %s\n' "$why"; }
check() { why=""; if "$2"; then ok "$1"; else ng "$1"; fi; }

# A file the script makes without choosing its mode would be 644.
umask 022
export HOME="$T/home"
unset SKILL_USAGE_CLAUDE_BIN
START="$T/start"
STAND_IN="$T/stand-in/claude"
mkdir -p "$HOME" "$START" "$T/stand-in" "$T/bin"
# A claude on PATH ahead of any real one, so a script that ignores SKILL_USAGE_CLAUDE_BIN
# reaches this recorder instead of a model.
export PATH="$T/bin:$PATH"

# write_claude <path> <log>: writes a claude that appends one JSON line per call to <log> with its
# arguments, its working folder, and whether that folder holds .git, README.md, and calc.py, then
# prints stream-json lines chosen by the words in its prompt.
write_claude() {
  {
    printf '#!/usr/bin/env bash\nlog=%q\nmarker=%q\n' "$2" "$T/kept-running"
    cat <<'SH'
prompt="" prev=""
for arg in "$@"; do
  [ "$prev" = "-p" ] && prompt="$arg"
  prev="$arg"
done
flag() { if [ -e "$1" ]; then echo true; else echo false; fi; }
jq -nc --arg cwd "$(pwd -P)" --argjson git "$(flag .git)" --argjson readme "$(flag README.md)" \
  --argjson calc "$(flag calc.py)" '{cwd: $cwd, git: $git, readme: $readme, calc: $calc, args: $ARGS.positional}' \
  --args -- "$@" >> "$log"
init() { printf '%s\n' '{"type":"system","subtype":"init","tools":["Skill","Read","Grep","Glob"]}'; }
tool() { jq -nc --arg name "$1" --argjson input "$2" '{type: "assistant", message: {content: [{type: "tool_use", id: "toolu_stand_in", name: $name, input: $input}]}}'; }
skill() { tool Skill "$(jq -nc --arg skill "$1" '{skill: $skill, args: "from the stand-in"}')"; }
answer() { printf '%s\n' '{"type":"assistant","message":{"content":[{"type":"text","text":"Here is the answer."}]}}'; }
result() { printf '%s\n' '{"type":"result","subtype":"success","is_error":false}'; }
case "$prompt" in
  *hang*) exit 0 ;;
  *read-first*)
    init
    tool Read '{"file_path":"README.md"}'
    printf '%s\n' '{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"toolu_stand_in","content":"# sample"}]}}'
    skill demo:right
    # A measure that stops the process at the first Skill call never reaches the marker.
    sleep 5 > /dev/null 2>&1 < /dev/null
    : > "$marker"
    skill demo:late
    result ;;
  *pick-right*) init; skill demo:right; result ;;
  *pick-other*) init; skill demo:other; result ;;
  *pick-accepted*) init; skill demo:parent; result ;;
  *pick-none*) init; answer; result ;;
  *) init; result ;;
esac
SH
  } > "$1"
  chmod +x "$1"
}
write_claude "$STAND_IN" "$T/calls.jsonl"
write_claude "$T/bin/claude" "$T/path-calls.jsonl"

# Runs a script and records each command it starts, from Python's audit events.
cat > "$T/audit.py" <<'PY'
import json
import os
import runpy
import sys

LOG = os.environ["SELECTION_AUDIT_LOG"]


def note(event, program):
    try:
        program = os.fsdecode(program)
    except TypeError:
        program = str(program)
    with open(LOG, "a", encoding="utf-8") as fh:
        fh.write(json.dumps({"event": event, "program": program}) + "\n")


def hook(event, args):
    if event == "subprocess.Popen":
        command = args[1]
        note(event, command[0] if isinstance(command, (list, tuple)) else command)
    elif event in ("os.system", "os.posix_spawn", "os.exec", "os.spawn", "os.startfile"):
        note(event, args[0])


script = sys.argv[1]
sys.argv = sys.argv[1:]
sys.path.insert(0, os.path.dirname(os.path.abspath(script)))
sys.addaudithook(hook)
runpy.run_path(script, run_name="__main__")
PY

# Finds the value after a flag in an argument list.
AFTER='def after($f): . as $a | ($a | index($f)) as $i | if $i == null then null else $a[$i + 1] end;'

reset() { : > "$T/calls.jsonl"; : > "$T/path-calls.jsonl"; rm -f "$T/kept-running"; }
starts() { wc -l < "$1" | tr -d ' '; }
mode() { python3 -I -c 'import os, sys; print(format(os.stat(sys.argv[1]).st_mode & 0o777, "o"))' "$1" 2> /dev/null || echo missing; }

# measure <dir> [arguments...]: runs the script from $START with the stand-in, keeping its
# standard output in <dir>/out, its standard error in <dir>/err, and its exit code in RC.
measure() {
  local dir="$1"
  shift
  (cd "$START" && SKILL_USAGE_CLAUDE_BIN="$STAND_IN" python3 "$SCRIPT" "$@") > "$dir/out" 2> "$dir/err"
  RC=$?
}
said() {
  printf 'exit %s; output: %s; error: %s' "$RC" "$(tr '\n' '|' < "$1/out" | cut -c1-300)" "$(tail -n 2 "$1/err" | tr '\n' ' ' | rev | cut -c1-200 | rev)"
}
has_line() { grep -Eq -- "$2" "$1/out"; }

a_run_reports_both_rates_and_each_wrong_request() {
  local d="$T/rates"
  mkdir -p "$d"
  reset
  printf '%s\n' \
    '{"id":"s-right","kind":"skill","expected":"demo:right","prompt":"pick-right one"}' \
    '{"id":"s-read","kind":"skill","expected":"demo:right","prompt":"read-first two"}' \
    '{"id":"s-other","kind":"skill","expected":"demo:right","prompt":"pick-other three"}' \
    '{"id":"s-none","kind":"skill","expected":"demo:missed","prompt":"pick-none four"}' \
    '{"id":"n-quiet","kind":"none","prompt":"pick-none five"}' \
    '{"id":"n-load","kind":"none","prompt":"pick-other six"}' > "$d/requests.jsonl"
  measure "$d" --requests "$d/requests.jsonl" --results "$d/results.jsonl"
  has_line "$d" '^ran 6, not judged 0$' || { why="no line 'ran 6, not judged 0' ($(said "$d"))"; return 1; }
  has_line "$d" '^wrong pick 2/4 \(50(\.0+)?%\): another skill 1, no skill 1$' || { why="no line 'wrong pick 2/4 (50%): another skill 1, no skill 1' ($(said "$d"))"; return 1; }
  has_line "$d" '^needless load 1/2 \(50(\.0+)?%\)$' || { why="no line 'needless load 1/2 (50%)' ($(said "$d"))"; return 1; }
  has_line "$d" '^another skill: demo:right -> demo:other$' || { why="no line 'another skill: demo:right -> demo:other' ($(said "$d"))"; return 1; }
  has_line "$d" '^no skill: demo:missed$' || { why="no line 'no skill: demo:missed' ($(said "$d"))"; return 1; }
  has_line "$d" '^needless load: n-load -> demo:other$' || { why="no line 'needless load: n-load -> demo:other' ($(said "$d"))"; return 1; }
  [ "$(grep -Ec '^(another skill|no skill|needless load): ' "$d/out")" = 3 ] || { why="the report did not list exactly the three wrong requests ($(said "$d"))"; return 1; }
  jq -se 'length == 6 and all(.[]; has("id") and has("kind") and has("expected") and has("accepts") and has("first_skill") and has("skill_args") and has("tools_before") and has("status") and (.duration_sec | type) == "number")' "$d/results.jsonl" > /dev/null 2>&1 || { why="the results file does not hold one row per request with every field"; return 1; }
  jq -se 'map(select(.id == "s-read"))[0] | .first_skill == "demo:right" and .skill_args == "from the stand-in" and .tools_before == ["Read"] and .status == "ok"' "$d/results.jsonl" > /dev/null 2>&1 || { why="the row of the request that read a file first did not keep its first skill, its arguments, and the tools before it"; return 1; }
  jq -se 'map(select(.id == "s-none"))[0] | .first_skill == null and .status == "ok"' "$d/results.jsonl" > /dev/null 2>&1 || { why="a run that ended with a result and no Skill call was not an ok row without a first skill"; return 1; }
  [ ! -e "$T/kept-running" ] || { why="the stand-in kept running after its first Skill call"; return 1; }
}

accepted_skills_count_as_right_and_unjudged_runs_count_in_neither_rate() {
  local d="$T/accepts"
  mkdir -p "$d"
  reset
  printf '%s\n' \
    '{"id":"a-accepted","kind":"skill","expected":"demo:right","accepts":["demo:parent"],"prompt":"pick-accepted one"}' \
    '{"id":"a-plain","kind":"skill","expected":"demo:right","prompt":"pick-accepted two"}' \
    '{"id":"a-hang","kind":"skill","expected":"demo:hung","prompt":"hang three"}' \
    '{"id":"n-hang","kind":"none","prompt":"hang four"}' > "$d/requests.jsonl"
  measure "$d" --requests "$d/requests.jsonl" --results "$d/results.jsonl"
  has_line "$d" '^ran 4, not judged 2$' || { why="no line 'ran 4, not judged 2' ($(said "$d"))"; return 1; }
  has_line "$d" '^wrong pick 1/2 \(50(\.0+)?%\): another skill 1, no skill 0$' || { why="no line 'wrong pick 1/2 (50%): another skill 1, no skill 0' ($(said "$d"))"; return 1; }
  has_line "$d" '^needless load 0/0 \(not measured\)$' || { why="no line 'needless load 0/0 (not measured)' ($(said "$d"))"; return 1; }
  [ "$(grep -c '^another skill: demo:right -> demo:parent$' "$d/out")" = 1 ] || { why="the skill in accepts was listed as wrong, or the same skill without accepts was not ($(said "$d"))"; return 1; }
  ! grep -Eq 'demo:hung|n-hang' "$d/out" || { why="an unjudged request was listed as a wrong request ($(said "$d"))"; return 1; }
  jq -se 'map(select(.id == "a-hang" or .id == "n-hang") | .status) | length == 2 and all(.[]; . == "unknown")' "$d/results.jsonl" > /dev/null 2>&1 || { why="a run that ended without a result or a Skill call was not an unknown row"; return 1; }
}

a_run_started_again_skips_the_requests_already_judged() {
  local d="$T/again"
  mkdir -p "$d"
  reset
  printf '%s\n' \
    '{"id":"r-a","kind":"skill","expected":"demo:right","prompt":"pick-right first"}' \
    '{"id":"r-b","kind":"skill","expected":"demo:right","prompt":"hang first"}' \
    '{"id":"r-c","kind":"skill","expected":"demo:right","prompt":"pick-other first"}' > "$d/first.jsonl"
  printf '%s\n' \
    '{"id":"r-a","kind":"skill","expected":"demo:right","prompt":"pick-right first"}' \
    '{"id":"r-b","kind":"skill","expected":"demo:right","prompt":"pick-right second"}' \
    '{"id":"r-c","kind":"skill","expected":"demo:right","prompt":"pick-other first"}' > "$d/second.jsonl"
  measure "$d" --requests "$d/first.jsonl" --results "$d/results.jsonl"
  [ "$(starts "$T/calls.jsonl")" = 3 ] && has_line "$d" '^ran 3, not judged 1$' || { why="the first run did not start the stand-in 3 times and print 'ran 3, not judged 1' (started $(starts "$T/calls.jsonl"); $(said "$d"))"; return 1; }
  reset
  measure "$d" --requests "$d/second.jsonl" --results "$d/results.jsonl"
  [ "$(starts "$T/calls.jsonl")" = 1 ] || { why="the second run started the stand-in $(starts "$T/calls.jsonl") times, not once for the one request without an ok row ($(said "$d"))"; return 1; }
  jq -se "$AFTER"' .[0].args | after("-p") == "pick-right second"' "$T/calls.jsonl" > /dev/null 2>&1 || { why="the second run started the stand-in for a request that already had an ok row"; return 1; }
  has_line "$d" '^ran 3, not judged 0$' || { why="the report did not use the latest row of each id: no line 'ran 3, not judged 0' ($(said "$d"))"; return 1; }
  has_line "$d" '^wrong pick 1/3 \(33(\.3+)?%\): another skill 1, no skill 0$' || { why="no line 'wrong pick 1/3 (33.3%): another skill 1, no skill 0' ($(said "$d"))"; return 1; }
  jq -se 'length == 4 and (map(select(.id == "r-b")) | length == 2 and .[1].status == "ok")' "$d/results.jsonl" > /dev/null 2>&1 || { why="the second run did not append one row to the four-row results file"; return 1; }
}

each_run_gets_the_settings_with_hooks_off_and_only_read_tools() {
  local d="$T/settings" call cwd
  mkdir -p "$d"
  reset
  printf '%s\n' '{"id":"p-1","kind":"skill","expected":"demo:right","prompt":"pick-right settings"}' > "$d/requests.jsonl"
  measure "$d" --requests "$d/requests.jsonl" --results "$d/given.jsonl" \
    --settings '{"skillListingMaxDescChars":120,"disableAllHooks":false}' --turns 2 --model stand-in-model
  [ "$(starts "$T/calls.jsonl")" = 1 ] || { why="the stand-in was started $(starts "$T/calls.jsonl") times, not once ($(said "$d"))"; return 1; }
  call="$(head -n 1 "$T/calls.jsonl")"
  printf '%s\n' "$call" | jq -e "$AFTER"' .args | after("-p") == "pick-right settings" and after("--output-format") == "stream-json" and index("--verbose") != null and index("--no-session-persistence") != null and index("--strict-mcp-config") != null and after("--tools") == "Skill,Read,Grep,Glob" and after("--max-turns") == "2" and after("--model") == "stand-in-model"' > /dev/null 2>&1 || { why="the arguments lack -p with the prompt, --output-format stream-json, --verbose, --no-session-persistence, --strict-mcp-config, --tools Skill,Read,Grep,Glob, --max-turns 2, or --model stand-in-model: $(printf '%s\n' "$call" | jq -c .args)"; return 1; }
  printf '%s\n' "$call" | jq -e "$AFTER"' .args | after("--settings") | fromjson | .skillListingMaxDescChars == 120 and .disableAllHooks == true' > /dev/null 2>&1 || { why="--settings did not keep the given key with disableAllHooks set to true: $(printf '%s\n' "$call" | jq -c .args)"; return 1; }
  cwd="$(printf '%s\n' "$call" | jq -r .cwd)"
  case "$cwd" in
    "$START" | "$START"/* | "$TEST_CWD" | "$HERE") why="the stand-in ran in the test's folder $cwd"; return 1 ;;
  esac
  printf '%s\n' "$call" | jq -e '.git and .readme and .calc' > /dev/null 2>&1 || { why="the working folder was not a git folder holding README.md and calc.py"; return 1; }
  reset
  measure "$d" --requests "$d/requests.jsonl" --results "$d/default.jsonl"
  jq -se "$AFTER"' length == 1 and (.[0].args | index("--model") == null and after("--max-turns") == "3" and (after("--settings") | fromjson) == {disableAllHooks: true})' "$T/calls.jsonl" > /dev/null 2>&1 || { why="without --model, --turns, and --settings, the arguments were not --max-turns 3 and --settings {\"disableAllHooks\": true} without --model ($(said "$d"))"; return 1; }
  reset
  measure "$d" --requests "$d/requests.jsonl" --results "$d/not-json.jsonl" --settings 'not json'
  [ "$RC" = 2 ] && [ "$(starts "$T/calls.jsonl")" = 0 ] && grep -q -- '--settings' "$d/err" && [ ! -e "$d/not-json.jsonl" ] || { why="--settings 'not json' did not exit 2 with a message naming --settings before starting anything ($(said "$d"))"; return 1; }
}

the_results_file_is_private_and_missing_arguments_exit_2() {
  local d="$T/private"
  mkdir -p "$d"
  reset
  printf '%s\n' '{"id":"m-1","kind":"none","prompt":"pick-none private"}' > "$d/requests.jsonl"
  measure "$d" --requests "$d/requests.jsonl" --results "$d/new.jsonl"
  [ "$(mode "$d/new.jsonl")" = 600 ] || { why="a results file the run created has mode $(mode "$d/new.jsonl"), not 600 ($(said "$d"))"; return 1; }
  : > "$d/old.jsonl"
  chmod 644 "$d/old.jsonl"
  measure "$d" --requests "$d/requests.jsonl" --results "$d/old.jsonl"
  [ "$(mode "$d/old.jsonl")" = 600 ] || { why="a results file that was 644 before the run has mode $(mode "$d/old.jsonl") after it, not 600 ($(said "$d"))"; return 1; }
  reset
  measure "$d" --requests "$d/requests.jsonl"
  [ "$RC" = 2 ] && [ "$(starts "$T/calls.jsonl")" = 0 ] && grep -q -- '--results' "$d/err" || { why="a call without --results did not exit 2 with a message naming --results before starting anything ($(said "$d"))"; return 1; }
  measure "$d" --results "$d/no-requests.jsonl"
  [ "$RC" = 2 ] && [ "$(starts "$T/calls.jsonl")" = 0 ] && grep -q -- '--requests' "$d/err" || { why="a call without --requests did not exit 2 with a message naming --requests before starting anything ($(said "$d"))"; return 1; }
}

the_script_needs_only_python_and_runs_only_claude_and_git() {
  local d="$T/commands" outside programs
  mkdir -p "$d"
  [ -f "$SCRIPT" ] || { why="scripts/skill_selection.py does not exist"; return 1; }
  outside="$(python3 -I - "$SCRIPT" 2>&1 <<'PY'
import ast
import importlib.util
import sys
import sysconfig

tree = ast.parse(open(sys.argv[1], encoding="utf-8").read())
names = set()
for node in ast.walk(tree):
    if isinstance(node, ast.Import):
        names.update(alias.name.split(".")[0] for alias in node.names)
    elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
        names.add(node.module.split(".")[0])
known = getattr(sys, "stdlib_module_names", None)
stdlib = sysconfig.get_paths()["stdlib"]


def standard(name):
    if known is not None:
        return name in known
    spec = importlib.util.find_spec(name)
    origin = (spec and spec.origin) or ""
    return origin in ("built-in", "frozen") or (origin.startswith(stdlib) and "site-packages" not in origin)


for name in sorted(names):
    if not standard(name):
        print(name)
PY
)"
  [ -z "$outside" ] || { why="the script imports modules outside the standard library: $(printf '%s' "$outside" | tr '\n' ' ')"; return 1; }
  ! grep -nE 'os\.system|shell[[:space:]]*=[[:space:]]*True' "$SCRIPT" > "$d/shell.txt" || { why="the script uses os.system or shell=True: $(head -n 1 "$d/shell.txt")"; return 1; }
  printf '%s\n' \
    '{"id":"c-1","kind":"skill","expected":"demo:right","prompt":"pick-right commands"}' \
    '{"id":"c-2","kind":"none","prompt":"pick-none commands"}' > "$d/requests.jsonl"
  reset
  : > "$d/audit.jsonl"
  (cd "$START" && SKILL_USAGE_CLAUDE_BIN="$STAND_IN" SELECTION_AUDIT_LOG="$d/audit.jsonl" python3 "$T/audit.py" "$SCRIPT" \
    --requests "$d/requests.jsonl" --results "$d/set.jsonl") > "$d/out" 2> "$d/err"
  RC=$?
  programs="$(jq -r .program "$d/audit.jsonl" 2> /dev/null | LC_ALL=C sort -u | tr '\n' ' ')"
  jq -se --arg stand "$STAND_IN" 'map(.program) | any(.[]; . == $stand) and any(.[]; (split("/") | last) == "git") and all(.[]; . == $stand or (split("/") | last) == "git")' "$d/audit.jsonl" > /dev/null 2>&1 || { why="with SKILL_USAGE_CLAUDE_BIN set, the script did not start only the stand-in and git: [$programs] ($(said "$d"))"; return 1; }
  [ "$(starts "$T/path-calls.jsonl")" = 0 ] || { why="with SKILL_USAGE_CLAUDE_BIN set, the script started the claude on PATH"; return 1; }
  printf '%s\n' '{"id":"c-3","kind":"none","prompt":"pick-none default"}' > "$d/default-requests.jsonl"
  reset
  : > "$d/audit-default.jsonl"
  (cd "$START" && SELECTION_AUDIT_LOG="$d/audit-default.jsonl" python3 "$T/audit.py" "$SCRIPT" \
    --requests "$d/default-requests.jsonl" --results "$d/default.jsonl") > "$d/out" 2> "$d/err"
  RC=$?
  programs="$(jq -r .program "$d/audit-default.jsonl" 2> /dev/null | LC_ALL=C sort -u | tr '\n' ' ')"
  jq -se --arg path "$T/bin/claude" 'map(.program) | any(.[]; . == "claude" or . == $path) and all(.[]; . == "claude" or . == $path or (split("/") | last) == "git")' "$d/audit-default.jsonl" > /dev/null 2>&1 || { why="without SKILL_USAGE_CLAUDE_BIN, the script did not start only claude and git: [$programs] ($(said "$d"))"; return 1; }
  [ "$(starts "$T/path-calls.jsonl")" = 1 ] && [ "$(starts "$T/calls.jsonl")" = 0 ] || { why="without SKILL_USAGE_CLAUDE_BIN, the claude on PATH was not the one started"; return 1; }
}

the_skill_and_the_pages_describe_the_selection_measure() {
  local skill="$SKILL_DIR/SKILL.md" missing="" pages="" path
  note() { missing="${missing}${missing:+; }$1"; }
  grep -Fq 'skill_selection.py' "$skill" || note "does not name skill_selection.py"
  grep -Eiq 'only (in|with|on|under|from) Claude Code|Claude Code only' "$skill" || note "does not say it runs only in Claude Code"
  grep -Eiq 'draft.*installed|installed.*draft' "$skill" || note "does not say to draft requests from the installed skills"
  grep -Eiq 'show[^.]*(draft|them)' "$skill" || note "does not say to show the drafted requests"
  grep -Eiq 'number of requests|how many requests|request count' "$skill" || note "does not say to show the number of requests"
  grep -Eiq 'ask[^.]*before|before[^.]*ask' "$skill" || note "does not say to ask before a run"
  grep -Fq '~/.local/share/skill-usage/selection/' "$skill" || note "does not name ~/.local/share/skill-usage/selection/"
  for path in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md CHANGELOG.md; do
    grep -Fq 'skill_selection.py' "$PLUGIN/$path" || pages="${pages}${pages:+, }$path"
  done
  [ -z "$missing" ] && [ -z "$pages" ] && return 0
  why="SKILL.md: ${missing:-complete}; pages that do not name skill_selection.py: ${pages:-none}"
  return 1
}

check "a run reports both rates and each wrong request" a_run_reports_both_rates_and_each_wrong_request
check "accepted skills count as right and unjudged runs count in neither rate" accepted_skills_count_as_right_and_unjudged_runs_count_in_neither_rate
check "a run started again skips the requests already judged" a_run_started_again_skips_the_requests_already_judged
check "each run gets the settings with hooks off and only read tools" each_run_gets_the_settings_with_hooks_off_and_only_read_tools
check "the results file is private and missing arguments exit 2" the_results_file_is_private_and_missing_arguments_exit_2
check "the script needs only Python and runs only claude and git" the_script_needs_only_python_and_runs_only_claude_and_git
check "the skill and the pages describe the selection measure" the_skill_and_the_pages_describe_the_selection_measure

total=$((PASS + FAIL))
printf '%d passed, %d failed\n' "$PASS" "$FAIL"
printf 'checks: %d\n' "$total"
[ "$FAIL" -eq 0 ] || exit 1
