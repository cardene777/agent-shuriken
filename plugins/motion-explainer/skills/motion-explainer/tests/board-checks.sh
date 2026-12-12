# Board checks sourced by whiteboard-checks.sh, which is sourced by test-motion-explainer.sh. The parent file
# owns the helpers, temporary folder, counters, and final exit status.
# ---- boards: small sheets that are wiped, and large sheets with a camera and a page turn ----
BOARDS="$PLUGIN/examples/library-boards"

board_page() { # board_page <sample>: builds a sample of examples/library-boards once
  need "$BOARDS/$1.json" "$SKILL_DIR/engine/board.js" || return 1
  [ -s "$WORK/board-$1.html" ] || build "$WHITEBOARD" "$BOARDS/$1.json" "$WORK/board-$1.html"
}

board_variant() { # board_variant <name> <sample> <Python body using script>
  need "$BOARDS/$2.json" || return 1
  mkdir -p "$WORK/$1"
  cp "$BOARDS/lending-rules.ja.md" "$WORK/$1/lending-rules.ja.md"
  python3 - "$BOARDS/$2.json" "$WORK/$1/script.json" "$3" <<'PY'
import json, sys
script = json.load(open(sys.argv[1]))
scenes = script["scenes"]
exec(sys.argv[3])
open(sys.argv[2], "w").write(json.dumps(script, ensure_ascii=False))
PY
}

board_refuses() { # board_refuses <name> <sample> <field or words> <Python body>
  board_variant "$1" "$2" "$4" && whiteboard_refuses "$1" "$3"
}

# Builds a variant, or edits the page of a sample, and expects the check to report the words.
board_check_names() { # board_check_names <name> <page> <words>
  python3 "$WHITEBOARD_CHECK" "$2" > "$WORK/$1.check" 2>&1 && { why="$1 passed the check"; return 1; }
  grep -qF "$3" "$WORK/$1.check" || { why="$1: the check did not report '$3': $(head -3 "$WORK/$1.check" | tr '\n' ' ')"; return 1; }
}

board_fault() { # board_fault <name> <sample> <words> <Python body using script>
  board_variant "$1" "$2" "$4" || return 1
  build "$WHITEBOARD" "$WORK/$1/script.json" "$WORK/$1/page.html" || return 1
  board_check_names "$1" "$WORK/$1/page.html" "$3"
}

# A fault build.py does not let a script write is planted in the built page: in its plan, or after the engine.
board_page_fault() { # board_page_fault <name> <sample> <words> <Python body using plan> [JavaScript run after the engine]
  board_page "$2" || return 1
  python3 - "$WORK/board-$2.html" "$WORK/$1.html" "$4" "${5:-}" <<'PY' || { why="the page of $1 could not be changed"; return 1; }
import json, sys
page = open(sys.argv[1], encoding="utf-8").read()
at = page.index("window.MX_SCRIPT =") + len("window.MX_SCRIPT =")
at += len(page[at:]) - len(page[at:].lstrip())
script, length = json.JSONDecoder().raw_decode(page[at:])
plan = script["plan"]
exec(sys.argv[3])
clock = 0
for entry in plan:
    entry["start"] = clock
    for step in entry["steps"]:
        step["at"] = clock
        clock += step["ms"]
    entry["end"] = clock
page = page[:at] + json.dumps(script, ensure_ascii=False).replace("</", "<\\/") + page[at + length:]
end = page.rindex("</body>")
page = page[:end] + "<script>" + sys.argv[4] + "</script>" + page[end:]
open(sys.argv[2], "w", encoding="utf-8").write(page)
PY
  board_check_names "$1" "$WORK/$1.html" "$3"
}

# Runs a Python body against the open page. It has client, script, plan, and look(ms), which returns what shows.
board_measure() { # board_measure <page> <Python body>
  local output status
  output="$(python3 - "$1" "$SKILL_DIR/scripts" "$2" <<'PY' 2>&1
import os, shutil, sys, tempfile
page_path, scripts_dir, body = sys.argv[1:]
sys.path.insert(0, scripts_dir)
import board_check, browser, record
page = open(page_path, encoding="utf-8").read(); at = page.find("<head>")
work = tempfile.mkdtemp()
copy = os.path.join(work, "page.html")
open(copy, "w", encoding="utf-8").write(page[:at + 6] + record.CLOCK + page[at + 6:])
profile = os.path.join(work, "profile"); os.makedirs(profile)
client = record.Browser(browser.find(), profile)
def look(ms):
    client.evaluate("MX.seek(%r, false)" % ms)
    return client.evaluate(board_check.PROBE)
def step(scene, kind, nth=0):
    return [each for each in plan[scene]["steps"] if each["do"] == kind][nth]
def text_of(frame):
    return [text["text"] for text in frame["texts"]]
try:
    client.open("file://" + copy)
    script = client.evaluate("window.MX_SCRIPT"); plan = script["plan"]
    exec(body)
    assert not client.evaluate("window.__errors"), client.evaluate("window.__errors")
finally:
    client.close(); shutil.rmtree(work, ignore_errors=True)
PY
)"; status=$?
  [ "$status" -eq 0 ] || { why="$(printf '%s' "$output" | tail -2 | tr '\n' ' ')"; return 1; }
}

a_script_with_boards_builds_and_plays() {
  board_page large-sheet || return 1
  board_measure "$WORK/board-large-sheet.html" '
assert client.evaluate("MX.END") == plan[-1]["end"] + 300
assert look(1200)["texts"] and look(plan[-1]["end"] - 1)["state"]["scene"] == len(plan) - 1
assert client.evaluate("getComputedStyle(document.querySelector(\".wb-board\")).display") == "none"
for entry in plan:
    for each in entry["steps"]:
        look(each["at"] + each["ms"] / 2)
'
}

build_refuses_coordinates_on_a_board() {
  board_refuses board-x small-sheets "scenes[0].data.things[1].x" 'scenes[0]["data"]["things"][1]["x"] = 40' || return 1
  board_refuses board-width large-sheet "scenes[0].board.width" 'scenes[0]["board"]["width"] = 1920' || return 1
  board_refuses board-link-y large-sheet "scenes[1].link.y" 'scenes[1]["link"]["y"] = 9' || return 1
}

build_refuses_boards_mixed_with_patterns() {
  board_refuses board-mixed small-sheets "scenes[1].board" 'scenes[1] = {"pattern": "chapterDoor", "data": {"title": "A", "question": "B"}, "lines": ["C"]}'
}

a_small_sheet_is_wiped_and_redrawn_without_a_camera_move() {
  board_page small-sheets || return 1
  board_measure "$WORK/board-small-sheets.html" '
wipe = step(0, "erase")
views = {tuple(sorted(look(ms)["state"]["camera"].items())) for ms in range(100, int(plan[-1]["end"]), 700)}
assert len(views) == 1, views
before, after = look(wipe["at"] - 1), look(plan[1]["start"] + 1)
first = scenes_first = script["scenes"][0]["data"]
assert first["heading"] in text_of(before)
assert after["scenes"] == [1], after["scenes"]
assert first["heading"] not in text_of(after) and not any(t["text"] in text_of(after) for t in first["things"])
assert script["scenes"][1]["data"]["heading"] in text_of(look(step(1, "hold")["at"] + 1))
'
}

one_eraser_of_a_fixed_size_wipes_row_by_row() {
  board_page small-sheets || return 1
  board_measure "$WORK/board-small-sheets.html" '
wipe = step(0, "erase")
seen = [look(wipe["at"] + wipe["ms"] * part / 60)["eraser"] for part in range(1, 60)]
assert all(seen), "the eraser is missing in the middle of a wipe"
assert {(e["width"], e["height"]) for e in seen} == {(92, 190)}
assert client.evaluate("document.querySelectorAll(\".wb-wiper\").length") == 1
across = [e["x"] for e in seen]
turns = sum((b - a) * (c - b) < 0 for a, b, c in zip(across[::3], across[3::3], across[6::3]))
assert turns >= 2, "it does not go back and forth: %s" % turns
row = [look(wipe["at"] + ms)["eraser"]["y"] for ms in range(0, 400, 10)]
assert 40 < max(row) - min(row) < 70, "it shakes %s px" % (max(row) - min(row))
assert look(wipe["at"] - 1)["eraser"] is None and look(plan[1]["start"] + 1)["eraser"] is None
'
}

a_large_sheet_keeps_what_was_drawn_while_the_camera_moves() {
  board_page large-sheet || return 1
  board_measure "$WORK/board-large-sheet.html" '
first = look(step(0, "draw")["at"] + 10)["state"]["camera"]
assert (first["w"], first["h"]) == (1920, 1080)
move = step(1, "camera")
path = [look(move["at"] + move["ms"] * k / 10)["state"]["camera"]["x"] for k in range(11)]
assert path == sorted(path) and path[0] < path[5] < path[10], path
ends = [look(step(i, "hold", -1)["at"] + 10) for i in range(3)]
assert [len(e["scenes"]) for e in ends] == [1, 2, 3]
assert ends[2]["ink"][0] == ends[0]["ink"][0] > 0, (ends[2]["ink"], ends[0]["ink"])
assert not any(s["do"] == "erase" for entry in plan[:4] for s in entry["steps"])
'
}

a_link_is_drawn_after_a_small_pull_back() {
  board_page large-sheet || return 1
  board_measure "$WORK/board-large-sheet.html" '
for scene in (1, 2):
    link = step(scene, "link")
    drawn, pulled, joined = look(step(scene, "hold")["at"] + 10), look(link["at"] + 1), look(link["at"] + link["ms"] + 10)
    assert drawn["state"]["camera"]["w"] < pulled["state"]["camera"]["w"] <= 3560
    label = script["scenes"][scene]["link"]["text"]
    assert label not in text_of(pulled) and label in text_of(joined)
    assert [i["id"] for i in joined["items"] if i["scene"] == scene and i not in pulled["items"]]
    assert not board_check.view_findings(joined), board_check.view_findings(joined)
' || return 1
  # The way to a thing under a title and a heading goes around both.
  board_variant around large-sheet 'script["sheets"]["ledger"]["arrangement"] = "rows"; scenes.pop(2); scenes[1].update(picture="compare", data={"heading": "\u672c\u3092\u63a2\u3059", "left": {"title": "\u540d\u524d\u3067\u63a2\u3059", "things": [{"id": "due", "icon": "index", "text": "\u7d22\u5f15"}, {"icon": "shelf", "text": "\u68da"}]}, "right": {"title": "\u6b69\u3044\u3066\u63a2\u3059", "things": [{"icon": "group", "text": "\u4eba"}, {"icon": "shelf", "text": "\u9806"}]}})' || return 1
  build "$WHITEBOARD" "$WORK/around/script.json" "$WORK/around/page.html" || return 1
  python3 "$WHITEBOARD_CHECK" "$WORK/around/page.html" > "$WORK/around.check" 2>&1 || { why="a link around a heading: $(head -3 "$WORK/around.check" | tr '\n' ' ')"; return 1; }
}

the_whole_view_is_held_and_the_page_turns() {
  board_page large-sheet || return 1
  board_measure "$WORK/board-large-sheet.html" '
hold, turn, draw = step(3, "hold"), step(4, "turn"), step(4, "draw")
whole = look(hold["at"] + 10)
assert hold["ms"] >= 4000 and turn["ms"] == 1400 and turn["at"] + turn["ms"] == draw["at"]
assert whole["scenes"] == [0, 1, 2] and all(i["x"] >= 0 and i["x"] + i["w"] <= 1920 and i["y"] >= 0 for i in whole["items"])
strips = "[...document.querySelectorAll(\".wb-strip\")].map(e => e.getBoundingClientRect().right)"
shown = "getComputedStyle(document.querySelector(\".wb-page\")).display"
frame_at = "JSON.stringify(document.querySelector(\".wb-frame\").getBoundingClientRect())"
still = client.evaluate(frame_at)
edges = []
for part in (.02, .5, .75):
    assert look(turn["at"] + turn["ms"] * part)["caption"] == ""
    assert client.evaluate(shown) == "block" and client.evaluate(frame_at) == still
    edges.append(max(client.evaluate(strips)))
assert edges[0] > edges[1] > edges[2], edges
after = look(draw["at"] + 300)
assert client.evaluate(shown) == "none" and after["scenes"] == [4] and after["ink"][0] > 0 and after["caption"], after
'
}

build_refuses_a_large_sheet_that_does_not_end_in_its_whole_view() {
  board_refuses sheet-open large-sheet "scenes[2].board" 'scenes.pop(3)' || return 1
  board_refuses sheet-again large-sheet "scenes[5].board.sheet" 'scenes.append({**scenes[0], "id": "again"})' || return 1
  board_refuses sheet-one large-sheet "sheets.ledger" 'del scenes[1:3]' || return 1
}

build_refuses_a_link_to_an_unknown_thing() {
  board_refuses link-from large-sheet "scenes[1].link.from" 'scenes[1]["link"]["from"] = "hand.reservation"' || return 1
  board_refuses link-to large-sheet "scenes[1].link.to" 'scenes[1]["link"]["to"] = "nobody"' || return 1
}

the_parts_of_a_sheet_follow_their_arrangement() {
  board_page large-sheet || return 1
  board_variant rows large-sheet 'script["sheets"]["ledger"]["arrangement"] = "rows"; scenes.pop(2)' || return 1
  board_variant flow large-sheet 'script["sheets"]["ledger"]["arrangement"] = "flow"; scenes[2]["link"] = {"from": "remind.due", "to": "reservation", "text": "\u4e88\u7d04"}; scenes[1]["data"]["things"][1]["id"] = "bell"; scenes[2]["link"]["from"] = "remind.bell"' || return 1
  local name
  for name in rows flow; do build "$WHITEBOARD" "$WORK/$name/script.json" "$WORK/$name/page.html" || return 1; done
  local apart='
views = [look(step(i, "hold")["at"] + 10)["state"]["camera"] for i in range(parts)]
for i, a in enumerate(views):
    for b in views[i + 1:]:
        assert abs(a["x"] - b["x"]) >= 1920 or abs(a["y"] - b["y"]) >= 1080, views
'
  board_measure "$WORK/board-large-sheet.html" "parts = 3$apart
assert views[0]['x'] < views[1]['x'] == views[2]['x'] and views[1]['y'] < views[0]['y'] < views[2]['y'], views" || return 1
  board_measure "$WORK/rows/page.html" "parts = 2$apart
assert views[0]['x'] == views[1]['x'] and views[0]['y'] < views[1]['y'], views" || return 1
  board_measure "$WORK/flow/page.html" "parts = 3$apart
assert views[0]['x'] < views[1]['x'] and views[0]['y'] == views[1]['y'], views" || return 1
}

build_refuses_a_formula_without_its_reason() {
  board_refuses formula-alone limit-reason "scenes[1].picture" 'scenes.pop(2)' || return 1
  board_refuses formula-half limit-reason "scenes[2].data.without" 'scenes[2]["data"].pop("without")' || return 1
  board_refuses formula-hidden small-sheets "scenes[0].data" 'scenes[0]["data"]["things"][0]["text"] = "12\u518a \u00d7 2"' || return 1
  board_page limit-reason || return 1
  board_measure "$WORK/board-limit-reason.html" '
text = text_of(look(step(2, "hold")["at"] + 10))
for word in ("12\u518a", "2\u518a", "7\u518a"):
    assert any(word in each for each in text), (word, text)
'
}

the_engine_draws_every_named_line_icon_stroke_by_stroke() {
  need "$SKILL_DIR/engine/icons.js" || return 1
  python3 - "$SKILL_DIR/scripts" "$BOARDS/small-sheets.json" "$WORK/icons.json" <<'PY' || { why="the engine holds too few icons, or one is named after a product"; return 1; }
import json, re, sys
sys.path.insert(0, sys.argv[1])
import board_schema
names = board_schema.icon_names()
assert len(names) >= 25 and len(names) == len(set(names))
for name in ("chat", "codeHost", "sharedDrive", "notes", "meeting", "database", "person", "group", "key", "table", "scissors", "index", "tag"):
    assert name in names, name
assert not [n for n in names if re.search("github|slack|notion|google|drive$|postgres|zoom|teams|dropbox", n.lower()) and n != "sharedDrive"]
script = json.load(open(sys.argv[2])); script.pop("source")
script["scenes"] = [{"board": "small", "picture": "grid", "data": {"things": [{"icon": n, "text": n} for n in (names[i:i + 8] if len(names[i:i + 8]) > 1 else names[i:] + names[:1])]},
                     "lines": ["icons"]} for i in range(0, len(names), 8)]
json.dump(script, open(sys.argv[3], "w"))
PY
  build "$WHITEBOARD" "$WORK/icons.json" "$WORK/icons.html" || return 1
  board_measure "$WORK/icons.html" '
drawn = set()
for index, entry in enumerate(plan):
    draw = step(index, "draw")
    parts = "[...document.querySelectorAll(\"[data-scene=\\\"%d\\\"] path\")].map(e => [+(e.style.opacity), +(e.style.strokeDashoffset || 0)])" % index
    look(draw["at"] + draw["ms"] * .4)
    marks = client.evaluate(parts)
    assert sum(o > 0 and d > 0 for o, d in marks) <= 1 and any(o == 0 for o, d in marks) and any(o > 0 for o, d in marks)
    look(draw["at"] + draw["ms"] + 1)
    assert all(o == 1 and d == 0 for o, d in client.evaluate(parts))
    drawn |= {each["text"] for each in script["scenes"][index]["data"]["things"]}
assert len(drawn) >= 25
'
}

build_refuses_an_unknown_icon_and_takes_the_scripts_own() {
  board_refuses icon-unknown small-sheets "scenes[0].data.things[0].icon" 'scenes[0]["data"]["things"][0]["icon"] = "libraryMark"' || return 1
  board_refuses icon-unsafe small-sheets "icons.libraryMark" 'script["icons"] = {"libraryMark": ["<script>"]}' || return 1
  board_variant icon-own small-sheets 'script["icons"] = {"libraryMark": ["M10 90 V30 L50 8 L90 30 V90 Z", "M30 90 V50 H70 V90"]}; scenes[0]["data"]["things"][0]["icon"] = "libraryMark"' || return 1
  build "$WHITEBOARD" "$WORK/icon-own/script.json" "$WORK/icon-own/page.html" || return 1
  board_measure "$WORK/icon-own/page.html" '
look(step(0, "hold")["at"] + 1)
assert client.evaluate("[...document.querySelectorAll(\"[data-scene=\\\"0\\\"] path\")].filter(e => e.getAttribute(\"d\").startsWith(\"M10 90 V30\")).length") == 1
'
}

chapter_door_draws_the_teal_heading_gold_underline_and_gold_question() {
  board_page limit-reason || return 1
  whiteboard_variant door 'script["scenes"] = [{"pattern": "chapterDoor", "data": {"title": "\u7b2c1\u7ae0 \u672c\u3092\u501f\u308a\u308b", "question": "\u4f55\u304c\u8981\u308b\u306e\u304b"}, "lines": ["\u672c\u3092\u501f\u308a\u308b\u524d\u306e\u8a71\u3067\u3059\u3002"]}]' || return 1
  build "$WHITEBOARD" "$WORK/door/script.json" "$WORK/door/page.html" || return 1
  local body='
teal, gold = "rgb(19, 126, 146)", "rgb(169, 127, 22)"
client.evaluate("MX.seek(%d, false)" % at)
got = client.evaluate("""(() => { const of = (e, key) => ({color: getComputedStyle(e)[key], ...(b => ({y: b.y, size: b.height}))(e.getBoundingClientRect())});
  const root = document.querySelector("ROOT"); const texts = [...root.querySelectorAll("text")];
  const line = root.querySelector("[data-wb-id*=underline]");
  return {title: of(texts[0], "fill"), question: of(texts[1], "fill"), line: of(line, "stroke"), bends: (line.getAttribute("d").match(/Q/g) || []).length}; })()""".replace("ROOT", root))
assert got["title"]["color"] == teal and got["line"]["color"] == gold and got["question"]["color"] == gold, got
assert got["title"]["y"] < got["line"]["y"] < got["question"]["y"] and got["title"]["size"] > got["question"]["size"], got
assert got["bends"] >= 6, got
'
  board_measure "$WORK/board-limit-reason.html" "root, at = '.wb-world [data-scene]', step(0, 'hold')['at'] + 1$body" || return 1
  python3 - "$WORK/door/page.html" "$SKILL_DIR/scripts" "root, at = '.wb-board svg .wb-scene', 2499$body" <<'PY' || { why="the pattern form of chapterDoor is not drawn in teal and gold"; return 1; }
import os, shutil, sys, tempfile
sys.path.insert(0, sys.argv[2])
import browser, record
page = open(sys.argv[1], encoding="utf-8").read(); at = page.find("<head>")
work = tempfile.mkdtemp(); copy = os.path.join(work, "page.html")
open(copy, "w", encoding="utf-8").write(page[:at + 6] + record.CLOCK + page[at + 6:])
os.makedirs(os.path.join(work, "profile"))
client = record.Browser(browser.find(), os.path.join(work, "profile"))
try:
    client.open("file://" + copy)
    exec(sys.argv[3])
finally:
    client.close(); shutil.rmtree(work, ignore_errors=True)
PY
}

the_board_check_finds_layout_faults() {
  board_fault fault-overlap layout-broken "left-0 and right-0 overlap" 'del scenes[:2]' || return 1
  board_fault fault-shaft layout-broken "px, under 120" 'script["scenes"] = [scenes[1]]' || return 1
  board_fault fault-gap layout-kept "are less than 48 px apart" 'script["scenes"] = [scenes[1]]; script["scenes"][0]["picture"] = "grid"; things = script["scenes"][0]["data"]["things"]; things[0]["text"] = things[1]["text"] = "\u8fd4\u3057\u305f\u672c\u3092\u6e21\u3059\u7a93"; things[2]["text"] = "\u50b7\u307f\u3092\u78ba\u304b\u3081\u308b"' || return 1
  board_page_fault fault-center small-sheets "the center of the picture is" 'pass' 'document.querySelectorAll("[data-scene=\"0\"] > g").forEach(g => g.setAttribute("transform", "translate(140 0)"));' || return 1
  board_page_fault fault-frame limit-reason "px from its frame, under 24" 'pass' 'document.querySelector("[data-wb-item=\"formula\"] text").setAttribute("x", 860);'
}

the_board_check_measures_text_size_after_the_camera() {
  board_page_fault small-whole large-sheet "px on screen, under 28" 'pass' 'document.querySelectorAll("[data-wb-text=\"text\"]").forEach(e => { e.dataset.wbSize = 50; e.style.fontSize = "50px"; });' || return 1
  grep -q '^scene 4 .* px on screen, under 28' "$WORK/small-whole.check" || { why="the small text was not reported in the whole view"; return 1; }
  board_page_fault small-part small-sheets "px on screen, under 30" 'pass' 'document.querySelectorAll("[data-wb-text=\"text\"]").forEach(e => { e.dataset.wbSize = 28; e.style.fontSize = "28px"; });'
}

the_board_check_finds_a_camera_move_after_an_erase_and_a_turn_without_the_whole_view() {
  board_page_fault move-after-wipe small-sheets "the camera moves between an erase and the next drawing" 'plan[1]["steps"].insert(0, {"do": "camera", "to": "part", "ms": 1400})' || return 1
  board_page_fault turn-unseen large-sheet "the page turns without a view of everything drawn" 'plan[3]["steps"][1]["ms"] = 2000' || return 1
  board_page_fault left-over small-sheets "something drawn is left after the erase" 'pass' 'const ink = document.querySelector("[data-scene=\"0\"] text").cloneNode(true); ink.style.opacity = 1; const seek = MX.seek; MX.seek = (t, play) => { seek(t, play); if (t > MX_SCRIPT.plan[1].start) { const g = document.querySelector("[data-scene=\"0\"]"); g.style.display = ""; g.querySelector("text").style.opacity = 1; } };'
}

the_board_check_finds_text_and_icons_cut_by_the_edge() {
  board_page_fault cut-view large-sheet "is cut by the edge of the view" 'plan[1]["steps"][3]["view"] = {"x": 1500, "y": 0, "w": 2112, "h": 1188}' || return 1
  grep -Eq '^scene 2 .*-icon is cut|^scene 2 .*the text .* is cut' "$WORK/cut-view.check" || { why="the cut part was not named in its scene"; return 1; }
}

the_board_check_finds_a_heading_with_a_comma_or_a_full_stop() {
  board_fault heading-comma small-sheets "holds a comma or a full stop" 'scenes[0]["data"]["heading"] = "\u501f\u308a\u308b\u524d\u306b\u3001\u7528\u610f\u3059\u308b\u7269"' || return 1
  board_fault heading-stop small-sheets "holds a comma or a full stop" 'scenes[1]["data"]["heading"] = "\u4fc2\u306b\u6e21\u3059\u3002"'
}

the_board_check_finds_forbidden_marks_and_avoided_words_only() {
  board_fault word-mark small-sheets "holds the mark" 'scenes[0]["data"]["things"][0]["text"] = "\u5229\u7528\u30fb\u30ab\u30fc\u30c9"' || return 1
  board_fault word-avoided small-sheets "which the script avoids" 'script["avoidWords"] = ["\u5229\u7528\u30ab\u30fc\u30c9"]' || return 1
  board_page small-sheets || return 1
  python3 "$WHITEBOARD_CHECK" "$WORK/board-small-sheets.html" > "$WORK/word-free.check" 2>&1 || { why="a word the script does not list was reported: $(head -2 "$WORK/word-free.check")"; return 1; }
}

the_whiteboard_reference_states_each_board_rule_with_its_reason() {
  python3 - "$SKILL_DIR/references/whiteboard.md" "$SKILL_DIR/references/whiteboard.ja.md" <<'PY' || { why="the references miss a board section, a rule, or a reason"; return 1; }
import re, sys
def tables(path, head, columns):
    text = open(path, encoding="utf-8").read()
    part = text[text.index("\n## " + head):]
    part = part[:part.index("\n## ", 5)] if "\n## " in part[5:] else part
    sections = re.split(r"\n### ", part)[1:]
    out = []
    for section in sections:
        rows = [line for line in section.splitlines() if line.startswith("| ")]
        assert rows and rows[0] == columns, (path, section[:60])
        cells = [[cell.strip() for cell in re.split(r"(?<!\\)\|", row)[1:-1]] for row in rows[1:]]
        assert cells and all(len(c) == 2 and all(c) for c in cells), (path, section[:60])
        out.append(len(cells))
    return out
english = tables(sys.argv[1], "Boards", "| Rule | Why |")
japanese = tables(sys.argv[2], "\u677f\u306e\u5f62", "| \u6c7a\u307e\u308a | \u306a\u305c |")
assert english == japanese and len(english) == 7, (english, japanese)
text = open(sys.argv[1], encoding="utf-8").read()
for word in ("92 x 190", "3840 x 2160", "28 px", "1.4 s", "4 s", "120 px", "48 px", "`chapterDoor`", "`steps`", "`split`", "`compare`", "`grid`", "`formula`", "`reason`"):
    assert word in text, word
PY
}

the_skill_chooses_the_sheets_first_and_shows_stills() {
  python3 - "$SKILL_DIR/SKILL.md" <<'PY' || { why="SKILL.md misses the order of work for boards"; return 1; }
import sys
text = open(sys.argv[1]).read()
need = ["choose small or large sheets for the whole video", "capture.py\" views", "Do not export a video before the user has seen every still", "follow it with a `reason` scene"]
missing = [part for part in need if part not in text]
raise SystemExit("missing: %s" % missing if missing else 0)
PY
}

the_board_samples_pass_the_whiteboard_check() {
  local sample
  for sample in small-sheets large-sheet limit-reason; do
    board_page "$sample" || return 1
    python3 "$WHITEBOARD_CHECK" "$WORK/board-$sample.html" > "$WORK/$sample.check" 2>&1 || { why="$sample: $(head -3 "$WORK/$sample.check" | tr '\n' ' ')"; return 1; }
    grep -q '^findings: 0$' "$WORK/$sample.check" || { why="$sample did not report zero findings"; return 1; }
  done
}

the_layout_pair_shows_the_rules_kept_and_broken() {
  board_page layout-kept && board_page layout-broken || return 1
  python3 "$WHITEBOARD_CHECK" "$WORK/board-layout-kept.html" > "$WORK/kept.check" 2>&1 || { why="the sample that keeps the rules: $(head -3 "$WORK/kept.check" | tr '\n' ' ')"; return 1; }
  board_check_names broken "$WORK/board-layout-broken.html" "holds a comma or a full stop" || return 1
  grep -q '^scene 1 .*the heading' "$WORK/broken.check" && grep -q '^scene 2 .*the shaft' "$WORK/broken.check" \
    && grep -q '^scene 3 .*overlap' "$WORK/broken.check" || { why="a broken rule was not reported in its scene: $(head -5 "$WORK/broken.check" | tr '\n' ' ')"; return 1; }
}

check "a script with boards builds and plays" a_script_with_boards_builds_and_plays
check "build refuses coordinates on a board" build_refuses_coordinates_on_a_board
check "build refuses boards mixed with patterns" build_refuses_boards_mixed_with_patterns
check "a small sheet is wiped and redrawn without a camera move" a_small_sheet_is_wiped_and_redrawn_without_a_camera_move
check "one eraser of a fixed size wipes row by row" one_eraser_of_a_fixed_size_wipes_row_by_row
check "a large sheet keeps what was drawn while the camera moves" a_large_sheet_keeps_what_was_drawn_while_the_camera_moves
check "a link is drawn after a small pull-back" a_link_is_drawn_after_a_small_pull_back
check "the whole view is held and the page turns" the_whole_view_is_held_and_the_page_turns
check "build refuses a large sheet that does not end in its whole view" build_refuses_a_large_sheet_that_does_not_end_in_its_whole_view
check "build refuses a link to an unknown thing" build_refuses_a_link_to_an_unknown_thing
check "the parts of a sheet follow their arrangement" the_parts_of_a_sheet_follow_their_arrangement
check "build refuses a formula without its reason" build_refuses_a_formula_without_its_reason
check "the engine draws every named line icon stroke by stroke" the_engine_draws_every_named_line_icon_stroke_by_stroke
check "build refuses an unknown icon and takes the script's own" build_refuses_an_unknown_icon_and_takes_the_scripts_own
check "chapterDoor draws the teal heading, gold underline, and gold question" chapter_door_draws_the_teal_heading_gold_underline_and_gold_question
check "the board check finds layout faults" the_board_check_finds_layout_faults
check "the board check measures text size after the camera" the_board_check_measures_text_size_after_the_camera
check "the board check finds a camera move after an erase and a turn without the whole view" the_board_check_finds_a_camera_move_after_an_erase_and_a_turn_without_the_whole_view
check "the board check finds text and icons cut by the edge" the_board_check_finds_text_and_icons_cut_by_the_edge
check "the board check finds a heading with a comma or a full stop" the_board_check_finds_a_heading_with_a_comma_or_a_full_stop
check "the board check finds forbidden marks and avoided words only" the_board_check_finds_forbidden_marks_and_avoided_words_only
check "the whiteboard reference states each board rule with its reason" the_whiteboard_reference_states_each_board_rule_with_its_reason
check "the skill chooses the sheets first and shows stills" the_skill_chooses_the_sheets_first_and_shows_stills
check "the board samples pass the whiteboard check" the_board_samples_pass_the_whiteboard_check
check "the layout pair shows the rules kept and broken" the_layout_pair_shows_the_rules_kept_and_broken
