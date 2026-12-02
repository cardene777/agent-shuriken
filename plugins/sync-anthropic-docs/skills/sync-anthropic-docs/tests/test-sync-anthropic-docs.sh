#!/usr/bin/env bash
# Tests for the local-source synchronization contract.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
PLUGIN="$HERE/../../.."
ROOT="$PLUGIN/../.."
SCRIPT="$HERE/../scripts/sync_anthropic_docs.py"
SKILL="$HERE/../SKILL.md"
STATE_DIR="$(mktemp -d)"
T="$(mktemp -d)"
PASS=0
FAIL=0
SERVER_PID=

# An RSS feed of the blog whose items link to the named posts; the channel link is not a post.
feed() {
  local slug
  printf '%s\n' '<?xml version="1.0"?>' '<rss version="2.0"><channel><title>Blog</title><link>https://example.invalid/blog</link>'
  for slug in "$@"; do
    printf '<item><title>%s</title><link>https://example.invalid/resources/articles/%s</link></item>\n' "$slug" "$slug"
  done
  printf '%s\n' '</channel></rss>'
}

cleanup() {
  [ -z "$SERVER_PID" ] || kill "$SERVER_PID" 2>/dev/null || true
  rm -rf "$T" "$STATE_DIR"
}
trap cleanup EXIT

ok() { PASS=$((PASS + 1)); printf 'ok    %s\n' "$1"; }
ng() {
  FAIL=$((FAIL + 1))
  printf 'FAIL  %s\n' "$1"
  [ -z "${why:-}" ] || printf '  %s\n' "$why"
}
check() { why=; if "$2"; then ok "$1"; else ng "$1"; fi; }

mkdir -p "$T/fixtures/code" "$T/fixtures/api" "$T/data"
write_fixtures() {
  printf '%s\n' '# Changelog' '' '## 1.0.0' '' '- First entry' > "$T/fixtures/CHANGELOG.md"
  printf '%s\n' '[Guide](code/guide.md)' '[Removed](code/removed.md)' > "$T/fixtures/code-index.txt"
  printf '%s\n' '# Guide' 'Original guide.' > "$T/fixtures/code/guide.md"
  printf '%s\n' '# Removed' 'This page will disappear.' > "$T/fixtures/code/removed.md"
  printf '%s\n' '[API reference](api/reference.md)' '[API removed](api/removed.md)' > "$T/fixtures/api-index.txt"
  printf '%s\n' '# API reference' 'Original API page.' > "$T/fixtures/api/reference.md"
  printf '%s\n' '# API removed' 'This API page will disappear.' > "$T/fixtures/api/removed.md"
  feed first-post > "$T/fixtures/blog.html"
}
write_fixtures

python3 -c '
import functools, http.server, os, sys
root, port_file = sys.argv[1:]
class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
server = Server(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=root))
with open(port_file, "w", encoding="utf-8") as handle:
    handle.write(str(server.server_port))
server.serve_forever()
' "$T/fixtures" "$T/port" >/dev/null 2>&1 &
SERVER_PID=$!
until [ -s "$T/port" ]; do sleep 0.05; done
PORT="$(cat "$T/port")"
printf '%s\n' "{\"changelog\": \"http://127.0.0.1:$PORT/CHANGELOG.md\", \"code_index\": \"http://127.0.0.1:$PORT/code-index.txt\", \"api_index\": \"http://127.0.0.1:$PORT/api-index.txt\", \"blog\": \"http://127.0.0.1:$PORT/blog.html\"}" > "$T/sources.json"

run() { SYNC_ANTHROPIC_DOCS_DIR="$STATE_DIR" python3 "$SCRIPT" --sources "$T/sources.json" "$@"; }
require_script() {
  [ -f "$SCRIPT" ] || { why="plugin is not implemented: missing $SCRIPT"; return 1; }
}
record() { run >"$T/$1.out" 2>"$T/$1.err"; }
contains() { grep -Fq "$2" "$1"; }
change_fixtures() {
  printf '%s\n' '# Changelog' '' '## 1.1.0' '' '- Added one feature' '- Fixed one bug' '' '## 1.0.0' '' '- First entry' > "$T/fixtures/CHANGELOG.md"
  printf '%s\n' '[Guide](code/guide.md)' '[Added](code/added.md)' > "$T/fixtures/code-index.txt"
  printf '%s\n' '# Guide' 'Changed guide.' > "$T/fixtures/code/guide.md"
  rm -f "$T/fixtures/code/removed.md"
  printf '%s\n' '# Added' 'New page.' > "$T/fixtures/code/added.md"
  printf '%s\n' '[API reference](api/reference.md)' '[API added](api/added.md)' > "$T/fixtures/api-index.txt"
  printf '%s\n' '# API reference' 'Changed API page.' > "$T/fixtures/api/reference.md"
  rm -f "$T/fixtures/api/removed.md"
  printf '%s\n' '# API added' 'New API page.' > "$T/fixtures/api/added.md"
  feed first-post second-post > "$T/fixtures/blog.html"
}

the_first_run_only_records() {
  require_script || return 1
  rm -rf "$STATE_DIR"; mkdir -p "$STATE_DIR"
  record first || { why="first run failed: $(cat "$T/first.err")"; return 1; }
  [ -f "$STATE_DIR/state.json" ] || { why="first run did not write state.json"; return 1; }
  contains "$T/first.out" 'recorded' || { why="first run did not say it recorded state"; return 1; }
  ! grep -Eiq 'added|changed|removed|new' "$T/first.out" || { why="first run listed a change"; return 1; }
}

a_later_run_lists_what_changed_in_each_source() {
  require_script || return 1
  write_fixtures; rm -rf "$STATE_DIR"; mkdir -p "$STATE_DIR"; record baseline || { why="baseline failed"; return 1; }
  change_fixtures; record changed || { why="changed run failed"; return 1; }
  for text in '1.1.0' 'Added one feature' 'Fixed one bug' 'guide.md' 'added.md' 'removed.md' 'added.md' 'removed.md' 'second-post'; do
    contains "$T/changed.out" "$text" || { why="changed run did not name $text"; return 1; }
  done
  record quiet || { why="quiet run failed"; return 1; }
  grep -Eiq 'nothing new|no changes' "$T/quiet.out" || { why="run after changes did not report no changes"; return 1; }
}

api_pages_lists_changed_api_pages() {
  require_script || return 1
  write_fixtures; rm -rf "$STATE_DIR"; mkdir -p "$STATE_DIR"; record api-baseline || { why="baseline failed"; return 1; }
  printf '%s\n' '# API reference' 'Changed API page.' > "$T/fixtures/api/reference.md"
  record api-default || { why="default run failed"; return 1; }
  ! contains "$T/api-default.out" 'reference.md' || { why="default run listed a changed API page"; return 1; }
  run --api-pages >"$T/api-pages.out" 2>"$T/api-pages.err" || { why="--api-pages run failed"; return 1; }
  contains "$T/api-pages.out" 'reference.md' || { why="--api-pages did not list the changed API page"; return 1; }
}

an_unreachable_source_keeps_its_earlier_state() {
  require_script || return 1
  write_fixtures; rm -rf "$STATE_DIR"; mkdir -p "$STATE_DIR"; record unreachable-baseline || { why="baseline failed"; return 1; }
  printf '%s\n' '# Guide' 'Changed while blog is unavailable.' > "$T/fixtures/code/guide.md"
  python3 -c 'import json,sys; p=sys.argv[1]; x=json.load(open(p)); x["blog"]="http://127.0.0.1:9/blog"; json.dump(x,open(p,"w"))' "$T/sources.json"
  record unreachable || { why="unreachable-source run failed"; return 1; }
  contains "$T/unreachable.out" 'blog' && grep -Eiq 'refused|unreachable|failed|error' "$T/unreachable.out" || { why="blog failure and reason were not reported"; return 1; }
  contains "$T/unreachable.out" 'guide.md' || { why="docs change was not compared while blog was unavailable"; return 1; }
  printf '%s\n' "{\"changelog\": \"http://127.0.0.1:$PORT/CHANGELOG.md\", \"code_index\": \"http://127.0.0.1:$PORT/code-index.txt\", \"api_index\": \"http://127.0.0.1:$PORT/api-index.txt\", \"blog\": \"http://127.0.0.1:$PORT/blog.html\"}" > "$T/sources.json"
  record blog-back || { why="restored-blog run failed"; return 1; }
  ! contains "$T/blog-back.out" 'first-post' || { why="restored unchanged blog was reported as new"; return 1; }
}

the_state_is_private_and_json_gives_the_changes() {
  require_script || return 1
  write_fixtures; rm -rf "$STATE_DIR"; mkdir -p "$STATE_DIR"; record private-baseline || { why="baseline failed"; return 1; }
  change_fixtures; record private-text || { why="text run failed"; return 1; }
  run --json >"$T/changes.json" 2>"$T/changes-json.err" || { why="JSON run failed"; return 1; }
  python3 -c 'import json,sys; x=json.load(open(sys.argv[1])); sys.exit(0 if x else 1)' "$T/changes.json" || { why="JSON output is not a non-empty JSON change report"; return 1; }
  [ "$(stat -f '%Lp' "$STATE_DIR/state.json")" = 600 ] || { why="state.json is not mode 600"; return 1; }
  [ "$(stat -f '%Lp' "$STATE_DIR")" = 700 ] || { why="state directory is not mode 700"; return 1; }
  contains "$T/private-text.out" '1.1.0' && grep -Fq '1.1.0' "$T/changes.json" || { why="JSON and text runs do not include the same changelog change"; return 1; }
}

the_script_needs_only_python_and_reads_only_its_sources() {
  require_script || return 1
  python3 - "$SCRIPT" <<'PY' || { why="script imports a non-standard module"; return 1; }
import ast, sys
allowed = set(sys.stdlib_module_names) | {"__future__"}
tree = ast.parse(open(sys.argv[1], encoding="utf-8").read())
for node in ast.walk(tree):
    if isinstance(node, ast.Import):
        names = [x.name.split(".")[0] for x in node.names]
    elif isinstance(node, ast.ImportFrom):
        names = [node.module.split(".")[0]] if node.module else []
    else:
        continue
    if any(name not in allowed for name in names):
        raise SystemExit(1)
PY
  ! grep -Eq 'subprocess|os\.system' "$SCRIPT" || { why="script invokes a shell"; return 1; }
  for address in 'https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md' 'https://code.claude.com/docs/llms.txt' 'https://platform.claude.com/llms.txt' 'https://claude.com/blog/rss.xml'; do
    grep -Fxq "$address" "$SCRIPT" || { why="missing default address $address"; return 1; }
  done
}

the_skill_reports_and_changes_nothing_unless_asked() {
  [ -f "$SKILL" ] || { why="plugin is not implemented: missing $SKILL"; return 1; }
  grep -Eiq 'CLAUDE\.md.*AGENTS\.md.*skills.*rules.*hooks|AGENTS\.md.*CLAUDE\.md.*skills.*rules.*hooks' "$SKILL" || { why="SKILL.md does not require comparison with the person's configuration"; return 1; }
  grep -Eiq 'report' "$SKILL" && grep -Eiq 'nothing.*unless asked|unless asked.*nothing' "$SKILL" || { why="SKILL.md does not promise report-only behavior unless asked"; return 1; }
  [ -f "$HERE/../agents/openai.yaml" ] || { why="missing agents/openai.yaml"; return 1; }
  ! grep -Eq 'allow_implicit_invocation:[[:space:]]*false' "$HERE/../agents/openai.yaml" || { why="agents/openai.yaml disables implicit invocation"; return 1; }
}

the_plugin_is_listed_and_documented() {
  [ -d "$PLUGIN" ] || { why="plugin is not implemented: missing $PLUGIN"; return 1; }
  python3 -c 'import json,sys; x=json.load(open(sys.argv[1])); sys.exit(0 if any(p.get("name")=="sync-anthropic-docs" and p.get("source")=="./plugins/sync-anthropic-docs" for p in x.get("plugins", [])) else 1)' "$ROOT/.claude-plugin/marketplace.json" || { why="marketplace entry is missing"; return 1; }
  grep -Fq '[sync-anthropic-docs](plugins/sync-anthropic-docs)' "$ROOT/README.md" && grep -Fq '[sync-anthropic-docs](plugins/sync-anthropic-docs)' "$ROOT/README.ja.md" || { why="root README links are missing"; return 1; }
  for path in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md CHANGELOG.md; do [ -f "$PLUGIN/$path" ] || { why="missing plugin file $path"; return 1; }; done
  for address in 'https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md' 'https://code.claude.com/docs/llms.txt' 'https://platform.claude.com/llms.txt' 'https://claude.com/blog/rss.xml' 'state.json'; do
    grep -Fq "$address" "$PLUGIN/README.md" && grep -Fq "$address" "$PLUGIN/README.ja.md" || { why="plugin READMEs do not name $address"; return 1; }
  done
}

check 'the first run only records' the_first_run_only_records
check 'a later run lists what changed in each source' a_later_run_lists_what_changed_in_each_source
check '--api-pages lists changed API pages' api_pages_lists_changed_api_pages
check 'an unreachable source keeps its earlier state' an_unreachable_source_keeps_its_earlier_state
check 'the state is private and --json gives the changes' the_state_is_private_and_json_gives_the_changes
check 'the script needs only Python and reads only its sources' the_script_needs_only_python_and_reads_only_its_sources
check 'the skill reports and changes nothing unless asked' the_skill_reports_and_changes_nothing_unless_asked
check 'the plugin is listed and documented' the_plugin_is_listed_and_documented

printf '%d passed, %d failed\n' "$PASS" "$FAIL"
printf 'checks: %d\n' "$((PASS + FAIL))"
[ "$FAIL" -eq 0 ] || exit 1
