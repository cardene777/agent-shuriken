#!/usr/bin/env bash
# Tests the copied socratic-tutor skill and the plugin files that describe it.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
SKILL_DIR="$(cd "$HERE/.." && pwd)"
PLUGIN_DIR="$(cd "$SKILL_DIR/../.." && pwd)"
PASS=0
FAIL=0

ok() { PASS=$((PASS + 1)); printf 'ok    %s\n' "$1"; }
ng() { FAIL=$((FAIL + 1)); printf 'FAIL  %s\n' "$1"; }
check() {
  if "$2"; then
    ok "$1"
  else
    ng "$1"
  fi
}

upstream_files_match() {
  local manifest="$SKILL_DIR/upstream-manifest.txt" out
  python3 - "$manifest" <<'PY' || return 1
import sys
try:
    lines = open(sys.argv[1], encoding="utf-8").read().splitlines()
except OSError:
    sys.exit(1)
entries = [line for line in lines if line and not line.startswith("#")]
names = [entry.split("  ", 1)[1] for entry in entries if "  " in entry]
sys.exit(0 if names == ["UPSTREAM-SKILL.md", "LICENSE"] and len(entries) == 2 else 1)
PY
  # The manifest names the files relative to the skill folder, so check them from there.
  out="$(cd "$SKILL_DIR" && grep -v '^#' upstream-manifest.txt 2>/dev/null | shasum -a 256 -c 2>&1)" || {
    printf '      %s\n' "$out"
    return 1
  }
  [ "$out" = $'UPSTREAM-SKILL.md: OK\nLICENSE: OK' ]
}
check "the copied upstream files match upstream-manifest.txt" upstream_files_match

notices_complete() {
  local notices="$PLUGIN_DIR/THIRD_PARTY_NOTICES.md"
  python3 - "$notices" <<'PY'
import re, sys
try:
    text = open(sys.argv[1], encoding="utf-8").read()
except OSError:
    sys.exit(1)
wants = [
    "janestreet/agent_skills", "socratic-tutor/SKILL.md", "LICENSE.md",
    "469868f4489cbdbe178c775a0af05bb6bef63689", "2026-11-30", "MIT",
    "Jane Street Group, LLC",
]
email = r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"
sys.exit(0 if all(want in text for want in wants) and not re.search(email, text) else 1)
PY
}
check "THIRD_PARTY_NOTICES.md names the source, the files, the commit, the date, the license, and the holder" notices_complete

skill_wrapper_complete() {
  local skill="$SKILL_DIR/SKILL.md" agent="$SKILL_DIR/agents/openai.yaml" want
  [ -f "$skill" ] && [ -f "$agent" ] || return 1
  grep -qF -- 'name: socratic-tutor' "$skill" || return 1
  for want in 'UPSTREAM-SKILL.md' 'from its guard to its commands' 'language the user writes in'; do
    grep -qF -- "$want" "$skill" || return 1
  done
  ! grep -qF -- 'disable-model-invocation' "$skill" \
    && grep -qF -- 'allow_implicit_invocation: true' "$agent"
}
check "SKILL.md follows UPSTREAM-SKILL.md in the user's language and may start without a call" skill_wrapper_complete

readmes_complete() {
  local readme="$PLUGIN_DIR/README.md" japanese="$PLUGIN_DIR/README.ja.md" want
  [ -f "$readme" ] && [ -f "$japanese" ] || return 1
  for want in 'reads and writes no files' 'connects to nothing' 'run the code you write' 'save state' 'writes no file'; do
    grep -qF -- "$want" "$readme" || return 1
  done
  python3 - "$japanese" <<'PY'
import sys
try:
    text = open(sys.argv[1], encoding="utf-8").read()
except OSError:
    sys.exit(1)
wants = [
    "\u30d5\u30a1\u30a4\u30eb\u3092\u8aad\u307f\u66f8\u304d\u3057\u307e\u305b\u3093",
    "\u3069\u3053\u306b\u3082\u63a5\u7d9a\u3057\u307e\u305b\u3093",
    "\u3042\u306a\u305f\u304c\u66f8\u3044\u305f\u30b3\u30fc\u30c9\u3092\u5b9f\u884c",
    "save state",
    "\u30d5\u30a1\u30a4\u30eb\u306b\u306f\u66f8\u304d\u307e\u305b\u3093",
]
sys.exit(0 if all(want in text for want in wants) else 1)
PY
}
check "the READMEs say what the skill reads, runs, and keeps" readmes_complete

printf '\n%d passed, %d failed (%d ran)\n' "$PASS" "$FAIL" "$((PASS + FAIL))"
[ "$FAIL" = 0 ]
