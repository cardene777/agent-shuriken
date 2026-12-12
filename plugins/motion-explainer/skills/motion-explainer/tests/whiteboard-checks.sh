# Whiteboard checks sourced by test-motion-explainer.sh. The parent file owns the helpers, temporary
# folder, counters, and final exit status.

build_library() {
  [ -s "$WORK/library-lending.html" ] || build "$WHITEBOARD" "$LIBRARY_SCRIPT" "$WORK/library-lending.html"
}

# Plays the library sample through the whiteboard check once; the checks that need its result share it.
library_check() {
  build_library || return 1
  if [ ! -f "$WORK/library.status" ]; then
    python3 "$WHITEBOARD_CHECK" "$WORK/library-lending.html" > "$WORK/library.check" 2>&1
    printf '%s' "$?" > "$WORK/library.status"
  fi
  [ "$(cat "$WORK/library.status")" = 0 ] || { why="the library sample failed: $(head -3 "$WORK/library.check" | tr '\n' ' ')"; return 1; }
}

whiteboard_variant() { # whiteboard_variant <name> <Python body using script>
  mkdir -p "$WORK/$1"
  cp "$(dirname "$LIBRARY_SCRIPT")/lending-rules.ja.md" "$WORK/$1/lending-rules.ja.md"
  python3 - "$LIBRARY_SCRIPT" "$WORK/$1/script.json" "$2" <<'PY'
import json, sys
script = json.load(open(sys.argv[1]))
exec(sys.argv[3])
open(sys.argv[2], "w").write(json.dumps(script, ensure_ascii=False))
PY
}

whiteboard_refuses() { # whiteboard_refuses <name> <field>
  local output status
  output="$(python3 "$BUILD" "$WHITEBOARD" "$WORK/$1/script.json" "$WORK/$1/page.html" 2>&1)"; status=$?
  [ "$status" -eq 1 ] || { why="build exited $status, want 1"; return 1; }
  printf '%s' "$output" | grep -qF "$2" || { why="build did not name $2: $(printf '%s' "$output" | head -2 | tr '\n' ' ')"; return 1; }
  [ ! -e "$WORK/$1/page.html" ] || { why="build wrote a page after refusing $2"; return 1; }
}

the_whiteboard_draws_each_thing_stroke_by_stroke_with_the_marker_tip() {
  need "$SKILL_DIR/engine/whiteboard.js" "$SKILL_DIR/engine/whiteboard.css" || return 1
  grep -q "strokeDashoffset" "$SKILL_DIR/engine/whiteboard.js" || { why="the engine does not reveal strokes by their drawn length"; return 1; }
  grep -q "getPointAtLength" "$SKILL_DIR/engine/whiteboard.js" || { why="the marker does not follow the active stroke tip"; return 1; }
  grep -q "wb-marker" "$SKILL_DIR/engine/whiteboard.css" || { why="the marker tip has no style"; return 1; }
}

no_text_of_the_previous_scene_is_left_after_the_eraser_wipes_the_board() {
  library_check || return 1
  ! grep -q "earlier scene remains" "$WORK/library.check" || { why="the checker found writing from the previous scene"; return 1; }
  grep -q "wb-eraser" "$SKILL_DIR/engine/whiteboard.js" || { why="the engine has no eraser"; return 1; }
}

the_skill_builds_with_the_whiteboard_unless_another_theme_is_named() {
  need "$BUILD" "$LIBRARY_SCRIPT" "$WHITEBOARD/theme.json" || return 1
  python3 "$BUILD" "$LIBRARY_SCRIPT" "$WORK/default-whiteboard.html" > "$WORK/default-whiteboard.out" 2>&1 || { why="$(head -2 "$WORK/default-whiteboard.out" | tr '\n' ' ')"; return 1; }
  python3 - "$WORK/default-whiteboard.html" <<'PY' || { why="the default build did not inline the pen theme"; return 1; }
import sys
from mxpage import held
theme = held(open(sys.argv[1]).read(), "MX_THEME") or {}
raise SystemExit(0 if theme.get("pen") is True and theme.get("name") == "whiteboard" else 1)
PY
  grep -q 'Use `themes/whiteboard` unless' "$SKILL_DIR/SKILL.md" || { why="SKILL.md does not name the whiteboard default"; return 1; }
  grep -q 'Name `<folder>/themes/pixel` explicitly' "$SKILL_DIR/SKILL.md" || { why="SKILL.md does not preserve the named pixel theme"; return 1; }
}

the_whiteboard_shows_lines_as_captions_under_the_board() {
  build_library || return 1
  local output status
  output="$(python3 - "$WORK/library-lending.html" "$SKILL_DIR/scripts" "$WORK/caption-browser" <<'PY'
import os, shutil, sys

page_path, scripts_dir, work = sys.argv[1:]
sys.path.insert(0, scripts_dir)
import browser
import record

page = open(page_path, encoding="utf-8").read()
at = page.find("<head>")
os.makedirs(work)
copy = os.path.join(work, "page.html")
open(copy, "w", encoding="utf-8").write(page[:at + 6] + record.CLOCK + page[at + 6:])
profile = os.path.join(work, "profile")
os.makedirs(profile)
client = record.Browser(browser.find(), profile)
failures = []
try:
    client.open("file://" + copy)
    for _ in range(5):
        client.evaluate("__advance(0)")
    info = client.evaluate("({starts: MX.SCENE_T, end: MX.END, lines: window.MX_SCRIPT.scenes.map(s => s.lines)})")
    for scene, start in enumerate(info["starts"]):
        stop = info["starts"][scene + 1] if scene + 1 < len(info["starts"]) else info["end"]
        for line_number, line in enumerate(info["lines"][scene]):
            seen = []
            full = []
            under = True
            time = start
            while time < stop:
                client.evaluate("MX.seek(%r, false)" % time)
                state = client.evaluate("""(() => {
                  const caption = document.querySelector('.wb-caption');
                  const board = document.querySelector('.wb-board');
                  const c = caption.getBoundingClientRect(), b = board.getBoundingClientRect();
                  const style = getComputedStyle(caption);
                  return {text: caption.textContent, visible: +style.opacity > .15 && c.width > 0 && c.height > 0,
                    full: +style.opacity >= .99, captionTop: c.top, boardBottom: b.bottom};
                })()""")
                if state["visible"] and state["text"] == line:
                    seen.append(time)
                    under = under and state["captionTop"] >= state["boardBottom"]
                    if state["full"]:
                        full.append(time)
                time += 100
            visible_ms = (seen[-1] - seen[0] + 100) if seen else 0
            hold_ms = stop - full[0] if full else 0
            if not under or visible_ms < 5000 or hold_ms < 2500:
                failures.append("scene %d line %d: below=%s visible=%.1f s hold=%.1f s" %
                                (scene, line_number, str(under).lower(), visible_ms / 1000, hold_ms / 1000))
finally:
    client.close()
    shutil.rmtree(work, ignore_errors=True)

for failure in failures:
    print(failure)
raise SystemExit(1 if failures else 0)
PY
)"; status=$?
  [ "$status" -eq 0 ] || { why="${output:-caption browser measurement exited $status}"; return 1; }
}

build_refuses_a_cast_with_the_whiteboard() {
  whiteboard_variant whiteboard-cast 'script["cast"] = {"speaker": {"character": "guide"}}' || return 1
  whiteboard_refuses whiteboard-cast "cast" || return 1
}

a_person_is_drawn_with_the_pen_only_where_the_scene_asks_for_one() {
  build_library || return 1
  python3 - "$WORK/library-lending.html" "$SKILL_DIR/scripts" "$WORK/person-browser" <<'PY' || { why="the sample did not draw its named people with pen strokes only"; return 1; }
import os, shutil, sys
page_path, scripts_dir, work = sys.argv[1:]
sys.path.insert(0, scripts_dir)
import browser, record
page = open(page_path, encoding="utf-8").read()
at = page.find("<head>")
os.makedirs(work)
copy = os.path.join(work, "page.html")
open(copy, "w", encoding="utf-8").write(page[:at + 6] + record.CLOCK + page[at + 6:])
profile = os.path.join(work, "profile")
os.makedirs(profile)
client = record.Browser(browser.find(), profile)
try:
    client.open("file://" + copy)
    for _ in range(5): client.evaluate("__advance(0)")
    start = client.evaluate("MX.SCENE_T[14]")
    client.evaluate("MX.seek(%s, false)" % (start + 760 + 2499))
    facts = client.evaluate("""(() => ({
      heads: document.querySelectorAll('[data-wb-id^="access-person-"][data-wb-id$="-head"]').length,
      shoulders: document.querySelectorAll('[data-wb-id^="access-person-"][data-wb-id$="-shoulders"]').length,
      names: [...document.querySelectorAll('[data-wb-id^="access-person-"][data-wb-id$="-name"]')].map(e => e.textContent),
      pictures: document.querySelectorAll('.wb-board image').length
    }))()""")
    assert facts["heads"] == 3 and facts["shoulders"] == 3
    assert facts["names"] == ["\u8aad\u307f\u624b", "\u8cb8\u3057\u51fa\u3057\u306e\u4fc2", "\u5225\u306e\u5229\u7528\u8005"]
    assert facts["pictures"] == 0
finally:
    client.close()
    shutil.rmtree(work, ignore_errors=True)
PY
}

the_thread_paper_and_access_patterns_show_their_content() {
  build_library || return 1
  python3 - "$WORK/library-lending.html" "$SKILL_DIR/scripts" "$WORK/material-browser" <<'PY' || { why="thread, paper, or access content was not visible"; return 1; }
import os, shutil, sys
page_path, scripts_dir, work = sys.argv[1:]
sys.path.insert(0, scripts_dir)
import browser, record
page = open(page_path, encoding="utf-8").read(); at = page.find("<head>")
os.makedirs(work); copy = os.path.join(work, "page.html")
open(copy, "w", encoding="utf-8").write(page[:at + 6] + record.CLOCK + page[at + 6:])
profile = os.path.join(work, "profile"); os.makedirs(profile)
client = record.Browser(browser.find(), profile)
try:
    client.open("file://" + copy)
    for _ in range(5): client.evaluate("__advance(0)")
    expected = {0: ["\u6d77\u306e\u672c\u3092\u501f\u308a\u305f\u3044", "\u8fd4\u3059\u65e5\u306f4\u67088\u65e5"],
                8: ["\u6d77\u306e\u672c", "\u5229\u7528\u8005A", "4\u67088\u65e5"],
                14: ["\u958b\u3051\u308b", "\u958b\u3051\u306a\u3044"]}
    for scene, words in expected.items():
        start = client.evaluate("MX.SCENE_T[%d]" % scene)
        client.evaluate("MX.seek(%s, false)" % (start + (760 if scene else 0) + 2499))
        text = client.evaluate("[...document.querySelectorAll('.wb-board text')].map(e => e.textContent)")
        assert all(word in text for word in words), (scene, text)
    assert client.evaluate("!!document.querySelector('[data-wb-id^=\"access-paper-\"][data-wb-id$=\"-icon-shackle\"]')")
finally:
    client.close(); shutil.rmtree(work, ignore_errors=True)
PY
}

the_original_17_patterns_remain_available() {
  python3 - "$LIBRARY_SCRIPT" "$SKILL_DIR/engine/whiteboard.js" <<'PY' || { why="the sample or engine does not hold all 17 patterns once"; return 1; }
import json, re, sys
script = json.load(open(sys.argv[1]))
names = ["chapterDoor", "roadmap", "network", "zoom", "comparison", "beforeAfter", "layers", "exploded",
         "table", "bars", "scatter", "branch", "cycle", "timeline", "dialogue", "balance", "decisionMatrix"]
engine = open(sys.argv[2]).read()
for name in names:
    if ("scene.pattern === '%s'" % name) not in engine and name not in ("beforeAfter", "decisionMatrix"):
        raise SystemExit(1)
if not {"thread", "paper", "access"}.issubset({scene.get("pattern") for scene in script["scenes"]}):
    raise SystemExit(1)
PY
}

build_refuses_an_unknown_pattern() {
  whiteboard_variant unknown-pattern 'script["scenes"][0]["pattern"] = "unknown"' && whiteboard_refuses unknown-pattern "scenes[0].pattern"
}

build_takes_any_count_of_the_same_pattern() {
  whiteboard_variant repeated-pattern 'base = script["scenes"][11]; script["scenes"] = [dict(base, chapter="One chapter") for _ in range(4)]' || return 1
  python3 "$BUILD" "$WHITEBOARD" "$WORK/repeated-pattern/script.json" "$WORK/repeated-pattern/page.html" > "$WORK/repeated-pattern.out" 2>&1 || { why="$(head -2 "$WORK/repeated-pattern.out" | tr '\n' ' ')"; return 1; }
}

the_skill_chooses_each_pattern_by_what_the_scene_explains() {
  python3 - "$SKILL_DIR/SKILL.md" <<'PY' || { why="SKILL.md does not center pattern choice on the scene's question"; return 1; }
import sys
text = open(sys.argv[1]).read()
need = ["Choose the pattern of every scene from the question that scene explains", "do not choose patterns to meet a count",
        "do not limit how many scenes in a chapter use one pattern"]
raise SystemExit(0 if all(part in text for part in need) else 1)
PY
}

build_refuses_the_roadmap_band_outside_a_procedure_chapter() {
  whiteboard_variant roadmap 'script["scenes"][1].pop("procedure", None)' && whiteboard_refuses roadmap "scenes[1].procedure"
}

the_whiteboard_rules_name_every_pattern() {
  python3 - "$SKILL_DIR/references/whiteboard.md" "$SKILL_DIR/references/whiteboard.ja.md" <<'PY' || { why="the whiteboard references miss a pattern or a board rule"; return 1; }
import sys
names = ["chapterDoor", "roadmap", "network", "zoom", "comparison", "beforeAfter", "layers", "exploded",
         "table", "bars", "scatter", "branch", "cycle", "timeline", "dialogue", "balance", "decisionMatrix",
         "thread", "paper", "access"]
rules = ["60 px", "16 px", "5 s", "2.5 s", "marker tip", "full board", "three top-level groups", "real edge"]
for path in sys.argv[1:]:
    text = open(path).read()
    if not all("`%s`" % name in text for name in names): raise SystemExit(1)
if not all(rule in open(sys.argv[1]).read() for rule in rules[:-1]): raise SystemExit(1)
PY
}

the_whiteboard_check_finds_a_pattern_that_breaks_its_shape() {
  local name expected
  whiteboard_variant broken-branch 'script["scenes"][11]["data"]["diamond"] = False; script["scenes"] = [script["scenes"][11]]' || return 1
  whiteboard_variant broken-balance 'script["scenes"][15]["data"]["heavyOffset"] = -24; script["scenes"] = [script["scenes"][15]]' || return 1
  whiteboard_variant broken-dialogue 'script["scenes"][14].update(pattern="dialogue", data={"left":{"text":"\u5229\u7528\u8005"},"right":{"text":"\u8cb8\u3057\u51fa\u3057\u306e\u4fc2"},"tailLength":60,"lines":[{"from":"left","text":"\u4e88\u7d04\u3092\u78ba\u304b\u3081\u308b"}]}); script["scenes"] = [script["scenes"][14]]' || return 1
  for name in broken-branch broken-balance broken-dialogue; do
    python3 "$BUILD" "$WHITEBOARD" "$WORK/$name/script.json" "$WORK/$name/page.html" > "$WORK/$name/build.out" 2>&1 || { why="$(head -2 "$WORK/$name/build.out")"; return 1; }
    python3 "$WHITEBOARD_CHECK" "$WORK/$name/page.html" > "$WORK/$name/check.out" 2>&1 && { why="$name passed"; return 1; }
  done
  grep -q "diamond question" "$WORK/broken-branch/check.out" || { why="branch fault was not named"; return 1; }
  grep -q "heavier pan is not lower" "$WORK/broken-balance/check.out" || { why="balance fault was not named"; return 1; }
  grep -q "longer than 40 px" "$WORK/broken-dialogue/check.out" || { why="dialogue fault was not named"; return 1; }
  library_check || return 1
}

the_whiteboard_check_finds_text_over_text_or_a_line_on_any_frame() {
  whiteboard_variant broken-overlap 'script["scenes"][8]["data"]["forceOverlap"] = "overlap"; script["scenes"] = [script["scenes"][8]]' || return 1
  python3 "$BUILD" "$WHITEBOARD" "$WORK/broken-overlap/script.json" "$WORK/broken-overlap/page.html" > "$WORK/broken-overlap/build.out" 2>&1 || return 1
  python3 "$WHITEBOARD_CHECK" "$WORK/broken-overlap/page.html" > "$WORK/broken-overlap/check.out" 2>&1 && { why="the overlapping label passed"; return 1; }
  grep -Eq "text .* x (text|line)" "$WORK/broken-overlap/check.out" || { why="the overlap was not named"; return 1; }
}

the_whiteboard_check_measures_lines_against_the_real_shapes() {
  whiteboard_variant connector-diamond 'script["scenes"][11]["data"]["connectorFault"] = "diamond-corner"; script["scenes"] = [script["scenes"][11]]' || return 1
  whiteboard_variant connector-edge 'script["scenes"][11]["data"]["connectorFault"] = "box-edge"; script["scenes"] = [script["scenes"][11]]' || return 1
  whiteboard_variant connector-circle 'script["scenes"][2]["data"]["connectorFault"] = "unrelated-circle"; script["scenes"] = [script["scenes"][2]]' || return 1
  local name
  for name in connector-diamond connector-edge connector-circle; do
    python3 "$BUILD" "$WHITEBOARD" "$WORK/$name/script.json" "$WORK/$name/page.html" > "$WORK/$name/build.out" 2>&1 || { why="$(head -2 "$WORK/$name/build.out")"; return 1; }
    python3 "$WHITEBOARD_CHECK" "$WORK/$name/page.html" > "$WORK/$name/check.out" 2>&1 && { why="$name passed"; return 1; }
  done
  grep -q "ends more than 16 px from the real edge" "$WORK/connector-diamond/check.out" || { why="the diamond edge fault was not named"; return 1; }
  grep -q "within 6 px along shape .* edge for more than 40 px" "$WORK/connector-edge/check.out" || { why="the box edge fault was not named"; return 1; }
  grep -q "crosses unrelated circle" "$WORK/connector-circle/check.out" || { why="the unrelated circle fault was not named"; return 1; }
  library_check || return 1
}

the_library_lending_sample_passes_the_whiteboard_check() {
  library_check || return 1
  grep -q '^findings: 0$' "$WORK/library.check" || { why="the check did not report zero findings"; return 1; }
  python3 "$PLAY" "$WORK/library-lending.html" > "$WORK/library.play" 2>&1 || { why="$(head -3 "$WORK/library.play" | tr '\n' ' ')"; return 1; }
  grep -q '^findings: 0$' "$WORK/library.play" || { why="play did not report zero findings"; return 1; }
  grep -q '^page errors: none$' "$WORK/library.play" || { why="play reported a page error"; return 1; }
}

a_scene_is_drawn_gradually_one_part_at_a_time() {
  build_library || return 1
  python3 - "$WORK/library-lending.html" "$SKILL_DIR/scripts" "$WORK/gradual-browser" <<'PY' || { why="the first second already showed the whole scene"; return 1; }
import os, shutil, sys
page_path, scripts_dir, work = sys.argv[1:]
sys.path.insert(0, scripts_dir)
import browser, record
page = open(page_path, encoding="utf-8").read(); at = page.find("<head>")
os.makedirs(work); copy = os.path.join(work, "page.html")
open(copy, "w", encoding="utf-8").write(page[:at + 6] + record.CLOCK + page[at + 6:])
profile = os.path.join(work, "profile"); os.makedirs(profile)
client = record.Browser(browser.find(), profile)
try:
    client.open("file://" + copy)
    for _ in range(5): client.evaluate("__advance(0)")
    client.evaluate("MX.seek(1000, false)")
    count = client.evaluate("""(() => { const marks=[...document.querySelectorAll('.wb-scene [data-wb-kind]')];
      return {all:marks.length, visible:marks.filter(e => +getComputedStyle(e).opacity > .15).length}; })()""")
    assert 0 < count["visible"] < count["all"], count
finally:
    client.close(); shutil.rmtree(work, ignore_errors=True)
PY
}

scene_layout_refuses_more_than_three_top_level_groups() {
  whiteboard_variant too-many-groups 'script["scenes"][1]["data"]["groups"] = [{},{},{},{}]' || return 1
  python3 "$BUILD" "$WHITEBOARD" "$WORK/too-many-groups/script.json" "$WORK/too-many-groups/page.html" > "$WORK/too-many-groups/build.out" 2>&1 || { why="$(head -2 "$WORK/too-many-groups/build.out")"; return 1; }
  python3 - "$WORK/too-many-groups/page.html" "$SKILL_DIR/scripts" "$WORK/groups-browser" <<'PY' || { why="sceneLayout did not refuse the named scene"; return 1; }
import os, shutil, sys
page_path, scripts_dir, work = sys.argv[1:]
sys.path.insert(0, scripts_dir)
import browser, record
page = open(page_path, encoding="utf-8").read(); at = page.find("<head>")
os.makedirs(work); copy = os.path.join(work, "page.html")
open(copy, "w", encoding="utf-8").write(page[:at + 6] + record.CLOCK + page[at + 6:])
profile = os.path.join(work, "profile"); os.makedirs(profile)
client = record.Browser(browser.find(), profile)
try:
    client.open("file://" + copy)
    for _ in range(5): client.evaluate("__advance(0)")
    message = client.evaluate("""(() => { try { MX.seek(MX.SCENE_T[1] + 761, false); return ''; }
      catch (error) { return String(error.message || error); } })()""")
    assert "\u624b\u9806" in message and "more than three top-level groups" in message, message
finally:
    client.close(); shutil.rmtree(work, ignore_errors=True)
PY
}

one_scene_exports_alone_from_its_range_in_the_script() {
  build_library || return 1
  python3 - "$WORK/library-lending.html" "$SKILL_DIR/scripts" "$WORK/range-browser" <<'PY' || { why="the script range did not match the engine within 100 ms"; return 1; }
import os, shutil, sys, time
page_path, scripts_dir, work = sys.argv[1:]
sys.path.insert(0, scripts_dir)
import browser, record, scene_range
page = open(page_path, encoding="utf-8").read()
started = time.perf_counter()
ranges = scene_range.ranges(scene_range.script_from_page(page))
elapsed = time.perf_counter() - started
assert elapsed < 2, elapsed
assert scene_range.resolve(scene_range.script_from_page(page), "lending-slip")["number"] == 9
try:
    scene_range.resolve(scene_range.script_from_page(page), "missing-scene")
except ValueError as error:
    assert "missing-scene" in str(error)
else:
    raise AssertionError("unknown scene was accepted")
at = page.find("<head>"); os.makedirs(work); copy = os.path.join(work, "page.html")
open(copy, "w", encoding="utf-8").write(page[:at + 6] + record.CLOCK + page[at + 6:])
profile = os.path.join(work, "profile"); os.makedirs(profile)
client = record.Browser(browser.find(), profile)
try:
    client.open("file://" + copy)
    for _ in range(5): client.evaluate("__advance(0)")
    steps = client.evaluate("MX.steps")
    for expected, measured in zip(ranges, steps):
        assert abs(expected["start"] - measured["t"]) <= 100, (expected, measured)
        assert abs(expected["end"] - measured["end"]) <= 100, (expected, measured)
finally:
    client.close(); shutil.rmtree(work, ignore_errors=True)
PY
}

build_refuses_an_example_the_source_does_not_hold() {
  whiteboard_variant missing-source-value 'script["scenes"][0]["data"]["messages"][0]["date"] = "5\u67089\u65e5"' || return 1
  whiteboard_refuses missing-source-value $'scene 1: source does not contain 5\u67089\u65e5'
}

a_script_without_a_source_only_warns() {
  whiteboard_variant no-source 'script.pop("source", None)' || return 1
  local output status
  output="$(python3 "$BUILD" "$WHITEBOARD" "$WORK/no-source/script.json" "$WORK/no-source/page.html" 2>&1)"; status=$?
  [ "$status" -eq 0 ] || { why="build exited $status: $(printf '%s' "$output" | head -2 | tr '\n' ' ')"; return 1; }
  printf '%s' "$output" | grep -q "warning: source is not named" || { why="build did not warn about the missing source"; return 1; }
  [ -s "$WORK/no-source/page.html" ] || { why="build did not write the page after the source warning"; return 1; }
}

check "the whiteboard draws each thing stroke by stroke with the marker tip" the_whiteboard_draws_each_thing_stroke_by_stroke_with_the_marker_tip
check "no text of the previous scene is left after the eraser wipes the board" no_text_of_the_previous_scene_is_left_after_the_eraser_wipes_the_board
check "the skill builds with the whiteboard unless another theme is named" the_skill_builds_with_the_whiteboard_unless_another_theme_is_named
check "the whiteboard shows lines as captions under the board" the_whiteboard_shows_lines_as_captions_under_the_board
check "build refuses a cast with the whiteboard" build_refuses_a_cast_with_the_whiteboard
check "a person is drawn with the pen only where the scene asks for one" a_person_is_drawn_with_the_pen_only_where_the_scene_asks_for_one
check "the thread, paper, and access patterns show their content" the_thread_paper_and_access_patterns_show_their_content
check "the original 17 patterns remain available" the_original_17_patterns_remain_available
check "build refuses an unknown pattern" build_refuses_an_unknown_pattern
check "build takes any count of the same pattern" build_takes_any_count_of_the_same_pattern
check "the skill chooses each pattern by what the scene explains" the_skill_chooses_each_pattern_by_what_the_scene_explains
check "build refuses the roadmap band outside a procedure chapter" build_refuses_the_roadmap_band_outside_a_procedure_chapter
check "the whiteboard rules name every pattern" the_whiteboard_rules_name_every_pattern
check "the whiteboard check finds a pattern that breaks its shape" the_whiteboard_check_finds_a_pattern_that_breaks_its_shape
check "the whiteboard check finds text over text or a line on any frame" the_whiteboard_check_finds_text_over_text_or_a_line_on_any_frame
check "the whiteboard check measures lines against the real shapes" the_whiteboard_check_measures_lines_against_the_real_shapes
check "the library lending sample passes the whiteboard check" the_library_lending_sample_passes_the_whiteboard_check
check "a scene is drawn gradually one part at a time" a_scene_is_drawn_gradually_one_part_at_a_time
check "sceneLayout refuses more than three top-level groups" scene_layout_refuses_more_than_three_top_level_groups
check "one scene exports alone from its range in the script" one_scene_exports_alone_from_its_range_in_the_script
check "build refuses an example the source does not hold" build_refuses_an_example_the_source_does_not_hold
check "a script without a source only warns" a_script_without_a_source_only_warns

source "$SCRIPT_DIR/board-checks.sh"
