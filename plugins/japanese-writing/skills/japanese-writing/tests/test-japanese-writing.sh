#!/usr/bin/env bash
# Tests for the japanese-writing skill: the files copied from coji/natural-japanese, the files written
# for this plugin, and two of the scripts. The scripts run on made-up text inside a copy of the skill
# folder in a throwaway directory, so nothing is written into the plugin. uv keeps the packages it
# downloads (sudachipy and its dictionary) in its usual cache. Checks that need uv are reported as
# "skip" when uv is missing.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
SKILL_DIR="$(cd "$HERE/.." && pwd)"
PLUGIN_DIR="$(cd "$SKILL_DIR/../.." && pwd)"
PASS=0
FAIL=0
SKIP=0
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT

ok() { PASS=$((PASS + 1)); printf 'ok    %s\n' "$1"; }
ng() { FAIL=$((FAIL + 1)); printf 'FAIL  %s\n' "$1"; }
sk() { SKIP=$((SKIP + 1)); printf 'skip  %s (%s)\n' "$1" "$2"; }
check() { if eval "$2"; then ok "$1"; else ng "$1"; fi; }

COMMIT=1fb57128a2f0d160e61320154226fdc86343ee2a
# Files every copy of the skill has besides the upstream copies and the files listed in references/rules.md.
FRAME="SKILL.md agents/openai.yaml upstream-manifest.txt references/rules.md tests/test-japanese-writing.sh"

# --- the upstream copies and the manifest

upstream_files() {  # <skill folder>: the paths the manifest fingerprints
  grep -E '^[0-9a-f]{64}  ' "$1/upstream-manifest.txt" 2>/dev/null | cut -c67-
}

# Prints each fingerprinted path whose file is missing or differs, "no manifest" when there is none,
# and "no fingerprints" when it lists no file. Prints nothing when every upstream copy matches.
fingerprint_mismatches() {  # <skill folder>
  local dir="$1" sum p n=0
  [ -f "$dir/upstream-manifest.txt" ] || { echo "no manifest"; return; }
  while read -r sum p; do
    n=$((n + 1))
    if [ ! -f "$dir/$p" ] || [ "$(shasum -a 256 "$dir/$p" | cut -c1-64)" != "$sum" ]; then echo "$p"; fi
  done < <(grep -E '^[0-9a-f]{64}  ' "$dir/upstream-manifest.txt")
  [ "$n" -gt 0 ] || echo "no fingerprints"
}
check "the upstream files match their fingerprints" '[ -z "$(fingerprint_mismatches "$SKILL_DIR")" ]'

changed_copy_fails() {
  local copy="$T/changed" first
  cp -R "$SKILL_DIR" "$copy"
  first="$(upstream_files "$copy" | grep '^references/' | head -1)"
  [ -n "$first" ] || return 1
  printf ' ' >> "$copy/$first"
  [ "$(fingerprint_mismatches "$copy")" = "$first" ]
}
check "a changed upstream file fails the fingerprint check" "changed_copy_fails"

manifest_scope() {
  local m="$SKILL_DIR/upstream-manifest.txt"
  [ -f "$m" ] && grep -q "^# Source: coji/natural-japanese $COMMIT " "$m" || return 1
  [ -n "$(upstream_files "$SKILL_DIR")" ] || return 1
  ! upstream_files "$SKILL_DIR" | grep -qE '^scripts/(semantic|calibrate)\.py$' || return 1
  [ ! -e "$SKILL_DIR/scripts/semantic.py" ] && [ ! -e "$SKILL_DIR/scripts/calibrate.py" ]
}
check "the manifest names the upstream commit and leaves out the dropped scripts" "manifest_scope"

# --- the files written for this plugin

own_listed() {  # <skill folder>: the paths in the first column of the tables in references/rules.md
  sed -n 's/^| `\([^`]*[./][^`]*\)` |.*/\1/p' "$1/references/rules.md" 2>/dev/null
}

unlisted_files() {  # <skill folder>: files that are neither upstream copies, listed own files, nor the frame
  local dir="$1" f listed matched
  (cd "$dir" && find . -type f ! -name .DS_Store | sed 's|^\./||' | LC_ALL=C sort) | while IFS= read -r f; do
    upstream_files "$dir" | grep -qxF "$f" && continue
    matched=
    while IFS= read -r listed; do
      if [[ "$listed" == */ && "$f" == "$listed"* ]] || [ "$f" = "$listed" ]; then
        matched=1
        break
      fi
    done < <(own_listed "$dir")
    [ -n "$matched" ] && continue
    printf '%s\n' $FRAME | grep -qxF "$f" && continue
    printf '%s\n' "$f"
  done
}

every_file_listed() {
  local copy="$T/stray"
  [ -f "$SKILL_DIR/references/rules.md" ] && [ -n "$(own_listed "$SKILL_DIR")" ] || return 1
  [ -z "$(unlisted_files "$SKILL_DIR")" ] || return 1
  cp -R "$SKILL_DIR" "$copy"
  printf 'x\n' > "$copy/references/stray.md"
  [ "$(unlisted_files "$copy")" = "references/stray.md" ]
}
check "every file is an upstream copy or a listed own file" "every_file_listed"

# --- the English versions of the references

# Prints each reference under references/ whose English version <name>.en.md is missing, or differs in
# the number of headings at a level or in the number of table rows. Lines inside fenced code blocks are
# examples and are not counted. Prints "no references" when there is no reference, and nothing when
# every English version has the shape of its reference.
shape_mismatches() {  # <skill folder>
  python3 - "$1" <<'PY'
import pathlib, re, sys
root = pathlib.Path(sys.argv[1])

def shape(path):
    headings, rows, fence = {}, 0, None
    for line in path.read_text(encoding="utf-8").splitlines():
        mark = re.match(r"^ {0,3}(`{3,}|~{3,})", line)
        if mark:
            run = mark.group(1)
            if fence is None:
                fence = run
            elif run[0] == fence[0] and len(run) >= len(fence) and not line.strip()[len(run):].strip():
                fence = None
            continue
        if fence:
            continue
        heading = re.match(r"^(#{1,6}) ", line)
        if heading:
            level = len(heading.group(1))
            headings[level] = headings.get(level, 0) + 1
        elif line.lstrip().startswith("|"):
            rows += 1
    return headings, rows

refs = sorted(p for p in (root / "references").rglob("*.md") if not p.name.endswith(".en.md"))
if not refs:
    print("no references")
for ref in refs:
    english = ref.with_name(ref.name[:-3] + ".en.md")
    if not english.is_file() or shape(english) != shape(ref):
        print(ref.relative_to(root))
PY
}
check "every reference has an English version with the same headings and table rows" '[ -z "$(shape_mismatches "$SKILL_DIR")" ]'

# Drops one heading, or the last table row outside a code block, from the given file.
drop_line() {  # <file> heading|row
  python3 - "$1" "$2" <<'PY'
import re, sys
path, what = sys.argv[1], sys.argv[2]
lines = open(path, encoding="utf-8").read().split("\n")
inside, wanted = False, []
for i, line in enumerate(lines):
    if re.match(r"^ {0,3}(`{3,}|~{3,})", line):
        inside = not inside
        continue
    if not inside and ((what == "heading" and re.match(r"^#{1,6} ", line)) or (what == "row" and line.lstrip().startswith("|"))):
        wanted.append(i)
if not wanted:
    sys.exit(1)
del lines[wanted[0] if what == "heading" else wanted[-1]]
open(path, "w", encoding="utf-8").write("\n".join(lines))
PY
}

# The English rules hold headings and the tables of own files, so each break below changes its shape.
shorter_english_fails() {
  local broken copy
  [ -f "$SKILL_DIR/references/rules.en.md" ] || return 1
  for broken in missing heading row; do
    copy="$T/shape-$broken"
    cp -R "$SKILL_DIR" "$copy"
    if [ "$broken" = missing ]; then
      rm "$copy/references/rules.en.md"
    else
      drop_line "$copy/references/rules.en.md" "$broken" || return 1
    fi
    [ "$(shape_mismatches "$copy")" = "references/rules.md" ] || return 1
  done
}
check "a missing or shorter English version fails the check" "shorter_english_fails"

metaphor_glosses() {
  python3 - "$SKILL_DIR/references/metaphor-words.tsv" <<'PY'
import re, sys
rows = [line for line in open(sys.argv[1], encoding="utf-8").read().splitlines() if line.strip() and not line.startswith("#")]
if not rows or rows[0].split("\t") != ["種類", "正規表現", "よく指している操作", "English"]:
    sys.exit(1)
japanese = re.compile("[぀-ヿ㐀-鿿]")
for row in rows[1:]:
    fields = row.split("\t")
    if len(fields) != 4 or not re.search("[A-Za-z]", fields[3]) or japanese.search(fields[3]):
        sys.exit(1)
sys.exit(0 if len(rows) > 1 else 1)
PY
}
check "the metaphor word list gives every row an English gloss" "metaphor_glosses"

word_pair_sources() {
  python3 - "$SKILL_DIR/references/word-pairs-sources.tsv" <<'PY'
import csv, sys
path = sys.argv[1]
try:
    with open(path, encoding="utf-8", newline="") as source:
        rows = list(csv.DictReader(source, delimiter="\t"))
except OSError:
    sys.exit(1)
if not rows or set(rows[0]) != {"name", "kind", "fetch", "version", "license", "paths"}:
    sys.exit(1)
needed = {
    "rurema/doctree", "kubernetes/website", "pgsql-jp/jpug-doc", "php/doc-ja",
    "vuejs-translations/docs-ja", "reactjs/ja.react.dev", "rust-lang-ja/book-ja",
    "python/python-docs-ja", "mdn/translated-content",
}
fetches = [row.get("fetch", "") for row in rows]
if not needed.issubset(set(fetches)):
    sys.exit(1)
if not any("公用文作成の考え方" in row.get("name", "") for row in rows):
    sys.exit(1)
if any(not row.get("version") or not row.get("license") for row in rows):
    sys.exit(1)
sys.exit(1 if "http" in open(path, encoding="utf-8").read() else 0)
PY
}
# Every source records its version and license without embedding a network URL.
check "the word pair sources name each document with its license and version" "word_pair_sources"

word_pair_tables() {
  python3 - "$SKILL_DIR/references/word-pairs" "$SKILL_DIR/references/word-pairs-mdn" \
    "$SKILL_DIR/references/word-pairs.tsv" "$SKILL_DIR/references/word-pairs-mdn.tsv" <<'PY'
import pathlib, sys
tables = ((pathlib.Path(sys.argv[1]), 5), (pathlib.Path(sys.argv[2]), 4))
if any(not path.is_dir() for path, _ in tables) or any(path.exists() for path in map(pathlib.Path, sys.argv[3:])):
    sys.exit(1)
files = [(path, width) for directory, width in tables for path in sorted(directory.rglob("*.tsv"))]
if not files or any(not any(path.is_relative_to(directory) for path, _ in files) for directory, _ in tables):
    sys.exit(1)
if sum(path.stat().st_size for path, _ in files) >= 10 * 1024 * 1024 or any(path.stat().st_size > 262144 for path, _ in files):
    sys.exit(1)
for path, width in files:
    with path.open(encoding="utf-8") as table:
        for line in table:
            line = line.rstrip("\n")
            if not line or line.startswith("#") or line.startswith("noun\tparticle\tverb\t"):
                continue
            fields = line.split("\t")
            if len(fields) != width or any(not value or " " in value or len(value) > 20 for value in fields[:3]):
                sys.exit(1)
            try:
                counts = [int(value) for value in fields[3:]]
            except ValueError:
                sys.exit(1)
            if any(value < 0 for value in counts) or sum(counts) < 2:
                sys.exit(1)
sys.exit(0)
PY
}
# The shipped tables contain compact lemma pairs with whole-number counts.
check "the word pair tables hold only lemma pairs and counts" "word_pair_tables"

common_word_pair() {
  python3 - "$SKILL_DIR/references/word-pairs" <<'PY'
import pathlib, sys
for path in pathlib.Path(sys.argv[1]).rglob("*.tsv"):
    for line in path.read_text(encoding="utf-8").splitlines():
        fields = line.split("\t")
        if len(fields) == 5 and fields[:3] == ["値", "を", "返す"] and fields[3].isdigit() and int(fields[3]) >= 1:
            sys.exit(0)
sys.exit(1)
PY
}
# The general table retains a common technical-Japanese pair.
check "the word pair table counts common pairs of technical Japanese" "common_word_pair"

mdn_notice() {
  python3 - "$SKILL_DIR/references/word-pairs" "$SKILL_DIR/references/word-pairs-mdn" <<'PY'
import pathlib, sys
general, mdn = map(pathlib.Path, sys.argv[1:])
general_files = sorted(general.rglob("*.tsv"))
mdn_files = sorted(mdn.rglob("*.tsv"))
if not general_files or not mdn_files:
    sys.exit(1)
for path in general_files:
    if any("MDN" in line for line in path.read_text(encoding="utf-8").splitlines() if line.startswith("#")):
        sys.exit(1)
for path in mdn_files:
    comments = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.startswith("#"):
            break
        comments.append(line)
    if not any("MDN" in line for line in comments) or not any("CC BY-SA 2.5" in line for line in comments):
        sys.exit(1)
PY
}
# MDN-derived counts carry a separate share-alike notice.
check "the MDN counts carry their own share-alike notice" "mdn_notice"

word_pair_rules() {
  local rules="$SKILL_DIR/references/rules.md"
  [ -f "$rules" ] && grep -qF 'references/word-pairs/' "$rules" \
    && grep -qF 'references/word-pairs-mdn/' "$rules" \
    && grep -qF 'references/word-pairs-sources.tsv' "$rules"
}
# The rules name the tables and the source inventory.
check "the rules list the word pair tables and their sources" "word_pair_rules"

four_parts_follow_koyobun() {
  local reference
  [ -f "$SKILL_DIR/references/short-text.md" ] || return 1
  for reference in terminology.md sentence-forms.md natural-explanation.md short-text.md; do
    grep -qF '公用文作成の考え方' "$SKILL_DIR/references/$reference" || return 1
  done
}
# Each writing part names the public-writing document that its rules follow.
check "the four parts name the document their rules follow" "four_parts_follow_koyobun"

verb_lookup_rules() {
  local rules="$SKILL_DIR/references/rules.md"
  [ -f "$rules" ] && grep -qF 'references/short-text.md' "$rules" \
    && grep -qF 'references/short-text.en.md' "$rules" \
    && grep -qF 'scripts/word_pairs.py verbs' "$rules"
}
# The rules point writers to the verb lookup and the short-text references.
check "the rules say when to look up the usual verbs of a noun" "verb_lookup_rules"

# The 14 common operations the table of standard labels has to cover.
LABEL_OPERATIONS="Add Edit Delete Save Cancel Close Search Copy Send Update Settings Share Undo Retry"

# label_table <file>: one line per row of the table of standard labels, as the operation, the label,
# the native word the script points at, and the glossaries the row follows, separated by tabs.
label_table() {
  python3 - "$1" <<'PY'
import re, sys
rows, inside = [], False
for line in open(sys.argv[1], encoding="utf-8").read().splitlines():
    if not line.lstrip().startswith("|"):
        inside = False
        continue
    cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
    if not inside:
        inside = len(cells) == 4 and cells[0] in ("操作", "Operation")
        continue
    if len(cells) == 4 and re.fullmatch(r":?-+:?", cells[0]) is None:
        rows.append(cells)
for cells in rows:
    print("\t".join(cells))
PY
}

# label_row <file> <operation>: the rows of the table whose first cell is the operation or begins with
# the operation and a space.
label_row() {
  label_table "$1" | awk -F '\t' -v operation="$2" '$1 == operation || index($1, operation " ") == 1'
}

# The Japanese and the English table hold the same labels: each of the 14 operations in one row, with a
# label and at least one glossary that the notices list.
label_table_complete() {
  local ja="$SKILL_DIR/references/short-text.md" en="$SKILL_DIR/references/short-text.en.md" file operation row
  [ -f "$ja" ] && [ -f "$en" ] || return 1
  [ -n "$(label_table "$ja")" ] && [ "$(label_table "$ja" | cut -f2,3)" = "$(label_table "$en" | cut -f2,3)" ] || return 1
  for file in "$ja" "$en"; do
    for operation in $LABEL_OPERATIONS; do
      row="$(label_row "$file" "$operation")"
      [ -n "$row" ] && [ "$(printf '%s\n' "$row" | wc -l | tr -d ' ')" = 1 ] || return 1
      [ -n "$(printf '%s' "$row" | cut -f2)" ] || return 1
      printf '%s' "$row" | cut -f4 | grep -qE 'Microsoft Terminology Collection|Android' || return 1
    done
  done
}
check "the short-text table gives each common operation a standard label and the glossary it follows" "label_table_complete"

# 追加, 編集, and 削除 are the labels the owner asked for where 足す, 直す, and 消す had shipped.
label_table_labels() {
  local ja="$SKILL_DIR/references/short-text.md" pair operation label native row
  for pair in "Add:追加:足す" "Edit:編集:直す" "Delete:削除:消す" "Save:保存:" "Cancel:キャンセル:" "Close:閉じる:" \
    "Search:検索:" "Copy:コピー:" "Send:送信:" "Update:更新:" "Settings:設定:" "Share:共有:" "Undo:元に戻す:" "Retry:再試行:"; do
    operation="${pair%%:*}"
    label="${pair#*:}"
    native="${label#*:}"
    label="${label%%:*}"
    row="$(label_row "$ja" "$operation")"
    [ "$(printf '%s' "$row" | cut -f2)" = "$label" ] || return 1
    [ -z "$native" ] || printf '%s' "$row" | cut -f3 | grep -qF "\`$native\`" || return 1
  done
}
check "the short-text table names 追加, 編集, and 削除 for the three native verbs it replaces" "label_table_labels"

# The rule sends a listed operation to the table and keeps a native word for an operation the table lacks.
label_rule() {
  python3 - "$SKILL_DIR/references/short-text.md" "$SKILL_DIR/references/short-text.en.md" <<'PY'
import re, sys
ja, en = (open(path, encoding="utf-8").read() for path in sys.argv[1:])
section = lambda text, title: next((part for part in re.split(r"^## ", text, flags=re.M) if part.startswith(title)), "")
buttons_ja, buttons_en = section(ja, "ボタンとタブ"), section(en, "Buttons and tabs")
table_ja, table_en = section(ja, "操作の標準のラベル"), section(en, "Standard labels for operations")
ok = (
    all((buttons_ja, buttons_en, table_ja, table_en))
    and "表のラベルを使う" in buttons_ja
    and re.search(r"`やり直す`[^\n]*表に無い操作にだけ", buttons_ja)
    and "2字の漢語か" not in ja
    and re.search(r"use the label (?:in|from) the table", buttons_en)
    and re.search(r"`やり直す`[^\n]*only for an operation the table (?:lacks|does not list)", buttons_en)
    and all(word in table_ja for word in ("ボタン", "メニュー", "確認", "通知"))
    and all(word in table_en for word in ("button", "menu item", "confirmation", "notification"))
)
sys.exit(0 if ok else 1)
PY
}
check "the short-text rule uses the table for a listed operation and a native word only for an unlisted one" "label_rule"

label_notices() {
  local n="$PLUGIN_DIR/THIRD_PARTY_NOTICES.md" want
  [ -f "$n" ] || return 1
  for want in 'Microsoft Terminology Collection' 'Android Open Source Project' 'Apache License, Version 2.0' \
    '`skills/japanese-writing/references/short-text.md`' 'core/res/res/values-ja/strings.xml'; do
    grep -qF -- "$want" "$n" || return 1
  done
}
check "the notices list each glossary of the label table with its license" "label_notices"

# The table and the new finding are a new release: both manifests agree on a version above 0.4.0, and
# the changelog section that names the table is a released one.
label_release() {
  python3 - "$PLUGIN_DIR" <<'PY'
import json, pathlib, re, sys
root = pathlib.Path(sys.argv[1])
versions = {json.loads((root / folder / "plugin.json").read_text(encoding="utf-8"))["version"] for folder in (".claude-plugin", ".codex-plugin")}
if len(versions) != 1:
    sys.exit(1)
version = tuple(int(part) for part in versions.pop().split("."))
sections = re.split(r"^## \[", (root / "CHANGELOG.md").read_text(encoding="utf-8"), flags=re.M)[1:]
entry = next((part for part in sections if re.search(r"^- .*standard Japanese labels", part, flags=re.M)), None)
if entry is None or entry.startswith("Unreleased]"):
    sys.exit(1)
released = tuple(int(part) for part in entry.split("]", 1)[0].split("."))
sys.exit(0 if version >= released > (0, 4, 0) else 1)
PY
}
check "the plugin version went up with the table of standard labels" "label_release"

# The name of the private workflow these files came from, split so that this file does not hold it.
W1=ik
W2=kan
no_workflow_name() {
  local f
  [ -n "$(own_listed "$SKILL_DIR")" ] || return 1
  for f in $(own_listed "$SKILL_DIR"); do [ -e "$SKILL_DIR/$f" ] || return 1; done
  ! grep -rqi "$W1$W2" "$PLUGIN_DIR"
}
check "no file names the private workflow" "no_workflow_name"

license_in_notices() {  # the whole upstream LICENSE appears in the notices, whitespace aside
  python3 - "$SKILL_DIR/LICENSE" "$PLUGIN_DIR/THIRD_PARTY_NOTICES.md" <<'PY'
import sys
words = lambda path: " ".join(open(path, encoding="utf-8").read().split())
sys.exit(0 if words(sys.argv[1]) in words(sys.argv[2]) else 1)
PY
}
notices_complete() {
  local n="$PLUGIN_DIR/THIRD_PARTY_NOTICES.md"
  [ -f "$n" ] && grep -qF 'coji/natural-japanese' "$n" && grep -qF "$COMMIT" "$n" \
    && grep -qE '(^|[^0-9])20[0-9]{2}-[0-9]{2}-[0-9]{2}([^0-9]|$)' "$n" && grep -qF 'MIT' "$n" && license_in_notices
}
check "the notices name the source, commit, date, and MIT license" "notices_complete"

# The guide to connecting sentences is adapted from two documents of Japan's Agency for Cultural Affairs.
# Their terms (the Public Data License 1.0, compatible with CC BY 4.0) ask for the title, the agency, the
# address, and a note that the text was edited.
CONNECTING="$SKILL_DIR/references/connecting.md"
KOYOBUN='公用文作成の考え方'
WAKARIAU='分かり合うための言語コミュニケーション'

connecting_sources() {
  [ -f "$CONNECTING" ] || return 1
  local head
  head="$(head -12 "$CONNECTING")"
  printf '%s' "$head" | grep -qF "$KOYOBUN" && printf '%s' "$head" | grep -qF "$WAKARIAU" \
    && printf '%s' "$head" | grep -qF '文化庁' && printf '%s' "$head" | grep -qF '加工して作成'
}
check "the guide to connecting sentences names its two sources and says it was edited" "connecting_sources"

connecting_body() {
  [ -f "$CONNECTING" ] || return 1
  local word
  for word in 理由 逆接 補足 順序 そのため しかし なお まず 接続助詞 中止法 結論 直す前 直した後; do
    grep -qF "$word" "$CONNECTING" || return 1
  done
}
check "the guide to connecting sentences lists connectives by relation and shows a rewrite" "connecting_body"

connecting_notices() {
  local n="$PLUGIN_DIR/THIRD_PARTY_NOTICES.md" want
  [ -f "$n" ] || return 1
  for want in "$KOYOBUN" "$WAKARIAU" '`skills/japanese-writing/references/connecting.md`' '公共データ利用規約' '加工' \
    'https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/93731901_01.pdf' \
    'https://www.bunka.go.jp/koho_hodo_oshirase/hodohappyo/__icsFiles/afieldfile/2018/04/09/a1401904_03.pdf'; do
    grep -qF -- "$want" "$n" || return 1
  done
}
check "the notices name the Agency for Cultural Affairs documents, their terms, and the edit" "connecting_notices"

# --- the scripts, run the way SKILL.md says

run_line() {  # the first line of SKILL.md that runs a script with uv
  grep -m1 -E 'uv run .*<skill folder>/scripts/<script>\.py <file>' "$SKILL_DIR/SKILL.md" 2>/dev/null | sed 's/^[[:space:]]*//'
}
run_script() {  # <skill folder> <script> <file>: the line from SKILL.md with its placeholders filled in
  local line
  line="$(run_line)"
  [ -n "$line" ] || return 99
  line="${line//<skill folder>/$1}"
  line="${line//<script>/$2}"
  line="${line//<file>/$3}"
  (cd "$T" && bash -c "$line")
}

RUN="$T/run"
cp -R "$SKILL_DIR" "$RUN"
find "$RUN" -name __pycache__ -prune -exec rm -rf {} +
cat > "$T/metaphor.md" <<'MD'
# 設定の説明

この節は設定の読み方を書く。
起動の時に設定を読む。
`config.json` は二つの置き場の隣に立ち、値を拾う。
MD

if ! command -v uv >/dev/null 2>&1; then
  sk "lint finds suspects in the AI-smelly sample" "uv is not installed"
  sk "suspects points at the line with a metaphor verb" "uv is not installed"
  sk "suspects refuses a word list whose columns differ" "uv is not installed"
  sk "running the scripts leaves no bytecode in the skill folder" "uv is not installed"
  sk "suspects points at a bare 照らす and at 指紋 for a hash" "uv is not installed"
  sk "suspects leaves plain uses of 照らす and 指紋 alone" "uv is not installed"
  sk "suspects leaves the index term and a verb joined to forget alone" "uv is not installed"
  sk "suspects still points at a thing that forgets or adds" "uv is not installed"
  sk "suspects finds no 照らす or 指紋 in the human-written texts" "uv is not installed"
  sk "suspects points at every form of 照らす" "uv is not installed"
  sk "suspects points at metaphor words outside running prose" "uv is not installed"
  sk "suspects points at 足す, 直す, and 消す as a whole label" "uv is not installed"
  sk "suspects points at a label that ends with を足す, を直す, or を消す" "uv is not installed"
  sk "suspects reads headings, table cells, and short lines for label words" "uv is not installed"
  sk "suspects leaves やり直す and 取り消す alone" "uv is not installed"
  sk "suspects finds no label word in the short-text reference" "uv is not installed"
  sk "suspects checks only metaphor words outside running prose" "uv is not installed"
  sk "word_pairs reads a noun, its particle, and the next verb" "uv is not installed"
  sk "word_pairs builds the same tables twice from the same sources" "uv is not installed"
  sk "word_pairs splits a table into numbered files of at most the given size" "uv is not installed"
  sk "word_pairs looks up the usual verbs of a noun" "uv is not installed"
  sk "word_pairs weighs the documents written in Japanese ten times" "uv is not installed"
  sk "the four parts pass the skill's own check of metaphor words" "uv is not installed"
else
  lint_out="$(run_script "$RUN" lint "$RUN/scripts/fixtures/ai-smelly.md" 2>"$T/lint.err")"
  lint_status=$?
  found="$(printf '%s\n' "$lint_out" | sed -n 's/^検出件数: \([0-9][0-9]*\)$/\1/p')"
  check "lint finds suspects in the AI-smelly sample" '[ "$lint_status" = 0 ] && [ -n "$found" ] && [ "$found" -ge 1 ]'

  suspects_out="$(run_script "$RUN" suspects "$T/metaphor.md" 2>"$T/suspects.err")"
  suspects_status=$?
  check "suspects points at the line with a metaphor verb" \
    '[ "$suspects_status" = 0 ] && printf "%s\n" "$suspects_out" | grep -q "^L5 \[比喩の動詞\] "'

  # A list with the three columns before the English gloss, and a list whose fourth column has another
  # name, both end with 1 and point at no line.
  refuses_columns() {
    local form copy out status
    for form in three renamed; do
      copy="$T/columns-$form"
      cp -R "$RUN" "$copy"
      if [ "$form" = three ]; then
        cut -f1-3 "$RUN/references/metaphor-words.tsv" > "$copy/references/metaphor-words.tsv"
      else
        awk -F'\t' 'BEGIN { OFS = "\t" } /^#/ { print; next } { print $1, $2, $3, (NR == 1 ? "Gloss" : ($4 == "" ? "x" : $4)) }' \
          "$RUN/references/metaphor-words.tsv" > "$copy/references/metaphor-words.tsv"
      fi
      out="$(run_script "$copy" suspects "$T/metaphor.md" 2>/dev/null)"
      status=$?
      [ "$status" = 1 ] && ! printf '%s\n' "$out" | grep -q '^L[0-9]' || return 1
    done
  }
  check "suspects refuses a word list whose columns differ" "refuses_columns"

  # A bare 照らす names no operation, and 指紋 for a hash likens data to a fingerprint.
  cat > "$T/hash.md" <<'MD'
# 送金の照合

KernelはPolicyと照らす。
SignerはReceiptの指紋を比べる。
MD
  hash_out="$(run_script "$RUN" suspects "$T/hash.md" 2>/dev/null)"
  check "suspects points at a bare 照らす and at 指紋 for a hash" \
    'printf "%s\n" "$hash_out" | grep -q "^L3 \[比喩の動詞\] 照らす" && printf "%s\n" "$hash_out" | grep -q "^L4 \[比喩の名詞\] 指紋"'

  # 〜に照らして, 照らし合わせる, and 指紋認証 are plain Japanese.
  cat > "$T/plain.md" <<'MD'
# 普通の言い方

文脈に照らして、直すか残すかを決める。
二つの表を照らし合わせる。
指紋認証でログインする。
MD
  plain_out="$(run_script "$RUN" suspects "$T/plain.md" 2>/dev/null)"
  check "suspects leaves plain uses of 照らす and 指紋 alone" \
    '! printf "%s\n" "$plain_out" | grep -q "^L[0-9]* \[比喩の"'

  # An index term and verbs joined to 忘れる are not things that forget.
  cat > "$T/forget-plain.md" <<'MD'
# 比喩でない複合語

`memory_of`は、添え字`i`を1つずつ進める。
`match`は全ての形を書かないと通らないので、拒否の扱いを書き忘れない。
`parse`は、引数を入れ忘れた呼び出しを拒む。
`config`の値を設定し忘れると、`load`は既定の値を使う。
MD
  forget_plain_out="$(run_script "$RUN" suspects "$T/forget-plain.md" 2>/dev/null)"
  check "suspects leaves the index term and a verb joined to forget alone" \
    '! printf "%s\n" "$forget_plain_out" | grep -q "^L[0-9]* \[比喩の動詞\]"'

  # A thing that forgets or adds still names a metaphor.
  cat > "$T/forget-metaphor.md" <<'MD'
# 物を人に見立てる文

`Receipt`が古い記録を忘れる。
`Dashboard`が画面に彩りを添える。
MD
  forget_metaphor_out="$(run_script "$RUN" suspects "$T/forget-metaphor.md" 2>/dev/null)"
  check "suspects still points at a thing that forgets or adds" \
    'printf "%s\n" "$forget_metaphor_out" | grep -q "^L3 \[比喩の動詞\] " && printf "%s\n" "$forget_metaphor_out" | grep -q "^L4 \[比喩の動詞\] "'

  # The human-written texts the list is measured against give no finding on the two words.
  human_clean() {
    local f out
    for f in "$RUN/scripts/fixtures/natural.md" "$RUN/UPSTREAM-SKILL.md" "$PLUGIN_DIR/docs/how-it-works.ja.md" "$RUN"/references/*.md; do
      case "$f" in *.en.md) continue ;; esac
      out="$(run_script "$RUN" suspects "$f" 2>/dev/null)"
      if printf '%s\n' "$out" | grep -qE '^L[0-9]+ \[比喩の(動詞|名詞)\] (照ら|指紋)'; then return 1; fi
    done
    return 0
  }
  check "suspects finds no 照らす or 指紋 in the human-written texts" "human_clean"

  # Every inflected form of 照らす names no operation.
  cat > "$T/forms.md" <<'MD'
# 照らすの形

宛先や額は照らさない。
依頼はKernelでPolicyの条件と照らされる。
5つの依頼を3つの条件に照らす。
KernelはPolicyと予算に照らして判定を返す。
MD
  forms_out="$(run_script "$RUN" suspects "$T/forms.md" 2>/dev/null)"
  check "suspects points at every form of 照らす" \
    'printf "%s\n" "$forms_out" | grep -q "^L3 \[比喩の動詞\] 照ら" && printf "%s\n" "$forms_out" | grep -q "^L4 \[比喩の動詞\] 照ら" && printf "%s\n" "$forms_out" | grep -q "^L5 \[比喩の動詞\] 照ら" && printf "%s\n" "$forms_out" | grep -q "^L6 \[比喩の動詞\] 照ら"'

  # Metaphor words are checked in headings, tables, lists, and diagrams.
  cat > "$T/outside.md" <<'MD'
# 条件と照らす

| 依頼 | 宛先 |
|---|---|
| 0x9999 | 照らさない |

- 宛先を照らす

```dragon
step 条件と照らす
note: Receiptの指紋を比べる
```
MD
  outside_out="$(run_script "$RUN" suspects "$T/outside.md" 2>/dev/null)"
  check "suspects points at metaphor words outside running prose" \
    'printf "%s\n" "$outside_out" | grep -q "^L1 \[比喩の動詞\] 照ら" && printf "%s\n" "$outside_out" | grep -q "^L5 \[比喩の動詞\] 照ら" && printf "%s\n" "$outside_out" | grep -q "^L7 \[比喩の動詞\] 照ら" && printf "%s\n" "$outside_out" | grep -q "^L10 \[比喩の動詞\] 照ら" && printf "%s\n" "$outside_out" | grep -q "^L11 \[比喩の名詞\] 指紋"'

  # Only metaphor words are checked outside running prose.
  cat > "$T/short.md" <<'MD'
# 表と図

| 段 | すること |
|---|---|
| Kernel | 条件と照らす |
| Signer | 署名 |

```dragon
step 照合
step 条件と照らす
```

検査は`照らす`という語を指す。
MD
  short_out="$(run_script "$RUN" suspects "$T/short.md" 2>/dev/null)"
  check "suspects checks only metaphor words outside running prose" \
    'printf "%s\n" "$short_out" | grep -q "^L5 \[比喩の動詞\] 照ら" && ! printf "%s\n" "$short_out" | grep -qE "^L(6|9) \[" && ! printf "%s\n" "$short_out" | grep -qE "^L(5|6|9|10) \[(短い断定|サ変名詞で止めた文|受け身の働きかけ|目的の断片)\]" && ! printf "%s\n" "$short_out" | grep -q "^L13 \[比喩の"'

  # A native verb that is a whole label stands where the table of references/short-text.md has a label.
  cat > "$T/labels-whole.md" <<'MD'
足す

直す

消す
MD
  labels_whole_out="$(run_script "$RUN" suspects "$T/labels-whole.md" 2>"$T/labels-whole.err")"
  labels_whole_status=$?
  check "suspects points at 足す, 直す, and 消す as a whole label" \
    '[ "$labels_whole_status" = 0 ] && printf "%s\n" "$labels_whole_out" | grep -q "^L1 \[ラベルの和語\] 足す" && printf "%s\n" "$labels_whole_out" | grep -q "^L3 \[ラベルの和語\] 直す" && printf "%s\n" "$labels_whole_out" | grep -q "^L5 \[ラベルの和語\] 消す" && printf "%s\n" "$labels_whole_out" | grep -q "ラベルの和語 3"'

  # The same verbs after を at the end of a label.
  cat > "$T/labels-object.md" <<'MD'
タスクを足す

内容を直す

ログを消す
MD
  labels_object_out="$(run_script "$RUN" suspects "$T/labels-object.md" 2>/dev/null)"
  check "suspects points at a label that ends with を足す, を直す, or を消す" \
    'printf "%s\n" "$labels_object_out" | grep -q "^L1 \[ラベルの和語\] 足す" && printf "%s\n" "$labels_object_out" | grep -q "^L3 \[ラベルの和語\] 直す" && printf "%s\n" "$labels_object_out" | grep -q "^L5 \[ラベルの和語\] 消す"'

  # Headings and table cells are read whatever their length, other lines only up to 15 characters, and
  # a sentence that ends with a full stop is not a label. Inline code is not read.
  cat > "$T/labels-places.md" <<'MD'
# 完了したタスクを一覧から消す

| 操作 | ボタン |
|---|---|
| 追加 | 一覧の最後に、新しいタスクを足す |
| 編集 | `直す` |

- 行を足す
- 一覧の下から順に、終わったタスクを消す
利用者は、設定の画面で古い記録を消す
古い記録を消す。
MD
  labels_places_out="$(run_script "$RUN" suspects "$T/labels-places.md" 2>/dev/null)"
  check "suspects reads headings, table cells, and short lines for label words" \
    'printf "%s\n" "$labels_places_out" | grep -q "^L1 \[ラベルの和語\] 消す" && printf "%s\n" "$labels_places_out" | grep -q "^L5 \[ラベルの和語\] 足す" && printf "%s\n" "$labels_places_out" | grep -q "^L8 \[ラベルの和語\] 足す" && ! printf "%s\n" "$labels_places_out" | grep -qE "^L(6|9|10|11) \[ラベルの和語\]"'

  # やり直す and 取り消す end with the same characters and are labels of their own.
  cat > "$T/labels-plain.md" <<'MD'
# 操作を取り消す

| 操作 | ボタン |
|---|---|
| 1つ戻す | 取り消す |
| もう一度行う | やり直す |

やり直す

取り消す

最初からやり直す
MD
  labels_plain_out="$(run_script "$RUN" suspects "$T/labels-plain.md" 2>"$T/labels-plain.err")"
  labels_plain_status=$?
  check "suspects leaves やり直す and 取り消す alone" \
    '[ "$labels_plain_status" = 0 ] && printf "%s\n" "$labels_plain_out" | grep -q "ラベルの和語 0" && ! printf "%s\n" "$labels_plain_out" | grep -q "\[ラベルの和語\]"'

  short_text_out="$(run_script "$RUN" suspects "$RUN/references/short-text.md" 2>/dev/null)"
  # The reference names the three native verbs in inline code, so its own table is not pointed at.
  check "suspects finds no label word in the short-text reference" \
    'printf "%s\n" "$short_text_out" | grep -q "ラベルの和語 0"'

  # grep reads no \t as a tab, so the patterns of the pair rows use a real tab.
  TAB=$'\t'
  # A pair joins the noun, its following particle, and the next dictionary-form verb.
  cat > "$T/word-pairs.txt" <<'MD'
条件と照合する。
値を返す。
値を返す。
MD
  pairs_out="$(run_script "$RUN" word_pairs "pairs $T/word-pairs.txt" 2>"$T/word-pairs.err")"
  pairs_status=$?
  check "word_pairs reads a noun, its particle, and the next verb" \
    '[ "$pairs_status" = 0 ] && printf "%s\n" "$pairs_out" | grep -qx "条件${TAB}と${TAB}照合する${TAB}1" && printf "%s\n" "$pairs_out" | grep -qx "値${TAB}を${TAB}返す${TAB}2"'

  # Rebuilding local sources produces stable general and MDN tables.
  mkdir -p "$T/written" "$T/translated" "$T/mdn"
  cat > "$T/written/written.md" <<'MD'
値を返す。
値を返す。
MD
  cat > "$T/translated/translated.md" <<'MD'
設定を変更する。
設定を変更する。
MD
  cat > "$T/mdn/mdn.md" <<'MD'
要素を追加する。
要素を追加する。
MD
  cat > "$T/word-pairs-sources.tsv" <<EOF
name	kind	fetch	version	license	paths
written	written	dir:$T/written	one	CC0	.
translated	translated	dir:$T/translated	one	CC0	.
mdn	mdn	dir:$T/mdn	one	CC BY-SA 2.5	.
EOF
  run_script "$RUN" word_pairs "build --sources $T/word-pairs-sources.tsv --cache $T/word-pairs-cache --out $T/word-pairs-one" \
    >"$T/word-pairs-build-one.out" 2>"$T/word-pairs-build-one.err"
  build_one_status=$?
  run_script "$RUN" word_pairs "build --sources $T/word-pairs-sources.tsv --cache $T/word-pairs-cache --out $T/word-pairs-two" \
    >"$T/word-pairs-build-two.out" 2>"$T/word-pairs-build-two.err"
  build_two_status=$?
  check "word_pairs builds the same tables twice from the same sources" \
    '[ "$build_one_status" = 0 ] && [ "$build_two_status" = 0 ] && diff -r "$T/word-pairs-one/word-pairs" "$T/word-pairs-two/word-pairs" >/dev/null && diff -r "$T/word-pairs-one/word-pairs-mdn" "$T/word-pairs-two/word-pairs-mdn" >/dev/null && grep -qx "noun${TAB}particle${TAB}verb${TAB}written${TAB}translated" "$T/word-pairs-one/word-pairs/01.tsv" && grep -q "^値${TAB}を${TAB}返す${TAB}2${TAB}0" "$T/word-pairs-one/word-pairs/01.tsv" && grep -q "^設定${TAB}を${TAB}変更する${TAB}0${TAB}2" "$T/word-pairs-one/word-pairs/01.tsv" && ! grep -r -q "^要素${TAB}" "$T/word-pairs-one/word-pairs" && grep -q "^要素${TAB}を${TAB}追加する${TAB}2" "$T/word-pairs-one/word-pairs-mdn/01.tsv" && [ ! -e "$T/word-pairs-one/word-pairs.tsv" ] && [ ! -e "$T/word-pairs-one/word-pairs-mdn.tsv" ]'

  # Small output limits split rows without changing their order or leaving stale files.
  mkdir -p "$T/split-written"
  cat > "$T/split-written/written.md" <<'MD'
値を返す。
値を返す。
設定を変更する。
設定を変更する。
要素を追加する。
要素を追加する。
関数を呼ぶ。
関数を呼ぶ。
名前を付ける。
名前を付ける。
型を指定する。
型を指定する。
配列を作る。
配列を作る。
文字列を連結する。
文字列を連結する。
引数を渡す。
引数を渡す。
結果を表示する。
結果を表示する。
接続を閉じる。
接続を閉じる。
例外を投げる。
例外を投げる。
MD
  cat > "$T/split-sources.tsv" <<EOF
name	kind	fetch	version	license	paths
written	written	dir:$T/split-written	one	CC0	.
EOF
  run_script "$RUN" word_pairs "build --sources $T/split-sources.tsv --cache $T/split-cache --out $T/split --max-bytes 400" \
    >"$T/split.out" 2>"$T/split.err"
  split_status=$?
  run_script "$RUN" word_pairs "build --sources $T/split-sources.tsv --cache $T/split-cache --out $T/whole --max-bytes 1000000" \
    >"$T/whole.out" 2>"$T/whole.err"
  whole_status=$?
  run_script "$RUN" word_pairs "build --sources $T/split-sources.tsv --cache $T/split-cache --out $T/split-again --max-bytes 400" \
    >"$T/split-again-first.out" 2>"$T/split-again-first.err"
  split_again_first_status=$?
  run_script "$RUN" word_pairs "build --sources $T/split-sources.tsv --cache $T/split-cache --out $T/split-again --max-bytes 1000000" \
    >"$T/split-again-second.out" 2>"$T/split-again-second.err"
  split_again_second_status=$?
  split_tables_are_valid() {
    python3 - "$T/split/word-pairs" "$T/whole/word-pairs" "$T/split-again/word-pairs" <<'PY'
import pathlib, re, sys
split, whole, again = map(pathlib.Path, sys.argv[1:])
numbered = lambda directory: sorted(directory.glob("*.tsv"))
split_files, whole_files, again_files = map(numbered, (split, whole, again))
if len(split_files) < 2 or [path.name for path in split_files] != [f"{i:02}.tsv" for i in range(1, len(split_files) + 1)]:
    sys.exit(1)
if [path.name for path in whole_files] != ["01.tsv"] or [path.name for path in again_files] != ["01.tsv"]:
    sys.exit(1)
if any(path.stat().st_size > 400 for path in split_files):
    sys.exit(1)
def prefix_and_rows(path):
    data = path.read_bytes()
    lines = data.splitlines(keepends=True)
    index = next((i for i, line in enumerate(lines) if not line.startswith(b"#") and line), None)
    if index is None:
        sys.exit(1)
    return b"".join(lines[:index + 1]), b"".join(lines[index + 1:])
prefix, whole_rows = prefix_and_rows(whole_files[0])
if any(prefix_and_rows(path)[0] != prefix for path in split_files):
    sys.exit(1)
if b"".join(prefix_and_rows(path)[1] for path in split_files) != whole_rows:
    sys.exit(1)
PY
  }
  check "word_pairs splits a table into numbered files of at most the given size" \
    '[ "$split_status" = 0 ] && [ "$whole_status" = 0 ] && [ "$split_again_first_status" = 0 ] && [ "$split_again_second_status" = 0 ] && split_tables_are_valid'

  verbs_out="$(run_script "$RUN" word_pairs "verbs 条件" 2>"$T/verbs.err")"
  verbs_status=$?
  verbs_have_expected_shape() {
    printf '%s\n' "$verbs_out" | awk -F "$TAB" '
      NF != 3 || $3 !~ /^[0-9]+$/ { invalid = 1 }
      NR > 1 && $3 > previous { invalid = 1 }
      { previous = $3 }
      END { exit NR == 0 || invalid }
    '
  }
  # The lookup returns common condition verbs in descending weighted order.
  check "word_pairs looks up the usual verbs of a noun" \
    '[ "$verbs_status" = 0 ] && verbs_have_expected_shape && printf "%s\n" "$verbs_out" | head -3 | grep -q "^を${TAB}満たす${TAB}"'

  mkdir -p "$T/verbs-tables/word-pairs" "$T/verbs-tables/word-pairs-mdn"
  cat > "$T/verbs-tables/word-pairs/01.tsv" <<'TSV'
# test
noun	particle	verb	written	translated
値	を	返す	1	0
値	を	戻す	0	5
TSV
  cat > "$T/verbs-tables/word-pairs-mdn/01.tsv" <<'TSV'
# test
noun	particle	verb	count
値	を	得る	3
TSV
  weighted_verbs_out="$(run_script "$RUN" word_pairs "verbs --tables $T/verbs-tables 値" 2>"$T/weighted-verbs.err")"
  weighted_verbs_status=$?
  # Japanese-written documents count ten times as much as translated documents.
  check "word_pairs weighs the documents written in Japanese ten times" \
    '[ "$weighted_verbs_status" = 0 ] && [ "$weighted_verbs_out" = "を${TAB}返す${TAB}10
を${TAB}戻す${TAB}5
を${TAB}得る${TAB}3" ]'

  metaphor_parts_are_clean() {
    local reference out status
    for reference in short-text.md terminology.md sentence-forms.md natural-explanation.md; do
      out="$(run_script "$RUN" suspects "$RUN/references/$reference" 2>"$T/suspects-$reference.err")"
      status=$?
      [ "$status" = 0 ] || return 1
      ! printf '%s\n' "$out" | grep -qE '^L[0-9]+ \[比喩の(動詞|名詞|副詞)\]' || return 1
    done
  }
  # All four writing parts have no metaphor-word finding from the skill's checker.
  check "the four parts pass the skill's own check of metaphor words" "metaphor_parts_are_clean"

  check "running the scripts leaves no bytecode in the skill folder" \
    '[ "$lint_status" = 0 ] && [ "$suspects_status" = 0 ] && [ -z "$(find "$RUN" -name __pycache__)" ]'
fi

# --- what SKILL.md, the rules, and the pages say

# The plugin calls the hashes of upstream-manifest.txt hash values, the word its own check asks for.
check "the plugin docs call the manifest hashes hash values" \
  '! grep -q "指紋" "$SKILL_DIR/references/rules.md" "$PLUGIN_DIR/docs/how-it-works.ja.md" && grep -q "ハッシュ値" "$SKILL_DIR/references/rules.md"'

skill_points() {
  [ -f "$SKILL_DIR/SKILL.md" ] || return 1
  python3 - "$SKILL_DIR/SKILL.md" <<'PY'
import re, sys
text = open(sys.argv[1], encoding="utf-8").read()
if re.search("[぀-ヿ㐀-鿿]", text):
    sys.exit(1)
body = text.split("---", 2)[2] if text.startswith("---") else text
for name in ("references/rules.md", "UPSTREAM-SKILL.md", "references/manual-checklist.md", "semantic.py"):
    if name not in body:
        sys.exit(1)
if not re.search(r"semantic\.py[^\n]*\bnot\b|\bnot\b[^\n]*semantic\.py", body):
    sys.exit(1)
sys.exit(0 if body.index("references/rules.md") < body.index("UPSTREAM-SKILL.md") else 1)
PY
}
check "the SKILL.md points to the rules, the upstream body, and the manual checklist" "skill_points"

rules_scope() {
  [ -f "$SKILL_DIR/references/rules.md" ] || return 1
  python3 - "$SKILL_DIR/references/rules.md" <<'PY'
import re, sys
text = open(sys.argv[1], encoding="utf-8").read()
first = [line for line in text.splitlines() if re.match(r"^\| *1 *\|", line)]
if not first or "repo" not in first[0] or "利用者" not in first[0]:
    sys.exit(1)
parts = re.split(r"^## ", text, flags=re.M)
form = next((p for p in parts if p.startswith("2.")), "")
need = ("README", "Issue", "PR", "note", "ブログ", "エッセイ", "references/doctypes/")
sys.exit(0 if all(word in form for word in need) else 1)
PY
}
check "the rules put the repository first and apply the format to repository Markdown" "rules_scope"

missing_names() {  # <skill folder> <file>...: the skill files these files name that do not exist
  python3 - "$@" <<'PY'
import os, re, sys
root, files = sys.argv[1], sys.argv[2:]
name = re.compile(r"(?<![\w/.-])((?:references|scripts|assets)/[A-Za-z0-9_./-]*[A-Za-z0-9_-]\.(?:md|py|tsv|txt)"
                  r"|(?:UPSTREAM-)?SKILL\.md|IMPORTED\.md|upstream-manifest\.txt)")
missing = set()
for path in files:
    for m in name.finditer(open(path, encoding="utf-8").read()):
        if not os.path.exists(os.path.join(root, m.group(1))):
            missing.add(m.group(1))
print("\n".join(sorted(missing)))
PY
}

own_names_exist() {
  local files=() f
  for f in $(own_listed "$SKILL_DIR" | grep -E '\.(md|py)$'); do files+=("$SKILL_DIR/$f"); done
  [ "${#files[@]}" -gt 0 ] || return 1
  for f in "${files[@]}"; do [ -f "$f" ] || return 1; done
  [ -z "$(missing_names "$SKILL_DIR" "$SKILL_DIR/references/rules.md" "${files[@]}")" ]
}
check "every file the own references name exists" "own_names_exist"

# The upstream body and references only: the sample texts under scripts/fixtures/ name scripts/calibrate.py,
# which tunes thresholds against a corpus this plugin leaves out, and are read by no step.
upstream_names_exist() {
  local files=() f
  for f in $(upstream_files "$SKILL_DIR" | grep -E '^(UPSTREAM-SKILL\.md|references/.*\.md)$'); do files+=("$SKILL_DIR/$f"); done
  [ "${#files[@]}" -gt 0 ] || return 1
  [ -z "$(missing_names "$SKILL_DIR" "${files[@]}" | grep -vxF 'scripts/semantic.py')" ]
}
check "every file the upstream body names exists except semantic.py" "upstream_names_exist"

pages_say() {
  local f
  for f in README.md docs/how-it-works.md README.ja.md docs/how-it-works.ja.md; do
    [ -f "$PLUGIN_DIR/$f" ] || return 1
    grep -qF 'sudachipy' "$PLUGIN_DIR/$f" && grep -qF 'sudachidict-core' "$PLUGIN_DIR/$f" \
      && grep -qF 'semantic.py' "$PLUGIN_DIR/$f" || return 1
  done
  grep -qiE 'never sends|is not sent|sends no' "$PLUGIN_DIR/README.md" \
    && grep -qiE 'never sends|is not sent|sends no' "$PLUGIN_DIR/docs/how-it-works.md" \
    && grep -qF '送らない' "$PLUGIN_DIR/README.ja.md" && grep -qF '送らない' "$PLUGIN_DIR/docs/how-it-works.ja.md"
}
check "the README and how-it-works say what uv downloads and that no text is sent" "pages_say"

# Other skills follow the connecting guide (convey, #260) and the writing rules (mechanism-explainer for
# Japanese pages, agent-shuriken#553) through musubi. The SKILL.md, the README, and how-it-works name both.
provides_connecting_and_rules() {
  [ -f "$SKILL_DIR/musubi.json" ] || return 1
  python3 - "$SKILL_DIR/musubi.json" <<'PY' || return 1
import json, sys
declaration = json.load(open(sys.argv[1], encoding="utf-8"))
want = {
    "connecting": {"version": "1.0.0", "file": "references/connecting.md"},
    "rules": {"version": "1.0.4", "file": "references/rules.md"},
}
sys.exit(0 if declaration.get("musubi") == "2026-11-19" and declaration.get("provides") == want and "follows" not in declaration else 1)
PY
  grep -E '^\| `rules` \|' "$SKILL_DIR/SKILL.md" | grep -qF '`references/rules.md`' || return 1
  local page
  for page in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    grep -qF '`rules`' "$PLUGIN_DIR/$page" && grep -qF 'mechanism-explainer' "$PLUGIN_DIR/$page" || return 1
  done
}
check "japanese-writing provides connecting and rules in musubi.json" "provides_connecting_and_rules"

names_connecting() {
  grep -E '`connecting`' "$SKILL_DIR/SKILL.md" | grep -qF '`references/connecting.md`'
}
check "the SKILL.md names the file of connecting" "names_connecting"

pages_musubi() {
  local page
  for page in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    grep -qF 'musubi.json' "$PLUGIN_DIR/$page" && grep -qF '`connecting`' "$PLUGIN_DIR/$page" || return 1
  done
}
check "the pages describe musubi.json and connecting" "pages_musubi"

# The skill reads the Japanese references; the English versions are for people who read English.
skill_language() {
  local s="$SKILL_DIR/SKILL.md"
  grep -qF '.en.md' "$s" && grep -qiE 'reads? the Japanese references' "$s" && grep -qiE 'for people who read English' "$s" \
    && grep -qiE 'in the language the user writes in' "$s" && grep -qiE 'fixed text stays Japanese' "$s"
}
check "the SKILL.md explains fixes in the user's language and keeps the fixed text Japanese" "skill_language"

pages_english() {
  local page
  for page in README.md docs/how-it-works.md; do
    grep -qF '.en.md' "$PLUGIN_DIR/$page" && grep -qiE 'in English' "$PLUGIN_DIR/$page" || return 1
  done
  for page in README.ja.md docs/how-it-works.ja.md; do
    grep -qF '.en.md' "$PLUGIN_DIR/$page" && grep -qF '英語' "$PLUGIN_DIR/$page" || return 1
  done
}
check "the pages say the references read in English" "pages_english"

# changelog_entries <changelog>: the entry lines under ## [Unreleased] and every release. A release moves
# a line from ## [Unreleased] into its version's section, where it stays through later releases, so
# either place counts. Link definitions and the header are not entry lines.
changelog_entries() { awk '/^## \[/ { on = 1 } on' "$1" | grep '^- '; }

# The helper counts a line under an older release, and not a changelog whose sections lack the text.
changelog_english() {
  printf '# Changelog\n\n## [Unreleased]\n\n## [0.4.0] - 2026-11-30\n\n- a later change\n\n## [0.3.0] - 2026-11-23\n\n- English versions in `.en.md` files\n' > "$T/changelog-older"
  printf '# Changelog\n\n## [Unreleased]\n\n## [0.3.0] - 2026-11-23\n\n- another change\n\n[English .en.md]: https://example.com\n' > "$T/changelog-none"
  changelog_entries "$T/changelog-older" | grep -F '.en.md' | grep -qi 'English' || return 1
  ! changelog_entries "$T/changelog-none" | grep -F '.en.md' | grep -qi 'English' || return 1
  changelog_entries "$PLUGIN_DIR/CHANGELOG.md" | grep -F '.en.md' | grep -qi 'English'
}
check "the changelog names the English references under Unreleased or any release" "changelog_english"

printf '\n%d passed, %d failed, %d skipped (%d ran)\n' "$PASS" "$FAIL" "$SKIP" "$((PASS + FAIL))"
[ "$FAIL" = 0 ]
