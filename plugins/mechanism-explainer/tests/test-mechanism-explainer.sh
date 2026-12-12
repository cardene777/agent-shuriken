#!/usr/bin/env bash
# Tests for the mechanism-explainer plugin. They read the plugin's pages, manifests, and skill, run the
# PDF script on a small page in a throwaway folder, and relay the manifest check of scripts/check.sh.
# The PDF check uses a Chromium-based browser already on the machine and is skipped without one.
# Nothing is fetched from the network and nothing is written outside the throwaway folder: the browser
# profile goes to TMPDIR, which points there, and the refusal check also points HOME there.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
PLUGIN="$(cd "$HERE/.." && pwd)"
ROOT="$(cd "$PLUGIN/../.." && pwd)"
SKILL="$PLUGIN/skills/mechanism-explainer"
DOC="$SKILL/SKILL.md"
PDF="$SKILL/scripts/to-pdf.py"
FINISH="$SKILL/scripts/finish.py"
ICONS="$SKILL/templates/icons.json"
GUIDE="$HERE/fixtures/guide.html"
T="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$T"' EXIT

PASS=0
FAIL=0
SKIP=0
why=""
ok() { PASS=$((PASS + 1)); printf 'ok    %s\n' "$1"; }
ng() { FAIL=$((FAIL + 1)); printf 'FAIL  %s\n' "$1"; [ -n "$why" ] && printf '        %s\n' "$why"; }
check() {
  why=""
  "$2"
  case $? in
    0) ok "$1" ;;
    77) SKIP=$((SKIP + 1)); printf 'skip  %s (%s)\n' "$1" "$why" ;;
    *) ng "$1" ;;
  esac
}

# The marketplace lists the plugin once, and the folder holds what every plugin holds.
marketplace_and_pages() {
  local n f
  n="$(jq '[.plugins[] | select(.name == "mechanism-explainer" and .source == "./plugins/mechanism-explainer")] | length' \
    "$ROOT/.claude-plugin/marketplace.json")"
  [ "$n" = 1 ] || { why="the marketplace lists mechanism-explainer $n times"; return 1; }
  for f in .claude-plugin/plugin.json .codex-plugin/plugin.json README.md README.ja.md docs/how-it-works.md \
    docs/how-it-works.ja.md CHANGELOG.md LICENSE assets/icon.svg skills/mechanism-explainer/SKILL.md \
    skills/mechanism-explainer/agents/openai.yaml; do
    [ -f "$PLUGIN/$f" ] || { why="plugins/mechanism-explainer/$f is missing"; return 1; }
  done
}

# The dependency line of AGENTS.md names the plugin and the dragon package it fetches.
agents_dragon() {
  local line
  line="$(grep -m1 '^- Keep runtime dependencies small' "$ROOT/AGENTS.md")"
  case "$line" in
    *mechanism-explainer*@cardenelabs/dragon*|*@cardenelabs/dragon*mechanism-explainer*) ;;
    *) why="the dependency line of AGENTS.md does not name mechanism-explainer with @cardenelabs/dragon"; return 1 ;;
  esac
  local mention
  mention="$(printf '%s' "$line" | grep -o 'The [^.]*mechanism-explainer[^.]*\.' | head -1)"
  case "$mention" in
    *npx*) ;;
    *) why="the sentence about mechanism-explainer does not say it runs dragon through npx"; return 1 ;;
  esac
}

# Line number of the first line matching a fixed string, or 0.
first_line() { grep -n -F -m1 -- "$1" "$DOC" | cut -d: -f1 || true; }

# The plan comes before any notation: each section is one question, a one-sentence answer,
# and one figure per question (#560).
plans_first() {
  [ -f "$DOC" ] || { why="SKILL.md is missing"; return 1; }
  local plan guide phrase
  plan="$(grep -n -m1 '^## .*[Pp]lan' "$DOC" | cut -d: -f1)"
  guide="$(first_line 'layout: guide')"
  [ -n "$plan" ] || { why="SKILL.md has no heading about the plan"; return 1; }
  [ -n "$guide" ] || { why="SKILL.md never names layout: guide"; return 1; }
  [ "$plan" -lt "$guide" ] || { why="the plan heading (line $plan) comes after the guide Markdown (line $guide)"; return 1; }
  for phrase in 'one question' 'one-sentence answer' 'one figure per question'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md does not say '$phrase'"; return 1; }
  done
}

# Every dragon command names the same exact version, and the page is exported as a guide page with cards.
pinned_export() {
  [ -f "$DOC" ] || { why="SKILL.md is missing"; return 1; }
  local versions
  grep -q -F 'layout: guide' "$DOC" || { why="SKILL.md does not name layout: guide"; return 1; }
  grep -q -F 'note: pop' "$DOC" || { why="SKILL.md does not name note: pop"; return 1; }
  grep -q -E 'npx -y @cardenelabs/dragon@[0-9]+\.[0-9]+\.[0-9]+ export ' "$DOC" \
    || { why="SKILL.md has no export through npx -y @cardenelabs/dragon@X.Y.Z"; return 1; }
  if grep -q -E '@cardenelabs/dragon(@latest|@\^|@~|[^@0-9a-z/-]|$)' "$DOC"; then
    why="SKILL.md names dragon without an exact version"; return 1
  fi
  versions="$(grep -o -E '@cardenelabs/dragon@[0-9]+\.[0-9]+\.[0-9]+' "$DOC" | sort -u | wc -l | tr -d ' ')"
  [ "$versions" = 1 ] || { why="SKILL.md names $versions different dragon versions"; return 1; }
}

# Both checks come before the export, and the skill fixes every error they name.
checks_before_export() {
  [ -f "$DOC" ] || { why="SKILL.md is missing"; return 1; }
  local chk lay exp
  chk="$(grep -n -m1 -E 'dragon@[0-9.]+ check [^-]' "$DOC" | cut -d: -f1)"
  lay="$(grep -n -m1 -E 'dragon@[0-9.]+ check --layout' "$DOC" | cut -d: -f1)"
  exp="$(grep -n -m1 -E 'dragon@[0-9.]+ export ' "$DOC" | cut -d: -f1)"
  [ -n "$chk" ] && [ -n "$lay" ] && [ -n "$exp" ] || { why="SKILL.md lacks dragon check, check --layout, or export"; return 1; }
  [ "$chk" -lt "$exp" ] && [ "$lay" -lt "$exp" ] || { why="a check (lines $chk, $lay) comes after the export (line $exp)"; return 1; }
  grep -q -i -E 'fix every (error|line)' "$DOC" || { why="SKILL.md does not say to fix every error"; return 1; }
}

# The PDF script prints a small page to a PDF. Skipped without a browser on the machine.
pdf_prints() {
  [ -f "$PDF" ] || { why="scripts/to-pdf.py is missing"; return 1; }
  local out status
  out="$(TMPDIR="$T" python3 "$PDF" "$HERE/fixtures/page.html" "$T/page.pdf" 2>&1)"
  status=$?
  if [ "$status" -eq 3 ]; then why="no Chromium-based browser on this machine"; return 77; fi
  [ "$status" -eq 0 ] || { why="to-pdf.py exited $status: $(printf '%s' "$out" | head -2)"; return 1; }
  [ -s "$T/page.pdf" ] || { why="to-pdf.py wrote no PDF"; return 1; }
  [ "$(head -c 5 "$T/page.pdf")" = "%PDF-" ] || { why="the file to-pdf.py wrote is not a PDF"; return 1; }
}

# With the browser pointed at a path that does not exist, the script ends with 3 and writes nothing.
pdf_refuses() {
  [ -f "$PDF" ] || { why="scripts/to-pdf.py is missing"; return 1; }
  local status
  HOME="$T/home" MECHANISM_EXPLAINER_BROWSER="$T/no-browser" python3 "$PDF" "$HERE/fixtures/page.html" "$T/none.pdf" >/dev/null 2>&1
  status=$?
  [ "$status" -eq 3 ] || { why="to-pdf.py exited $status without a browser"; return 1; }
  [ ! -e "$T/none.pdf" ] || { why="to-pdf.py wrote a file without a browser"; return 1; }
}

# The description says what the skill makes: an explainer page answering questions with dragon figures, and a PDF.
description_names() {
  [ -f "$DOC" ] || { why="SKILL.md is missing"; return 1; }
  local desc word
  desc="$(sed -n '2,6p' "$DOC" | grep -m1 '^description:')"
  for word in explainer question dragon PDF; do
    case "$desc" in *"$word"*) ;; *) why="the description does not say $word"; return 1 ;; esac
  done
}

# The page opens with one figure of the whole mechanism, written in the page lead before the first topic,
# which dragon shows as the overview at the head of the page (cardene777/dragon#3961).
overview_in_lead() {
  [ -f "$DOC" ] || { why="SKILL.md is missing"; return 1; }
  grep -q -F 'overview figure' "$DOC" || { why="SKILL.md does not ask for an overview figure"; return 1; }
  grep -q -i -E 'page lead.*before the first topic|before the first topic.*page lead' "$DOC" \
    || { why="SKILL.md does not say the overview figure goes in the page lead before the first topic"; return 1; }
}

# Every question heading ends with a short menu name, with the length limits for Japanese and English.
menu_names() {
  [ -f "$DOC" ] || { why="SKILL.md is missing"; return 1; }
  grep -q -F '[menu: ' "$DOC" || { why="SKILL.md does not show [menu: ...]"; return 1; }
  grep -q -E '12 characters' "$DOC" || { why="SKILL.md does not give the 12-character limit for Japanese"; return 1; }
  grep -q -E '24 characters' "$DOC" || { why="SKILL.md does not give the 24-character limit for English"; return 1; }
}

# One sentence before each figure says what to look at, and two to four sentences after it say what it shows.
figure_explained() {
  [ -f "$DOC" ] || { why="SKILL.md is missing"; return 1; }
  grep -q -F 'one sentence before each figure' "$DOC" || { why="SKILL.md does not ask for one sentence before each figure"; return 1; }
  grep -q -F 'two to four sentences after it' "$DOC" || { why="SKILL.md does not ask for two to four sentences after each figure"; return 1; }
}

# The test page's source has an overview figure in its lead and a menu name on every question. When the
# pinned dragon is already on the machine, it exports the page with the left menu and the overview;
# without it the export part is skipped, so nothing is fetched.
test_page_overview() {
  local md="$HERE/fixtures/page.md" version out
  [ -f "$md" ] || { why="tests/fixtures/page.md is missing"; return 1; }
  out="$(python3 - "$md" <<'PY'
import re, sys
lines = open(sys.argv[1], encoding="utf-8").read().split("\n")
lead, fence, topic, questions, named = 0, False, False, 0, 0
for line in lines:
    if line.startswith("```"):
        if not fence and line.strip() == "```dragon" and not topic:
            lead += 1
        fence = not fence
        continue
    if fence:
        continue
    if line.startswith("## "):
        topic = True
    elif line.startswith("### "):
        questions += 1
        if re.search(r"\[menu: [^\]]+\]\s*$", line):
            named += 1
if lead != 1:
    print("the lead of page.md has %d figures" % lead); sys.exit(1)
if questions == 0 or named != questions:
    print("%d of %d questions in page.md have a menu name" % (named, questions)); sys.exit(1)
PY
)" || { why="$out"; return 1; }
  version="$(grep -o -E '@cardenelabs/dragon@[0-9]+\.[0-9]+\.[0-9]+' "$DOC" | head -1)"
  [ -n "$version" ] || { why="SKILL.md pins no dragon version"; return 1; }
  mkdir -p "$T/export" && cp "$md" "$T/export/page.md"
  if ! (cd "$T/export" && npm exec --offline --yes --package="$version" -- dragon export page.md >/dev/null 2>&1); then
    why="dragon ${version#@cardenelabs/dragon@} is not on this machine"; return 77
  fi
  grep -q 'class="pg-overview' "$T/export/page.html" || { why="the exported page has no overview"; return 1; }
  grep -q 'class="pg-menu' "$T/export/page.html" || { why="the exported page has no left menu"; return 1; }
}

# The pages the plugin shows to readers and agents: the skill, both READMEs, both how-it-works pages, and the
# Codex plugin description.
PAGES=("$DOC" "$PLUGIN/README.md" "$PLUGIN/README.ja.md" "$PLUGIN/docs/how-it-works.md" "$PLUGIN/docs/how-it-works.ja.md" "$PLUGIN/.codex-plugin/plugin.json")

# No page calls the explainer one page that reads top to bottom, since an explainer with two or more
# topics is split into pages (#533). The Japanese phrases are written as escapes, so this file stays English:
# "one page" (1-mai no peeji), "read from top to bottom", and "the topics continue from the top".
no_one_page() {
  local f hit
  for f in "${PAGES[@]}"; do
    [ -f "$f" ] || { why="${f#"$ROOT"/} is missing"; return 1; }
    hit="$(python3 - "$f" <<'PY2'
import re, sys
pattern = re.compile(
    r"one (html )?page that (reads|answers)|reads top to bottom|runs the topics one after another"
    "|1\u679a\u306e\u9801|\u4e0a\u304b\u3089\u4e0b\u3078\u8aad\u3080|\u8a71\u984c\u306f\u4e0a\u304b\u3089\u9806\u306b\u7d9a",
    re.IGNORECASE,
)
for n, line in enumerate(open(sys.argv[1], encoding="utf-8"), 1):
    if pattern.search(line):
        print(n)
        break
PY2
)"
    [ -z "$hit" ] || { why="${f#"$ROOT"/}:$hit still calls the explainer one page"; return 1; }
  done
}

# The skill keeps an explainer with one topic on one page, and splits one with two or more topics into an
# overview page and one page per topic (#560). No page still says one page per question, the shape of #533.
# Tabs are not refused, since the header of dragon 0.91.0 holds a tab for the overview and each topic (#569).
splits_topics() {
  [ -f "$DOC" ] || { why="SKILL.md is missing"; return 1; }
  local phrase f
  for phrase in 'one topic is one page' 'two or more topics' 'an overview page' 'one page per topic'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md does not say '$phrase'"; return 1; }
  done
  for f in "${PAGES[@]}"; do
    if python3 - "$f" <<'PY3'
import re, sys
pattern = re.compile(
    r"one page per question",
    re.IGNORECASE,
)
sys.exit(0 if any(pattern.search(line) for line in open(sys.argv[1], encoding="utf-8")) else 1)
PY3
    then
      why="${f#"$ROOT"/} still splits the explainer into one page per question"
      return 1
    fi
  done
}

# The number of questions and the kinds of material decide one page or topic pages, so a plan cannot put
# six or more questions into one topic and write one long page (#551).
splits_by_count() {
  local phrase
  for phrase in 'one kind with five or fewer questions' 'six or more questions' 'more than one kind'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md does not say '$phrase'"; return 1; }
  done
}

# The plan sorts the material into four kinds and orders the topics so the mechanism comes first and the
# records and the reference material come last (#547).
sorts_kinds() {
  local phrase
  for phrase in 'the mechanism' 'background knowledge' 'records' 'reference material' 'the mechanism first' 'records and reference material last'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md does not say '$phrase'"; return 1; }
  done
}

# A question that needs another topic goes after that topic, even when the material wrote it earlier (#547).
orders_needed() {
  grep -q -F -- 'A question that needs another topic goes after that topic' "$DOC" \
    || { why="SKILL.md does not put a question after the topic it needs"; return 1; }
}

# Every box of the overview figure that a topic explains links to that topic, so its page opens from the box
# and dragon draws the page's map from the same links (#547).
links_overview() {
  grep -q -F -- 'link: #<topic id>' "$DOC" || { why="SKILL.md does not write link: #<topic id> on the overview boxes"; return 1; }
  grep -q -F -- 'Every box of the overview figure' "$DOC" || { why="SKILL.md does not link every box of the overview figure"; return 1; }
}

# Every dragon the skill and its pages run is 0.91.0 or later, the first version that puts a tab for the
# overview and each topic in the header and lists only the questions of the open topic and the headings of the
# open page in the menu, with no numbers and no arrows. SKILL.md exports through one exact version (#569).
pins_chapter_tabs_dragon() {
  local f v versions
  for f in "$DOC" "$PLUGIN/README.md" "$PLUGIN/README.ja.md" "$PLUGIN/docs/how-it-works.md" "$PLUGIN/docs/how-it-works.ja.md"; do
    for v in $(grep -o -E 'dragon@?[ ]?[0-9]+\.[0-9]+\.[0-9]+' "$f" | grep -o -E '[0-9]+\.[0-9]+\.[0-9]+' | sort -u); do
      python3 -c 'import sys; a = tuple(map(int, sys.argv[1].split("."))); sys.exit(0 if a >= (0, 91, 0) else 1)' "$v" \
        || { why="${f#"$ROOT"/} runs dragon $v, older than 0.91.0"; return 1; }
    done
  done
  versions="$(grep -o -E '@cardenelabs/dragon@[0-9]+\.[0-9]+\.[0-9]+' "$DOC" | sort -u | wc -l | tr -d ' ')"
  [ "$versions" = "1" ] || { why="SKILL.md runs $versions versions of dragon, not one"; return 1; }
}

# SKILL.md tells the agent the page of dragon 0.93.0: each question is its own page, the header holds a tab
# for the overview and each topic, and the menu lists the questions of the open topic and the headings of the
# open page with no numbers, where a page row that lists headings or figure titles has an arrow that folds its
# list (#642). No page still says that there are no tabs at the top, that the menu lists every topic, that the
# menu has no numbers and no arrows, or that questions are numbered (#569, #642).
# The Japanese phrases are written as escapes: "a tab at the top of the page", "every topic in the side
# menu", "numbered per topic", and "no numbers and no fold marks".
describes_chapter_tabs() {
  local phrase f hit
  for phrase in 'each question is its own page' 'a tab for the overview and each topic' 'questions of the open topic' 'headings of the open page' 'with no numbers' 'has an arrow that folds its list'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md does not say '$phrase'"; return 1; }
  done
  for f in "${PAGES[@]}"; do
    hit="$(python3 - "$f" <<'PY6'
import re, sys
pattern = re.compile(
    r"tabs at the top|menu lists (every topic|the topics)"
    r"|lists every topic|numbered per topic|no numbers and no arrows"
    "|\u756a\u53f7\u3068\u958b\u3051\u9589\u3081\u306e\u5370|\u9801\u306e\u4e0a(\u306b|\u306e)\u30bf\u30d6"
    "|\u76ee\u6b21\u306b\u5168\u3066\u306e\u8a71\u984c|\u8a71\u984c\u3054\u3068\u306b\u756a\u53f7",
    re.IGNORECASE,
)
for number, line in enumerate(open(sys.argv[1], encoding="utf-8"), 1):
    found = pattern.search(line)
    if found:
        print(f"{number} '{found.group(0)}'")
        break
PY6
)"
    [ -z "$hit" ] || { why="${f#"$ROOT"/}:$hit still describes an older menu of dragon"; return 1; }
  done
}

# Each question's page is divided by #### headings and holds one figure that follows the flow or the
# mechanism, at most two, with tables or code where they are enough. No page still asks for two to four
# figures, which left a run of figures with short sentences between them (#560). The Japanese phrase is
# written as an escape: "two to four figures".
asks_one_figure() {
  local phrase f
  for phrase in '`####` headings' 'one figure per question' 'at most two' 'tables or code'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md does not say '$phrase'"; return 1; }
  done
  for f in "${PAGES[@]}"; do
    if python3 - "$f" <<'PY4'
import re, sys
pattern = re.compile(r"two to four figures|2\u301c4\u679a")
sys.exit(0 if any(pattern.search(line) for line in open(sys.argv[1], encoding="utf-8")) else 1)
PY4
    then
      why="${f#"$ROOT"/} still asks for two to four figures"
      return 1
    fi
  done
}

# A Japanese page is checked with japanese-writing, so the skill follows its writing rules through musubi
# as an optional follow that musubi install brings along for Japanese (agent-shuriken#553).
follows_japanese_rules() {
  python3 - "$SKILL/musubi.json" <<'PY' || { why="musubi.json does not follow japanese-writing/rules as an optional follow for ja"; return 1; }
import json, re, sys
declaration = json.load(open(sys.argv[1], encoding="utf-8"))
follow = declaration.get("follows", {}).get("japanese-writing/rules", {})
ok = (
    declaration.get("musubi") == "2026-11-21"
    and follow.get("version") == "^1.0.0"
    and follow.get("optional") is True
    and follow.get("when") == {"languages": ["ja"]}
    and re.fullmatch(r"sha256-[A-Za-z0-9+/]{43}=", str(follow.get("integrity", ""))) is not None
)
sys.exit(0 if ok else 1)
PY
  local line
  for line in \
    'When the `japanese-writing` skill is installed, write in the `rules` format of the `japanese-writing` skill: open the `japanese-writing` skill by name and read the file it names for `rules`.' \
    'If the `japanese-writing` skill is not installed, go on without the `rules` of `japanese-writing`.'; do
    grep -qxF -- "$line" "$DOC" || { why="SKILL.md lacks the line: $line"; return 1; }
  done
  local f
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    grep -qF 'japanese-writing/rules' "$PLUGIN/$f" || { why="$f does not name japanese-writing/rules"; return 1; }
  done
}

# The plan follows the structure of explaining: musubi.json names explaining/structure, and SKILL.md tells
# the agent to read references/structure.md of explaining before it plans the questions (#569).
follows_explaining() {
  local musubi="$SKILL/musubi.json" plan guide
  [ -f "$musubi" ] || { why="musubi.json is missing"; return 1; }
  jq -e '.follows["explaining/structure"].version | type == "string"' "$musubi" >/dev/null 2>&1 \
    || { why="musubi.json does not follow explaining/structure"; return 1; }
  grep -q -F 'open the `explaining` skill by name and read the file it names for `structure`' "$DOC" \
    || { why="SKILL.md does not tell the agent to read the structure of explaining"; return 1; }
  plan="$(grep -n -m1 -F 'read the file it names for `structure`' "$DOC" | cut -d: -f1)"
  guide="$(first_line 'layout: guide')"
  [ -n "$plan" ] && [ -n "$guide" ] && [ "$plan" -lt "$guide" ] \
    || { why="SKILL.md reads the structure of explaining after it writes the page (line $plan, page line $guide)"; return 1; }
}

TEMPLATES="$SKILL/references/templates.json"
STRUCTURES="$ROOT/plugins/diagram-styles/skills/article-diagram-styles/data/built-in-structures.json"
TYPES="mechanism exchange decision comparison state structure record procedure terms"
# The kinds dragon 0.91.0 draws, from the table of kinds in its skill and its catalog.
DRAGON_KINDS="sequence architecture state git time tree lineup try checkout pipe chart flow cycle mind er matrix venn sankey judge cards"

# Prints why the templates file at $1 is wrong, or nothing. $2 is the check: types, structures, or kinds.
template_problem() {
  python3 - "$1" "$2" "$STRUCTURES" "$TYPES" "$DRAGON_KINDS" <<'PY5'
import json, sys
path, what, structures_path, types, kinds = sys.argv[1:6]
try:
    data = json.load(open(path, encoding="utf-8"))
except (OSError, ValueError) as error:
    print(f"templates.json cannot be read: {error}"); sys.exit(0)
templates = data.get("templates", [])
ids = [t.get("id") for t in templates]
if what == "types":
    if ids != types.split():
        print(f"templates.json lists {ids}, not the nine types in order"); sys.exit(0)
    for t in templates:
        heads = t.get("headings", [])
        if not isinstance(heads, list) or len(heads) < (1 if t["id"] == "terms" else 2):
            print(f"the template {t['id']} names too few #### headings"); sys.exit(0)
        if not str(t.get("question", "")).strip() or not str(t.get("tables", "")).strip():
            print(f"the template {t['id']} lacks its question or its tables or code"); sys.exit(0)
        if "figure" not in t:
            print(f"the template {t['id']} does not say which figure it holds"); sys.exit(0)
    sys.exit(0)
known = set(json.load(open(structures_path, encoding="utf-8")).get("structures", {}))
figures = [(t["id"], t["figure"]) for t in templates if t.get("figure")]
if what == "structures":
    for tid, figure in figures:
        if figure.get("structure") not in known:
            print(f"the template {tid} names the structure {figure.get('structure')}, which article-diagram-styles does not provide"); sys.exit(0)
    sys.exit(0)
gaps = {g.get("structure"): g for g in data.get("gaps", [])}
kinds = set(kinds.split())
for tid, figure in figures:
    kind, structure = figure.get("kind"), figure.get("structure")
    if kind in kinds:
        continue
    gap = gaps.get(structure)
    if kind is None and gap and gap.get("closest") in kinds and str(gap.get("why", "")).strip():
        continue
    print(f"the template {tid} draws {structure} in {kind}, which is neither a dragon kind nor a listed gap"); sys.exit(0)
PY5
}

# The skill holds one page template for each of the nine question types, each with its #### headings in
# order, its figure, and its tables or code, and SKILL.md tells the agent to lay out each question from it (#569).
holds_templates() {
  local out
  [ -f "$TEMPLATES" ] || { why="references/templates.json is missing"; return 1; }
  grep -q -F 'references/templates.json' "$DOC" || { why="SKILL.md does not name references/templates.json"; return 1; }
  out="$(template_problem "$TEMPLATES" types)"
  [ -z "$out" ] || { why="$out"; return 1; }
}

# Every figure structure a template names is one article-diagram-styles provides, musubi.json follows
# article-diagram-styles/structures, and a template with a structure it does not provide is refused (#569).
picks_structures() {
  local out bad="$T/bad-templates.json"
  [ -f "$TEMPLATES" ] || { why="references/templates.json is missing"; return 1; }
  jq -e '.follows["article-diagram-styles/structures"].version | type == "string"' "$SKILL/musubi.json" >/dev/null 2>&1 \
    || { why="musubi.json does not follow article-diagram-styles/structures"; return 1; }
  jq -e '.provides.structures.file == "references/structures.md"' \
    "$ROOT/plugins/diagram-styles/skills/article-diagram-styles/musubi.json" >/dev/null 2>&1 \
    || { why="article-diagram-styles does not provide its structures as the content structures"; return 1; }
  out="$(template_problem "$TEMPLATES" structures)"
  [ -z "$out" ] || { why="$out"; return 1; }
  jq '(.templates[] | select(.figure != null) | .figure.structure) |= "no-such-structure"' "$TEMPLATES" > "$bad"
  out="$(template_problem "$bad" structures)"
  [ -n "$out" ] || { why="a template with a structure article-diagram-styles does not provide is not refused"; return 1; }
}

# Every structure the templates use is drawn in a dragon kind, or is named in the gap list with the closest
# kind and why dragon cannot draw it yet, so the later dragon issue reads one list (#569).
maps_kinds() {
  local out
  [ -f "$TEMPLATES" ] || { why="references/templates.json is missing"; return 1; }
  out="$(template_problem "$TEMPLATES" kinds)"
  [ -z "$out" ] || { why="$out"; return 1; }
}

# Each question uses the examples it needs, instead of one example for the whole explainer (#569).
many_examples() {
  grep -q -F 'each question uses the examples it needs' "$DOC" \
    || { why="SKILL.md does not let each question use the examples it needs"; return 1; }
  if grep -q -i -E 'one (running )?example (for|through) the whole' "$DOC"; then
    why="SKILL.md still limits the explainer to one example"; return 1
  fi
}

# Every template has an example page on a public subject that the pinned dragon checks and exports without an
# error. Skipped when the pinned dragon is not on the machine, so nothing is fetched (#569).
examples_pass() {
  local version id md out dragon
  version="$(grep -o -E '@cardenelabs/dragon@[0-9]+\.[0-9]+\.[0-9]+' "$DOC" | head -1)"
  for id in $TYPES; do
    md="$SKILL/examples/$id.md"
    [ -f "$md" ] || { why="examples/$id.md is missing"; return 1; }
  done
  mkdir -p "$T/examples"
  # npm finds the cached dragon once, and the examples run its command directly, since each npm exec takes
  # seconds on a loaded machine.
  dragon="$(cd "$T/examples" && npm exec --offline --yes --package="$version" -- sh -c 'command -v dragon' 2>/dev/null)"
  [ -n "$dragon" ] || { why="dragon ${version#@cardenelabs/dragon@} is not on this machine"; return 77; }
  for id in $TYPES; do
    cp "$SKILL/examples/$id.md" "$T/examples/$id.md"
    out="$(cd "$T/examples" && "$dragon" check "$id.md" 2>&1)" \
      || { why="dragon check examples/$id.md: $(printf '%s' "$out" | head -2 | tr '\n' ' ')"; return 1; }
    (cd "$T/examples" && "$dragon" export "$id.md" >/dev/null 2>&1) \
      && [ -s "$T/examples/$id.html" ] || { why="dragon export examples/$id.md wrote no page"; return 1; }
  done
}

OUTLINE="$SKILL/scripts/outline.py"
DESIGN="$SKILL/references/outline-design.md"

# The outline comes before the plan of the figures: the skill writes outline.json, draws it with
# scripts/outline.py, opens it in a browser, and writes nothing before the person approves it (#578).
outline_first() {
  [ -f "$DOC" ] || { why="SKILL.md is missing"; return 1; }
  local outline figures guide command phrase
  outline="$(grep -n -m1 -E '^## .*[Oo]utline' "$DOC" | cut -d: -f1)"
  figures="$(grep -n -m1 -E '^## .*figures' "$DOC" | cut -d: -f1)"
  guide="$(first_line 'layout: guide')"
  command="$(first_line 'scripts/outline.py')"
  [ -n "$outline" ] || { why="SKILL.md has no heading about the outline"; return 1; }
  [ -n "$figures" ] && [ -n "$guide" ] || { why="SKILL.md lacks the plan of the figures or layout: guide"; return 1; }
  [ "$outline" -lt "$figures" ] && [ "$outline" -lt "$guide" ] \
    || { why="the outline heading (line $outline) comes after the plan of the figures (line $figures) or the guide Markdown (line $guide)"; return 1; }
  [ -n "$command" ] && [ "$command" -gt "$outline" ] && [ "$command" -lt "$figures" ] \
    || { why="SKILL.md does not run scripts/outline.py in the outline step"; return 1; }
  for phrase in 'outline.json' 'in a browser' 'approves the outline'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md does not say '$phrase'"; return 1; }
  done
}

# Writes the test outline, changed by one line of Python that edits `o`, into its own folder, and runs
# the outline script on it. The output goes to out.txt in the same folder.
outline_run() {
  local dir="$T/outline-$1"
  mkdir -p "$dir"
  python3 - "$HERE/fixtures/outline.json" "$dir/outline.json" "$2" <<'PY'
import json, sys
o = json.load(open(sys.argv[1], encoding="utf-8"))
exec(sys.argv[3])
json.dump(o, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, indent=2)
PY
  python3 "$OUTLINE" "$dir/outline.json" >"$dir/out.txt" 2>&1
}

# The test outline becomes one light page: the title and its point first, every chapter a closed toggle
# with its point, one button for every chapter, and the sections of each page as headings with their
# points under them, with no bullet list or table (#578).
outline_draws() {
  [ -f "$OUTLINE" ] || { why="scripts/outline.py is missing"; return 1; }
  local dir="$T/outline-ok" out
  outline_run ok 'pass' || { why="outline.py refused the test outline: $(head -2 "$dir/out.txt" | tr '\n' ' ')"; return 1; }
  [ -f "$dir/outline.html" ] || { why="outline.py wrote no outline.html next to outline.json"; return 1; }
  out="$(python3 - "$dir/outline.json" "$dir/outline.html" <<'PY'
import html, json, re, sys
o = json.load(open(sys.argv[1], encoding="utf-8"))
page = open(sys.argv[2], encoding="utf-8").read()
def text(s):
    return re.sub(r"`([^`]+)`", r"<code>\1</code>", html.escape(s))
def fail(message):
    print(message); sys.exit(1)
if '<meta name="color-scheme" content="light">' not in page:
    fail("the page does not declare a light color scheme")
if "prefers-color-scheme" in page or re.search(r"color-scheme:\s*[^;}]*dark", page):
    fail("the page has a dark mode")
first = page.find("<details")
if first < 0:
    fail("the page has no chapter toggles")
head = page[:first]
if "<h1>%s</h1>" % html.escape(o["title"]) not in head:
    fail("the title is not the h1 before the chapters")
if text(o["point"]) not in head:
    fail("the point of the title is not before the chapters")
chapters = re.findall(r'<details class="chapter"[^>]*>\s*<summary>(.*?)</summary>', page, re.S)
if len(chapters) != len(o["chapters"]):
    fail("the page has %d chapter toggles for %d chapters" % (len(chapters), len(o["chapters"])))
if re.search(r"<details[^>]*\bopen\b", page):
    fail("a chapter toggle starts open")
for summary, chapter in zip(chapters, o["chapters"]):
    if html.escape(chapter["name"]) not in summary or text(chapter["point"]) not in summary:
        fail("the toggle of %s does not show its name and its point" % chapter["name"])
if len(re.findall(r"<button\b", page)) != 1:
    fail("the page does not have exactly one button")
if "Open all chapters" not in page:
    fail("the button does not say Open all chapters")
for chapter in o["chapters"]:
    for p in chapter["pages"]:
        for s in p["sections"]:
            pair = r"<dt>%s</dt>\s*<dd>%s</dd>" % (re.escape(html.escape(s["name"])), re.escape(text(s["point"])))
            if not re.search(pair, page):
                fail("the section %s is not its heading with its point under it" % s["name"])
for tag in ("ul", "ol", "li", "table"):
    if re.search(r"<%s\b" % tag, page):
        fail("the page has a <%s> element" % tag)
PY
)" || { why="$out"; return 1; }
}

# Each change of the test outline must be refused with exit 1, write no page, and name the reason.
# Arguments: the folder name, the reason the output must hold, then pairs of a case name and its edit.
outline_refuses() {
  [ -f "$OUTLINE" ] || { why="scripts/outline.py is missing"; return 1; }
  local reason="$1" name edit status
  shift
  while [ "$#" -gt 1 ]; do
    name="$1" edit="$2"
    shift 2
    outline_run "$name" "$edit"
    status=$?
    [ "$status" -eq 1 ] || { why="outline.py exited $status for $name"; return 1; }
    [ ! -e "$T/outline-$name/outline.html" ] || { why="outline.py wrote a page for $name"; return 1; }
    grep -q -F -- "$reason" "$T/outline-$name/out.txt" || { why="outline.py did not say '$reason' for $name"; return 1; }
  done
}

refuses_question_or_number() {
  outline_refuses 'question mark or number' \
    title-question 'o["title"] += "?"' \
    chapter-question 'o["chapters"][0]["name"] += "?"' \
    section-wide-question 'o["chapters"][0]["pages"][0]["sections"][0]["name"] += "\uff1f"' \
    page-dash-number 'o["chapters"][0]["pages"][0]["name"] = "1-1 " + o["chapters"][0]["pages"][0]["name"]' \
    chapter-dot-number 'o["chapters"][1]["name"] = "2. " + o["chapters"][1]["name"]'
}

refuses_empty_or_repeated_point() {
  outline_refuses 'point' \
    empty-point 'o["chapters"][0]["point"] = ""' \
    blank-point 'o["chapters"][0]["pages"][1]["sections"][0]["point"] = "   "' \
    missing-point 'del o["overview"][0]["point"]' \
    title-point-again 'o["chapters"][1]["point"] = o["point"]' \
    section-point-again 'o["chapters"][0]["pages"][0]["sections"][1]["point"] = o["chapters"][0]["pages"][0]["sections"][0]["point"]'
}

refuses_bullet() {
  outline_refuses 'bullet' \
    dash-point 'o["chapters"][0]["pages"][0]["point"] = "- " + o["chapters"][0]["pages"][0]["point"]' \
    star-name 'o["overview"][0]["name"] = "* " + o["overview"][0]["name"]' \
    middle-dot-point 'o["chapters"][0]["pages"][0]["sections"][0]["point"] = "\u30fb" + o["chapters"][0]["pages"][0]["sections"][0]["point"]' \
    later-line-bullet 'o["chapters"][1]["pages"][0]["sections"][0]["point"] += "\n- another item"'
}

# The skill gives the writer the reader-first rules of the outline and the explainer, and no longer writes
# headings as questions or asks who reads the page (#578).
reader_first_rules() {
  [ -f "$DOC" ] || { why="SKILL.md is missing"; return 1; }
  local phrase
  for phrase in 'short noun headings' 'without question marks or numbers' 'its point in one sentence' \
    'never repeat a sentence' 'paragraphs and tables instead of bullet lists' 'lines about the reader, the goals, or the length'; do
    grep -q -i -F -- "$phrase" "$DOC" || { why="SKILL.md does not say '$phrase'"; return 1; }
  done
  ! grep -q -F -- '<question>?' "$DOC" || { why="SKILL.md still writes a heading as a question"; return 1; }
  ! grep -q -F -- 'who reads the page' "$DOC" || { why="SKILL.md still asks who reads the page"; return 1; }
}

# The design rules of the outline page live in a reference file the skill links, and every rule in its
# tables names a source URL (#578).
design_sources() {
  [ -f "$DESIGN" ] || { why="references/outline-design.md is missing"; return 1; }
  grep -q -F 'references/outline-design.md' "$DOC" || { why="SKILL.md does not link references/outline-design.md"; return 1; }
  local out
  out="$(python3 - "$DESIGN" <<'PY'
import re, sys
lines = open(sys.argv[1], encoding="utf-8").read().split("\n")
separator = re.compile(r"^\|\s*:?-{3,}")
rows = []
for i, line in enumerate(lines):
    if not line.startswith("|") or separator.match(line):
        continue
    if i + 1 < len(lines) and separator.match(lines[i + 1]):
        continue
    rows.append((i + 1, line))
if len(rows) < 10:
    print("outline-design.md has %d rules in its tables" % len(rows)); sys.exit(1)
for n, line in rows:
    if "https://" not in line:
        print("outline-design.md:%d names no source URL" % n); sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# scripts/check.sh runs once and the checks below read its lines, since one run takes minutes on a loaded
# machine.
repo_check() {
  [ -f "$T/repo-check.out" ] || (cd "$ROOT" && bash scripts/check.sh > "$T/repo-check.out" 2>&1)
  cat "$T/repo-check.out"
}

# The repository's manifest check, relayed from scripts/check.sh.
repo_manifests() {
  local out
  out="$(repo_check)"
  printf '%s\n' "$out" | grep -q -x 'ok    plugin manifests agree' \
    || { why="$(printf '%s\n' "$out" | grep -A3 'plugin manifests agree' | head -4 | tr '\n' ' ')"; return 1; }
}

# The musubi declarations check of scripts/check.sh, relayed so this test names it: the follows of explaining
# and article-diagram-styles must match the contents those skills provide (#569).
repo_musubi() {
  local out
  out="$(repo_check)"
  printf '%s\n' "$out" | grep -q -x 'ok    musubi declarations match the contents they follow' \
    || { why="$(printf '%s\n' "$out" | grep -A3 'musubi declarations' | head -4 | tr '\n' ' ')"; return 1; }
}

# SKILL.md keeps writing the outline and the page in the language the user writes in, in that one language
# unless the user asks for another. No page says that the explainer is Japanese by default (#642).
user_language() {
  local f
  grep -q -F -- 'Talk to the user in the language they write in' "$DOC" \
    || { why="SKILL.md does not talk in the language the user writes in"; return 1; }
  grep -q -E -- 'write the outline and the page in that (one )?language' "$DOC" \
    || { why="SKILL.md does not write the outline and the page in the user's language"; return 1; }
  for f in "${PAGES[@]}"; do
    if grep -q -i -E -- 'Japanese (by default|unless)' "$f"; then
      why="${f#"$ROOT"/} makes Japanese the default language"; return 1
    fi
  done
}

# When the user asks for English as well, SKILL.md writes <slug>.en.md with the same topics, questions,
# headings, check questions, and terms, and exports both with one dragon export, which gives the guide a
# language switch in the header; when the user asks for the explainer in English, it writes only English (#642).
english_pair() {
  local phrase
  for phrase in 'asks for English as well' '`explainer/<slug>/<slug>.en.md`' 'the same topics, questions, `####` headings, check questions in each section, and terms' 'language switch in the header' 'asks for the explainer in English' 'write only English'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md does not say '$phrase'"; return 1; }
  done
  grep -q -E -- '@cardenelabs/dragon@[0-9]+\.[0-9]+\.[0-9]+ export explainer/<slug>/<slug>\.md explainer/<slug>/<slug>\.en\.md' "$DOC" \
    || { why="SKILL.md does not export the Japanese and English pages with one dragon export"; return 1; }
}

# Every dragon the skill and its pages run is 0.93.0 or later, the first version that draws the figures with
# the page's light or dark and puts a light and dark switch in the header (cardene777/dragon#4086), and
# SKILL.md runs one exact version (#642).
pins_switch_dragon() {
  local f v versions
  for f in "$DOC" "$PLUGIN/README.md" "$PLUGIN/README.ja.md" "$PLUGIN/docs/how-it-works.md" "$PLUGIN/docs/how-it-works.ja.md"; do
    for v in $(grep -o -E 'dragon@?[ ]?[0-9]+\.[0-9]+\.[0-9]+' "$f" | grep -o -E '[0-9]+\.[0-9]+\.[0-9]+' | sort -u); do
      python3 -c 'import sys; a = tuple(map(int, sys.argv[1].split("."))); sys.exit(0 if a >= (0, 93, 0) else 1)' "$v" \
        || { why="${f#"$ROOT"/} runs dragon $v, older than 0.93.0"; return 1; }
    done
  done
  versions="$(grep -o -E '@cardenelabs/dragon@[0-9]+\.[0-9]+\.[0-9]+' "$DOC" | sort -u | wc -l | tr -d ' ')"
  [ "$versions" = "1" ] || { why="SKILL.md runs $versions versions of dragon, not one"; return 1; }
}

# SKILL.md and the English README say that the guide opens light even when the computer shows dark and that
# the switch in the header turns the page and its figures dark, and the Japanese README says the same (#642).
# The Japanese phrases are written as escapes: "opens light even when the computer shows dark" and "the page
# and the figures turn dark together".
describes_theme_switch() {
  local f phrase
  for f in "$DOC" "$PLUGIN/README.md"; do
    for phrase in 'opens light even when the computer shows dark' 'turns the page and its figures dark'; do
      grep -q -F -- "$phrase" "$f" || { why="${f#"$ROOT"/} does not say '$phrase'"; return 1; }
    done
  done
  python3 - "$PLUGIN/README.ja.md" <<'PY7' || { why="README.ja.md does not describe the light and dark switch"; return 1; }
import sys
text = open(sys.argv[1], encoding="utf-8").read()
sys.exit(0 if all(p in text for p in ("\u30d1\u30bd\u30b3\u30f3\u306e\u8868\u793a\u304c\u30c0\u30fc\u30af\u3067\u3082\u30e9\u30a4\u30c8\u3067\u958b\u304d", "\u9801\u3068\u56f3\u304c\u305d\u308d\u3063\u3066\u30c0\u30fc\u30af")) else 1)
PY7
}

# Prints the numbered skill section without the next numbered section (#841).
skill_section() {
  python3 - "$DOC" "$1" <<'PY'
import re, sys
lines = open(sys.argv[1], encoding="utf-8").read().splitlines()
start = re.compile(r"^## %s\." % re.escape(sys.argv[2]))
at = next((i for i, line in enumerate(lines) if start.match(line)), None)
if at is None:
    sys.exit(1)
end = next((i for i in range(at + 1, len(lines)) if lines[i].startswith("## ")), len(lines))
print("\n".join(lines[at:end]))
PY
}

# Writes edited finish fixtures and runs the finishing script in their folder (#841).
finish_run() {
  local dir="$T/finish-$1"
  mkdir -p "$dir"
  python3 - "$GUIDE" "$dir/page.html" "$2" <<'PY'
import re, sys
p = open(sys.argv[1], encoding="utf-8").read()
exec(sys.argv[3])
open(sys.argv[2], "w", encoding="utf-8").write(p)
PY
  python3 - "$HERE/fixtures/outline.json" "$dir/outline.json" "$3" <<'PY'
import json, re, sys
o = json.load(open(sys.argv[1], encoding="utf-8"))
exec(sys.argv[3])
json.dump(o, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, indent=2)
PY
  cp "$dir/page.html" "$dir/before.html"
  (cd "$dir" && python3 "$FINISH" page.html outline.json >out.txt 2>&1)
}

# The topic opening carries its answer, map, links, and conclusion (#841).
opening_with_figure() {
  local section phrase
  section="$(skill_section 4)" || { why="SKILL.md has no step 4 section"; return 1; }
  for phrase in \
    "Write each topic's opening, between \`##\` and the first \`###\`" \
    "the topic's answer in one sentence" \
    'one overview figure of the topic' \
    "whose boxes link to the topic's own pages" \
    'two to four sentences on what follows from the figure'; do
    printf '%s\n' "$section" | grep -q -F -- "$phrase" \
      || { why="the step 4 section of SKILL.md lacks '$phrase'"; return 1; }
  done
}

# Reader pages no longer describe answer lists or a reading route (#841).
no_answer_list() {
  local out
  out="$(python3 - "$ROOT" "${PAGES[@]}" <<'PY'
import os, re, sys
root, paths = sys.argv[1], sys.argv[2:]
pattern = re.compile(
    r"one-sentence answers of its questions|questions with their one-sentence answers|reading route|a row of the answers"
    r"|\u554f\u3044\u3054\u3068\u306e1\u6587\u306e\u7b54\u3048|\u8aad\u3080\u9806\u306b\u4e26",
    re.IGNORECASE,
)
for path in paths:
    for number, line in enumerate(open(path, encoding="utf-8"), 1):
        found = pattern.search(line)
        if found:
            print("%s:%d still says '%s'" % (os.path.relpath(path, root), number, found.group(0)))
            sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# Every topic and every figure box is assigned an icon (#841).
icons_everywhere() {
  local phrase out
  for phrase in 'Give every chapter an `icon`' 'Give every box of every figure an `icon:`'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md lacks '$phrase'"; return 1; }
  done
  out="$(python3 - "$DOC" <<'PY'
import json, re, sys
text = open(sys.argv[1], encoding="utf-8").read()
section = re.search(r"^## 2\..*?(?=^## )", text, re.M | re.S)
if not section:
    print("SKILL.md has no step 2 section"); sys.exit(1)
block = re.search(r"```json\s*\n(.*?)\n```", section.group(0), re.S)
if not block:
    print("the step 2 section has no JSON example"); sys.exit(1)
try:
    outline = json.loads(block.group(1))
except ValueError as error:
    print("the first step 2 JSON example is not JSON: %s" % error); sys.exit(1)
chapters = outline.get("chapters")
if not isinstance(chapters, list) or not chapters:
    print("the first step 2 JSON example has no chapters"); sys.exit(1)
for chapter in chapters:
    if not isinstance(chapter.get("icon"), str) or not chapter["icon"].strip():
        print("the chapter %s in the first step 2 JSON example has no icon" % chapter.get("name", "<unnamed>")); sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# The outline validator rejects missing and unknown chapter icons (#841).
outline_refuses_icon() {
  [ -f "$OUTLINE" ] || { why="scripts/outline.py is missing"; return 1; }
  local name edit chapter status dir
  for name in missing-icon unknown-icon; do
    if [ "$name" = missing-icon ]; then
      edit='del o["chapters"][1]["icon"]'
      chapter='Reference'
    else
      edit='o["chapters"][0]["icon"] = "no-such-icon"'
      chapter='The lookup'
    fi
    outline_run "$name" "$edit"
    status=$?
    dir="$T/outline-$name"
    [ "$status" -eq 1 ] || { why="outline.py exited $status for $name in $chapter"; return 1; }
    [ ! -e "$dir/outline.html" ] || { why="outline.py wrote outline.html for $name in $chapter"; return 1; }
    grep -q -F 'icon' "$dir/out.txt" || { why="outline.py did not say icon for $chapter"; return 1; }
    grep -q -F "$chapter" "$dir/out.txt" || { why="outline.py did not name $chapter for $name"; return 1; }
    if [ "$name" = unknown-icon ]; then
      grep -q -F 'no-such-icon' "$dir/out.txt" || { why="outline.py did not name no-such-icon"; return 1; }
    fi
  done
}

# Every icon named in the skill has exactly one drawing used by finish.py (#841).
icons_drawn() {
  [ -f "$FINISH" ] || { why="scripts/finish.py is missing"; return 1; }
  local names out name status dir
  names="$(python3 - "$DOC" 2>"$T/icon-table.err" <<'PY'
import re, sys
lines = open(sys.argv[1], encoding="utf-8").read().splitlines()
try:
    at = lines.index("| Icon | What it shows |")
except ValueError:
    print("the icon table is missing", file=sys.stderr); sys.exit(1)
if at + 1 >= len(lines) or not re.match(r"^\|\s*:?-{3,}", lines[at + 1]):
    print("the icon table has no separator", file=sys.stderr); sys.exit(1)
names = []
for line in lines[at + 2:]:
    if not line.startswith("|"):
        break
    cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
    found = re.fullmatch(r"`([a-z-]+)`", cells[0] if cells else "")
    if not found:
        print("the icon table has a row without a lower-case icon name", file=sys.stderr); sys.exit(1)
    names.append(found.group(1))
if not names:
    print("the icon table is empty", file=sys.stderr); sys.exit(1)
print(" ".join(names))
PY
)" || { why="$(sed -n '1p' "$T/icon-table.err")"; return 1; }
  [ -f "$ICONS" ] || { why="templates/icons.json is missing"; return 1; }
  out="$(python3 - "$ICONS" $names <<'PY'
import json, sys
try:
    icons = json.load(open(sys.argv[1], encoding="utf-8"))
except (OSError, ValueError) as error:
    print("icons.json cannot be read: %s" % error); sys.exit(1)
names = sys.argv[2:]
if not isinstance(icons, dict) or any(not isinstance(value, str) or not value.strip() for value in icons.values()):
    print("icons.json is not an object of non-empty strings"); sys.exit(1)
if set(icons) != set(names) or len(icons) != len(names):
    print("icons.json keys do not exactly match the skill's icon table"); sys.exit(1)
PY
)" || { why="$out"; return 1; }
  for name in $names; do
    finish_run "icon-$name" pass "o[\"chapters\"][0][\"icon\"] = \"$name\""
    status=$?
    dir="$T/finish-icon-$name"
    [ "$status" -eq 0 ] || { why="finish.py exited $status for icon $name: $(sed -n '1p' "$dir/out.txt")"; return 1; }
    out="$(python3 - "$dir/page.html" "$ICONS" "$name" <<'PY'
import json, re, sys
page = open(sys.argv[1], encoding="utf-8").read()
icon = json.load(open(sys.argv[2], encoding="utf-8"))[sys.argv[3]]
route = re.search(r'<ol class="pg-route"(?=[\s>])[^>]*>(.*?)</ol>', page, re.S)
tile = route and re.search(r'<li\b.*?<span class="pg-route-tile" aria-hidden="true"><svg viewBox="0 0 24 24">(.*?)</svg>', route.group(1), re.S)
if not tile:
    print("the first route row has no icon tile"); sys.exit(1)
collapse = lambda value: " ".join(value.split())
if collapse(tile.group(1)) != collapse(icon):
    print("the first route row does not hold the %s drawing" % sys.argv[3]); sys.exit(1)
PY
)" || { why="$out"; return 1; }
  done
}

# The skill marks figures whose complete contents must stay visible (#841).
marks_still() {
  local phrase
  for phrase in 'write a `// still` line before the head line' 'judge tables' \
    'every line the reader must see at once' '`note: under`' \
    'flows the reader follows in order keep their steps'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md lacks '$phrase'"; return 1; }
  done
}

# A still figure ends without a carried item or a lit line or box (#841).
still_figures_unlit() {
  local phrase out
  for phrase in '`[carry: none]`' 'a step that holds only `say`'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md lacks '$phrase'"; return 1; }
  done
  out="$(python3 - "$PLUGIN" <<'PY'
import pathlib
import re
import sys

plugin = pathlib.Path(sys.argv[1])
files = [(plugin / "tests/fixtures/guide.md", "tests/fixtures/guide.md")]
files.extend(
    (path, "SKILL/examples/%s" % path.name)
    for path in sorted((plugin / "skills/mechanism-explainer/examples").glob("*.md"))
)
source_line = re.compile(r"^\s*[A-Za-z0-9_.-]+\s+(?:<[-=.~]+>?|[-=.~]+>)\s+[A-Za-z0-9_.-]+\b")
step_line = re.compile(r"^\s*step(?:\s|$)")
say_line = re.compile(r"^\s*say(?:\s|$)")
now_line = re.compile(r"^\s*now\s*->\s*\S+")
pick_line = re.compile(r"^\s*pick(?:\s|$)")
guide_still = False

for path, label in files:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError as error:
        print("%s cannot be read: %s" % (label, error))
        sys.exit(1)
    index = 0
    while index < len(lines):
        if lines[index].strip() != "```dragon":
            index += 1
            continue
        fence_start = index
        index += 1
        block = []
        while index < len(lines) and lines[index].strip() != "```":
            block.append((index + 1, lines[index]))
            index += 1
        if index == len(lines):
            print("%s:%d: dragon fence is not closed: %s" % (label, fence_start + 1, lines[fence_start]))
            sys.exit(1)
        head = next((offset for offset, (_, line) in enumerate(block) if line.strip() and not line.lstrip().startswith("//")), None)
        marked = head is not None and any(line.strip() == "// still" for _, line in block[:head])
        if not marked:
            index += 1
            continue
        if label == "tests/fixtures/guide.md":
            guide_still = True
        head_number, head_line = block[head]
        kind = head_line.split()[0]
        sources = [
            (offset, number, line)
            for offset, (number, line) in enumerate(block)
            if source_line.match(line) and not now_line.match(line)
        ]
        steps = [offset for offset, (_, line) in enumerate(block) if step_line.match(line)]
        for _, number, line in sources:
            attributes = re.findall(r"\[([^]]*)\]", line)
            has_carry = any(re.search(r"(?:^|,)\s*carry\s*:", value) for value in attributes)
            has_carry_none = any(re.search(r"(?:^|,)\s*carry\s*:\s*none\s*(?:,|$)", value) for value in attributes)
            if kind in ("sankey", "cards") and has_carry:
                print("%s:%d: still %s figure line has carry: %s" % (label, number, kind, line.strip()))
                sys.exit(1)
            if kind not in ("sankey", "cards") and not has_carry_none:
                print("%s:%d: still figure line lacks carry: none: %s" % (label, number, line.strip()))
                sys.exit(1)
        if kind == "er":
            picked = next(((number, line) for number, line in block if pick_line.match(line)), None)
            if picked:
                number, line = picked
                print("%s:%d: still er figure has a pick line: %s" % (label, number, line.strip()))
                sys.exit(1)
        if kind == "time":
            if len(steps) != 1:
                print("%s:%d: still time figure has %d steps instead of one closing step: %s" % (label, head_number, len(steps), head_line.strip()))
                sys.exit(1)
            closing = [line for _, line in block[steps[0] + 1:]]
            if not any(say_line.match(line) for line in closing):
                print("%s:%d: still time figure's closing step has no say line: %s" % (label, head_number, head_line.strip()))
                sys.exit(1)
            if not any(now_line.match(line) for line in closing):
                print("%s:%d: still time figure's closing step has no now line: %s" % (label, head_number, head_line.strip()))
                sys.exit(1)
        if sources and not steps:
            _, number, line = sources[0]
            print("%s:%d: still figure has a line but no step: %s" % (label, number, line.strip()))
            sys.exit(1)
        if sources:
            last_step = steps[-1]
            later = next(((number, line) for offset, number, line in sources if offset > last_step), None)
            if later:
                number, line = later
                print("%s:%d: still figure has a line after its last step: %s" % (label, number, line.strip()))
                sys.exit(1)
        index += 1

if not guide_still:
    print("tests/fixtures/guide.md has no figure marked still")
    sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# The skill names structural stills and the different way each dragon kind reaches a clean final frame.
# dragon 0.93.0 refuses an icon on a sankey box, an er table, and a mind idea, and note: under on the
# head line of a sankey, er, mind, chart, or cards figure, so the skill must not ask for them there (#841).
still_rules_by_kind() {
  local phrase out
  for phrase in \
    'shows how something is made up or related and has no order in time' \
    'Play a figure only when its steps follow events in the order they happen' \
    'A schedule whose notes would pile up on one frame keeps its steps' \
    'whose kind carries a token on its lines' \
    'A `sankey` or `cards` figure takes no `carry`' \
    'A still `er` figure has no `pick` line' \
    'A still `time` figure keeps one closing step with `say` and `now -> <end of the last bar>`' \
    'A `sankey` box, an `er` table, and a `mind` idea take no `icon:`' \
    'leave `note: under` off a `sankey`, `er`, `mind`, `chart`, or `cards` figure'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md lacks '$phrase'"; return 1; }
  done
  out="$(python3 - "$DOC" <<'PY'
import pathlib
import sys

path = pathlib.Path(sys.argv[1])
try:
    lines = path.read_text(encoding="utf-8").splitlines()
except OSError as error:
    print("SKILL.md cannot be read: %s" % error)
    sys.exit(1)
phrase = "shows how something is made up or related and has no order in time"
start = next((index for index, line in enumerate(lines) if line.startswith("## 3.")), None)
end = next((index for index, line in enumerate(lines[start + 1:], start + 1) if line.startswith("## ")), len(lines)) if start is not None else 0
bullet = next((line for line in lines[start:end] if line.startswith("- ") and phrase in line), None) if start is not None else None
if bullet is None:
    print("the step 3 bullet does not hold the still-figure rule")
    sys.exit(1)
missing = [kind for kind in ("tree", "sankey", "er", "architecture", "mind", "time") if "`%s`" % kind not in bullet]
if missing:
    print("the step 3 still-figure bullet does not name: %s" % ", ".join(missing))
    sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# On a Japanese page, bracketed terms written one after another are separated with the Japanese comma,
# so step 4 shows a closing bracket, the comma, and the next opening bracket. SKILL.md holds no kanji or
# kana, which scripts/check.sh refuses outside the Japanese pages, so the example has no words (#841).
brackets_separated() {
  local section
  section="$(skill_section 4)" || { why="SKILL.md has no step 4 section"; return 1; }
  printf '%s\n' "$section" | grep -q -F 'bracketed terms written one after another' \
    || { why="the step 4 section lacks 'bracketed terms written one after another'"; return 1; }
  python3 - "$section" <<'PY' || { why="the step 4 section does not show a closing bracket, the Japanese comma, and an opening bracket"; return 1; }
import sys
text = sys.argv[1]
sys.exit(0 if "\u300d\u3001\u300c" in text else 1)
PY
}

# The finishing command is between export and embed in step 6 (#841).
finish_between() {
  local section export finish embed
  section="$(skill_section 6)" || { why="SKILL.md has no step 6 section"; return 1; }
  export="$(printf '%s\n' "$section" | grep -n -m1 -E '@cardenelabs/dragon@[0-9.]+ export explainer/<slug>/<slug>\.md' | cut -d: -f1)"
  finish="$(printf '%s\n' "$section" | grep -n -m1 -F 'scripts/finish.py" explainer/<slug>/<slug>.html explainer/<slug>/outline.json' | cut -d: -f1)"
  embed="$(printf '%s\n' "$section" | grep -n -m1 -E '@cardenelabs/dragon@[0-9.]+ embed explainer/<slug>/<slug>\.html' | cut -d: -f1)"
  [ -n "$export" ] || { why="the step 6 section has no dragon export command"; return 1; }
  [ -n "$finish" ] || { why="the step 6 section has no scripts/finish.py command"; return 1; }
  [ -n "$embed" ] || { why="the step 6 section has no dragon embed command"; return 1; }
  [ "$export" -lt "$finish" ] && [ "$finish" -lt "$embed" ] \
    || { why="the step 6 commands are not ordered export, finish.py, embed"; return 1; }
}

# Marked dragon sources gain still attributes without changing their source (#841).
still_drawn() {
  [ -f "$FINISH" ] || { why="scripts/finish.py is missing"; return 1; }
  local status dir out
  finish_run still pass pass
  status=$?
  dir="$T/finish-still"
  [ "$status" -eq 0 ] || { why="finish.py exited $status: $(sed -n '1p' "$dir/out.txt")"; return 1; }
  out="$(python3 - "$dir/before.html" "$dir/page.html" <<'PY'
import html, re, sys
pattern = re.compile(r'<pre class="dragon"(?P<attrs>[^>]*)>(?P<source>.*?)</pre>', re.S)
before = list(pattern.finditer(open(sys.argv[1], encoding="utf-8").read()))
after = list(pattern.finditer(open(sys.argv[2], encoding="utf-8").read()))
if len(before) != len(after):
    print("finish.py changed the number of dragon figures"); sys.exit(1)
def marked(source):
    seen = False
    for line in html.unescape(source).splitlines():
        line = line.strip()
        if not line or line.startswith("//"):
            seen = seen or line == "// still"
            continue
        return seen
    return False
count = 0
for old, new in zip(before, after):
    if not marked(old.group("source")):
        continue
    count += 1
    if " data-still" not in new.group(0).split(">", 1)[0]:
        print("a marked figure did not gain data-still"); sys.exit(1)
    if ' data-palette="paper"' not in new.group(0).split(">", 1)[0]:
        print("a marked figure did not gain the paper palette"); sys.exit(1)
    if old.group("source") != new.group("source"):
        print("finish.py changed the source of a marked figure"); sys.exit(1)
if count == 0:
    print("guide.html has no marked figure"); sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# Unmarked dragon sources and opening tags remain playable and unchanged (#841).
unmarked_playable() {
  [ -f "$FINISH" ] || { why="scripts/finish.py is missing"; return 1; }
  local status dir out
  finish_run unmarked pass pass
  status=$?
  dir="$T/finish-unmarked"
  [ "$status" -eq 0 ] || { why="finish.py exited $status: $(sed -n '1p' "$dir/out.txt")"; return 1; }
  out="$(python3 - "$dir/before.html" "$dir/page.html" <<'PY'
import html, re, sys
pattern = re.compile(r'<pre class="dragon"(?P<attrs>[^>]*)>(?P<source>.*?)</pre>', re.S)
before = list(pattern.finditer(open(sys.argv[1], encoding="utf-8").read()))
after = list(pattern.finditer(open(sys.argv[2], encoding="utf-8").read()))
if len(before) != len(after):
    print("finish.py changed the number of dragon figures"); sys.exit(1)
def marked(source):
    seen = False
    for line in html.unescape(source).splitlines():
        line = line.strip()
        if not line or line.startswith("//"):
            seen = seen or line == "// still"
            continue
        return seen
    return False
playable = 0
for old, new in zip(before, after):
    if marked(old.group("source")):
        continue
    old_open = old.group(0).split(">", 1)[0] + ">"
    new_open = new.group(0).split(">", 1)[0] + ">"
    if old_open != new_open or old.group("source") != new.group("source"):
        print("finish.py changed an unmarked figure"); sys.exit(1)
    if "data-header" in old_open and "data-still" not in old_open:
        playable += 1
if playable == 0:
    print("guide.html has no playable figure with data-header"); sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# Topic maps keep their figure and lose their answer list (#841).
maps_without_list() {
  [ -f "$FINISH" ] || { why="scripts/finish.py is missing"; return 1; }
  local status dir out
  finish_run maps pass pass
  status=$?
  dir="$T/finish-maps"
  [ "$status" -eq 0 ] || { why="finish.py exited $status: $(sed -n '1p' "$dir/out.txt")"; return 1; }
  out="$(python3 - "$dir/before.html" "$dir/page.html" <<'PY'
import re, sys
before = open(sys.argv[1], encoding="utf-8").read()
after = open(sys.argv[2], encoding="utf-8").read()
if '<ol class="pg-map-list"' in after:
    print("the finished page still has a pg-map-list"); sys.exit(1)
pattern = re.compile(r'<div class="pg-map-figure">.*?</div>', re.S)
old = pattern.findall(before)
new = pattern.findall(after)
if len(old) != 2:
    print("guide.html has %d map figures, not 2" % len(old)); sys.exit(1)
if old != new:
    print("finish.py changed or removed a pg-map-figure block"); sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# Validates route rows, labels, leads, icons, and tile CSS (#841).
validate_icon_rows() {
  python3 - "$1" "$2" "$ICONS" "$3" "$4" <<'PY'
import html, json, re, sys
before = open(sys.argv[1], encoding="utf-8").read()
page = open(sys.argv[2], encoding="utf-8").read()
icons = json.load(open(sys.argv[3], encoding="utf-8"))
outline = json.load(open(sys.argv[4], encoding="utf-8"))
def visible(value):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", value)).split())
def sentence(value):
    text = visible(value)
    found = re.search(r"\u3002|[.?!](?=\s|$)", text)
    return text[:found.end()] if found else text
topics = re.findall(
    r'<section class="pg-topic" id="([^"]+)" style="([^"]*)">.*?'
    r'<h2 class="pg-topic-title">(.*?)</h2>.*?'
    r'<div class="pg-topic-lead"[^>]*>.*?<p>(.*?)</p>',
    before, re.S,
)
if not topics:
    print("guide.html has no topics"); sys.exit(1)
overview = re.search(r'<section class="pg-overview"(?=[\s>]).*?</section>', page, re.S)
if not overview:
    print("the finished page has no overview section"); sys.exit(1)
routes = re.findall(r'<ol class="pg-route" aria-label="[^"]*">(.*?)</ol>', overview.group(0), re.S)
if len(routes) != 1:
    print("the overview has %d pg-route lists, not 1" % len(routes)); sys.exit(1)
row_re = re.compile(
    r'<li style="(?P<style>[^"]*)"><span class="pg-route-tile" aria-hidden="true">'
    r'<svg viewBox="0 0 24 24">(?P<icon>.*?)</svg></span>'
    r'<div class="pg-route-text"><span class="pg-route-name">(?P<name>.*?)</span>'
    r'<span class="pg-route-lead">(?P<lead>.*?)</span></div>'
    r'<a class="pg-route-go" href="#(?P<id>[^"]+)" title="(?P<title>[^"]*)" '
    r'aria-label="(?P<label>[^"]*)">(?P<word>.*?)<span aria-hidden="true">\u2192</span></a></li>',
    re.S,
)
rows = list(row_re.finditer(routes[0]))
if "".join(row.group(0) for row in rows) != routes[0]:
    print("the pg-route list does not use the exact topic row markup"); sys.exit(1)
if len(rows) != len(topics):
    print("the overview has %d rows for %d topics" % (len(rows), len(topics))); sys.exit(1)
chapter_icons = {chapter["name"].replace("`", ""): chapter.get("icon") for chapter in outline["chapters"]}
word = "\u958b\u304f" if sys.argv[5] == "ja" else "Open"
for row, (topic_id, style, name_html, lead_html) in zip(rows, topics):
    name = visible(name_html)
    expected_label = name + "\u3092\u958b\u304f" if sys.argv[5] == "ja" else "Open " + name
    icon_name = chapter_icons.get(name)
    checks = {
        "style": (row.group("style"), style),
        "id": (row.group("id"), topic_id),
        "name": (row.group("name"), name_html),
        "lead": (html.unescape(row.group("lead")), sentence(lead_html)),
        "word": (row.group("word"), word),
        "title": (html.unescape(row.group("title")), expected_label),
        "label": (html.unescape(row.group("label")), expected_label),
    }
    for field, values in checks.items():
        if values[0] != values[1]:
            print("the %s row has the wrong %s" % (name, field)); sys.exit(1)
    if icon_name not in icons:
        print("the outline icon for %s has no drawing" % name); sys.exit(1)
    if " ".join(row.group("icon").split()) != " ".join(icons[icon_name].split()):
        print("the %s row has the wrong icon drawing" % name); sys.exit(1)
tile = re.search(r'\.pg-route-tile\{([^}]*)\}', page)
if not tile or "var(--cc)" not in tile.group(1):
    print("the pg-route-tile rule does not use var(--cc)"); sys.exit(1)
PY
}

# The overview lists every topic as a localized icon row (#841).
icon_rows() {
  [ -f "$FINISH" ] || { why="scripts/finish.py is missing"; return 1; }
  local status dir out
  finish_run rows pass pass
  status=$?
  dir="$T/finish-rows"
  [ "$status" -eq 0 ] || { why="finish.py exited $status: $(sed -n '1p' "$dir/out.txt")"; return 1; }
  out="$(validate_icon_rows "$dir/before.html" "$dir/page.html" "$dir/outline.json" en)" \
    || { why="$out"; return 1; }
  finish_run rows-ja 'p = p.replace('\''<html lang="en"'\'', '\''<html lang="ja"'\'', 1)' pass
  status=$?
  dir="$T/finish-rows-ja"
  [ "$status" -eq 0 ] || { why="finish.py exited $status for a Japanese page: $(sed -n '1p' "$dir/out.txt")"; return 1; }
  out="$(validate_icon_rows "$dir/before.html" "$dir/page.html" "$dir/outline.json" ja)" \
    || { why="$out"; return 1; }
  finish_run rows-sentence 'p = re.sub(r'\''(<section class="pg-topic" id="the-lookup".*?<div class="pg-topic-lead"[^>]*><p>.*?)(</p>)'\'', r'\''\1 A second sentence follows.\2'\'', p, count=1, flags=re.S)' pass
  status=$?
  dir="$T/finish-rows-sentence"
  [ "$status" -eq 0 ] || { why="finish.py exited $status for a two-sentence lead: $(sed -n '1p' "$dir/out.txt")"; return 1; }
  out="$(validate_icon_rows "$dir/before.html" "$dir/page.html" "$dir/outline.json" en)" \
    || { why="$out"; return 1; }
}

# Route rows remove dragon's arrows and side strip (#841).
rows_no_arrow() {
  [ -f "$FINISH" ] || { why="scripts/finish.py is missing"; return 1; }
  local status dir out
  finish_run no-arrow pass pass
  status=$?
  dir="$T/finish-no-arrow"
  [ "$status" -eq 0 ] || { why="finish.py exited $status: $(sed -n '1p' "$dir/out.txt")"; return 1; }
  out="$(python3 - "$dir/page.html" <<'PY'
import re, sys
page = open(sys.argv[1], encoding="utf-8").read()
styles = "\n".join(re.findall(r"<style[^>]*>(.*?)</style>", page, re.S))
li_border = False
for selector, body in re.findall(r"([^{}]+)\{([^{}]*)\}", styles):
    if ".pg-route" not in selector:
        continue
    if re.search(r"content\s*:[^;}]*(?:\\2192|\u2192)", body):
        print("a pg-route CSS rule still draws an arrow"); sys.exit(1)
    if "border-left" in body:
        print("a pg-route CSS rule still has border-left"); sys.exit(1)
    if ".pg-route li" in [part.strip() for part in selector.split(",")] and re.search(r"(?:^|;)\s*border\s*:\s*1px\s+solid", body):
        li_border = True
if not li_border:
    print("the .pg-route li rule has no 1px solid border"); sys.exit(1)
route = re.search(r'<ol class="pg-route"(?=[\s>])[^>]*>(.*?)</ol>', page, re.S)
if not route:
    print("the finished page has no pg-route list"); sys.exit(1)
if any("\u2192" in value for value in re.findall(r'<span class="pg-route-(?:name|lead)">(.*?)</span>', route.group(1), re.S)):
    print("a topic name or lead holds an arrow"); sys.exit(1)
rows = re.findall(r"<li\b.*?</li>", route.group(1), re.S)
if not rows or any('class="pg-route-tile"' not in row for row in rows):
    print("a topic row has no pg-route-tile"); sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# Finish.py inserts topic rows when dragon emitted no route list (#841).
rows_without_route() {
  [ -f "$FINISH" ] || { why="scripts/finish.py is missing"; return 1; }
  local status dir out
  finish_run without-route 'p = re.sub(r'\''<ol class="pg-route"(?=[\s>]).*?</ol>'\'', '\'''\'', p, count=1, flags=re.S)' pass
  status=$?
  dir="$T/finish-without-route"
  [ "$status" -eq 0 ] || { why="finish.py exited $status without dragon route rows: $(sed -n '1p' "$dir/out.txt")"; return 1; }
  out="$(python3 - "$dir/before.html" "$dir/page.html" <<'PY'
import re, sys
before = open(sys.argv[1], encoding="utf-8").read()
page = open(sys.argv[2], encoding="utf-8").read()
topics = len(re.findall(r'<section class="pg-topic"(?=[\s>])', before))
overview = re.search(r'<section class="pg-overview"(?=[\s>]).*?</section>', page, re.S)
if not overview:
    print("the finished page has no overview section"); sys.exit(1)
routes = list(re.finditer(r'<ol class="pg-route"(?=[\s>])[^>]*>(.*?)</ol>', overview.group(0), re.S))
if len(routes) != 1:
    print("the overview has %d pg-route lists, not 1" % len(routes)); sys.exit(1)
if len(re.findall(r"<li\b", routes[0].group(1))) != topics:
    print("the inserted route does not have one row per topic"); sys.exit(1)
text = overview.group(0)
overview_text = re.search(r'<div class="pg-overview-text"(?=[\s>])[^>]*>.*?</div>', text, re.S)
overview_figure = re.search(r'<div class="pg-figure"(?=[\s>])[^>]*>.*?</div>', text, re.S)
pager = re.search(r'<nav class="pg-pager"(?=[\s>])', text)
content_end = overview_text.end() if overview_text else overview_figure.end() if overview_figure else -1
if not pager or not (content_end <= routes[0].start() < pager.start()):
    print("the inserted route is not between the overview content and pager"); sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# Topic rows wrap inside a 390-pixel browser viewport (#841).
rows_fit_narrow() {
  [ -f "$FINISH" ] || { why="scripts/finish.py is missing"; return 1; }
  local status dir browser out
  finish_run narrow pass pass
  status=$?
  dir="$T/finish-narrow"
  [ "$status" -eq 0 ] || { why="finish.py exited $status: $(sed -n '1p' "$dir/out.txt")"; return 1; }
  browser="$(python3 - "$PDF" <<'PY'
import importlib.util, sys
spec = importlib.util.spec_from_file_location("mechanism_to_pdf", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
browser, _ = module.find_browser()
print(browser or "")
PY
)"
  [ -n "$browser" ] || { why="no Chromium-based browser on this machine"; return 77; }
  mkdir -p "$T/narrow-profile"
  python3 - "$dir/page.html" "$dir/narrow.html" 2>"$dir/narrow.err" <<'PY' \
    || { why="the narrow copy was not written: $(tail -1 "$dir/narrow.err")"; return 1; }
import re, sys
page = open(sys.argv[1], encoding="utf-8").read()
page = re.sub(r'<script\b[^>]*\bsrc\s*=[^>]*>.*?</script>', '', page, flags=re.I | re.S)
page = re.sub(r'(<pre class="dragon"[^>]*>).*?(</pre>)', r'\1\2', page, flags=re.S)
script = r'''<script>
addEventListener("load",()=>{
  const rows=[...document.querySelectorAll(".pg-route li")];
  const values={
    width:innerWidth,
    scroll:document.documentElement.scrollWidth,
    rows:rows.length,
    under:rows.filter((row)=>{const text=row.querySelector(".pg-route-text").getBoundingClientRect();const go=row.querySelector(".pg-route-go").getBoundingClientRect();return go.top+1>=text.bottom}).length,
    inside:rows.filter((row)=>row.getBoundingClientRect().right<=innerWidth+1).length,
    shown:rows.filter((row)=>row.getBoundingClientRect().height>0).length
  };
  const pre=document.createElement("pre");pre.id="measure";pre.textContent=JSON.stringify(values);document.body.append(pre);
});
</script>'''
page = page.replace("</body>", script + "\n</body>", 1)
open(sys.argv[2], "w", encoding="utf-8").write(page)
PY
  python3 - "$browser" "$dir/narrow.html" "$T/narrow-profile" "$T" "$dir/dom.html" "$dir/browser.err" <<'PY'
import os, subprocess, sys
from pathlib import Path
browser, page, profile, tmp, dom, error = sys.argv[1:]
command = [browser, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
           "--user-data-dir=" + profile, "--window-size=390,1400", "--virtual-time-budget=4000",
           "--dump-dom", Path(page).resolve().as_uri()]
env = os.environ.copy()
env["TMPDIR"] = tmp
try:
    with open(dom, "w", encoding="utf-8") as stdout, open(error, "w", encoding="utf-8") as stderr:
        result = subprocess.run(command, stdout=stdout, stderr=stderr, env=env, timeout=90)
except subprocess.TimeoutExpired:
    sys.exit(124)
sys.exit(result.returncode)
PY
  status=$?
  [ "$status" -eq 0 ] || { why="the narrow browser exited $status: $(sed -n '1p' "$dir/browser.err")"; return 1; }
  out="$(python3 - "$dir/dom.html" <<'PY'
import html, json, re, sys
page = open(sys.argv[1], encoding="utf-8").read()
found = re.search(r'<pre id="measure">(.*?)</pre>', page, re.S)
if not found:
    print("the narrow browser wrote no measurements"); sys.exit(1)
values = json.loads(html.unescape(found.group(1)))
if values["width"] > 400:
    print("the browser viewport is %d pixels wide" % values["width"]); sys.exit(1)
if values["scroll"] > values["width"]:
    print("the page scrolls to %d pixels in a %d-pixel viewport" % (values["scroll"], values["width"])); sys.exit(1)
if values["rows"] == 0:
    print("the narrow page has no topic rows"); sys.exit(1)
for key in ("under", "inside", "shown"):
    if values[key] != values["rows"]:
        print("%s is %d for %d rows" % (key, values[key], values["rows"])); sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# The finished page keeps both header buttons on screen and hides carried parts in still figures (#841).
finished_page_on_screen() {
  [ -f "$FINISH" ] || { why="scripts/finish.py is missing"; return 1; }
  local version status dir dragon browser out
  finish_run on-screen pass pass
  status=$?
  dir="$T/finish-on-screen"
  [ "$status" -eq 0 ] || { why="finish.py exited $status: $(sed -n '1p' "$dir/out.txt")"; return 1; }
  version="$(grep -o -E '@cardenelabs/dragon@[0-9]+\.[0-9]+\.[0-9]+' "$DOC" | head -1)"
  dragon="$(cd "$T" && npm exec --offline --yes --package="$version" -- sh -c 'command -v dragon' 2>/dev/null)"
  [ -n "$dragon" ] || { why="dragon ${version#@cardenelabs/dragon@} is not on this machine"; return 77; }
  (cd "$dir" && "$dragon" embed page.html >/dev/null 2>&1) \
    && [ -s "$dir/page.offline.html" ] || { why="dragon embed wrote no page.offline.html"; return 1; }
  browser="$(python3 - "$PDF" <<'PY'
import importlib.util, sys
spec = importlib.util.spec_from_file_location("mechanism_to_pdf", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
browser, _ = module.find_browser()
print(browser or "")
PY
)"
  [ -n "$browser" ] || { why="no Chromium-based browser on this machine"; return 77; }
  mkdir -p "$T/on-screen-profile"
  python3 - "$dir/page.offline.html" "$dir/measured.html" 2>"$dir/measured.err" <<'PY' \
    || { why="the measured copy was not written: $(tail -1 "$dir/measured.err")"; return 1; }
import sys
page = open(sys.argv[1], encoding="utf-8").read()
script = r'''<script>
addEventListener("load",async()=>{
  const pause=()=>new Promise((resolve)=>setTimeout(resolve,1500));
  const theme=document.querySelector("button.pg-theme").getBoundingClientRect();
  const search=document.querySelector("button.pg-sx-open").getBoundingClientRect();
  const values={
    width:innerWidth,
    scroll:document.documentElement.scrollWidth,
    themeLeft:theme.left,
    themeTop:theme.top,
    searchTop:search.top,
    stills:0,
    tokens:0
  };
  for(const id of ["the-lookup","reference","root-and-tld-servers"]){
    location.hash="#"+id;
    await pause();
    values.stills+=[...document.querySelectorAll(".dragon-still")].filter((node)=>node.getBoundingClientRect().width>0).length;
    values.tokens+=[...document.querySelectorAll(".dragon-still .dg-env, .dragon-still .dg-env-in, .dragon-still .dg-slot")].filter((node)=>getComputedStyle(node).display!=="none"&&node.getBoundingClientRect().width>0).length;
  }
  const pre=document.createElement("pre");pre.id="measure";pre.textContent=JSON.stringify(values);document.body.append(pre);
});
</script>'''
# The embedded runtime holds the text </body> in its code, so the script goes before the last one.
head, mark, tail = page.rpartition("</body>")
page = head + script + "\n" + mark + tail
open(sys.argv[2], "w", encoding="utf-8").write(page)
PY
  python3 - "$browser" "$dir/measured.html" "$T/on-screen-profile" "$T" "$dir/measured-dom.html" "$dir/browser.err" <<'PY'
import os, subprocess, sys
from pathlib import Path
browser, page, profile, tmp, dom, error = sys.argv[1:]
command = [browser, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
           "--user-data-dir=" + profile, "--window-size=390,1400", "--virtual-time-budget=9000",
           "--dump-dom", Path(page).resolve().as_uri()]
env = os.environ.copy()
env["TMPDIR"] = tmp
try:
    with open(dom, "w", encoding="utf-8") as stdout, open(error, "w", encoding="utf-8") as stderr:
        result = subprocess.run(command, stdout=stdout, stderr=stderr, env=env, timeout=90)
except subprocess.TimeoutExpired:
    sys.exit(124)
sys.exit(result.returncode)
PY
  status=$?
  [ "$status" -eq 0 ] || { why="the narrow browser exited $status: $(sed -n '1p' "$dir/browser.err")"; return 1; }
  out="$(python3 - "$dir/measured-dom.html" <<'PY'
import html, json, re, sys
page = open(sys.argv[1], encoding="utf-8").read()
found = re.search(r'<pre id="measure">(.*?)</pre>', page, re.S)
if not found:
    print("the narrow browser wrote no measurements"); sys.exit(1)
values = json.loads(html.unescape(found.group(1)))
measured = "width=%g, scroll=%g, themeLeft=%g, themeTop=%g, searchTop=%g, stills=%g, tokens=%g" % tuple(values[key] for key in ("width", "scroll", "themeLeft", "themeTop", "searchTop", "stills", "tokens"))
if values["width"] > 400:
    print("the browser viewport is above 400 pixels: " + measured); sys.exit(1)
if values["scroll"] > values["width"]:
    print("the page scrolls sideways: " + measured); sys.exit(1)
if values["themeLeft"] < 0:
    print("the theme button is off screen: " + measured); sys.exit(1)
if abs(values["themeTop"] - values["searchTop"]) > 1:
    print("the header buttons are on different rows: " + measured); sys.exit(1)
if values["stills"] == 0:
    print("no still figure was drawn: " + measured); sys.exit(1)
if values["tokens"] > 0:
    print("a still figure shows a carried token or slot: " + measured); sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# The skill and its pages state the subject without telling the reader how to use the page (#841).
no_guidance_sentences() {
  local phrase out
  phrase='A paragraph that says which topic explains which part of the figure'
  if grep -q -F -- "$phrase" "$DOC"; then
    why="SKILL.md still holds '$phrase'"; return 1
  fi
  for phrase in \
    'Write no sentence that tells the reader how to use the page or a figure' \
    'no sentence that describes the explainer itself'; do
    grep -q -F -- "$phrase" "$DOC" || { why="SKILL.md lacks '$phrase'"; return 1; }
  done
  out="$(python3 - "$PLUGIN" "$SKILL" <<'PY'
import glob, os, re, sys

plugin, skill = sys.argv[1:]
paths = [
    os.path.join(plugin, "tests", "fixtures", "guide.md"),
    os.path.join(plugin, "tests", "fixtures", "page.md"),
]
paths.extend(sorted(glob.glob(os.path.join(skill, "examples", "*.md"))))
pattern = re.compile(
    r"\bthis (explainer|page|guide|topic)\b|\bexplains? (the|which|what)\b"
    r"|\b(is|are) (explained|listed)\b|\bpress(es|ing)?\b|\bclick"
    r"|\bplay(s|ing)? the\b|\b(the|a) (tab|menu|button)\b",
    re.IGNORECASE,
)
for path in paths:
    lines = open(path, encoding="utf-8").read().splitlines()
    fence = False
    details = 0
    front_matter = bool(lines and lines[0].strip() == "---")
    for number, line in enumerate(lines, 1):
        stripped = line.strip()
        if front_matter:
            if number > 1 and stripped == "---":
                front_matter = False
            continue
        if stripped.startswith("```"):
            fence = not fence
            continue
        if fence:
            continue
        opened = len(re.findall(r"<details\b", line, re.IGNORECASE))
        closed = len(re.findall(r"</details>", line, re.IGNORECASE))
        if details or opened:
            details = max(0, details + opened - closed)
            continue
        if not stripped or stripped.startswith("#") or stripped.startswith("|"):
            continue
        if pattern.search(line):
            print("%s:%d: %s" % (os.path.relpath(path, plugin), number, line))
            sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# A topic column has balanced space beside the menu on a wide screen and no narrow overflow (#841).
topic_column_centered() {
  [ -f "$FINISH" ] || { why="scripts/finish.py is missing"; return 1; }
  local version status dir dragon browser out size name
  finish_run topic-centered pass pass
  status=$?
  dir="$T/finish-topic-centered"
  [ "$status" -eq 0 ] || { why="finish.py exited $status: $(sed -n '1p' "$dir/out.txt")"; return 1; }
  version="$(grep -o -E '@cardenelabs/dragon@[0-9]+\.[0-9]+\.[0-9]+' "$DOC" | head -1)"
  dragon="$(cd "$T" && npm exec --offline --yes --package="$version" -- sh -c 'command -v dragon' 2>/dev/null)"
  [ -n "$dragon" ] || { why="dragon ${version#@cardenelabs/dragon@} is not on this machine"; return 77; }
  (cd "$dir" && "$dragon" embed page.html >/dev/null 2>&1) \
    && [ -s "$dir/page.offline.html" ] || { why="dragon embed wrote no page.offline.html"; return 1; }
  browser="$(python3 - "$PDF" <<'PY'
import importlib.util, sys
spec = importlib.util.spec_from_file_location("mechanism_to_pdf", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
browser, _ = module.find_browser()
print(browser or "")
PY
)"
  [ -n "$browser" ] || { why="no Chromium-based browser on this machine"; return 77; }
  python3 - "$dir/page.offline.html" "$dir/measured.html" 2>"$dir/measured.err" <<'PY' \
    || { why="the measured copy was not written: $(tail -1 "$dir/measured.err")"; return 1; }
import sys
page = open(sys.argv[1], encoding="utf-8").read()
script = r'''<script>
addEventListener("load",async()=>{
  location.hash="#the-lookup";
  await new Promise((resolve)=>setTimeout(resolve,1500));
  const menu=document.querySelector("nav.pg-menu").getBoundingClientRect();
  const main=document.querySelector("main.pg-main").getBoundingClientRect();
  const values={
    width:innerWidth,
    scroll:document.documentElement.scrollWidth,
    menuRight:menu.right,
    mainLeft:main.left,
    mainRight:main.right,
    mainWidth:main.width
  };
  const pre=document.createElement("pre");pre.id="measure";pre.textContent=JSON.stringify(values);document.body.append(pre);
});
</script>'''
# The embedded runtime holds the text </body> in its code, so the script goes before the last one.
head, mark, tail = page.rpartition("</body>")
page = head + script + "\n" + mark + tail
open(sys.argv[2], "w", encoding="utf-8").write(page)
PY
  for name in wide narrow; do
    case "$name" in
      wide) size="1440,1000" ;;
      narrow) size="390,1400" ;;
    esac
    mkdir -p "$T/topic-$name-profile"
    python3 - "$browser" "$dir/measured.html" "$T/topic-$name-profile" "$T" \
      "$dir/$name-dom.html" "$dir/$name-browser.err" "$size" <<'PY'
import os, subprocess, sys
from pathlib import Path
browser, page, profile, tmp, dom, error, size = sys.argv[1:]
command = [browser, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
           "--user-data-dir=" + profile, "--window-size=" + size, "--virtual-time-budget=4000",
           "--dump-dom", Path(page).resolve().as_uri()]
env = os.environ.copy()
env["TMPDIR"] = tmp
try:
    with open(dom, "w", encoding="utf-8") as stdout, open(error, "w", encoding="utf-8") as stderr:
        result = subprocess.run(command, stdout=stdout, stderr=stderr, env=env, timeout=90)
except subprocess.TimeoutExpired:
    sys.exit(124)
sys.exit(result.returncode)
PY
    status=$?
    [ "$status" -eq 0 ] || { why="the $name browser exited $status: $(sed -n '1p' "$dir/$name-browser.err")"; return 1; }
  done
  out="$(python3 - "$dir/wide-dom.html" "$dir/narrow-dom.html" <<'PY'
import html, json, re, sys

def measurements(path, name):
    page = open(path, encoding="utf-8").read()
    found = re.search(r'<pre id="measure">(.*?)</pre>', page, re.S)
    if not found:
        print("the %s browser wrote no measurements" % name)
        sys.exit(1)
    return json.loads(html.unescape(found.group(1)))

wide = measurements(sys.argv[1], "wide")
left_gap = wide["mainLeft"] - wide["menuRight"]
right_gap = wide["width"] - wide["mainRight"]
wide_values = (
    "width=%g, menuRight=%g, mainLeft=%g, mainRight=%g, mainWidth=%g, leftGap=%g, rightGap=%g"
    % (wide["width"], wide["menuRight"], wide["mainLeft"], wide["mainRight"],
       wide["mainWidth"], left_gap, right_gap)
)
if wide["mainWidth"] == 0:
    print("the topic column has no width: " + wide_values); sys.exit(1)
if abs(left_gap - right_gap) > 40:
    print("the topic column is not centered beside the menu: " + wide_values); sys.exit(1)

narrow = measurements(sys.argv[2], "narrow")
narrow_values = "width=%g, scroll=%g" % (narrow["width"], narrow["scroll"])
if narrow["width"] > 400:
    print("the narrow browser viewport is above 400 pixels: " + narrow_values); sys.exit(1)
if narrow["scroll"] > narrow["width"]:
    print("the topic page scrolls sideways: " + narrow_values); sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

# One refusal leaves the page unchanged and names every expected part (#841).
finish_refusal_case() {
  local name="$1" page_edit="$2" outline_edit="$3" status dir expected
  shift 3
  finish_run "$name" "$page_edit" "$outline_edit"
  status=$?
  dir="$T/finish-$name"
  [ "$status" -eq 1 ] || { why="finish.py exited $status for $name"; return 1; }
  grep -q '^finish: refused: ' "$dir/out.txt" || { why="finish.py printed no refusal line for $name"; return 1; }
  cmp -s "$dir/page.html" "$dir/before.html" || { why="finish.py changed page.html while refusing $name"; return 1; }
  for expected in "$@"; do
    grep -q -F -- "$expected" "$dir/out.txt" || { why="finish.py did not name '$expected' while refusing $name"; return 1; }
  done
}

# Finish.py refuses every page it cannot match or mark safely (#841).
refuses_unfinishable() {
  [ -f "$FINISH" ] || { why="scripts/finish.py is missing"; return 1; }
  finish_refusal_case topic-mismatch pass 'o["chapters"][1]["name"] = "Glossary"' Reference || return 1
  finish_refusal_case missing-topic-icon pass 'del o["chapters"][0]["icon"]' 'The lookup' icon || return 1
  finish_refusal_case unknown-topic-icon pass 'o["chapters"][1]["icon"] = "no-such-icon"' no-such-icon || return 1
  finish_refusal_case stray-still 'p = re.sub(r'\''(<section class="pg-sec"(?=[\s>]).*?)(<div class="pg-figure")'\'', r'\''\1<p>// still</p>\2'\'', p, count=1, flags=re.S)' pass '// still' || return 1
}

# Both how-it-works pages describe the post-export finishing step (#841).
how_it_works_finished() {
  local file phrase out
  file="$PLUGIN/docs/how-it-works.md"
  for phrase in '`scripts/finish.py`' '`// still`' '`icon`' 'opening of each topic' 'one row per topic'; do
    grep -q -F -- "$phrase" "$file" || { why="docs/how-it-works.md lacks '$phrase'"; return 1; }
  done
  out="$(python3 - "$PLUGIN/docs/how-it-works.ja.md" <<'PY'
import sys
text = open(sys.argv[1], encoding="utf-8").read()
phrases = ("`scripts/finish.py`", "`// still`", "`icon`", "\u8a71\u984c\u306e\u982d", "\u8a71\u984c\u3054\u3068\u306e\u884c")
for phrase in phrases:
    if phrase not in text:
        print("docs/how-it-works.ja.md lacks %s" % phrase); sys.exit(1)
PY
)" || { why="$out"; return 1; }
}

check "the marketplace lists the plugin with its pages" marketplace_and_pages
check "AGENTS.md names the plugin's dragon use" agents_dragon
check "the skill plans questions and figures first" plans_first
check "the skill exports a guide page with a pinned dragon" pinned_export
check "the skill checks the notation and the layout before exporting" checks_before_export
check "the PDF script prints an exported page" pdf_prints
check "the PDF script refuses without a browser" pdf_refuses
check "the description names the page and the PDF" description_names
check "the skill puts an overview figure in the page lead" overview_in_lead
check "the skill names each question for the side menu" menu_names
check "the skill explains every figure before and after it" figure_explained
check "the test page has an overview and menu names" test_page_overview
check "no page calls the explainer one page" no_one_page
check "the skill splits two or more topics into pages" splits_topics
check "the skill splits at six questions or more than one kind" splits_by_count
check "the skill sorts the topics by kind" sorts_kinds
check "the skill puts a question after the topic it needs" orders_needed
check "the skill links overview boxes to their topics" links_overview
check "the skill pins a dragon with chapter tabs" pins_chapter_tabs_dragon
check "the skill describes question pages and chapter tabs" describes_chapter_tabs
check "the skill asks for one figure and headings per question" asks_one_figure
check "mechanism-explainer follows rules of japanese-writing for Japanese pages" follows_japanese_rules
check "the skill plans the outline and shows it before writing" outline_first
check "the outline script draws a light page with closed chapter toggles" outline_draws
check "the outline script refuses a question or a numbered name" refuses_question_or_number
check "the outline script refuses an empty or repeated point" refuses_empty_or_repeated_point
check "the outline script refuses a bullet" refuses_bullet
check "the skill gives the reader-first writing rules" reader_first_rules
check "the skill keeps the outline design rules with their sources" design_sources
check "plugin manifests agree" repo_manifests
check "musubi declarations match the contents they follow" repo_musubi
check "the skill follows the structure of explaining" follows_explaining
check "the skill holds a page template for each of the nine question types" holds_templates
check "the templates pick figure structures that article-diagram-styles provides" picks_structures
check "every structure of the templates maps to a dragon kind or the gap list" maps_kinds
check "the skill lets each question use the examples it needs" many_examples
check "every template example passes dragon check and export" examples_pass
check "the skill writes in the user's language unless asked for another" user_language
check "the skill writes an English pair on request" english_pair
check "the skill pins a dragon with the light and dark switch" pins_switch_dragon
check "the skill describes the light and dark switch" describes_theme_switch
check "the skill writes each topic's opening with its own overview figure" opening_with_figure
check "no page describes the answer list or the reading route" no_answer_list
check "the skill gives every topic and every box an icon" icons_everywhere
check "the outline script refuses a chapter without a known icon" outline_refuses_icon
check "every icon the skill lists has a drawing" icons_drawn
check "the skill marks figures that need no motion still" marks_still
check "a still figure carries nothing and ends on a step without lines" still_figures_unlit
check "the skill says which figures are still and how each kind is stilled" still_rules_by_kind
check "the skill separates bracketed terms in a row" brackets_separated
check "the skill finishes the page between export and embed" finish_between
check "the finishing script draws marked figures still" still_drawn
check "the finishing script leaves unmarked figures playable" unmarked_playable
check "the finishing script removes the answer list from the maps" maps_without_list
check "the finishing script lists the topics as icon rows" icon_rows
check "the topic rows have no arrow and no side strip" rows_no_arrow
check "the finishing script adds rows when dragon drew no route" rows_without_route
check "the topic rows fit a narrow screen" rows_fit_narrow
check "the finished page keeps the header buttons on screen and shows nothing carried in a still" finished_page_on_screen
check "the skill writes no guidance and no description of the explainer" no_guidance_sentences
check "the topic page centers its column beside the menu" topic_column_centered
check "the finishing script refuses a page it cannot finish" refuses_unfinishable
check "the how-it-works pages describe the finished page" how_it_works_finished

printf 'mechanism-explainer: ran %d checks, %d failed, %d skipped\n' "$((PASS + FAIL + SKIP))" "$FAIL" "$SKIP"
[ "$FAIL" -eq 0 ]
