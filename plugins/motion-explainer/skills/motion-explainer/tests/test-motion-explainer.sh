#!/bin/bash
# Tests for motion-explainer: a theme folder (colors, characters and their faces, pictures) and a script
# (cast, objects, scenes of beats, figures) become one offline HTML page with a video and figures under it.
#
# What is checked:
#   1. build.py reads a theme folder from outside the plugin, refuses a broken script or unsafe art and
#      names the field, and stops with how to install uv when uv is missing. The page loads nothing from
#      the network and puts the video before the figures.
#   2. The default theme casts seven characters with eight faces each, and the art comes only from the
#      theme and the script. A character on the right is mirrored, the engine draws the rim of a character
#      to suit the background, and the cast stands with their tops at one height.
#   3. In a headless browser: actors and objects never overlap, chart lines come from layout offsets, a
#      holder hangs and stands its items on its anchor line, a screen zooms to a rect of a taller page, a
#      beat fires its effect while a jump fires none, a click the page makes leaves the video playing, a
#      hidden frame waits at its start, the play button shows its state as an icon, the video plays once,
#      pauses, and replays, the row
#      under it plays, seeks, marks steps, shows the time, changes speed, and accepts keys, reduced motion
#      shows each scene at its end and fires no effect, a phone width has no sideways scroll and a readable
#      line, the page reads in light and dark, and the figures draw from the script's objects.
#   4. capture.py saves scene frames and a sheet and prints the errors of the page, and both examples build
#      with the default theme.
#   5. record.py writes a 1920x1080 MP4 at 30 fps without the bar of steps or the pause badge, and stops
#      with how to install ffmpeg when ffmpeg is missing; the build keeps faces at the width the MP4 shows
#      them and pictures of a script up to 4800 pixels, keeps every face within 30 dB of its theme picture,
#      and holds at most half the face bytes of 2.0.1 in the redelivery page. The smaller faces are released
#      as motion-explainer 2.0.2, the fixed play button is released as motion-explainer 2.0.3, and the
#      plain words rules are released as motion-explainer 2.0.4, the whole stamp is released as 2.0.5, and
#      a fly can land at a point on its target picture in motion-explainer 2.1.0, and a flying picture keeps
#      its center while its data URI decodes in motion-explainer 2.1.1, and tilt ends a flying picture turned
#      in motion-explainer 2.2.0.
#   6. references/ describes every field and beat action, SKILL.md walks the steps, keeps lines short,
#      keeps code off the screen, writes for readers new to the field, and names no absolute path to
#      another repository or a home folder in the plugin.
#   7. The Sakuga VFX files are bundled unmodified with their license and pin, and a page holds only the
#      controls its script uses. A scene draws labeled arrows whose labels stand beside the line and leave
#      with their scene, the things center on the frame, and the pixel cast stands about 140 pixels tall.
#      The controls react to the beats and reset on a jump back, a leaving bar stops drawing, a whole stamp
#      sits past a card's clipped round corner and leaves with its scene, a new speaker's bubble does not
#      slide, a thing that leaves fades out first, a number keeps its unit on its line, and the play check
#      reports overlaps while a page plays and finds none while both examples play.
#   8. The picture of every box of a flow or compare figure fits inside the box at the largest size that
#      keeps its shape, and a screen picture still covers its box from the top.
#   9. A page in Japanese breaks all its text between phrases, so a playing bubble keeps a word on one
#      line, and a phrase longer than the bubble still wraps inside it; a page in English keeps its
#      breaks between words.
#  10. The badge of a paused video sits small at the bottom right of the frame, so at no pause of the probe
#      video or the redelivery example does it cover a picture or a name tag of the cast, a thing, or the
#      bubble.
#  11. The picture and the buttons of a card sit in its middle at the size the script gives them, while its
#      title, text, and checks start at its left edge, and a button in a row keeps the place of its row.
#  12. An arrow is an outlined line whose white dots flow toward its head, its line ends inside the head, and
#      its label stays clear of the outline. A script with chapters bar shows nothing at the top of the
#      frame, the time bar marks its chapters, the chosen tab keeps its words in line, build refuses another
#      value, and a marked row of Sakuga checks holds its box and the box's shadow.
#
# The browser cases open a copy of a built page with a probe script added. The probe drives window.MX and
# writes what it saw into <pre id="mx-probe">, which `browser.py dump` prints. Animation frames do not run
# on the browser's virtual time, so the copy runs them on timers.
# Exit 0 when every case passes, 1 when any fails (the failing cases are listed).
set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILL_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PLUGIN="$(cd "$SKILL_DIR/../.." && pwd)"
BUILD="$SKILL_DIR/scripts/build.py"
CAPTURE="$SKILL_DIR/scripts/capture.py"
RECORD="$SKILL_DIR/scripts/record.py"
SCHEMA="$SKILL_DIR/scripts/schema.py"
BROWSER="$SKILL_DIR/scripts/browser.py"
ENGINE="$SKILL_DIR/engine"
PIXEL="$SKILL_DIR/themes/pixel"
CACHE_SCRIPT="$PLUGIN/examples/cache/script.json"
REDELIVERY_SCRIPT="$PLUGIN/examples/redelivery/script.json"
RANK_SCRIPT="$PLUGIN/examples/rank-fusion/script.json"
CORE_DIR="$SKILL_DIR/vendor/sakuga-vfx"
export PYTHONDONTWRITEBYTECODE=1

WORK="$(mktemp -d "${TMPDIR:-/tmp}/motion-explainer-test.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
OUT_THEME="$WORK/outside/theme"
OUT_SCRIPT="$WORK/outside/script"

PASS=0
FAIL=0
FAILED=()
why=""

# MX_ONLY, when set, is an extended regular expression; only the checks whose names match it run, so a
# change to one example can be checked without the whole suite.
check() {
  local name="$1" fn="$2"
  why=""
  if [ -n "${MX_ONLY:-}" ] && ! printf '%s\n' "$name" | grep -Eq "$MX_ONLY"; then return 0; fi
  if "$fn"; then
    echo "  PASS: $name"; PASS=$((PASS + 1))
  else
    echo "  FAIL: $name${why:+ ($why)}"; FAIL=$((FAIL + 1)); FAILED+=("$name")
  fi
}

need() {  # need <file>...: fails naming the first file that is missing
  local f
  for f in "$@"; do
    [ -e "$f" ] || { why="there is no ${f#"$PLUGIN"/}"; return 1; }
  done
}

# A helper module for the judging scripts: reads the theme and the script a built page holds.
mkdir -p "$WORK/lib"
cat > "$WORK/lib/mxpage.py" <<'PY'
import json

def held(page, name):
    """The JSON value the page assigns to window.<name>, or None."""
    key = "window.%s = " % name
    i = page.find(key)
    if i < 0:
        return None
    return json.JSONDecoder().raw_decode(page, i + len(key))[0]
PY
export PYTHONPATH="$WORK/lib"

# --- the outside theme and the probe script ---------------------------------------------------------

# make_outside: writes a theme folder and a script folder outside the plugin. Their pictures have known
# shapes, so the checks know where the engine must put things; expect.json holds those places.
make_outside() {
  [ -s "$OUT_SCRIPT/script.json" ] && return 0
  mkdir -p "$OUT_THEME/faces" "$OUT_SCRIPT"
  python3 - "$OUT_THEME" "$OUT_SCRIPT" <<'PY'
import json, os, struct, sys, zlib
theme_dir, script_dir = sys.argv[1], sys.argv[2]

def png(path, w, h, rects):
    """A PNG with a transparent background and opaque rectangles (x0, y0, x1, y1, rgba), later on top."""
    rows = [bytearray(w * 4) for _ in range(h)]
    for x0, y0, x1, y1, c in rects:
        for y in range(y0, y1):
            rows[y][x0 * 4:x1 * 4] = bytes(c) * (x1 - x0)
    raw = b"".join(b"\x00" + bytes(r) for r in rows)
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
                + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b""))

ink = (28, 26, 24, 255)
faces = {}
for n, body in enumerate(("robot", "android", "guide", "drone")):
    faces[body] = {"default": "wait", "faces": {}}
    for m, face in enumerate(("wait", "explain", "surprised", "cheer")):
        name = "faces/%s-%s.png" % (body, face)
        png(os.path.join(theme_dir, name), 120, 160, [(20, 10, 100, 160, (40 + 50 * n, 90 + 40 * m, 120, 255)), (40, 40, 80, 60, ink)])
        faces[body]["faces"][face] = name
# A rail: two posts and a bar. Its visible box is x 20..380, y 40..190, and it hangs things at y 48.
png(os.path.join(theme_dir, "rail.png"), 400, 200, [(20, 40, 40, 190, ink), (360, 40, 380, 190, ink), (20, 40, 380, 56, ink)])
json.dump({"anchors": {"hang": [200, 48]}}, open(os.path.join(theme_dir, "rail.json"), "w"))
# A folder in two layers cut by one box (x 20..280, y 20..230): things stand on y 150, and the front
# layer covers y 120 and below.
png(os.path.join(theme_dir, "folder-back.png"), 300, 240, [(20, 20, 280, 230, (200, 160, 90, 255))])
png(os.path.join(theme_dir, "folder-front.png"), 300, 240, [(20, 120, 280, 230, (230, 190, 110, 255))])
json.dump({"anchors": {"rim": [150, 150]}}, open(os.path.join(theme_dir, "folder-back.json"), "w"))
# A tag (visible box 80 x 100) in two colors, one for each state.
png(os.path.join(theme_dir, "tag.png"), 100, 140, [(10, 20, 90, 120, (15, 118, 110, 255))])
png(os.path.join(theme_dir, "tag2.png"), 100, 140, [(10, 20, 90, 120, (224, 96, 74, 255))])
colors = {"ink": "#1c1a18", "sub": "#6b625a", "line": "#e2d8cc", "paper": "#ffffff", "bg": "#f6f1ea",
          "panel": "#efe6da", "slotLine": "#d3c2aa", "primary": "#123456", "primary2": "#0d2740",
          "primarySoft": "#dbe6f0", "accent": "#aa3300", "accent2": "#882800", "accentSoft": "#f7e2d8",
          "yellow": "#f2c14e", "yellowSoft": "#fdf0c8", "ok": "#3f9a6f", "okSoft": "#e1f2e9", "edge": "#0d2740"}
theme = {"name": "probe", "font": "system-ui, sans-serif", "colors": colors, "floorY": 474,
         "characterScale": 1, "characters": faces,
         "images": {"rail": {"file": "rail.png", "px": 800}, "folder-back": {"file": "folder-back.png", "px": 600, "group": "folder"},
                    "folder-front": {"file": "folder-front.png", "px": 600, "group": "folder"},
                    "tag": {"file": "tag.png", "px": 200}, "tag2": {"file": "tag2.png", "px": 200}}}
json.dump(theme, open(os.path.join(theme_dir, "theme.json"), "w"), indent=1)

# A page twice as tall as it is wide, and a small drawing of the script's own.
png(os.path.join(script_dir, "tall.png"), 400, 1000, [(0, 0, 400, 1000, (250, 250, 250, 255)), (40, 620, 160, 670, (15, 118, 110, 255))])
png(os.path.join(script_dir, "fly.png"), 240, 480, [(0, 0, 240, 480, (100, 150, 210, 255))])
open(os.path.join(script_dir, "art.svg"), "w").write(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><rect x="6" y="6" width="88" height="68" rx="10" fill="#fdf8ee" stroke="#22303c" stroke-width="5"/></svg>\n')
tags = lambda *ids: [{"id": i, "image": "tag", "label": i.upper(), "hidden": True} for i in ids]
script = {
    "lang": "en", "title": "Probe", "subtitle": "Every kind of object",
    "cast": {"a": {"character": "robot", "label": "A"}, "b": {"character": "android", "label": "B"}},
    "images": {"tall": {"file": "tall.png", "px": 1200}, "fly": {"file": "fly.png", "px": 480}, "art": {"file": "art.svg"}},
    "objects": {
        "chart": {"type": "nodes", "levels": [[{"id": "top", "image": "tag", "label": "Top"}], tags("c1", "c2", "c3")]},
        "rail": {"type": "holder", "back": "rail", "anchor": "hang", "width": 420,
                 "items": [{"id": "t1", "image": "tag", "x": 0.3, "label": "T1"}, {"id": "t2", "image": "tag", "x": 0.7, "label": "T2"}]},
        "folder": {"type": "holder", "back": "folder-back", "front": "folder-front", "anchor": "rim", "stand": True, "width": 320,
                   "items": [{"id": "f1", "image": "tag", "x": 0.5, "label": "F1"}]},
        "page": {"type": "screen", "image": "tall", "address": "probe", "width": 620, "view": 0.6,
                 "marks": {"m": {"rect": [0.1, 0.62, 0.3, 0.05]}}},
        "box": {"type": "prop", "image": "tag", "states": {"open": "tag2"}, "label": "Box", "width": 140},
        "note": {"type": "card", "title": "Note", "width": 240, "parts": [{"type": "text", "text": "A short note."}]},
        "pic": {"type": "prop", "image": "art", "label": "Art", "width": 110},
    },
    "scenes": [
        {"chapter": "One", "cast": ["a", {"id": "b", "side": "right"}], "objects": ["chart"], "beats": [
            {"do": "say", "who": "a", "text": "Here is the chart.", "face": "explain"},
            {"do": "show", "target": "chart.c1", "fx": {"word": "pon"}},
            {"do": "show", "target": "chart.c2"},
            {"do": "show", "target": "chart.c3"},
            {"do": "say", "who": "b", "text": "Three of them.", "face": "cheer"}]},
        {"chapter": "Two", "cast": ["a"], "objects": ["rail"], "beats": [{"do": "say", "who": "a", "text": "Tags hang here."}]},
        {"chapter": "Two", "cast": ["a"], "objects": ["folder"], "beats": [{"do": "say", "who": "a", "text": "A tag stands here."}]},
        {"chapter": "Three", "cast": ["a"], "objects": ["page"], "beats": [
            {"do": "say", "who": "a", "text": "Look lower on the page."},
            {"do": "show", "target": "page.m"},
            {"do": "focus", "target": "page", "mark": "m"},
            {"do": "tap", "target": "page.m", "fx": {"burst": 40, "word": "don"}}]},
        {"chapter": "Four", "cast": ["a", {"id": "b", "side": "right"}], "objects": ["box", "note", "pic"], "beats": [
            {"do": "swap", "target": "box", "state": "open"},
            {"do": "say", "who": "b", "text": "It opened.", "face": "surprised", "fx": {"word": "kachi"}}]},
    ],
    "figures": [
        {"kind": "still", "question": "What does the chart hold?", "answer": "One top and three below it.", "scene": 0,
         "labels": {"chart": "The chart", "a": "The speaker"}},
        {"kind": "flow", "question": "How does the box change?", "answer": "It opens.",
         "steps": [{"target": "box", "text": "Closed"}, {"target": "box", "state": "open", "text": "Open"}, {"target": "chart.c1", "text": "Shown"}]},
        {"kind": "compare", "question": "Which is which?", "answer": "A box opens and a tag hangs.",
         "sides": [{"title": "Box", "target": "box", "points": ["Opens"]}, {"title": "Tag", "target": "rail.t1", "points": ["Hangs"]}]},
        {"kind": "table", "question": "What is shown where?", "answer": "Each scene shows one thing.",
         "columns": ["Scene", "Object"], "rows": [["One", "Chart"], ["Two", "Rail"], ["Three", "Page"]]},
    ],
}
json.dump(script, open(os.path.join(script_dir, "script.json"), "w"), indent=1)
# Where things must land, as fractions of the holder picture after it is cut to its visible box.
json.dump({"hang": (48 - 40) / 150, "rim": (150 - 20) / 210}, open(os.path.join(script_dir, "expect.json"), "w"))
PY
}

# build <theme-dir> <script> <page>: builds the page once; later calls reuse it.
build() {
  [ -s "$3" ] && return 0
  need "$BUILD" || return 1
  python3 "$BUILD" "$1" "$2" "$3" > "$3.out" 2>&1 || { why="build exited $?: $(head -3 "$3.out" | tr '\n' ' ')"; return 1; }
}

build_probe() { make_outside && build "$OUT_THEME" "$OUT_SCRIPT/script.json" "$WORK/probe.html"; }

# js <name>: saves the probe body read from standard input as $WORK/<name>.js. The body runs 800 ms after
# the page loads and fills `out`; it can use wait(ms), video (the .mx element), and box(e) ([x, y, w, h]
# in the 896 x 504 frame of the video).
js() { cat > "$WORK/$1.js"; }

# probe_js <page> <name> <width> [browser options]: opens a copy of the page with the probe $WORK/<name>.js
# added and saves what it reports, with the errors of the page, to $WORK/<name>.json.
probe_js() {
  local page="$1" name="$2" width="$3"; shift 3
  python3 - "$page" "$WORK/$name.js" "$WORK/$name.html" <<'PY' || { why="the page has no <head> or </body> to add the probe to"; return 1; }
import sys
page, body, out = open(sys.argv[1]).read(), open(sys.argv[2]).read(), sys.argv[3]
head = ("<script>window.__errors = []; addEventListener('error', e => __errors.push(String(e.message || e)));"
        " addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));"
        " window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 16);"
        " window.cancelAnimationFrame = id => clearTimeout(id);</script>")
tail = ("<pre id=\"mx-probe\"></pre><script>(async () => { const out = {};"
        " const wait = ms => new Promise(r => setTimeout(r, ms));"
        " const video = document.querySelector('#me-player .mx'); const cv = video && video.querySelector('.cv');"
        " const box = e => { const c = cv.getBoundingClientRect(), r = e.getBoundingClientRect(), k = c.width / 896;"
        " return [(r.left - c.left) / k, (r.top - c.top) / k, r.width / k, r.height / k]; };"
        " try { await wait(800);\n" + body + "\n} catch (e) { out.thrown = String(e && e.stack || e); }"
        " out.errors = window.__errors; document.getElementById('mx-probe').textContent = JSON.stringify(out); })();</script>")
i, j = page.find("<head>"), page.rfind("</body>")
if i < 0 or j < 0:
    sys.exit(1)
open(out, "w").write(page[:i + 6] + head + page[i + 6:j] + tail + page[j:])
PY
  python3 "$BROWSER" dump "file://$WORK/$name.html" --size "${width}x900" "$@" > "$WORK/$name.dom" 2> "$WORK/$name.err" || { why="no browser: $(head -1 "$WORK/$name.err")"; return 1; }
  python3 - "$WORK/$name.dom" "$WORK/$name.json" <<'PY' || { why="the probe reported nothing"; return 1; }
import html, re, sys
m = re.search(r'<pre id="mx-probe">(.*?)</pre>', open(sys.argv[1]).read(), re.S)
if not m or not m.group(1).strip():
    sys.exit(1)
open(sys.argv[2], "w").write(html.unescape(m.group(1)))
PY
}

# judge <name> <python>: runs the judging code on $WORK/<name>.json (as `got`, with its page errors
# refused first); what it prints becomes the reason when it fails.
judge() {
  why="$(python3 - "$WORK/$1.json" "$2" "$OUT_SCRIPT/expect.json" <<'PY'
import json, os, sys
got = json.load(open(sys.argv[1]))
expect = json.load(open(sys.argv[3])) if os.path.exists(sys.argv[3]) else {}
if got.get("thrown"):
    print("the probe threw: %s" % got["thrown"][:200]); sys.exit(1)
if got.get("errors"):
    print("the page reported errors: %s" % got["errors"][:3]); sys.exit(1)
exec(sys.argv[2])
PY
)" || return 1
  why=""
}

# --- 1. build ----------------------------------------------------------------------------------------

build_reads_a_theme_folder_from_outside_the_plugin() {
  build_probe || return 1
  python3 - "$WORK/probe.html" <<'PY' || { why="the page does not hold the colors and characters of the outside theme"; return 1; }
import sys
from mxpage import held
page = open(sys.argv[1]).read()
theme = held(page, "MX_THEME") or {}
ok = theme.get("colors", {}).get("primary") == "#123456"
# The page holds only the characters the probe script casts.
ok = ok and set(theme.get("characters", {})) == {"robot", "android"}
sys.exit(0 if ok else 1)
PY
  [ $? -eq 0 ] || return 1
  js outside <<'JS'
out.actors = video.querySelectorAll('.actor[data-actor]').length;
out.objects = video.querySelectorAll('.obj[data-object]').length;
JS
  probe_js "$WORK/probe.html" outside 1000 || return 1
  judge outside '
if got["actors"] != 2 or got["objects"] != 7:
    print("the video built %d actors and %d objects, want 2 and 7" % (got["actors"], got["objects"])); sys.exit(1)
'
}

# script_variant <name> <python on s>: a copy of the probe script folder with its script changed.
script_variant() {
  make_outside || return 1
  rm -rf "$WORK/$1"; cp -R "$OUT_SCRIPT" "$WORK/$1"
  python3 - "$WORK/$1/script.json" "$2" <<'PY'
import json, sys
s = json.load(open(sys.argv[1]))
exec(sys.argv[2])
open(sys.argv[1], "w").write(json.dumps(s, ensure_ascii=False))
PY
}

build_refuses() {  # build_refuses <variant> <field that must be named>
  local out status
  out="$(python3 "$BUILD" "$OUT_THEME" "$WORK/$1/script.json" "$WORK/$1/page.html" 2>&1)"; status=$?
  [ "$status" -eq 1 ] || { why="build exited $status for $2"; return 1; }
  printf '%s' "$out" | grep -qF "$2" || { why="build did not name $2: $(printf '%s' "$out" | head -2 | tr '\n' ' ')"; return 1; }
  [ ! -e "$WORK/$1/page.html" ] || { why="build wrote a page for $2"; return 1; }
}

build_refuses_a_broken_script_and_names_the_field() {
  need "$BUILD" || return 1
  build_probe || return 1
  script_variant type 's["objects"]["note"]["type"] = "blob"' && build_refuses type "objects.note.type" || return 1
  script_variant character 's["cast"]["a"]["character"] = "nobody"' && build_refuses character "cast.a.character" || return 1
  script_variant face 's["scenes"][0]["beats"][0]["face"] = "dance"' && build_refuses face "scenes[0].beats[0].face" || return 1
  script_variant image 's["objects"]["box"]["image"] = "missing"' && build_refuses image "objects.box.image" || return 1
  script_variant action 's["scenes"][0]["beats"][1]["do"] = "explode"' && build_refuses action "scenes[0].beats[1].do" || return 1
}

build_without_uv_says_how_to_install_it() {
  need "$BUILD" || return 1
  make_outside || return 1
  local real status
  real="$(python3 -c 'import os, sys; print(os.path.realpath(sys.executable))')"
  mkdir -p "$WORK/nouv"; ln -sf "$real" "$WORK/nouv/python3"
  PATH="$WORK/nouv" "$WORK/nouv/python3" "$BUILD" "$OUT_THEME" "$OUT_SCRIPT/script.json" "$WORK/nouv/page.html" > "$WORK/nouv.out" 2>&1; status=$?
  [ "$status" -ne 0 ] || { why="build ended with 0 without uv"; return 1; }
  [ ! -e "$WORK/nouv/page.html" ] || { why="build wrote a page without uv"; return 1; }
  grep -qi "install uv" "$WORK/nouv.out" || { why="build did not say how to install uv: $(head -2 "$WORK/nouv.out" | tr '\n' ' ')"; return 1; }
}

# --- 2. theme and art --------------------------------------------------------------------------------

# The seven characters of the default theme and the eight faces each of them holds.
PIXEL_CAST="guide glasses engineer fox owl robot adventurer"
PIXEL_FACES="wait explain surprised cheer think trouble agree present"

the_default_theme_casts_seven_characters_with_eight_faces_each() {
  need "$PIXEL/theme.json" "$BUILD" || return 1
  why="$(python3 - "$PIXEL" "$PIXEL_CAST" "$PIXEL_FACES" <<'PY'
import json, os, struct, sys
folder, cast, faces = sys.argv[1], set(sys.argv[2].split()), set(sys.argv[3].split())
theme = json.load(open(os.path.join(folder, "theme.json")))
chars = theme.get("characters", {})
if set(chars) != cast:
    print("the characters are %s" % sorted(chars)); sys.exit(1)
for cid, ch in chars.items():
    if set(ch.get("faces", {})) != faces:
        print("%s has the faces %s" % (cid, sorted(ch.get("faces", {})))); sys.exit(1)
    for face, name in ch["faces"].items():
        raw = open(os.path.join(folder, name), "rb").read()
        color = struct.unpack(">IIBB", raw[16:26])[3] if raw[:8] == b"\x89PNG\r\n\x1a\n" else None
        if color != 6 and not (color == 3 and b"tRNS" in raw):
            print("%s of %s is not a PNG with transparency" % (face, cid)); sys.exit(1)
PY
)" || return 1
  mkdir -p "$WORK/seven"
  # One scene per face and half of the cast: every member says one line with that face.
  python3 - "$WORK/seven/script.json" "$PIXEL_CAST" "$PIXEL_FACES" <<'PY'
import json, sys
cast, faces = sys.argv[2].split(), sys.argv[3].split()
scenes = []
for face in faces:
    for group in (cast[:4], cast[4:]):
        scenes.append({"face": face, "cast": [c if i % 2 == 0 else {"id": c, "side": "right"} for i, c in enumerate(group)],
                       "beats": [{"do": "say", "who": c, "text": "I take a pose.", "face": face} for c in group]})
want = [{"face": s.pop("face"), "cast": [c if isinstance(c, str) else c["id"] for c in s["cast"]]} for s in scenes]
json.dump({"lang": "en", "title": "Seven", "cast": {c: {"character": c, "label": c} for c in cast}, "objects": {},
           "scenes": scenes}, open(sys.argv[1], "w"))
json.dump(want, open(sys.argv[1] + ".want", "w"))
PY
  build "$PIXEL" "$WORK/seven/script.json" "$WORK/seven.html" || return 1
  { printf 'const want = %s;\n' "$(cat "$WORK/seven/script.json.want")"; cat <<'JS'; } | js seven
const th = window.MX_THEME;
out.wrong = [];
for (let i = 0; i < MX.SCENE_T.length; i++) {
  MX.seek((MX.SCENE_T[i + 1] ?? MX.END) - 1, false);
  for (const id of want[i].cast) {
    const img = video.querySelector(`.actor[data-actor="${id}"] img`);
    if (!img || img.getAttribute('src') !== th.images[th.characters[id].faces[want[i].face]]) out.wrong.push(`${id} in scene ${i} does not show ${want[i].face}`);
  }
}
JS
  probe_js "$WORK/seven.html" seven 1000 || return 1
  judge seven '
if got["wrong"]:
    print("; ".join(got["wrong"][:3])); sys.exit(1)
'
}

# mirrored <element>: whether the transforms from the element up to the video flip it left to right.
MIRRORED_JS='const mirrored = e => { let flip = false;
  for (let n = e; n && n !== video; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (cs.transform && cs.transform !== "none") { const m = new DOMMatrix(cs.transform); if (m.a * m.d - m.b * m.c < 0) flip = !flip; }
    if (cs.scale && cs.scale !== "none") { const p = cs.scale.split(" ").map(parseFloat); if (p[0] * (p.length > 1 ? p[1] : p[0]) < 0) flip = !flip; }
  }
  return flip; };'

a_character_on_the_right_faces_left_as_a_mirror_image() {
  build_probe || return 1
  # The first scene of the probe stands a on the left and b on the right, and ends on a line of b.
  { printf '%s\n' "$MIRRORED_JS"; cat <<'JS'; } | js mirror
MX.seek(MX.SCENE_T[1] - 1, false);
await wait(700);
const part = (id, sel) => video.querySelector(`.actor[data-actor="${id}"] ${sel}`), bubble = video.querySelector('.bubble');
out.left = mirrored(part('a', 'img'));
out.right = mirrored(part('b', 'img'));
out.labels = [mirrored(part('a', '.label')), mirrored(part('b', '.label'))];
out.bubble = { shown: !bubble.hasAttribute('data-off'), mirrored: mirrored(bubble.querySelector('p')) };
JS
  probe_js "$WORK/probe.html" mirror 1000 || return 1
  judge mirror '
if got["left"]:
    print("the character on the left is mirrored"); sys.exit(1)
if not got["right"]:
    print("the character on the right shows its picture as drawn, not mirrored"); sys.exit(1)
if any(got["labels"]):
    print("a name tag is mirrored: %s" % got["labels"]); sys.exit(1)
if not got["bubble"]["shown"] or got["bubble"]["mirrored"]:
    print("the bubble of the right character is %s" % got["bubble"]); sys.exit(1)
'
}

# rims <element>: the colors of the drop shadows the element and the parents up to the video draw.
RIMS_JS='const rims = e => { const found = [];
  for (let n = e; n && n !== video; n = n.parentElement)
    for (const m of getComputedStyle(n).filter.matchAll(/drop-shadow\((rgba?\([^)]*\))/g)) found.push(m[1]);
  return found; };'

the_engine_draws_the_rim_of_a_character_in_light_and_dark() {
  build_probe || return 1
  # The same theme on a dark background, the way a dark theme or a dark display stands the cast.
  rm -rf "$WORK/dark-theme"; cp -R "$OUT_THEME" "$WORK/dark-theme"
  python3 - "$WORK/dark-theme/theme.json" <<'PY'
import json, sys
t = json.load(open(sys.argv[1]))
t["colors"]["bg"] = "#1d2328"
json.dump(t, open(sys.argv[1], "w"))
PY
  build "$WORK/dark-theme" "$OUT_SCRIPT/script.json" "$WORK/probe-dark.html" || return 1
  { printf '%s\n' "$RIMS_JS"; cat <<'JS'; } | js rim
MX.seek(MX.SCENE_T[1] - 1, false);
await wait(700);
out.rims = ['a', 'b'].map(id => rims(video.querySelector(`.actor[data-actor="${id}"] img`)));
out.bg = getComputedStyle(video.querySelector('.bg')).backgroundColor;
JS
  cp "$WORK/rim.js" "$WORK/rim-dark.js"
  probe_js "$WORK/probe.html" rim 1000 || return 1
  probe_js "$WORK/probe-dark.html" rim-dark 1000 || return 1
  local rule='
import re
def lum(c):
    r, g, b = [float(x) / 255 for x in re.findall(r"[\d.]+", c)[:3]]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
if not all(got["rims"]):
    print("a character has no rim the engine draws: %s" % got["rims"]); sys.exit(1)
colors = {c for r in got["rims"] for c in r}
'
  judge rim "$rule"'
if colors != {"rgb(255, 255, 255)"}:
    print("the rim on the light background %s is %s, not white" % (got["bg"], sorted(colors))); sys.exit(1)
' || { why="light: $why"; return 1; }
  judge rim-dark "$rule"'
bad = sorted(c for c in colors if not lum(got["bg"]) < lum(c) < 1)
if bad:
    print("the rim on the dark background %s is %s, not a gray between it and white" % (got["bg"], bad)); sys.exit(1)
' || { why="dark: $why"; return 1; }
}

the_cast_stands_with_their_tops_at_one_height() {
  need "$PIXEL/theme.json" "$BUILD" || return 1
  mkdir -p "$WORK/tops"
  # Four scenes stand two characters each, one on each side, so every member of the cast stands once.
  python3 - "$WORK/tops/script.json" "$PIXEL_CAST" <<'PY'
import json, sys
cast = sys.argv[2].split()
pairs = [cast[0:2], cast[2:4], cast[4:6], [cast[6], cast[0]]]
json.dump({"lang": "en", "title": "Tops", "cast": {c: {"character": c, "label": c} for c in cast}, "objects": {},
           "scenes": [{"cast": [a, {"id": b, "side": "right"}], "beats": [{"do": "say", "who": a, "text": "We stand here."}]} for a, b in pairs]},
          open(sys.argv[1], "w"))
PY
  build "$PIXEL" "$WORK/tops/script.json" "$WORK/tops.html" || return 1
  js tops <<'JS'
out.tops = [];
for (let i = 0; i < MX.SCENE_T.length; i++) {
  MX.seek((MX.SCENE_T[i + 1] ?? MX.END) - 1, false);
  await wait(700);
  for (const e of video.querySelectorAll('.actor[data-actor]')) if (!e.hasAttribute('data-off')) out.tops.push([e.dataset.actor, i, box(e)[1]]);
}
JS
  probe_js "$WORK/tops.html" tops 1000 || return 1
  judge tops '
stood = {a for a, i, t in got["tops"]}
if stood != set("'"$PIXEL_CAST"'".split()):
    print("the scenes stood only %s" % sorted(stood)); sys.exit(1)
low, high = min(got["tops"], key=lambda r: r[2]), max(got["tops"], key=lambda r: r[2])
if high[2] - low[2] > 6:
    print("%s stands its top at %.1f and %s at %.1f" % (low[0], low[2], high[0], high[2])); sys.exit(1)
'
}

the_art_comes_only_from_the_theme_and_the_script() {
  need "$ENGINE/engine.js" "$ENGINE/engine.css" "$SKILL_DIR/templates/page.html" "$PIXEL/theme.json" "$CACHE_SCRIPT" "$REDELIVERY_SCRIPT" || return 1
  why="$(python3 - "$ENGINE" "$SKILL_DIR/templates" "$SKILL_DIR/scripts" <<'PY'
import os, re, sys
for folder in sys.argv[1:]:
    for name in sorted(os.listdir(folder)):
        path = os.path.join(folder, name)
        if not os.path.isfile(path):
            continue
        text = open(path, encoding="utf-8", errors="replace").read()
        if re.search(r"data:image/[a-z+]+;base64,[A-Za-z0-9+/=]{40}", text):
            print("%s holds a picture" % name); sys.exit(1)
        if re.search(r'<svg(?![^>]*class="ui")', text):
            print("%s holds a drawing that is not a player icon" % name); sys.exit(1)
PY
)" || return 1
  make_outside || return 1
  build "$PIXEL" "$CACHE_SCRIPT" "$WORK/cache-pixel.html" || return 1
  build "$PIXEL" "$REDELIVERY_SCRIPT" "$WORK/redelivery-pixel.html" || return 1
  build "$OUT_THEME" "$CACHE_SCRIPT" "$WORK/cache-outside.html" || return 1
  why="$(python3 - "$WORK/cache-pixel.html" "$WORK/redelivery-pixel.html" "$WORK/cache-outside.html" "$CACHE_SCRIPT" "$REDELIVERY_SCRIPT" <<'PY'
import base64, json, os, re, sys
uri = re.compile(r"data:image/[a-z+]+;base64,[A-Za-z0-9+/=]+")
def pictures(path):
    return set(uri.findall(open(path).read()))
def svgs(path):
    return [base64.b64decode(u.split(",", 1)[1]).decode("utf-8", "replace") for u in pictures(path) if u.startswith("data:image/svg+xml")]
def first_path(script_path):
    s = json.load(open(script_path))
    for spec in s.get("images", {}).values():
        if spec["file"].endswith(".svg"):
            m = re.search(r'\sd="([^"]{12,})"', open(os.path.join(os.path.dirname(script_path), spec["file"])).read())
            if m:
                return m.group(1)
    return None
cache_page, redelivery_page, outside_page = sys.argv[1:4]
mine_c, mine_r = first_path(sys.argv[4]), first_path(sys.argv[5])
if not mine_c or not mine_r:
    print("an example brings no SVG drawing of its own"); sys.exit(1)
in_c, in_r = "\n".join(svgs(cache_page)), "\n".join(svgs(redelivery_page))
if mine_c not in in_c or mine_r not in in_r:
    print("a page does not draw the art of its own script"); sys.exit(1)
if mine_c in in_r or mine_r in in_c:
    print("a page draws the art of the other script"); sys.exit(1)
# The same script built with two themes shares only the script's own pictures.
script_pictures = pictures(cache_page) & pictures(outside_page)
shared = {u for u in script_pictures if not u.startswith("data:image/svg+xml")}
if shared:
    print("%d pictures are the same with both themes" % len(shared)); sys.exit(1)
PY
)" || return 1
  why=""
}

# --- 3. in a headless browser ------------------------------------------------------------------------

actors_and_objects_never_overlap_in_any_scene() {
  build "$PIXEL" "$CACHE_SCRIPT" "$WORK/cache-pixel.html" || return 1
  build "$PIXEL" "$REDELIVERY_SCRIPT" "$WORK/redelivery-pixel.html" || return 1
  js overlap <<'JS'
const shown = e => !e.hasAttribute('data-off');
out.scenes = [];
for (let i = 0; i < MX.SCENE_T.length; i++) {
  const end = (MX.SCENE_T[i + 1] ?? MX.END) - 1, mid = Math.round((MX.SCENE_T[i] + end) / 2);
  for (const t of [mid, end]) {
    MX.seek(t, false);
    out.scenes.push({ scene: i, t,
      actors: [...video.querySelectorAll('.actor[data-actor]')].filter(shown).map(e => [e.dataset.actor, box(e)]),
      objects: [...video.querySelectorAll('.obj[data-object]')].filter(shown).map(e => [e.dataset.object, box(e)]) });
  }
}
JS
  local example
  for example in cache redelivery; do
    cp "$WORK/overlap.js" "$WORK/overlap-$example.js"
    probe_js "$WORK/$example-pixel.html" "overlap-$example" 1000 || return 1
    judge "overlap-$example" '
def cross(a, b):
    return min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]) > 1 and min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]) > 1
if not got["scenes"]:
    print("the video has no scenes"); sys.exit(1)
for s in got["scenes"]:
    things = [("actor", n, b) for n, b in s["actors"]] + [("object", n, b) for n, b in s["objects"]]
    for i, (ka, na, a) in enumerate(things):
        for kb, nb, b in things[i + 1:]:
            if cross(a, b):
                print("scene %d at %d ms: %s %s overlaps %s %s" % (s["scene"], s["t"], ka, na, kb, nb)); sys.exit(1)
' || { why="$example: $why"; return 1; }
  done
}

chart_lines_are_the_same_while_nodes_pop_in_and_at_rest() {
  build_probe || return 1
  js chart <<'JS'
const end0 = MX.SCENE_T[1] - 1;
MX.seek(end0, false);
const chart = video.querySelector('.obj[data-object="chart"]');
const lines = () => [...chart.querySelectorAll('svg.edges path.line')].filter(p => !p.hasAttribute('data-off')).map(p => p.getAttribute('d'));
out.rest = lines();
// A node popping in is scaled and moved by its animation; the lines must not follow that.
chart.querySelectorAll('.node').forEach(n => { n.style.transform = 'translate(17px, 23px) scale(.4)'; });
MX.seek(end0, false);
out.popping = lines();
JS
  probe_js "$WORK/probe.html" chart 1000 || return 1
  judge chart '
if len(got["rest"]) != 3 or not all(got["rest"]):
    print("the chart draws %d lines at rest, want 3" % len(got["rest"])); sys.exit(1)
if got["popping"] != got["rest"]:
    print("the lines move with the nodes while they pop in"); sys.exit(1)
'
}

a_node_on_screen_stays_in_place_when_its_chart_grows() {
  script_variant chart-grow '
s["objects"] = {"chart": {"type": "nodes", "edges": "tree", "levels": [[{"id": "top", "image": "tag", "label": "top"}], [{"id": "a", "image": "tag", "label": "a", "parent": "top", "hidden": True}, {"id": "b", "image": "tag", "label": "b", "parent": "top", "hidden": True}, {"id": "c", "image": "tag", "label": "c", "parent": "top", "hidden": True}]]}}
s["scenes"] = [{"chapter": "Grow", "cast": [], "objects": ["chart"], "beats": [{"do": "show", "target": "chart", "wait": 500}, {"do": "show", "target": "chart.a", "wait": 1500}]}]
s["figures"] = []
' || return 1
  build "$OUT_THEME" "$WORK/chart-grow/script.json" "$WORK/chart-grow/page.html" || return 1
  js chart-grow <<'JS' || return 1
const obj = video.querySelector('.obj[data-object="chart"]'), body = obj.querySelector('.nodes'), labelled = text => [...obj.querySelectorAll('.node')].find(node => node.querySelector('.nlabel').textContent.trim() === text);
const top = labelled('top').querySelector('.npic'), a = labelled('a');
// A seek resets the scene without transitions, so the samples and the watch start after it.
MX.seek(0, true);
const samples = [], sample = () => samples.push({top: box(top), width: box(body)[2]});
const timer = setInterval(sample, 10); sample();
let done = false;
// The watch runs right after the beat that shows a, before the next sample, so the last sample is the place before.
const observer = new MutationObserver(() => {
  if (done || a.hasAttribute('data-off')) return;
  done = true; clearInterval(timer); observer.disconnect();
  const last = samples.at(-1); out.before = last.top; out.beforeWidth = last.width; out.after = box(top);
  const animations = obj.getAnimations({subtree: true}); out.animations = animations.length;
  for (const animation of animations) animation.pause();
  for (const animation of animations) animation.currentTime = animation.effect.getComputedTiming().duration / 2;
  out.middle = box(top);
  for (const animation of animations) animation.finish();
  out.end = box(top); out.endWidth = box(body)[2];
});
observer.observe(a, {attributes: true, attributeFilter: ['data-off']});
const deadline = performance.now() + 6000; while (!done && performance.now() < deadline) await wait(10);
clearInterval(timer); observer.disconnect(); out.changed = done;
JS
  probe_js "$WORK/chart-grow/page.html" chart-grow 1000 || return 1
  judge chart-grow '
def center(b): return (b[0] + b[2] / 2, b[1] + b[3] / 2)
if not got["changed"]: print("the fixture did not show node a"); sys.exit(1)
if got["endWidth"] - got["beforeWidth"] < 100: print("the fixture chart does not grow"); sys.exit(1)
before, middle, end = map(center, (got["before"], got["middle"], got["end"]))
told = "the top picture centers are before (%.1f, %.1f), middle (%.1f, %.1f), end (%.1f, %.1f)" % (before + middle + end)
for axis in range(2):
    if abs(before[axis] - end[axis]) <= 1:
        if abs(middle[axis] - before[axis]) > 1: print(told); sys.exit(1)
    elif not min(before[axis], end[axis]) - 1 <= middle[axis] <= max(before[axis], end[axis]) + 1:
        print(told); sys.exit(1)
'
}

an_object_pushed_by_a_new_object_slides_to_its_new_place() {
  script_variant object-push '
s["objects"] = {"one": {"type": "prop", "image": "tag", "width": 120}, "two": {"type": "prop", "image": "tag", "width": 120}}
s["scenes"] = [{"chapter": "Push", "cast": [], "objects": ["one", "two"], "layout": [["one"]], "beats": [{"do": "show", "target": "one", "wait": 500}, {"do": "show", "target": "two", "wait": 1500}]}]
s["figures"] = []
' || return 1
  build "$OUT_THEME" "$WORK/object-push/script.json" "$WORK/object-push/page.html" || return 1
  js object-push <<'JS' || return 1
const one = video.querySelector('.obj[data-object="one"]'), picture = one.querySelector('.ppic');
// A seek resets the scene without transitions, so the place before and the watch start after it.
MX.seek(0, true);
const startLeft = one.style.left; out.before = box(picture);
let done = false;
// The watch runs right after the layout that makes room for two, before its slide has moved one.
const observer = new MutationObserver(() => {
  if (done || one.style.left === startLeft) return;
  done = true; observer.disconnect();
  const animations = one.getAnimations({subtree: true}); out.animations = animations.length;
  for (const animation of animations) animation.pause();
  for (const animation of animations) animation.currentTime = animation.effect.getComputedTiming().duration / 2;
  out.middle = box(picture);
  for (const animation of animations) animation.finish();
  out.end = box(picture);
});
observer.observe(one, {attributes: true, attributeFilter: ['style']});
const deadline = performance.now() + 6000; while (!done && performance.now() < deadline) await wait(10);
observer.disconnect(); out.moved = done;
JS
  probe_js "$WORK/object-push/page.html" object-push 1000 || return 1
  judge object-push '
def center(b): return (b[0] + b[2] / 2, b[1] + b[3] / 2)
if not got["moved"]: print("the fixture object does not move"); sys.exit(1)
before, middle, end = map(center, (got["before"], got["middle"], got["end"]))
if abs(end[0] - before[0]) < 30: print("the fixture object does not move"); sys.exit(1)
if not min(before[0], end[0]) + 5 < middle[0] < max(before[0], end[0]) - 5: print("the object centers are before %s, middle %s, end %s" % (before, middle, end)); sys.exit(1)
'
}

a_clamped_row_puts_the_child_nearest_its_parent_directly_under_it() {
  script_variant tree-clamped '
s["objects"] = {"tree": {"type":"nodes", "edges":"tree", "levels":[
  [{"id":"n1", "image":"tag", "label":"n1"}, {"id":"n2", "image":"tag", "label":"n2"}, {"id":"n3", "image":"tag", "label":"n3"}, {"id":"n4", "image":"tag", "label":"n4"}, {"id":"parent", "image":"tag", "label":"Parent node"}],
  [{"id":"c1", "image":"tag", "label":"c1", "parent":"parent"}, {"id":"c2", "image":"tag", "label":"c2", "parent":"parent"}, {"id":"c3", "image":"tag", "label":"c3", "parent":"parent"}]
]}}
s["scenes"] = [{"cast": [], "objects": ["tree"], "beats": [{"do":"show", "target":"tree"}]}]
s["figures"] = []
' || return 1
  build "$OUT_THEME" "$WORK/tree-clamped/script.json" "$WORK/tree-clamped/page.html" || return 1
  js tree-clamped <<'JS' || return 1
MX.seek(MX.END - 1, false);
const tree = video.querySelector('.obj[data-object="tree"]'), body = tree.querySelector('.nodes');
const node = label => [...tree.querySelectorAll('.node')].find(e => e.querySelector('.nlabel').textContent.trim() === label);
const picture = id => box(node(id).querySelector('.npic'));
const row = node('c1').parentElement, style = getComputedStyle(body), bodyBox = box(body);
out.parent = picture('Parent node'); out.c3 = picture('c3'); out.row = box(row);
const k = video.querySelector('.cv').getBoundingClientRect().width / 896;
out.inner = [bodyBox[0] + parseFloat(style.paddingLeft) / k, bodyBox[1] + parseFloat(style.paddingTop) / k, bodyBox[0] + bodyBox[2] - parseFloat(style.paddingRight) / k, bodyBox[1] + bodyBox[3] - parseFloat(style.paddingBottom) / k];
JS
  probe_js "$WORK/tree-clamped/page.html" tree-clamped 1000 || return 1
  judge tree-clamped '
parent, child, row, inner = got["parent"], got["c3"], got["row"], got["inner"]
centered_right = parent[0] + parent[2] / 2 + row[2] / 2
if centered_right <= inner[2] + .5:
    print("the fixture does not clamp the row"); sys.exit(1)
parent_center, child_center = parent[0] + parent[2] / 2, child[0] + child[2] / 2
if abs(child_center - parent_center) > .5:
    print("c3 center %.1f is not within 0.5 pixels of parent center %.1f" % (child_center, parent_center)); sys.exit(1)
if row[0] < inner[0] - .5 or row[1] < inner[1] - .5 or row[0] + row[2] > inner[2] + .5 or row[1] + row[3] > inner[3] + .5:
    print("row box %s is outside inner box %s" % (row, inner)); sys.exit(1)
'
}

a_row_that_fits_under_its_parent_is_centered_under_it() {
  script_variant tree-fits '
s["objects"] = {"tree": {"type":"nodes", "edges":"tree", "levels":[
  [{"id":"parent", "image":"tag", "label":"parent"}],
  [{"id":"c1", "image":"tag", "label":"c1", "parent":"parent"}, {"id":"c2", "image":"tag", "label":"c2", "parent":"parent"}, {"id":"c3", "image":"tag", "label":"c3", "parent":"parent"}]
]}}
s["scenes"] = [{"cast": [], "objects": ["tree"], "beats": [{"do":"show", "target":"tree"}]}]
s["figures"] = []
' || return 1
  build "$OUT_THEME" "$WORK/tree-fits/script.json" "$WORK/tree-fits/page.html" || return 1
  js tree-fits <<'JS' || return 1
MX.seek(MX.END - 1, false);
const tree = video.querySelector('.obj[data-object="tree"]');
const node = label => [...tree.querySelectorAll('.node')].find(e => e.querySelector('.nlabel').textContent.trim() === label);
out.parent = box(node('parent').querySelector('.npic'));
out.first = box(node('c1').querySelector('.npic')); out.last = box(node('c3').querySelector('.npic'));
JS
  probe_js "$WORK/tree-fits/page.html" tree-fits 1000 || return 1
  judge tree-fits '
parent, first, last = got["parent"], got["first"], got["last"]
row_center = ((first[0] + first[2] / 2) + (last[0] + last[2] / 2)) / 2
if abs(row_center - (parent[0] + parent[2] / 2)) > .5:
    print("the row that fits is not centered under its parent"); sys.exit(1)
'
}

a_holder_hangs_and_stands_its_items_on_the_anchor_line() {
  build_probe || return 1
  js holder <<'JS'
const shownImg = scope => [...scope.querySelectorAll('.hslot .npic img')].filter(i => i.style.opacity !== '0');
MX.seek(MX.SCENE_T[2] - 1, false);
const rail = video.querySelector('.obj[data-object="rail"]'), rs = rail.querySelector('.hstage').getBoundingClientRect();
out.hang = shownImg(rail).map(i => (i.getBoundingClientRect().top - rs.top) / rs.height);
MX.seek(MX.SCENE_T[3] - 1, false);
const folder = video.querySelector('.obj[data-object="folder"]'), stage = folder.querySelector('.hstage'), fs = stage.getBoundingClientRect();
const item = shownImg(folder)[0], ir = item.getBoundingClientRect();
out.stand = (ir.bottom - fs.top) / fs.height;
const front = stage.querySelector(':scope > .hf');
stage.querySelectorAll('img').forEach(i => { i.style.pointerEvents = 'auto'; });
out.frontOnTop = !!front && document.elementFromPoint(ir.left + ir.width / 2, ir.bottom - 3) === front;
JS
  probe_js "$WORK/probe.html" holder 1000 || return 1
  judge holder '
if len(got["hang"]) != 2 or any(abs(y - expect["hang"]) > 0.012 for y in got["hang"]):
    print("the hung tags start at %s of the rail, want %.3f" % (["%.3f" % y for y in got["hang"]], expect["hang"])); sys.exit(1)
if abs(got["stand"] - expect["rim"]) > 0.012:
    print("the standing tag ends at %.3f of the folder, want %.3f" % (got["stand"], expect["rim"])); sys.exit(1)
if not got["frontOnTop"]:
    print("the front of the folder does not cover the lower part of the standing tag"); sys.exit(1)
'
}

a_screen_zooms_to_a_rect_of_a_taller_page() {
  build_probe || return 1
  js screen <<'JS'
const r = e => e.getBoundingClientRect();
MX.seek(MX.SCENE_T[3] + 1, false);
const scr = video.querySelector('.obj[data-object="page"]'), vp = scr.querySelector('.vp'), shot = scr.querySelector('.shot');
out.top = { shotTop: r(shot).top - r(vp).top, shotH: r(shot).height, vpH: r(vp).height };
MX.seek(MX.SCENE_T[4] - 1, false);
const m = r(shot.querySelector('.mark')), v = r(vp);
out.focus = { inside: m.left >= v.left - 1 && m.right <= v.right + 1 && m.top >= v.top - 1 && m.bottom <= v.bottom + 1,
              fill: Math.max(m.width / v.width, m.height / v.height) };
JS
  probe_js "$WORK/probe.html" screen 1000 || return 1
  judge screen '
t, f = got["top"], got["focus"]
if abs(t["shotTop"]) > 1 or t["shotH"] < 1.5 * t["vpH"]:
    print("the window does not show the top of a taller page: %s" % t); sys.exit(1)
if not f["inside"] or f["fill"] < 0.75:
    print("the named rect does not fill the window: %s" % f); sys.exit(1)
'
}

a_beat_fires_its_effect_and_a_jump_fires_none() {
  build_probe || return 1
  js effects <<'JS'
const log = [], FX = window.SakugaFX;
for (const name of ['sfx', 'burst', 'shards', 'puff', 'kira', 'slash', 'ring']) {
  const f = FX[name];
  if (typeof f === 'function') FX[name] = function (...a) { log.push({ kind: name, word: name === 'sfx' ? a[0] : null }); return f.apply(this, a); };
}

MX.seek(0, true);
await wait(MX.END + 1500);
out.played = log.splice(0);
for (let i = 0; i < MX.SCENE_T.length; i++) { MX.seek((MX.SCENE_T[i + 1] ?? MX.END) - 1, false); await wait(1200); }
out.jumped = log.splice(0);
JS
  probe_js "$WORK/probe.html" effects 1000 || return 1
  judge effects '
words = sorted(f["word"] for f in got["played"] if f["kind"] == "sfx")
if words != ["don", "kachi", "pon"]:
    print("playing fired the words %s, want don, kachi, and pon" % words); sys.exit(1)
if not any(f["kind"] == "burst" for f in got["played"]):
    print("playing fired no burst"); sys.exit(1)
if got["jumped"]:
    print("jumping fired %s" % sorted({f["kind"] for f in got["jumped"]})); sys.exit(1)
'
}

# Fly probes time their readings from each element's appearance, because a fly can begin at a different video time on each page.
fly_at_page() {
  [ -s "$WORK/fly-at/page.html" ] && return 0
  script_variant fly-at '
s["objects"]["origin"] = {"type": "prop", "image": "tag", "width": 80}
s["objects"]["tall-a"] = {"type": "prop", "image": "tall", "label": "Tall A", "width": 90}
s["objects"]["tall-b"] = {"type": "prop", "image": "tall", "label": "Tall B", "width": 90}
s["objects"]["fly-nodes"] = {"type": "nodes", "levels": [[{"id": "node", "image": "tag", "label": "Node"}]]}
s["objects"]["fly-card"] = {"type": "card", "title": "Card", "parts": [{"type": "image", "id": "picture", "image": "tag", "width": 120, "height": 70}]}
s["scenes"] = [{"chapter": "Fly", "cast": [], "objects": ["origin", "tall-a", "tall-b", "fly-nodes", "fly-card"], "layout": [["origin", "tall-a", "tall-b"], ["fly-nodes", "fly-card"]], "beats": [{"do": "fly", "image": "tag", "from": "origin", "to": "tall-a"}, {"do": "fly", "image": "tag", "from": "origin", "to": "tall-b", "wait": 0}]}]
s["figures"] = []
' || return 1
  build "$OUT_THEME" "$WORK/fly-at/script.json" "$WORK/fly-at/page.html"
}

inject_fly_at() {
  local page="$1" points="$2"
  python3 - "$page" "$points" <<'PY'
import json, sys
p, points = sys.argv[1], json.loads(sys.argv[2])
page = open(p).read(); mark = "window.MX_SCRIPT = "; start = page.index(mark) + len(mark)
script, end = json.JSONDecoder().raw_decode(page[start:])
for beat, point in zip(script["scenes"][0]["beats"], points): beat["at"] = point
open(p, "w").write(page[:start] + json.dumps(script) + page[start + end:])
PY
}

inject_fly_tilt() {
  local page="$1" tilts="$2"
  python3 - "$page" "$tilts" <<'PY'
import json, sys
p, tilts = sys.argv[1], json.loads(sys.argv[2])
page = open(p).read(); mark = "window.MX_SCRIPT = "; start = page.index(mark) + len(mark)
script, end = json.JSONDecoder().raw_decode(page[start:])
for beat, tilt in zip(script["scenes"][0]["beats"], tilts): beat["tilt"] = tilt
open(p, "w").write(page[:start] + json.dumps(script) + page[start + end:])
PY
}

inject_fly_lift() {
  local page="$1" lifts="$2"
  python3 - "$page" "$lifts" <<'PY'
import json, sys
p, lifts = sys.argv[1], json.loads(sys.argv[2])
page = open(p).read(); mark = "window.MX_SCRIPT = "; start = page.index(mark) + len(mark)
script, end = json.JSONDecoder().raw_decode(page[start:])
for beat, lift in zip(script["scenes"][0]["beats"], lifts):
    if lift is not None: beat["lift"] = lift
open(p, "w").write(page[:start] + json.dumps(script) + page[start + end:])
PY
}

fly_tilt_page() {
  local name="$1"
  script_variant "$name" 's["objects"]["origin"] = {"type": "prop", "image": "tag", "width": 80}; s["objects"]["target-a"] = {"type": "prop", "image": "tag", "width": 80}; s["objects"]["target-b"] = {"type": "prop", "image": "tag", "width": 80}; s["scenes"] = [{"chapter": "Fly", "cast": [], "objects": ["origin", "target-a", "target-b"], "layout": [["origin", "target-a", "target-b"]], "beats": [{"do": "fly", "image": "tag", "from": "origin", "to": "target-a"}, {"do": "fly", "image": "tag", "from": "origin", "to": "target-b", "wait": 0}]}]; s["figures"] = []' || return 1
  build "$OUT_THEME" "$WORK/$name/script.json" "$WORK/$name/page.html"
}

ring_page() {
  [ -s "$WORK/ring/page.html" ] && return 0
  script_variant ring '
s["objects"] = {
    "small": {"type": "prop", "image": "tag", "width": 60},
    "large": {"type": "prop", "image": "tall", "width": 160},
    "ring-nodes": {"type": "nodes", "levels": [[{"id": "node", "image": "tag", "label": "Node"}, {"id": "blank", "label": "Blank"}]]},
}
s["scenes"] = [{"chapter": "Ring", "cast": [], "objects": ["small", "large", "ring-nodes"], "layout": [["small", "large", "ring-nodes"]], "beats": [{"do": "fx", "target": "small", "fx": {"ring": True}}, {"do": "fx", "target": "large", "fx": {"ring": True}, "wait": 900}, {"do": "fx", "target": "ring-nodes.node", "fx": {"ring": True}, "wait": 900}, {"do": "fx", "target": "ring-nodes.blank", "fx": {"ring": True}, "wait": 900}]}]
s["figures"] = []
' || return 1
  build "$OUT_THEME" "$WORK/ring/script.json" "$WORK/ring/page.html"
}

ring_starts_just_outside_the_picture_of_the_thing() {
  ring_page || return 1
  js ring-start <<'JS' || return 1
const flies = video.querySelector('.flies'), rings = [];
const observer = new MutationObserver(records => { for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('.ring')) rings.push({left: node.style.left, top: node.style.top, width: node.style.width, height: node.style.height}); });
observer.observe(flies, {childList: true});
MX.seek(0, true);
const deadline = performance.now() + 6000; while (rings.length < 3 && performance.now() < deadline) await wait(10);
observer.disconnect();
out.rings = rings;
out.pictures = [box(video.querySelector('.obj[data-object="small"] .ppic')), box(video.querySelector('.obj[data-object="large"] .ppic')), box(video.querySelector('.obj[data-object="ring-nodes"] .node .npic'))];
JS
  probe_js "$WORK/ring/page.html" ring-start 1000 || return 1
  judge ring-start '
if len(got["rings"]) < 3: print("the page added %d rings, want one around each of three pictures" % len(got["rings"])); sys.exit(1)
pictures = got["pictures"]
if pictures[1][2] - pictures[0][2] < 40: print("the small and large pictures differ by %.1f pixels, want at least 40" % (pictures[1][2] - pictures[0][2])); sys.exit(1)
for ring, picture in zip(got["rings"][:3], pictures):
    left, top, width, height = (float(ring[k].removesuffix("px")) for k in ("left", "top", "width", "height"))
    px, py, pw, ph = picture
    margins = (px - left, py - top, left + width - px - pw, top + height - py - ph)
    if abs(left + width / 2 - (px + pw / 2)) > 1 or abs(top + height / 2 - (py + ph / 2)) > 1: print("the ring is not centered on its picture: %s vs %s" % (ring, picture)); sys.exit(1)
    if min(margins) < 4: print("the ring does not start outside its picture: margins %s" % (margins,)); sys.exit(1)
'
}

the_ring_of_a_rectangular_picture_starts_as_a_rounded_rectangle_8_pixels_outside_its_box() {
  ring_page || return 1
  js ring-rectangle <<'JS' || return 1
const flies = video.querySelector('.flies'), rings = [];
const observer = new MutationObserver(records => { for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('.ring')) rings.push({left: node.style.left, top: node.style.top, width: node.style.width, height: node.style.height, radius: getComputedStyle(node).borderTopLeftRadius}); });
observer.observe(flies, {childList: true});
MX.seek(0, true);
const deadline = performance.now() + 6000; while (rings.length < 2 && performance.now() < deadline) await wait(10);
observer.disconnect();
out.ring = rings[1]; out.picture = box(video.querySelector('.obj[data-object="large"] .ppic'));
JS
  probe_js "$WORK/ring/page.html" ring-rectangle 1000 || return 1
  judge ring-rectangle '
import math
ring, picture = got["ring"], got["picture"]
if not ring: print("the page added no ring around the rectangular picture"); sys.exit(1)
px, py, pw, ph = picture
if abs(pw - ph) < 20: print("the fixture picture is not a rectangle"); sys.exit(1)
left, top, width, height = (float(ring[k].removesuffix("px")) for k in ("left", "top", "width", "height"))
margins = (px - left, py - top, left + width - px - pw, top + height - py - ph)
if any(abs(m - 8) > 1 for m in margins): print("the rectangular ring margins are %s, want 8 pixels" % (margins,)); sys.exit(1)
def length(value, side): return float(value.removesuffix("%")) * side / 100 if value.endswith("%") else float(value.removesuffix("px"))
parts = ring["radius"].split()
r = min(length(parts[0], width), length(parts[-1], height))
# A corner of the picture is outside the ring only when it lies in the square of the ring corner arc and farther than r
# from the arc center; elsewhere it is inside the straight sides.
corners = (("top left", px, py, left + r, top + r, -1, -1), ("top right", px + pw, py, left + width - r, top + r, 1, -1), ("bottom left", px, py + ph, left + r, top + height - r, -1, 1), ("bottom right", px + pw, py + ph, left + width - r, top + height - r, 1, 1))
for name, x, y, cx, cy, sx, sy in corners:
    if (x - cx) * sx > 0 and (y - cy) * sy > 0 and math.hypot(x - cx, y - cy) > r + 1:
        print("the rectangular ring margins are %s, radius %.1f, and the %s corner sticks out" % (margins, r, name)); sys.exit(1)
'
}

the_ring_of_a_round_picture_starts_as_a_circle_8_pixels_outside_it() {
  ring_page || return 1
  js ring-round <<'JS' || return 1
const flies = video.querySelector('.flies'), rings = [];
const observer = new MutationObserver(records => { for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('.ring')) rings.push({left: node.style.left, top: node.style.top, width: node.style.width, height: node.style.height, radius: getComputedStyle(node).borderTopLeftRadius}); });
observer.observe(flies, {childList: true});
MX.seek(0, true);
const deadline = performance.now() + 7000; while (rings.length < 4 && performance.now() < deadline) await wait(10);
observer.disconnect();
const picture = [...video.querySelectorAll('.obj[data-object="ring-nodes"] .node')].find(node => node.querySelector('.nlabel').textContent.trim() === 'Blank').querySelector('.npic');
out.ring = rings[3]; out.picture = box(picture); out.pictureRadius = getComputedStyle(picture).borderTopLeftRadius;
JS
  probe_js "$WORK/ring/page.html" ring-round 1000 || return 1
  judge ring-round '
ring, picture = got["ring"], got["picture"]
if not ring: print("the page added no ring around the blank picture"); sys.exit(1)
if got["pictureRadius"] != "50%": print("the blank picture has border radius %r, want 50%%" % got["pictureRadius"]); sys.exit(1)
left, top, width, height = (float(ring[k].removesuffix("px")) for k in ("left", "top", "width", "height"))
px, py, pw, ph = picture; margins = (px - left, py - top, left + width - px - pw, top + height - py - ph)
if any(abs(m - 8) > 1 for m in margins): print("the blank-picture ring margins are %s, want 8 pixels" % (margins,)); sys.exit(1)
if ring["radius"] != "50%": print("the blank-picture ring has border radius %r, want 50%%" % ring["radius"]); sys.exit(1)
'
}

the_ring_grows_by_12_pixels_on_every_side_for_a_small_and_a_tall_picture() {
  ring_page || return 1
  js ring-growth <<'JS' || return 1
const flies = video.querySelector('.flies'), ends = [];
// A ring is removed 600 ms after it is added, so its end box is read right when it is added.
const endBox = node => {
  const animations = node.getAnimations();
  if (animations.length) { animations.forEach(animation => animation.finish()); return {box: box(node), animations: animations.length, way: 'finished animations'}; }
  // Without an animation, the scale comes from the inline target, since the computed transform is the value of the moment.
  const start = {left: parseFloat(node.style.left), top: parseFloat(node.style.top), width: parseFloat(node.style.width), height: parseFloat(node.style.height)};
  const match = node.style.transform.match(/scale\(([0-9.]+)/), scale = match ? Number(match[1]) : 1;
  return {box: [start.left - start.width * (scale - 1) / 2, start.top - start.height * (scale - 1) / 2, start.width * scale, start.height * scale], animations: 0, way: 'inline transform ' + node.style.transform};
};
const observer = new MutationObserver(records => { for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('.ring')) ends.push(endBox(node)); });
observer.observe(flies, {childList: true});
MX.seek(0, true);
const deadline = performance.now() + 6000; while (ends.length < 2 && performance.now() < deadline) await wait(10);
observer.disconnect();
out.ends = ends.slice(0, 2);
out.pictures = [box(video.querySelector('.obj[data-object="small"] .ppic')), box(video.querySelector('.obj[data-object="large"] .ppic'))];
JS
  probe_js "$WORK/ring/page.html" ring-growth 1000 || return 1
  judge ring-growth '
if len(got["ends"]) != 2: print("the page added %d rings, want small and tall rings" % len(got["ends"])); sys.exit(1)
def margins(ring, picture):
    left, top, width, height = ring; px, py, pw, ph = picture
    return (px - left, py - top, left + width - px - pw, top + height - py - ph)
small, tall = (margins(end["box"], picture) for end, picture in zip(got["ends"], got["pictures"]))
way = ", ".join(sorted({end["way"] for end in got["ends"]}))
if any(abs(m - 20) > 1.5 for m in small) or any(abs(m - 20) > 1.5 for m in tall): print("the small and tall ring end margins are (%s) and (%s), want 20 pixels each (read from %s)" % (", ".join("%.1f" % m for m in small), ", ".join("%.1f" % m for m in tall), way)); sys.exit(1)
'
}

ring_is_sized_from_the_picture_of_the_thing() {
  ring_page || return 1
  js ring-size <<'JS' || return 1
const flies = video.querySelector('.flies'), rings = [];
const observer = new MutationObserver(records => { for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('.ring')) rings.push({left: node.style.left, top: node.style.top, width: node.style.width, height: node.style.height}); });
observer.observe(flies, {childList: true});
MX.seek(0, true);
const deadline = performance.now() + 6000; while (rings.length < 2 && performance.now() < deadline) await wait(10);
observer.disconnect();
out.rings = rings;
out.pictures = [box(video.querySelector('.obj[data-object="small"] .ppic')), box(video.querySelector('.obj[data-object="large"] .ppic'))];
JS
  probe_js "$WORK/ring/page.html" ring-size 1000 || return 1
  judge ring-size '
if len(got["rings"]) < 2: print("the page added %d rings, want rings around the small and large pictures" % len(got["rings"])); sys.exit(1)
def margins(ring, picture):
    left, top, width, height = (float(ring[k].removesuffix("px")) for k in ("left", "top", "width", "height"))
    px, py, pw, ph = picture
    return (px - left, py - top, left + width - px - pw, top + height - py - ph)
small, large = got["rings"][:2]
small_picture, large_picture = got["pictures"]
if any(abs(a - b) > 1 for a, b in zip(margins(small, small_picture), margins(large, large_picture))): print("the small and large rings do not have one equal picture margin"); sys.exit(1)
if abs((float(large["width"].removesuffix("px")) - float(small["width"].removesuffix("px"))) - (large_picture[2] - small_picture[2])) > 1: print("the large ring width does not grow by the difference of the picture widths"); sys.exit(1)
'
}

ring_grows_outward_and_is_removed_after_it_fades() {
  ring_page || return 1
  js ring-motion <<'JS' || return 1
const flies = video.querySelector('.flies'), rings = [];
const observer = new MutationObserver(records => { for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('.ring')) rings.push({node, appeared: performance.now()}); });
observer.observe(flies, {childList: true});
MX.seek(0, true);
const deadline = performance.now() + 6000; while (!rings.length && performance.now() < deadline) await wait(10);
if (rings.length) {
  const ring = rings[0]; await wait(Math.max(0, 100 - (performance.now() - ring.appeared)));
  const style = ring.node.style;
  out.after = {transform: style.transform, opacity: style.opacity, left: style.left, top: style.top, width: style.width, height: style.height};
  out.picture = box(video.querySelector('.obj[data-object="small"] .ppic'));
  await wait(Math.max(0, 800 - (performance.now() - ring.appeared)));
  out.gone = !flies.contains(ring.node);
} else out.after = null;
observer.disconnect();
JS
  probe_js "$WORK/ring/page.html" ring-motion 1000 || return 1
  judge ring-motion '
import re
if not got["after"]: print("the page added no ring that grows outward and fades"); sys.exit(1)
# The ring starts 8 pixels outside the picture; the box it moves to, its inline box scaled about its center by its
# inline scale, lies farther out on every side.
after = got["after"]
match = re.search(r"scale\(([0-9.]+)(?:,\s*([0-9.]+))?\)", after["transform"] or "")
sx = float(match.group(1)) if match else 1.0
sy = float(match.group(2) or match.group(1)) if match else 1.0
left, top, width, height = (float(after[k].removesuffix("px")) for k in ("left", "top", "width", "height"))
left, top, width, height = left - width * (sx - 1) / 2, top - height * (sy - 1) / 2, width * sx, height * sy
px, py, pw, ph = got["picture"]
margins = (px - left, py - top, left + width - px - pw, top + height - py - ph)
if any(m <= 8.5 for m in margins): print("the ring does not grow outward: it moves to %s pixels outside the picture" % ", ".join("%.1f" % m for m in margins)); sys.exit(1)
if after["opacity"] != "0": print("the ring does not fade to opacity 0: %r" % after["opacity"]); sys.exit(1)
if not got["gone"]: print("the ring remains after its 800 ms fade"); sys.exit(1)
'
}

a_jump_and_reduced_motion_draw_no_ring() {
  ring_page || return 1
  js ring-none <<'JS' || return 1
const flies = video.querySelector('.flies');
const additions = async play => { let count = 0; const observer = new MutationObserver(records => { for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('.ring')) count++; }); observer.observe(flies, {childList: true}); await play(); observer.disconnect(); return count; };
out.played = await additions(async () => { MX.seek(0, true); await wait(MX.END + 1000); });
out.jumped = await additions(async () => { for (let i = 0; i < MX.SCENE_T.length; i++) { MX.seek((MX.SCENE_T[i + 1] ?? MX.END) - 1, false); await wait(100); } });
JS
  probe_js "$WORK/ring/page.html" ring-none 1000 || return 1
  judge ring-none '
if got["played"] < 1: print("playing the ring fixture added no ring"); sys.exit(1)
if got["jumped"]: print("jumping added %d rings" % got["jumped"]); sys.exit(1)
' || return 1
  js ring-reduced <<'JS' || return 1
const flies = video.querySelector('.flies'); let count = 0;
const observer = new MutationObserver(records => { for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('.ring')) count++; });
observer.observe(flies, {childList: true});
MX.seek(0, true); await wait(MX.END + 1000); observer.disconnect(); out.rings = count;
JS
  probe_js "$WORK/ring/page.html" ring-reduced 1000 --reduced-motion || return 1
  judge ring-reduced '
if got["rings"]: print("reduced motion added %d rings" % got["rings"]); sys.exit(1)
'
}

fly_with_tilt_0_lands_upright() {
  fly_tilt_page fly-tilt-zero || return 1
  inject_fly_tilt "$WORK/fly-tilt-zero/page.html" '[0]' || return 1
  js fly-tilt-zero <<'JS'
const waitForFly = async () => { const deadline = performance.now() + 6000; while (performance.now() < deadline) { const fly = video.querySelector('.fly'); if (fly) return fly; await wait(10); } throw new Error('timed out waiting for a fly'); };
MX.seek(0, true); const fly = await waitForFly(); await wait(775); // browser.py dump uses virtual time, so read fly()'s inline end transform instead of the transition's computed style.
out.transform = fly.style.transform;
JS
  probe_js "$WORK/fly-tilt-zero/page.html" fly-tilt-zero 1000 || return 1
  judge fly-tilt-zero '
import re
match = re.search(r"rotate\((-?[0-9.]+)deg\)", got["transform"])
angle = float(match.group(1)) if match else 0
if abs(angle) > 0.01: print("the fly with tilt 0 ends as %r, not upright" % got["transform"]); sys.exit(1)
'
}

fly_ends_turned_by_the_degrees_tilt_names() {
  fly_tilt_page fly-tilt-degrees || return 1
  inject_fly_tilt "$WORK/fly-tilt-degrees/page.html" '[-20, 12.5]' || return 1
  js fly-tilt-degrees <<'JS'
const waitForFlies = async count => { const flies = new Map(), deadline = performance.now() + 6000; while (performance.now() < deadline) { for (const fly of video.querySelectorAll('.fly')) if (!flies.has(fly)) flies.set(fly, performance.now()); if (flies.size >= count) return [...flies.keys()]; await wait(10); } throw new Error(`timed out waiting for ${count} flies`); };
MX.seek(0, true); const flies = await waitForFlies(2); await wait(775); // browser.py dump uses virtual time, so read fly()'s inline end transform instead of the transition's computed style.
out.transforms = flies.map(fly => fly.style.transform);
JS
  probe_js "$WORK/fly-tilt-degrees/page.html" fly-tilt-degrees 1000 || return 1
  judge fly-tilt-degrees '
import re
wanted = [-20, 12.5]
actual = []
for transform in got["transforms"]:
    match = re.search(r"rotate\((-?[0-9.]+)deg\)", transform)
    actual.append(float(match.group(1)) if match else 0)
if any(abs(angle - expected) > 0.01 for angle, expected in zip(actual, wanted)): print("the flies end turned %s, not %s" % (actual, wanted)); sys.exit(1)
'
}

fly_without_tilt_ends_turned_8_degrees() {
  fly_tilt_page fly-no-tilt || return 1
  js fly-no-tilt <<'JS'
const waitForFly = async () => { const deadline = performance.now() + 6000; while (performance.now() < deadline) { const fly = video.querySelector('.fly'); if (fly) return fly; await wait(10); } throw new Error('timed out waiting for a fly'); };
MX.seek(0, true); const fly = await waitForFly(); await wait(775); // browser.py dump uses virtual time, so read fly()'s inline end transform instead of the transition's computed style.
out.transform = fly.style.transform;
JS
  probe_js "$WORK/fly-no-tilt/page.html" fly-no-tilt 1000 || return 1
  judge fly-no-tilt '
import re
match = re.search(r"rotate\((-?[0-9.]+)deg\)", got["transform"])
angle = float(match.group(1)) if match else 0
if abs(angle - 8) > 0.01: print("the fly without tilt ends as %r, not rotate(8deg)" % got["transform"]); sys.exit(1)
'
}

fly_with_lift_false_starts_at_its_landing_size_and_angle() {
  fly_tilt_page fly-lift-false-angle || return 1
  inject_fly_tilt "$WORK/fly-lift-false-angle/page.html" '[12.5]' || return 1
  inject_fly_lift "$WORK/fly-lift-false-angle/page.html" '[false]' || return 1
  js fly-lift-false-angle <<'JS'
const flyLayer = video.querySelector('.flies');
const seen = new Set(), starts = new Map();
const observer = new MutationObserver(records => { for (const record of records) { if (record.type === 'childList') for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('.fly')) seen.add(node); if (record.type === 'attributes' && seen.has(record.target) && record.oldValue && record.oldValue.includes('transform') && !starts.has(record.target)) starts.set(record.target, record.oldValue); } });
observer.observe(flyLayer, {childList: true, subtree: true, attributes: true, attributeFilter: ['style'], attributeOldValue: true});
const waitForFly = async () => { const deadline = performance.now() + 6000; while (performance.now() < deadline) { const fly = flyLayer.querySelector('.fly'); if (fly && starts.has(fly)) return fly; await wait(10); } throw new Error('timed out waiting for the fly start transform'); };
MX.seek(0, true); const fly = await waitForFly(); await wait(775); // browser.py dump uses virtual time, so read fly()'s inline end transform instead of the transition's computed style.
out.start = starts.get(fly); out.end = fly.style.transform;
JS
  probe_js "$WORK/fly-lift-false-angle/page.html" fly-lift-false-angle 1000 || return 1
  judge fly-lift-false-angle '
import re
def values(transform):
    match = re.search(r"rotate\((-?[0-9.]+)deg\)\s*scale\(([0-9.]+)\)", transform or "")
    return (float(match.group(1)), float(match.group(2))) if match else None
start, end = values(got["start"]), values(got["end"])
if start != (12.5, 1.0) or end != (12.5, 1.0): print("lift false starts and ends as %r and %r, want rotate(12.5deg) scale(1) both times" % (got["start"], got["end"])); sys.exit(1)
'
}

fly_with_lift_false_and_tilt_0_stays_upright_and_full_size() {
  fly_tilt_page fly-lift-false-upright || return 1
  inject_fly_tilt "$WORK/fly-lift-false-upright/page.html" '[0]' || return 1
  inject_fly_lift "$WORK/fly-lift-false-upright/page.html" '[false]' || return 1
  js fly-lift-false-upright <<'JS'
const flyLayer = video.querySelector('.flies');
const seen = new Set(), starts = new Map();
const observer = new MutationObserver(records => { for (const record of records) { if (record.type === 'childList') for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('.fly')) seen.add(node); if (record.type === 'attributes' && seen.has(record.target) && record.oldValue && record.oldValue.includes('transform') && !starts.has(record.target)) starts.set(record.target, record.oldValue); } });
observer.observe(flyLayer, {childList: true, subtree: true, attributes: true, attributeFilter: ['style'], attributeOldValue: true});
const waitForFly = async () => { const deadline = performance.now() + 6000; while (performance.now() < deadline) { const fly = flyLayer.querySelector('.fly'); if (fly && starts.has(fly)) return fly; await wait(10); } throw new Error('timed out waiting for the fly start transform'); };
MX.seek(0, true); const fly = await waitForFly(); await wait(775); // browser.py dump uses virtual time, so read fly()'s inline end transform instead of the transition's computed style.
out.start = starts.get(fly); out.end = fly.style.transform;
JS
  probe_js "$WORK/fly-lift-false-upright/page.html" fly-lift-false-upright 1000 || return 1
  judge fly-lift-false-upright '
import re
def values(transform):
    match = re.search(r"rotate\((-?[0-9.]+)deg\)\s*scale\(([0-9.]+)\)", transform or "")
    return (float(match.group(1)), float(match.group(2))) if match else None
start, end = values(got["start"]), values(got["end"])
if not start or not end or abs(start[0]) > 0.01 or abs(end[0]) > 0.01 or abs(start[1] - 1) > 0.001 or abs(end[1] - 1) > 0.001: print("lift false with tilt 0 starts and ends as %r and %r, want rotate(0deg) scale(1) both times" % (got["start"], got["end"])); sys.exit(1)
'
}

fly_without_lift_starts_turned_and_smaller() {
  fly_tilt_page fly-no-lift-start || return 1
  inject_fly_lift "$WORK/fly-no-lift-start/page.html" '[null, true]' || return 1
  js fly-no-lift-start <<'JS'
const flyLayer = video.querySelector('.flies');
const seen = new Set(), starts = new Map();
const observer = new MutationObserver(records => { for (const record of records) { if (record.type === 'childList') for (const node of record.addedNodes) if (node.nodeType === 1 && node.matches('.fly')) seen.add(node); if (record.type === 'attributes' && seen.has(record.target) && record.oldValue && record.oldValue.includes('transform') && !starts.has(record.target)) starts.set(record.target, record.oldValue); } });
observer.observe(flyLayer, {childList: true, subtree: true, attributes: true, attributeFilter: ['style'], attributeOldValue: true});
const waitForFlies = async () => { const deadline = performance.now() + 6000; while (performance.now() < deadline) { const flies = [...flyLayer.querySelectorAll('.fly')]; if (flies.length === 2 && flies.every(fly => starts.has(fly))) return flies; await wait(10); } throw new Error('timed out waiting for fly start transforms'); };
MX.seek(0, true); const flies = await waitForFlies(); out.starts = flies.map(fly => starts.get(fly));
JS
  probe_js "$WORK/fly-no-lift-start/page.html" fly-no-lift-start 1000 || return 1
  judge fly-no-lift-start '
import re
for transform in got["starts"]:
    match = re.search(r"rotate\((-?[0-9.]+)deg\)\s*scale\(([0-9.]+)\)", transform or "")
    if not match or abs(float(match.group(1)) + 10) > 0.01 or abs(float(match.group(2)) - .8) > .001: print("a fly without lift or with lift true starts as %r, not rotate(-10deg) scale(.8)" % transform); sys.exit(1)
'
}

fly_lands_at_the_point_at_names_inside_the_target_picture() {
  fly_at_page || return 1
  inject_fly_at "$WORK/fly-at/page.html" '[[0.5, 0.85], [0.15, 0.2]]' || return 1
  js fly-at-landing <<'JS'
const pt = (e, x, y) => { const b = box(e); return [b[0] + b[2] * x, b[1] + b[3] * y]; };
const waitForFlies = async count => { const appeared = new Map(), deadline = performance.now() + 6000; while (performance.now() < deadline) { for (const fly of video.querySelectorAll('.fly')) if (!appeared.has(fly)) appeared.set(fly, performance.now()); if (appeared.size >= count) return [...appeared.entries()]; await wait(10); } throw new Error(`timed out waiting for ${count} flies`); };
MX.seek(0, true); const flies = await waitForFlies(2); out.got = [];
for (const [fly, appearedAt] of flies) { await wait(Math.max(0, 775 - (performance.now() - appearedAt))); // Do not use box(): browser.py dump uses virtual time, so CSS transitions leave it at the start point.
out.got.push([parseFloat(fly.style.left) + fly.offsetWidth / 2, parseFloat(fly.style.top) + fly.offsetHeight / 2]); }
out.want = [pt(video.querySelector('.obj[data-object="tall-a"] .ppic'), .5, .85), pt(video.querySelector('.obj[data-object="tall-b"] .ppic'), .15, .2)];
JS
  probe_js "$WORK/fly-at/page.html" fly-at-landing 1000 || return 1
  judge fly-at-landing '
if len(got["got"]) != 2: print("the page does not hold two flying pictures"); sys.exit(1)
for actual, wanted in zip(got["got"], got["want"]):
    if max(abs(a - b) for a, b in zip(actual, wanted)) > 1: print("the fly lands at %s, not its picture point %s" % (actual, wanted)); sys.exit(1)
'
}

fly_fires_its_land_effect_at_the_point_at_names() {
  fly_at_page || return 1
  python3 - "$WORK/fly-at/script.json" <<'PY'
import json, sys
p = sys.argv[1]; s = json.load(open(p)); s["scenes"][0]["beats"][0]["land"] = {"burst": 40, "kira": True, "kdx": 29}; open(p, "w").write(json.dumps(s))
PY
  build "$OUT_THEME" "$WORK/fly-at/script.json" "$WORK/fly-at/effect.html" || return 1
  inject_fly_at "$WORK/fly-at/effect.html" '[[0.5, 0.85], [0.15, 0.2]]' || return 1
  js fly-at-effect <<'JS'
const FX = window.SakugaFX, calls = [], burst = FX.burst, kira = FX.kira;
FX.burst = (...a) => { calls.push(['burst', a[0], a[1]]); return burst.apply(FX, a); }; FX.kira = (...a) => { calls.push(['kira', a[0], a[1]]); return kira.apply(FX, a); };
const p = FX.at(video.querySelector('.obj[data-object="tall-a"] .ppic'), .5, .85), k = video.getBoundingClientRect().width / 896;
const waitForFly = async () => { const deadline = performance.now() + 6000; while (performance.now() < deadline) { const fly = video.querySelector('.fly'); if (fly) return performance.now(); await wait(10); } throw new Error('timed out waiting for a fly'); };
MX.seek(0, true); const appearedAt = await waitForFly(); await wait(Math.max(0, 900 - (performance.now() - appearedAt))); out.calls = calls; out.want = {burst: [p.x, p.y], kira: [p.x + 29 * k, p.y - 20 * k]};
JS
  probe_js "$WORK/fly-at/effect.html" fly-at-effect 1000 || return 1
  judge fly-at-effect '
calls = {x[0]: x[1:] for x in got["calls"]}
for kind in ("burst", "kira"):
    if kind not in calls or max(abs(a - b) for a, b in zip(calls[kind], got["want"][kind])) > 1: print("the %s is not at its at point plus its offset" % kind); sys.exit(1)
'
}

fly_at_measures_on_the_picture_of_a_prop_a_node_and_a_card_part() {
  fly_at_page || return 1
  python3 - "$WORK/fly-at/script.json" <<'PY'
import json, sys
p = sys.argv[1]; s = json.load(open(p)); s["scenes"][0]["beats"] = [{"do": "fly", "image": "tag", "from": "origin", "to": t, "wait": 0} for t in ("tall-a", "fly-nodes.node", "fly-card.picture")]; open(p, "w").write(json.dumps(s))
PY
  build "$OUT_THEME" "$WORK/fly-at/script.json" "$WORK/fly-at/pictures.html" || return 1
  inject_fly_at "$WORK/fly-at/pictures.html" '[[0, 1], [0, 1], [0, 1]]' || return 1
  js fly-at-pictures <<'JS'
const pt = e => { const b = box(e); return [b[0], b[1] + b[3]]; };
const waitForFlies = async count => { const appeared = new Map(), deadline = performance.now() + 6000; while (performance.now() < deadline) { for (const fly of video.querySelectorAll('.fly')) if (!appeared.has(fly)) appeared.set(fly, performance.now()); if (appeared.size >= count) return [...appeared.entries()]; await wait(10); } throw new Error(`timed out waiting for ${count} flies`); };
MX.seek(0, true); const flies = await waitForFlies(3); out.got = [];
for (const [fly, appearedAt] of flies) { await wait(Math.max(0, 775 - (performance.now() - appearedAt))); // Do not use box(): browser.py dump uses virtual time, so CSS transitions leave it at the start point.
out.got.push([parseFloat(fly.style.left) + fly.offsetWidth / 2, parseFloat(fly.style.top) + fly.offsetHeight / 2]); }
out.want = [pt(video.querySelector('.obj[data-object="tall-a"] .ppic')), pt(video.querySelector('.obj[data-object="fly-nodes"] .node .npic')), pt(video.querySelector('.obj[data-object="fly-card"] .part.pic'))];
JS
  probe_js "$WORK/fly-at/pictures.html" fly-at-pictures 1000 || return 1
  judge fly-at-pictures '
if len(got["got"]) != 3: print("the page does not hold three flying pictures"); sys.exit(1)
for actual, wanted in zip(got["got"], got["want"]):
    if max(abs(a - b) for a, b in zip(actual, wanted)) > 1: print("the fly does not use its target picture"); sys.exit(1)
'
}

# `fly` is not shown by any object, part, or cast member on these pages, so each fly is its first decode.
fresh_picture_fly_page() {
  local name="$1" beats="$2"
  script_variant "$name" "s[\"scenes\"] = [{\"chapter\": \"Fly\", \"cast\": [], \"objects\": [\"box\", \"tall-a\", \"tall-b\"], \"layout\": [[\"box\", \"tall-a\", \"tall-b\"]], \"beats\": $beats}]; s[\"objects\"][\"tall-a\"] = {\"type\": \"prop\", \"image\": \"tall\", \"width\": 90}; s[\"objects\"][\"tall-b\"] = {\"type\": \"prop\", \"image\": \"tall\", \"width\": 90}; s[\"figures\"] = []" || return 1
  build "$OUT_THEME" "$WORK/$name/script.json" "$WORK/$name/page.html"
}

fly_of_a_picture_shown_for_the_first_time_lands_at_its_at_point() {
  fresh_picture_fly_page fly-first-at '[{"do": "fly", "image": "fly", "from": "box", "to": "tall-a", "at": [0.5, 0.85]}, {"do": "fly", "image": "fly", "from": "box", "to": "tall-b", "at": [0.15, 0.2], "wait": 0}]' || return 1
  js fly-first-at <<'JS'
const point = (e, x, y) => { const b = box(e); return [b[0] + b[2] * x, b[1] + b[3] * y]; };
const waitForFlies = async count => { const seen = new Map(), deadline = performance.now() + 6000; while (performance.now() < deadline) { for (const fly of video.querySelectorAll('.fly')) if (!seen.has(fly)) seen.set(fly, performance.now()); if (seen.size >= count) return [...seen.keys()]; await wait(10); } throw new Error(`timed out waiting for ${count} flies`); };
const decoded = async fly => { const image = fly.querySelector('img'), deadline = performance.now() + 6000; while (performance.now() < deadline) { if (image.complete && image.naturalHeight) return; await wait(10); } throw new Error('the flying picture did not decode'); };
MX.seek(0, true); const flies = await waitForFlies(2); for (const fly of flies) await decoded(fly); // Use inline coordinates: browser.py dump keeps the CSS transition at its start.
out.got = flies.map(fly => [parseFloat(fly.style.left) + fly.offsetWidth / 2, parseFloat(fly.style.top) + fly.offsetHeight / 2]);
out.want = [point(video.querySelector('.obj[data-object="tall-a"] .ppic'), .5, .85), point(video.querySelector('.obj[data-object="tall-b"] .ppic'), .15, .2)];
JS
  probe_js "$WORK/fly-first-at/page.html" fly-first-at 1000 || return 1
  judge fly-first-at '
if len(got["got"]) != 2: print("the page does not hold two flying pictures"); sys.exit(1)
for actual, wanted in zip(got["got"], got["want"]):
    if max(abs(a - b) for a, b in zip(actual, wanted)) > 1: print("the first flying picture lands at %s, not its picture point %s" % (actual, wanted)); sys.exit(1)
'
}

fly_of_a_picture_shown_for_the_first_time_lands_at_the_center_of_the_target() {
  fresh_picture_fly_page fly-first-center '[{"do": "fly", "image": "fly", "from": "box", "to": "tall-a"}]' || return 1
  js fly-first-center <<'JS'
const waitForFly = async () => { const deadline = performance.now() + 6000; while (performance.now() < deadline) { const fly = video.querySelector('.fly'); if (fly) return fly; await wait(10); } throw new Error('timed out waiting for a fly'); };
const decoded = async fly => { const image = fly.querySelector('img'), deadline = performance.now() + 6000; while (performance.now() < deadline) { if (image.complete && image.naturalHeight) return; await wait(10); } throw new Error('the flying picture did not decode'); };
MX.seek(0, true); const fly = await waitForFly(); await decoded(fly); const b = box(video.querySelector('.obj[data-object="tall-a"] .prop')); // Use inline coordinates: browser.py dump keeps the CSS transition at its start.
out.got = [parseFloat(fly.style.left) + fly.offsetWidth / 2, parseFloat(fly.style.top) + fly.offsetHeight / 2]; out.want = [b[0] + b[2] / 2, b[1] + b[3] / 2];
JS
  probe_js "$WORK/fly-first-center/page.html" fly-first-center 1000 || return 1
  judge fly-first-center 'if max(abs(a - b) for a, b in zip(got["got"], got["want"])) > 1: print("the first flying picture does not land at the target center"); sys.exit(1)'
}

fly_of_a_picture_shown_for_the_first_time_starts_from_the_center_of_from() {
  fresh_picture_fly_page fly-first-start '[{"do": "fly", "image": "fly", "from": "box", "to": "tall-a"}]' || return 1
  js fly-first-start <<'JS'
let fly, start; const append = Element.prototype.append, style = Object.getPrototypeOf(document.documentElement.style), cssText = Object.getOwnPropertyDescriptor(style, 'cssText');
Element.prototype.append = function (...nodes) { const result = append.apply(this, nodes); fly ||= nodes.find(node => node.classList && node.classList.contains('fly')); return result; };
Object.defineProperty(style, 'cssText', {configurable: true, get: cssText.get, set(value) { cssText.set.call(this, value); if (fly && this === fly.style && value.includes('transition:none')) start = [parseFloat(this.left), parseFloat(this.top)]; }});
const decoded = async () => { const image = fly && fly.querySelector('img'), deadline = performance.now() + 6000; while (performance.now() < deadline) { if (image && image.complete && image.naturalHeight) return; await wait(10); } throw new Error('the flying picture did not decode'); };
MX.seek(0, true); while (!fly || !start) await wait(10); await decoded(); Element.prototype.append = append; Object.defineProperty(style, 'cssText', cssText);
// Capture the inline left and top written before the transition; the engine replaces them with the landing point before this probe can observe the fly. Wait for decode only to use its real height.
const b = box(video.querySelector('.obj[data-object="box"] .prop')); out.got = [start[0] + fly.offsetWidth / 2, start[1] + fly.offsetHeight / 2]; out.want = [b[0] + b[2] / 2, b[1] + b[3] / 2];
JS
  probe_js "$WORK/fly-first-start/page.html" fly-first-start 1000 || return 1
  judge fly-first-start 'if max(abs(a - b) for a, b in zip(got["got"], got["want"])) > 1: print("the first flying picture does not start at the from center"); sys.exit(1)'
}

fly_of_a_text_slip_lands_at_the_center_of_the_target() {
  fresh_picture_fly_page fly-text-slip '[{"do": "fly", "text": "Sent", "from": "box", "to": "tall-a"}]' || return 1
  js fly-text-slip <<'JS'
const waitForFly = async () => { const deadline = performance.now() + 6000; while (performance.now() < deadline) { const fly = video.querySelector('.fly'); if (fly) return fly; await wait(10); } throw new Error('timed out waiting for a fly'); };
MX.seek(0, true); const fly = await waitForFly(), b = box(video.querySelector('.obj[data-object="tall-a"] .prop')); // Use inline coordinates: browser.py dump keeps the CSS transition at its start.
out.got = [parseFloat(fly.style.left) + fly.offsetWidth / 2, parseFloat(fly.style.top) + fly.offsetHeight / 2]; out.want = [b[0] + b[2] / 2, b[1] + b[3] / 2];
JS
  probe_js "$WORK/fly-text-slip/page.html" fly-text-slip 1000 || return 1
  judge fly-text-slip 'if max(abs(a - b) for a, b in zip(got["got"], got["want"])) > 1: print("the text slip does not land at the target center"); sys.exit(1)'
}

build_refuses_an_at_that_is_not_two_numbers_from_0_to_1() {
  local value name
  for value in '[0.5]' '[0.5, 1.2]' '[-0.1, 0.5]' '"0.5,0.5"' '[0.5, "a"]'; do
    name="fly-at-bad-${value//[^a-zA-Z0-9]/-}"; script_variant "$name" "s[\"scenes\"][4][\"beats\"].append({\"do\": \"fly\", \"image\": \"tag\", \"from\": \"box\", \"to\": \"pic\", \"at\": $value})" || return 1; build_refuses "$name" "scenes[4].beats[2].at" || return 1
  done
  for value in '[0, 1]' '[0.5, 0.85]'; do
    name="fly-at-good-${value//[^a-zA-Z0-9]/-}"; script_variant "$name" "s[\"scenes\"][4][\"beats\"].append({\"do\": \"fly\", \"image\": \"tag\", \"from\": \"box\", \"to\": \"pic\", \"at\": $value})" || return 1; build "$OUT_THEME" "$WORK/$name/script.json" "$WORK/$name/page.html" || { why="build refuses at $value: $why"; return 1; }
  done
}

build_refuses_a_tilt_that_is_not_a_number_from_minus_45_to_45() {
  local value literal name
  for value in -45.5 46 '"8"' true '[0]'; do
    literal="$value"; [ "$value" = true ] && literal=True
    name="fly-tilt-bad-${value//[^a-zA-Z0-9]/-}"; script_variant "$name" "s[\"scenes\"][4][\"beats\"].append({\"do\": \"fly\", \"image\": \"tag\", \"from\": \"box\", \"to\": \"pic\", \"tilt\": $literal})" || return 1; build_refuses "$name" "scenes[4].beats[2].tilt" || return 1
  done
  for value in -45 0 12.5 45; do
    name="fly-tilt-good-${value//[^a-zA-Z0-9]/-}"; script_variant "$name" "s[\"scenes\"][4][\"beats\"].append({\"do\": \"fly\", \"image\": \"tag\", \"from\": \"box\", \"to\": \"pic\", \"tilt\": $value})" || return 1; build "$OUT_THEME" "$WORK/$name/script.json" "$WORK/$name/page.html" || { why="build refuses tilt $value: $why"; return 1; }
  done
}

build_refuses_a_lift_that_is_not_true_or_false() {
  local value literal name
  for value in '"no"' 1; do
    name="fly-lift-bad-${value//[^a-zA-Z0-9]/-}"; script_variant "$name" "s[\"scenes\"][4][\"beats\"].append({\"do\": \"fly\", \"image\": \"tag\", \"from\": \"box\", \"to\": \"pic\", \"lift\": $value})" || return 1; build_refuses "$name" "lift" || return 1
  done
  for value in true false; do
    literal="$value"; [ "$value" = true ] && literal=True || literal=False
    name="fly-lift-good-$value"; script_variant "$name" "s[\"scenes\"][4][\"beats\"].append({\"do\": \"fly\", \"image\": \"tag\", \"from\": \"box\", \"to\": \"pic\", \"lift\": $literal})" || return 1; build "$OUT_THEME" "$WORK/$name/script.json" "$WORK/$name/page.html" || { why="build refuses lift $value: $why"; return 1; }
  done
}

script_reference_describes_at_of_fly() {
  grep -qE '^\| `fly` \|.*`at`' "$SKILL_DIR/references/script.md" || { why="the fly row of references/script.md does not name at"; return 1; }
}

script_reference_describes_tilt_of_fly() {
  grep -qE '^\| `fly` \|.*`tilt`' "$SKILL_DIR/references/script.md" || { why="the fly row of references/script.md does not name tilt"; return 1; }
}

script_reference_describes_lift_of_fly() {
  why="$(python3 - "$SKILL_DIR/references/script.md" <<'PY'
import re, sys
row = next((line for line in open(sys.argv[1]) if re.match(r'^\| `fly` \|', line)), '')
if not re.search(r'`lift`', row): print('the fly row of references/script.md does not name lift'); sys.exit(1)
if not all(re.search(word, row, re.I) for word in (r'false', r'start', r'angle', r'size')): print('the fly row of references/script.md does not say that lift false starts at its landing angle and size'); sys.exit(1)
PY
)" || return 1
  why=""
}

script_reference_describes_where_the_ring_is_drawn() {
  why="$(python3 - "$SKILL_DIR/references/script.md" <<'PY'
import re, sys
row = next((line for line in open(sys.argv[1]) if re.match(r'^\| `ring` \|', line)), '')
if not all(re.search(word, row, re.I) for word in ('picture', 'outside', 'grow')):
    print('the ring row of references/script.md does not say that the ring surrounds the picture, starts outside it, and grows outward'); sys.exit(1)
PY
)" || return 1
  why=""
}

the_video_plays_pauses_and_replays() {
  build_probe || return 1
  js player <<'JS'
const stepNow = () => { const c = video.querySelector('.step .cur:not(.out)'); return c ? c.textContent : ''; };
out.autoplay = !video.hasAttribute('data-paused') && MX.playing();
await wait(700);
out.firstStep = stepNow();
video.click();
const t1 = MX.now();
await wait(500);
out.pauseHeld = video.hasAttribute('data-paused') && !MX.playing() && MX.now() === t1;
const button = document.getElementById('me-play');
out.button = !!button;
if (button) { button.click(); await wait(400); out.resumed = MX.playing() && MX.now() > t1; }
await wait(MX.END + 2000);
out.ended = !MX.playing() && MX.now() === MX.END;
out.replay = button ? button.getAttribute('aria-label') : null;
JS
  probe_js "$WORK/probe.html" player 1000 || return 1
  judge player '
if not got["autoplay"]:
    print("the video does not play by itself"); sys.exit(1)
if "One" not in got["firstStep"]:
    print("the first step is named %r under the title" % got["firstStep"]); sys.exit(1)
if not got["pauseHeld"]:
    print("a click does not pause the video"); sys.exit(1)
if not got["button"] or not got.get("resumed"):
    print("the play button does not resume the video"); sys.exit(1)
if not got["ended"] or got["replay"] != "Replay":
    print("the video does not stop at its end with the button offering a replay (%r)" % got["replay"]); sys.exit(1)
'
}

a_click_the_page_makes_leaves_the_video_playing() {
  script_variant click-pause '
s["chapters"] = "tabs"
s["objects"]["deal"] = {"type": "card", "title": "Deal", "width": 260, "parts": [
    {"type": "checks", "id": "rules", "look": "sakuga", "items": [{"id": "ok", "text": "Ready"}]}]}
s["scenes"][1] = {"chapter": "Two", "cast": ["a"], "objects": ["deal"], "beats": [
    {"do": "set", "target": "deal.ok", "state": "ok", "wait": 1200},
    {"do": "say", "who": "a", "text": "Check this early."}]}
' || return 1
  build "$OUT_THEME" "$WORK/click-pause/script.json" "$WORK/click-pause/page.html" || return 1
  js click-pause <<'JS'
const read = async () => {
  const tick = video.querySelector('.obj[data-object="deal"] sakuga-checkbox');
  const tabs = video.querySelector('.ttl sakuga-tabs');
  const s = { ticked: tick ? tick.checked : null, tab: tabs ? tabs.selected : null,
    playing: MX.playing(), pressed: document.getElementById('me-play').getAttribute('aria-pressed'),
    paused: video.hasAttribute('data-paused'), before: MX.now() };
  await wait(400);
  s.grew = MX.now() - s.before;
  return s;
};
MX.seek(0, true);
await wait(MX.SCENE_T[1] + 300);
out.afterTab = await read();
await wait(1000);
out.afterSet = await read();
JS
  probe_js "$WORK/click-pause/page.html" click-pause 1000 || return 1
  judge click-pause '
for when, s in (("after the tabs moved", got["afterTab"]), ("after the set beat ticked its check", got["afterSet"])):
    if not s["playing"] or s["pressed"] != "true" or s["paused"]:
        print("%s, playing=%r, aria-pressed=%r, data-paused=%r" % (when, s["playing"], s["pressed"], s["paused"])); sys.exit(1)
    if not 200 <= s["grew"] <= 700:
        print("%s, the clock grew %.0f ms in a 400 ms wait" % (when, s["grew"])); sys.exit(1)
if got["afterTab"]["tab"] != 1:
    print("the second chapter did not open tab 1 (%r)" % got["afterTab"]["tab"]); sys.exit(1)
if got["afterSet"]["ticked"] is not True:
    print("the set beat did not tick its Sakuga check (%r)" % got["afterSet"]["ticked"]); sys.exit(1)
'
}

a_video_in_a_hidden_frame_waits_at_its_start_until_the_frame_shows() {
  build_probe || return 1
  python3 - "$WORK/probe.html" "$WORK/hidden-frame.html" <<'PY'
import html, sys
page = open(sys.argv[1]).read()
open(sys.argv[2], "w").write('<!doctype html><html><head><title>Hidden frame</title></head><body>'
    '<iframe id="guide" style="display:none" srcdoc="%s"></iframe></body></html>' % html.escape(page, quote=True))
PY
  js hidden-frame <<'JS'
const frame = document.getElementById('guide');
await wait(2000);
const inside = frame.contentWindow, doc = frame.contentDocument;
const button = doc.getElementById('me-play');
out.hidden = { now: inside.MX.now(), playing: inside.MX.playing(), pressed: button.getAttribute('aria-pressed') };
frame.style.cssText = 'display:block;width:896px;height:600px;border:0';
await wait(2000);
out.shown = { playing: inside.MX.playing() };
await wait(Math.max(0, inside.MX.SCENE_T[1] - inside.MX.now()) + 150);
const cv = doc.querySelector('#me-player .mx .cv');
const ibox = e => { const c = cv.getBoundingClientRect(), r = e.getBoundingClientRect(), k = c.width / 896;
  return [(r.left - c.left) / k, (r.top - c.top) / k, r.width / k, r.height / k]; };
const shown = e => !e.hasAttribute('data-off');
out.scene = { actors: [...cv.querySelectorAll('.actor[data-actor]')].filter(shown).map(e => [e.dataset.actor, ibox(e)]),
  objects: [...cv.querySelectorAll('.obj[data-object]')].filter(shown).map(e => [e.dataset.object, ibox(e)]) };
JS
  python3 - "$SKILL_DIR/scripts" "$WORK/hidden-frame.html" "$WORK/hidden-frame.js" "$WORK/hidden-frame.json" <<'PY' 2> "$WORK/hidden-frame.err" || { why="$(head -1 "$WORK/hidden-frame.err")"; [ -n "$why" ] || why="no browser: the browser check failed without a reason"; return 1; }
import json, os, shutil, sys, tempfile, time
sys.path.insert(0, sys.argv[1])
import browser, record

page, steps, out_path = sys.argv[2:]
profile = tempfile.mkdtemp(prefix="motion-explainer-hidden-frame.")
b = None
try:
    exe = browser.find()
    if not exe:
        raise RuntimeError("no Chromium-based browser found")
    b = record.Browser(exe, profile)
    target = next((t for t in b.send("Target.getTargets", session=False)["targetInfos"] if t["type"] == "page"), None)
    target_id = target["targetId"] if target else b.send("Target.createTarget", {"url": "about:blank"}, session=False)["targetId"]
    b.session = b.send("Target.attachToTarget", {"targetId": target_id, "flatten": True}, session=False)["sessionId"]
    b.send("Emulation.setDeviceMetricsOverride", {"width": 1000, "height": 900, "deviceScaleFactor": 1, "mobile": False})
    b.send("Page.navigate", {"url": "file://" + os.path.abspath(page)})
    deadline = time.monotonic() + 60
    while not b.evaluate("document.readyState === 'complete'"):
        if time.monotonic() > deadline:
            raise RuntimeError("the outer page did not finish loading")
        time.sleep(0.05)
    body = open(steps).read()
    expression = """(async () => {
const out = {};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
%s
} catch (e) { out.thrown = String(e && e.stack || e); }
out.errors = document.getElementById('guide').contentWindow.__errors || [];
return out;
})()""" % body
    json.dump(b.evaluate(expression, await_promise=True), open(out_path, "w"))
except (RuntimeError, OSError) as e:
    print("no browser: %s" % e, file=sys.stderr)
    sys.exit(1)
finally:
    if b:
        b.close()
    shutil.rmtree(profile, ignore_errors=True)
PY
  judge hidden-frame '
h = got["hidden"]
if h["now"] != 0 or h["playing"] or h["pressed"] != "false":
    print("the hidden frame starts at now=%r, playing=%r, aria-pressed=%r" % (h["now"], h["playing"], h["pressed"])); sys.exit(1)
if not got["shown"]["playing"]:
    print("the video does not start after its frame shows"); sys.exit(1)
def cross(a, b):
    return min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]) > 1 and min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]) > 1
things = [("actor", n, b) for n, b in got["scene"]["actors"]] + [("object", n, b) for n, b in got["scene"]["objects"]]
for kind, name, b in things:
    if b[0] < -1 or b[1] < -1 or b[0] + b[2] > 897 or b[1] + b[3] > 505:
        print("%s %s is outside the stage at %s" % (kind, name, b)); sys.exit(1)
for i, (ka, na, a) in enumerate(things):
    for kb, nb, b in things[i + 1:]:
        if cross(a, b):
            print("%s %s overlaps %s %s at the end of scene 1" % (ka, na, kb, nb)); sys.exit(1)
'
}

the_play_button_shows_the_play_state_as_an_icon() {
  build_probe || return 1
  js play-icon <<'JS'
const button = document.getElementById('me-play');
const state = () => ({ label: button.getAttribute('aria-label'), text: button.textContent.trim(),
  svg: !!button.querySelector('svg'), icon: [...button.querySelectorAll('path')].map(p => p.getAttribute('d')).join('|') });
MX.pause();
out.paused = state();
MX.play();
await wait(100);
out.playing = state();
MX.seek(MX.END, false);
out.ended = state();
out.words = window.MX_UI;
JS
  probe_js "$WORK/probe.html" play-icon 1000 || return 1
  judge play-icon '
p, q, r, words = got["paused"], got["playing"], got["ended"], got["words"]
if not p["svg"] or p["text"] or not q["svg"] or q["text"] or not r["svg"] or r["text"]:
    print("the play button has svg=%r and visible text %r while paused" % (p["svg"], p["text"])); sys.exit(1)
if (p["label"], q["label"], r["label"]) != (words["play"], words["pause"], words["replay"]):
    print("the play button labels are %r, %r, %r, want the UI play, pause, and replay words" % (p["label"], q["label"], r["label"])); sys.exit(1)
if len({p["icon"], q["icon"], r["icon"]}) != 3:
    print("the play, pause, and replay icons are not three different drawings"); sys.exit(1)
'
}

the_row_under_the_video_holds_the_play_button_the_time_bar_the_time_and_the_speed() {
  build_probe || return 1
  js player-row <<'JS'
const row = document.querySelector('#me-player .me-under'), bar = document.getElementById('me-bar');
out.order = row ? [...row.children].map(e => e.id) : null;
out.bar = bar && { role: bar.getAttribute('role'), min: bar.getAttribute('aria-valuemin'), max: bar.getAttribute('aria-valuemax'), now: bar.getAttribute('aria-valuenow') };
out.legacy = { progress: video.querySelectorAll('.progress').length, seg: video.querySelectorAll('.seg').length };
out.end = MX.END; out.clock = MX.now();
JS
  probe_js "$WORK/probe.html" player-row 1000 || return 1
  judge player-row '
if got["order"] != ["me-play", "me-bar", "me-time", "me-speed"]:
    print("the row holds %s, want the play button, time bar, time, and speed in that order" % got["order"]); sys.exit(1)
b = got["bar"]
if not b or b["role"] != "slider" or b["min"] != "0" or b["max"] != str(round(got["end"])) or b["now"] is None:
    print("the time bar is not a slider from 0 to MX.END with its current clock value: %s" % b); sys.exit(1)
if not b["now"].isdigit() or abs(int(b["now"]) - round(got["clock"])) > 1:
    print("the time bar has current value %r while the clock is %.1f ms" % (b["now"], got["clock"])); sys.exit(1)
if got["legacy"]["progress"] or got["legacy"]["seg"]:
    print("the video frame still holds %d progress bars and %d segments" % (got["legacy"]["progress"], got["legacy"]["seg"])); sys.exit(1)
'
}

the_time_bar_moves_the_video_to_the_point_clicked_or_dragged() {
  build_probe || return 1
  js player-drag <<'JS'
const bar = document.getElementById('me-bar');
if (!bar) out.missing = 'no #me-bar';
else {
  const r = bar.getBoundingClientRect(), point = n => r.left + r.width * n;
  const pointer = (type, x) => new PointerEvent(type, { bubbles: true, clientX: x });
  MX.pause();
  bar.dispatchEvent(pointer('pointerdown', point(.4)));
  out.down = { now: MX.now(), playing: MX.playing() };
  window.dispatchEvent(pointer('pointermove', point(.7))); out.move = MX.now();
  window.dispatchEvent(pointer('pointermove', r.right + r.width)); out.clamp = MX.now();
  window.dispatchEvent(pointer('pointerup', r.right + r.width)); out.afterPause = MX.playing();
  MX.play(); await wait(60);
  bar.dispatchEvent(pointer('pointerdown', point(.2))); window.dispatchEvent(pointer('pointerup', point(.2)));
  out.playing = { now: MX.now(), playing: MX.playing() };
}
out.end = MX.END;
JS
  probe_js "$WORK/probe.html" player-drag 1000 || return 1
  judge player-drag '
if got.get("missing"):
    print(got["missing"]); sys.exit(1)
end, tol = got["end"], got["end"] * .01
for name, value, want in [("press", got["down"]["now"], .4), ("drag", got["move"], .7), ("playing press", got["playing"]["now"], .2)]:
    if abs(value - end * want) > tol:
        print("the %s puts the clock at %.0f ms, want %.0f ms" % (name, value, end * want)); sys.exit(1)
if got["down"]["playing"] or got["afterPause"]:
    print("dragging a paused video changes whether it is playing"); sys.exit(1)
if abs(got["clamp"] - end) > 1:
    print("dragging past the right edge leaves the clock at %.0f ms, want %.0f ms" % (got["clamp"], end)); sys.exit(1)
if not got["playing"]["playing"]:
    print("dragging a playing video pauses it"); sys.exit(1)
'
}

the_time_bar_marks_the_start_of_each_step() {
  build_probe || return 1
  js player-marks <<'JS'
const marks = [...document.querySelectorAll('#me-bar .me-mark')];
out.marks = marks.map(m => m.style.left);
out.steps = MX.steps.map(s => s.t / MX.END * 100);
JS
  probe_js "$WORK/probe.html" player-marks 1000 || return 1
  script_variant marks-bar 's["chapters"] = "bar"' || return 1
  build "$OUT_THEME" "$WORK/marks-bar/script.json" "$WORK/marks-bar/page.html" || return 1
  js player-chapter-marks <<'JS'
out.marks = document.querySelectorAll('#me-bar .me-mark').length;
out.steps = MX.steps.length;
JS
  probe_js "$WORK/marks-bar/page.html" player-chapter-marks 1000 || return 1
  judge player-marks '
if len(got["marks"]) != 4 or len(got["marks"]) != len(got["steps"]):
    print("the time bar has %d marks for %d steps, want 4" % (len(got["marks"]), len(got["steps"]))); sys.exit(1)
for n, (left, want) in enumerate(zip(got["marks"], got["steps"])):
    try: seen = float(left.rstrip("%"))
    except ValueError: print("mark %d has left %r" % (n + 1, left)); sys.exit(1)
    if abs(seen - want) > .5:
        print("mark %d starts at %.2f%%, want %.2f%%" % (n + 1, seen, want)); sys.exit(1)
'
  judge player-chapter-marks '
if got["marks"] != got["steps"] or not got["marks"]:
    print("the chapters bar has %d marks for %d chapters" % (got["marks"], got["steps"])); sys.exit(1)
'
}

the_time_under_the_video_shows_the_elapsed_and_total_time() {
  build_probe || return 1
  js player-time <<'JS'
const time = document.getElementById('me-time');
out.initial = time && time.textContent.trim(); out.end = MX.END;
if (time) {
  // A browser stamps a frame with the time it began, which can come before the performance.now() that
  // play read, so the first frames of a play from 0 can carry the clock below 0.
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = f => setTimeout(() => f(performance.now() - 50), 16);
  MX.seek(0, true); await wait(40); out.start = time.textContent.trim(); MX.pause();
  window.requestAnimationFrame = raf;
  MX.seek(12000, false); await wait(40); out.seek = time.textContent.trim();
  MX.play(); const before = time.textContent.trim(); await wait(1500); out.play = { before, after: time.textContent.trim() };
}
JS
  probe_js "$WORK/probe.html" player-time 1000 || return 1
  judge player-time '
import re
if not got["initial"] or not re.match(r"^\d+:\d\d / \d+:\d\d$", got["initial"]):
    print("the time reads %r, not elapsed / total" % got["initial"]); sys.exit(1)
total = got["end"] // 1000
want = "%d:%02d" % (total // 60, total % 60)
if not got["initial"].endswith(" / " + want):
    print("the total time is %r, want %s" % (got["initial"], want)); sys.exit(1)
if not got.get("start", "").startswith("0:00 / "):
    print("starting to play reads %r, want 0:00" % got.get("start")); sys.exit(1)
if not got.get("seek", "").startswith("0:12 / "):
    print("seeking to 12000 ms reads %r, want 0:12" % got.get("seek")); sys.exit(1)
if got["play"]["after"] <= got["play"]["before"]:
    print("the elapsed time does not grow while playing (%s to %s)" % (got["play"]["before"], got["play"]["after"])); sys.exit(1)
'
}

a_speed_from_the_menu_plays_the_beats_and_motions_at_that_speed() {
  build_probe || return 1
  js player-speed <<'JS'
const speed = document.getElementById('me-speed'), menu = document.getElementById('me-speed-menu');
out.before = speed && speed.textContent.trim();
if (speed) speed.click();
out.menu = menu && { shown: !menu.hidden && getComputedStyle(menu).display !== 'none', rates: [...menu.querySelectorAll('button[data-rate]')].map(b => b.dataset.rate) };
const choice = menu && menu.querySelector('button[data-rate="1.5"]');
if (choice) choice.click();
out.after = speed && speed.textContent.trim(); out.rate = typeof MX.rate === 'function' ? MX.rate() : null;
out.closed = menu && (menu.hidden || getComputedStyle(menu).display === 'none');
MX.seek(0, false); const page = performance.now(), clock = MX.now(); MX.play(); await wait(1500);
out.advance = { page: performance.now() - page, clock: MX.now() - clock, animations: document.getAnimations().filter(a => a.playState === 'running').map(a => a.playbackRate) };
JS
  probe_js "$WORK/probe.html" player-speed 1000 || return 1
  judge player-speed '
want = ["0.5", "0.75", "1", "1.25", "1.5", "2"]
if not got.get("menu") or not got["menu"]["shown"] or got["menu"]["rates"] != want:
    print("the speed menu is %s, want visible buttons at %s" % (got.get("menu"), want)); sys.exit(1)
if got["rate"] != 1.5 or got["after"] == got["before"] or not got["closed"]:
    print("choosing 1.5 leaves rate=%s, button=%r, menu closed=%s" % (got["rate"], got["after"], got["closed"])); sys.exit(1)
a = got["advance"]
if abs(a["clock"] - a["page"] * 1.5) > a["page"] * .15:
    print("the clock advanced %.0f ms in %.0f page ms at 1.5x" % (a["clock"], a["page"])); sys.exit(1)
if any(abs(rate - 1.5) > .001 for rate in a["animations"]):
    print("running animations have playback rates %s, want 1.5" % a["animations"]); sys.exit(1)
'
}

keys_play_pause_and_move_the_video_by_5_seconds() {
  build_probe || return 1
  js player-keys <<'JS'
const player = document.getElementById('me-player'), key = name => { const e = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }); player.dispatchEvent(e); return e.defaultPrevented; };
video.click(); await wait(30); out.paused = !MX.playing() && document.activeElement === player && player.getAttribute('tabindex') === '0';
out.spacePlay = key(' '); await wait(40); out.playing = MX.playing();
out.spacePause = key(' '); await wait(30); out.stopped = !MX.playing();
MX.seek(20000, false); out.right = { value: MX.now(), prevented: key('ArrowRight') }; await wait(20); out.right.value = MX.now();
out.left = { value: MX.now(), prevented: key('ArrowLeft') }; await wait(20); out.left.value = MX.now();
MX.seek(2000, false); out.edge = { prevented: key('ArrowLeft') }; await wait(20); out.edge.value = MX.now();
JS
  probe_js "$WORK/probe.html" player-keys 1000 || return 1
  judge player-keys '
if not got["paused"]:
    print("clicking the video does not pause it and focus #me-player with tabindex 0"); sys.exit(1)
if not got["spacePlay"] or not got["playing"] or not got["spacePause"] or not got["stopped"]:
    print("Space does not prevent its default and toggle play and pause"); sys.exit(1)
if not got["right"]["prevented"] or abs(got["right"]["value"] - 25000) > 50:
    print("ArrowRight reaches %.0f ms, want 25000 ms" % got["right"]["value"]); sys.exit(1)
if not got["left"]["prevented"] or abs(got["left"]["value"] - 20000) > 50:
    print("ArrowLeft reaches %.0f ms, want 20000 ms" % got["left"]["value"]); sys.exit(1)
if not got["edge"]["prevented"] or got["edge"]["value"] != 0:
    print("ArrowLeft at 2000 ms reaches %.0f ms, want 0 ms" % got["edge"]["value"]); sys.exit(1)
'
}

figures_under_the_video_draw_from_the_scripts_objects() {
  build_probe || return 1
  js figures <<'JS'
const sc = window.MX_SCRIPT, th = window.MX_THEME;
const picOf = (target, state) => {
  const [oid, pid] = target.split('.'), o = sc.objects[oid];
  const spec = pid ? (o.levels ? o.levels.flat() : o.items || []).find(n => n.id === pid) : o;
  return th.images[state ? (spec.states || {})[state] : spec.image];
};
const figs = document.getElementById('me-figures');
out.kinds = [...figs.querySelectorAll('figure[data-kind]')].map(f => f.dataset.kind);
const imgs = kind => [...figs.querySelectorAll(`figure[data-kind="${kind}"] img[data-target]`)]
  .map(i => ({ target: i.dataset.target, state: i.dataset.state || '', same: i.getAttribute('src') === picOf(i.dataset.target, i.dataset.state) }));
out.flow = imgs('flow');
out.compare = imgs('compare');
const still = figs.querySelector('figure[data-kind="still"]');
out.still = still && { objects: [...still.querySelectorAll('.obj[data-object]:not([data-off])')].map(o => o.dataset.object),
                       marks: still.querySelectorAll('[data-mark]').length, labels: [...still.querySelectorAll('li')].map(l => l.textContent.trim()) };
const table = figs.querySelector('figure[data-kind="table"] table');
out.table = table && { cols: table.querySelectorAll('thead th').length, rows: table.querySelectorAll('tbody tr').length };
out.text = [...figs.querySelectorAll('figure[data-kind]')].map(f => f.textContent);
JS
  probe_js "$WORK/probe.html" figures 1000 || return 1
  judge figures '
s = json.load(open(os.path.join(os.path.dirname(sys.argv[3]), "script.json")))
figs = s["figures"]
if got["kinds"] != [f["kind"] for f in figs]:
    print("the figures are %s" % got["kinds"]); sys.exit(1)
for fig, text in zip(figs, got["text"]):
    if fig["question"] not in text:
        print("the %s figure does not ask %r" % (fig["kind"], fig["question"])); sys.exit(1)
want_flow = [(x["target"], x.get("state", "")) for x in figs[1]["steps"]]
if [(x["target"], x["state"]) for x in got["flow"]] != want_flow or not all(x["same"] for x in got["flow"]):
    print("the flow draws %s, not the pictures of %s" % (got["flow"], want_flow)); sys.exit(1)
if [x["target"] for x in got["compare"]] != [x["target"] for x in figs[2]["sides"]] or not all(x["same"] for x in got["compare"]):
    print("the comparison draws %s" % got["compare"]); sys.exit(1)
st = got["still"] or {}
labels = list(figs[0]["labels"].values())
if st.get("objects") != s["scenes"][0]["objects"] or st.get("marks") != len(labels) or not all(any(l in x for x in st.get("labels", [])) for l in labels):
    print("the still does not show scene 0 with its labels: %s" % st); sys.exit(1)
if got["table"] != {"cols": 2, "rows": 3}:
    print("the table is %s, want 2 columns and 3 rows" % got["table"]); sys.exit(1)
'
}

# --- 4. capture and the examples ---------------------------------------------------------------------

capture_saves_scene_frames_and_a_sheet_and_prints_page_errors() {
  need "$CAPTURE" || return 1
  build_probe || return 1
  js end <<'JS'
out.end = MX.END; out.scenes = MX.SCENE_T.length;
JS
  probe_js "$WORK/probe.html" end 1000 || return 1
  python3 "$CAPTURE" scenes "$WORK/probe.html" "$WORK/frames" > "$WORK/frames.out" 2>&1 || { why="capture scenes exited $?: $(head -2 "$WORK/frames.out" | tr '\n' ' ')"; return 1; }
  python3 "$CAPTURE" sheet "$WORK/probe.html" "$WORK/sheet.png" --every 2000 > "$WORK/sheet.out" 2>&1 || { why="capture sheet exited $?: $(head -2 "$WORK/sheet.out" | tr '\n' ' ')"; return 1; }
  python3 - "$WORK/probe.html" "$WORK/broken.html" <<'PY'
import sys
page = open(sys.argv[1]).read()
j = page.rfind("</body>")
open(sys.argv[2], "w").write(page[:j] + "<script>setTimeout(() => { throw new Error('probe-boom'); }, 900);</script>" + page[j:])
PY
  python3 "$CAPTURE" scenes "$WORK/broken.html" "$WORK/broken-frames" > "$WORK/broken.out" 2>&1; local status=$?
  why="$(python3 - "$WORK/end.json" "$WORK/frames" "$WORK/frames.out" "$WORK/sheet.png" "$WORK/sheet.out" "$WORK/broken.out" "$status" <<'PY'
import json, os, struct, sys
end, frames, frames_out, sheet, sheet_out, broken_out, status = sys.argv[1:8]
got = json.load(open(end))
def size(path):
    raw = open(path, "rb").read(24)
    return struct.unpack(">II", raw[16:24]) if raw[:8] == b"\x89PNG\r\n\x1a\n" else None
for i in range(1, got["scenes"] + 1):
    for when in ("mid", "end"):
        path = os.path.join(frames, "scene-%02d-%s.png" % (i, when))
        if not os.path.exists(path) or size(path) != (896, 504):
            print("no 896 x 504 frame %s" % os.path.basename(path)); sys.exit(1)
if "page errors: 0" not in open(frames_out).read():
    print("capture scenes did not report the errors of the page"); sys.exit(1)
frames_in_sheet = got["end"] // 2000 + 1
if not os.path.exists(sheet) or not size(sheet) or "sheet: %d frames every 2000 ms" % frames_in_sheet not in open(sheet_out).read():
    print("capture sheet did not save %d frames" % frames_in_sheet); sys.exit(1)
if "page errors: 0" not in open(sheet_out).read():
    print("capture sheet did not report the errors of the page"); sys.exit(1)
text = open(broken_out).read()
if status != "1" or "page error:" not in text or "probe-boom" not in text:
    print("capture did not print the error of a broken page (exit %s)" % status); sys.exit(1)
PY
)" || return 1
  why=""
}

both_examples_build_as_scripts_with_the_default_theme() {
  need "$CACHE_SCRIPT" "$REDELIVERY_SCRIPT" "$PIXEL/theme.json" || return 1
  build "$PIXEL" "$CACHE_SCRIPT" "$WORK/cache-pixel.html" || return 1
  build "$PIXEL" "$REDELIVERY_SCRIPT" "$WORK/redelivery-pixel.html" || return 1
  js example <<'JS'
out.scenes = MX.SCENE_T.length; out.steps = MX.steps.length; out.figures = document.querySelectorAll('#me-figures figure[data-kind]').length;
JS
  local example script
  for example in cache redelivery; do
    script="$CACHE_SCRIPT"; [ "$example" = redelivery ] && script="$REDELIVERY_SCRIPT"
    cp "$WORK/example.js" "$WORK/example-$example.js"
    probe_js "$WORK/$example-pixel.html" "example-$example" 1000 || return 1
    judge "example-$example" '
s = json.load(open("'"$script"'"))
if got["scenes"] != len(s["scenes"]) or got["steps"] < 2 or got["figures"] != len(s.get("figures", [])):
    print("the video has %d scenes, %d steps, and %d figures" % (got["scenes"], got["steps"], got["figures"])); sys.exit(1)
' || { why="$example: $why"; return 1; }
  done
}

# --- 5. the MP4 and the pixels it needs --------------------------------------------------------------

# record_probe: records a short video of one scene (cast on the left only) as $WORK/rec.mp4 once, and
# saves its end in milliseconds to $WORK/rec-end.json.
record_probe() {
  [ -s "$WORK/rec.mp4" ] && return 0
  need "$RECORD" || return 1
  make_outside || return 1
  python3 - "$OUT_SCRIPT/script.json" "$OUT_SCRIPT/record.json" <<'PY'
import json, sys
s = json.load(open(sys.argv[1]))
s["scenes"] = [s["scenes"][1]]
s["figures"] = []
json.dump(s, open(sys.argv[2], "w"), indent=1)
PY
  build "$OUT_THEME" "$OUT_SCRIPT/record.json" "$WORK/rec.html" || return 1
  js rec-end <<'JS'
out.end = MX.END;
JS
  probe_js "$WORK/rec.html" rec-end 1000 || return 1
  python3 "$RECORD" "$WORK/rec.html" "$WORK/rec.mp4" > "$WORK/rec.out" 2>&1 || { why="record exited $?: $(head -3 "$WORK/rec.out" | tr '\n' ' ')"; return 1; }
  [ -s "$WORK/rec.mp4" ] || { why="record wrote no MP4"; return 1; }
}

# frame_rgb <seconds> <x> <y> <w> <h> <out>: saves the pixels of a rect of the MP4 frame at a time as
# raw RGB bytes.
frame_rgb() {
  command -v ffmpeg > /dev/null 2>&1 || { why="no ffmpeg to read the MP4 with"; return 1; }
  ffmpeg -v error -y -ss "$1" -i "$WORK/rec.mp4" -frames:v 1 -vf "crop=$4:$5:$2:$3" -f rawvideo -pix_fmt rgb24 "$6" 2> "$6.err" \
    || { why="ffmpeg could not read the frame at $1 s: $(head -1 "$6.err")"; return 1; }
}

record_writes_a_1920x1080_mp4_at_30_fps_that_covers_the_whole_video() {
  record_probe || return 1
  command -v ffprobe > /dev/null 2>&1 || { why="no ffprobe to read the MP4 with"; return 1; }
  ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,width,height,r_frame_rate:format=duration -of json "$WORK/rec.mp4" > "$WORK/rec.probe" 2>&1 \
    || { why="ffprobe could not read the MP4: $(head -1 "$WORK/rec.probe")"; return 1; }
  why="$(python3 - "$WORK/rec.probe" "$WORK/rec-end.json" <<'PY'
import json, sys
info = json.load(open(sys.argv[1]))
stream, end = info["streams"][0], json.load(open(sys.argv[2]))["end"]
if (stream["width"], stream["height"]) != (1920, 1080):
    print("the MP4 is %d x %d" % (stream["width"], stream["height"])); sys.exit(1)
if stream["r_frame_rate"] != "30/1":
    print("the MP4 plays at %s frames per second" % stream["r_frame_rate"]); sys.exit(1)
if float(info["format"]["duration"]) * 1000 < end:
    print("the MP4 lasts %s s, shorter than the video's %d ms" % (info["format"]["duration"], end)); sys.exit(1)
PY
)" || return 1
  why=""
}

the_mp4_shows_no_bar_of_steps_and_no_pause_badge() {
  record_probe || return 1
  local late last
  read -r late last < <(python3 -c 'import json, sys; e = json.load(open(sys.argv[1]))["end"]; print("%.3f %.3f" % (e * 0.9 / 1000, e / 1000 + 0.3))' "$WORK/rec-end.json")
  # The bar runs along the bottom of the frame; its middle holds nothing else in this scene. The pause
  # badge sits at the right end of the row of the bar, down to the bottom edge, once the video has ended.
  frame_rgb "$late" 600 1035 720 40 "$WORK/rec-bar-late.rgb" || return 1
  frame_rgb "$last" 600 1035 720 40 "$WORK/rec-bar-last.rgb" || return 1
  frame_rgb "$last" 1820 1010 100 70 "$WORK/rec-badge.rgb" || return 1
  why="$(python3 - "$WORK" <<'PY'
import os, sys
work = sys.argv[1]
bg = (0xf6, 0xf1, 0xea)
def marked(name):
    raw = open(os.path.join(work, name), "rb").read()
    return sum(1 for i in range(0, len(raw), 3) if max(abs(raw[i + k] - bg[k]) for k in range(3)) > 40)
for name, what in (("rec-bar-late.rgb", "near the end"), ("rec-bar-last.rgb", "at the end")):
    n = marked(name)
    if n:
        print("the bottom of the frame %s holds %d pixels of a bar" % (what, n)); sys.exit(1)
n = marked("rec-badge.rgb")
if n:
    print("the bottom right of the last frame holds %d pixels of a pause badge" % n); sys.exit(1)
PY
)" || return 1
  why=""
}

record_without_ffmpeg_says_how_to_install_it_and_writes_nothing() {
  need "$RECORD" || return 1
  build_probe || return 1
  local real status
  real="$(python3 -c 'import os, sys; print(os.path.realpath(sys.executable))')"
  mkdir -p "$WORK/noff"; ln -sf "$real" "$WORK/noff/python3"
  env -u MOTION_EXPLAINER_FFMPEG PATH="$WORK/noff" "$WORK/noff/python3" "$RECORD" "$WORK/probe.html" "$WORK/noff/out.mp4" > "$WORK/noff.out" 2>&1; status=$?
  [ "$status" -eq 3 ] || { why="record exited $status without ffmpeg: $(head -2 "$WORK/noff.out" | tr '\n' ' ')"; return 1; }
  [ ! -e "$WORK/noff/out.mp4" ] || { why="record wrote a file without ffmpeg"; return 1; }
  grep -qi "install ffmpeg" "$WORK/noff.out" || { why="record did not say how to install ffmpeg: $(head -2 "$WORK/noff.out" | tr '\n' ' ')"; return 1; }
}

build_keeps_faces_at_the_width_the_mp4_shows_them_and_script_pictures_up_to_4800_pixels() {
  need "$BUILD" || return 1
  make_outside || return 1
  local big="$WORK/big"
  mkdir -p "$big/theme" "$big/script"
  python3 - "$OUT_THEME" "$big" <<'PY' || { why="the large pictures could not be written"; return 1; }
import json, os, struct, sys, zlib
src, big = sys.argv[1], sys.argv[2]
def png(path, w, h, color):
    row = b"\x00" + bytes(color) * w
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
                + chunk(b"IDAT", zlib.compress(row * h, 6)) + chunk(b"IEND", b""))
# One character whose faces are 1000 pixels wide, shown at a quarter of that, 250 pixels.
png(os.path.join(big, "theme", "face.png"), 1000, 1200, (40, 120, 120, 255))
theme = json.load(open(os.path.join(src, "theme.json")))
theme["characterScale"] = 0.25
theme["characters"] = {"one": {"default": "wait", "faces": {"wait": "face.png"}}}
theme["images"] = {}
json.dump(theme, open(os.path.join(big, "theme", "theme.json"), "w"))
# A picture of the script, 6000 pixels wide, without px.
png(os.path.join(big, "script", "wide.png"), 6000, 300, (250, 250, 250, 255))
script = {"lang": "en", "title": "Pixels", "cast": {"a": {"character": "one", "label": "A"}},
          "images": {"wide": {"file": "wide.png"}},
          "objects": {"page": {"type": "screen", "image": "wide", "address": "pixels", "width": 620}},
          "scenes": [{"chapter": "One", "cast": ["a"], "objects": ["page"], "beats": [{"do": "say", "who": "a", "text": "A wide page."}]}],
          "figures": []}
json.dump(script, open(os.path.join(big, "script", "script.json"), "w"))
PY
  build "$big/theme" "$big/script/script.json" "$WORK/big.html" || return 1
  why="$(python3 - "$WORK/big.html" <<'PY'
import base64, math, sys
from mxpage import held
page = open(sys.argv[1]).read()
theme = held(page, "MX_THEME")
def webp(uri):
    raw = base64.b64decode(uri.split(",", 1)[1])
    if raw[:4] != b"RIFF" or raw[8:12] != b"WEBP":
        return None, None
    kind = raw[12:16]
    if kind == b"VP8X":
        size = (1 + int.from_bytes(raw[24:27], "little"), 1 + int.from_bytes(raw[27:30], "little"))
    elif kind == b"VP8 ":
        size = (int.from_bytes(raw[26:28], "little") & 0x3fff, int.from_bytes(raw[28:30], "little") & 0x3fff)
    elif kind == b"VP8L":
        bits = int.from_bytes(raw[21:25], "little")
        size = ((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1)
    else:
        return None, None
    image_kind = kind
    if kind == b"VP8X":
        pos = 12
        while pos + 8 <= len(raw):
            chunk, n = raw[pos:pos + 4], int.from_bytes(raw[pos + 4:pos + 8], "little")
            if chunk in (b"VP8 ", b"VP8L"):
                image_kind = chunk
                break
            pos += 8 + n + (n & 1)
    return size, image_kind
one = theme["characters"]["one"]
face, kind = webp(theme["images"][one["faces"]["wait"]])
wanted = math.ceil(one["width"] * 1920 / 896)
if one["width"] != 250 or not face or abs(face[0] - wanted) > 1:
    print("the character shows at %s pixels and its face is kept at %s" % (one["width"], face)); sys.exit(1)
if kind != b"VP8 ":
    print("the character's face is %s, want a lossy VP8 image" % (kind.decode("ascii", "replace") if kind else "not WebP")); sys.exit(1)
wide, _ = webp(theme["images"]["wide"])
if not wide or wide[0] != 4800:
    print("the 6000-pixel picture of the script is kept at %s" % (wide,)); sys.exit(1)
PY
)" || return 1
  why=""
}

the_redelivery_page_holds_at_most_half_the_face_bytes_of_2_0_1() {
  build "$PIXEL" "$REDELIVERY_SCRIPT" "$WORK/redelivery-face-bytes.html" || return 1
  why="$(python3 - "$WORK/redelivery-face-bytes.html" <<'PY'
import base64, sys
from mxpage import held
theme = held(open(sys.argv[1]).read(), "MX_THEME") or {}
try:
    faces = [theme["images"][key] for ch in theme["characters"].values() for key in ch["faces"].values()]
    total = sum(len(base64.b64decode(uri.split(",", 1)[1])) for uri in faces)
except (KeyError, ValueError):
    print("the redelivery page does not hold every face picture its characters name"); sys.exit(1)
# motion-explainer 2.0.1 writes 281134 bytes of faces for this example.
limit = 281134 // 2
if total > limit:
    print("the redelivery page holds %d bytes of faces, want at most %d" % (total, limit)); sys.exit(1)
PY
)" || return 1
  why=""
}

every_face_stays_within_30_db_of_its_theme_picture_at_the_mp4_size() {
  command -v uv >/dev/null 2>&1 || { why="uv is missing; install uv to compare the face pictures with Pillow"; return 1; }
  local all="$WORK/all-faces"
  mkdir -p "$all"
  python3 - "$PIXEL/theme.json" "$all/script.json" <<'PY' || { why="the script of every face could not be written"; return 1; }
import json, sys
theme = json.load(open(sys.argv[1]))
cast = {name: {"character": name, "label": name} for name in theme["characters"]}
beats = [{"do": "say", "who": name, "face": face, "text": "%s %s" % (name, face)}
         for name, ch in theme["characters"].items() for face in ch["faces"]]
script = {"lang": "en", "title": "Every face", "cast": cast, "objects": {},
          "scenes": [{"chapter": "Faces", "cast": list(cast), "beats": beats}], "figures": []}
json.dump(script, open(sys.argv[2], "w"))
PY
  build "$PIXEL" "$all/script.json" "$WORK/all-faces.html" || return 1
  why="$(uv run --quiet --with Pillow==13.0.0 python3 - "$WORK/all-faces.html" "$PIXEL" <<'PY'
import base64, io, json, math, os, sys
from PIL import Image, ImageChops, ImageColor
from mxpage import held

page = open(sys.argv[1]).read()
folder = sys.argv[2]
source = json.load(open(os.path.join(folder, "theme.json")))
built = held(page, "MX_THEME") or {}
bg = ImageColor.getrgb(source["colors"]["bg"])

def visible_box(im):
    return im.getchannel("A").point(lambda a: 255 if a > 12 else 0).getbbox() or (0, 0, im.width, im.height)

def on_bg(im):
    out = Image.new("RGB", im.size, bg)
    out.paste(im.convert("RGB"), mask=im.getchannel("A"))
    return out

for character, ch in source["characters"].items():
    originals = {face: Image.open(os.path.join(folder, path)).convert("RGBA") for face, path in ch["faces"].items()}
    boxes = [visible_box(im) for im in originals.values()]
    box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    for face, original in originals.items():
        try:
            key = built["characters"][character]["faces"][face]
            uri = built["images"][key]
            decoded = Image.open(io.BytesIO(base64.b64decode(uri.split(",", 1)[1]))).convert("RGBA")
        except (KeyError, ValueError, OSError):
            print("%s %s is not held as a decodable face picture" % (character, face)); sys.exit(1)
        reference = original.crop(box).resize(decoded.size, Image.Resampling.LANCZOS)
        diff = ImageChops.difference(on_bg(reference), on_bg(decoded))
        squared = sum((value % 256) ** 2 * count for value, count in enumerate(diff.histogram()))
        mse = squared / (decoded.width * decoded.height * 3)
        db = float("inf") if mse == 0 else 10 * math.log10(255 * 255 / mse)
        if db < 30:
            print("%s %s stays within %.2f dB of its theme picture, want at least 30 dB" % (character, face, db)); sys.exit(1)
PY
)" || return 1
  why=""
}

motion_explainer_is_released_as_2_0_2_with_the_smaller_faces() {
  need "$PLUGIN/CHANGELOG.md" "$PLUGIN/.claude-plugin/plugin.json" "$PLUGIN/.codex-plugin/plugin.json" \
    "$PLUGIN/../../README.md" "$PLUGIN/../../README.ja.md" || return 1
  why="$(python3 - "$PLUGIN" "$PLUGIN/../../README.md" "$PLUGIN/../../README.ja.md" <<'PY'
import json, os, re, sys
plugin = sys.argv[1]
changelog = open(os.path.join(plugin, "CHANGELOG.md")).read()
releases = re.findall(r"^## \[([0-9]+\.[0-9]+\.[0-9]+)\] - [0-9]{4}-[0-9]{2}-[0-9]{2}$", changelog, re.M)
section = re.search(r"^## \[2\.0\.2\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)", changelog, re.M | re.S)
if not section or not re.search(r"\bface\w*\b", section.group(1), re.I):
    print("CHANGELOG.md has no 2.0.2 release that names the faces"); sys.exit(1)
newest = releases[0] if releases else ""
if not newest:
    print("CHANGELOG.md has no motion-explainer release"); sys.exit(1)
for manifest in (".claude-plugin/plugin.json", ".codex-plugin/plugin.json"):
    version = json.load(open(os.path.join(plugin, manifest))).get("version")
    if version != newest:
        print("%s is %s, want %s" % (manifest, version, newest)); sys.exit(1)
for readme in sys.argv[2:]:
    row = next((line for line in open(readme) if re.match(r"^\| \[motion-explainer\]\(plugins/motion-explainer\) \|", line)), "")
    want = "| [%s](plugins/motion-explainer/CHANGELOG.md) |" % newest
    if want not in row:
        print("%s does not name motion-explainer %s" % (os.path.basename(readme), newest)); sys.exit(1)
PY
)" || return 1
  why=""
}

motion_explainer_is_released_as_2_0_3_with_the_fixed_play_button() {
  need "$PLUGIN/CHANGELOG.md" "$PLUGIN/.claude-plugin/plugin.json" "$PLUGIN/.codex-plugin/plugin.json" \
    "$PLUGIN/../../README.md" "$PLUGIN/../../README.ja.md" || return 1
  why="$(python3 - "$PLUGIN" "$PLUGIN/../../README.md" "$PLUGIN/../../README.ja.md" <<'PY'
import json, os, re, sys
plugin = sys.argv[1]
changelog = open(os.path.join(plugin, "CHANGELOG.md")).read()
releases = re.findall(r"^## \[([0-9]+\.[0-9]+\.[0-9]+)\] - [0-9]{4}-[0-9]{2}-[0-9]{2}$", changelog, re.M)
section = re.search(r"^## \[2\.0\.3\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)", changelog, re.M | re.S)
if not section or not re.search(r"\bplay button\b", section.group(1), re.I):
    print("CHANGELOG.md has no 2.0.3 release that names the play button"); sys.exit(1)
newest = releases[0] if releases else ""
if not newest:
    print("CHANGELOG.md has no motion-explainer release"); sys.exit(1)
for manifest in (".claude-plugin/plugin.json", ".codex-plugin/plugin.json"):
    version = json.load(open(os.path.join(plugin, manifest))).get("version")
    if version != newest:
        print("%s is %s, want %s" % (manifest, version, newest)); sys.exit(1)
for readme in sys.argv[2:]:
    row = next((line for line in open(readme) if re.match(r"^\| \[motion-explainer\]\(plugins/motion-explainer\) \|", line)), "")
    want = "| [%s](plugins/motion-explainer/CHANGELOG.md) |" % newest
    if want not in row:
        print("%s does not name motion-explainer %s" % (os.path.basename(readme), newest)); sys.exit(1)
PY
)" || return 1
  why=""
}

motion_explainer_is_released_as_2_0_4_with_the_plain_words_rules() {
  need "$PLUGIN/CHANGELOG.md" "$PLUGIN/.claude-plugin/plugin.json" "$PLUGIN/.codex-plugin/plugin.json" \
    "$PLUGIN/../../README.md" "$PLUGIN/../../README.ja.md" || return 1
  why="$(python3 - "$PLUGIN" "$PLUGIN/../../README.md" "$PLUGIN/../../README.ja.md" <<'PY'
import json, os, re, sys
plugin = sys.argv[1]
changelog = open(os.path.join(plugin, "CHANGELOG.md")).read()
releases = re.findall(r"^## \[([0-9]+\.[0-9]+\.[0-9]+)\] - [0-9]{4}-[0-9]{2}-[0-9]{2}$", changelog, re.M)
section = re.search(r"^## \[2\.0\.4\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)", changelog, re.M | re.S)
if not section or not re.search(r"\bcode\b", section.group(1), re.I):
    print("CHANGELOG.md has no 2.0.4 release that names code on screen"); sys.exit(1)
newest = releases[0] if releases else ""
if not newest:
    print("CHANGELOG.md has no motion-explainer release"); sys.exit(1)
for manifest in (".claude-plugin/plugin.json", ".codex-plugin/plugin.json"):
    version = json.load(open(os.path.join(plugin, manifest))).get("version")
    if version != newest:
        print("%s is %s, want %s" % (manifest, version, newest)); sys.exit(1)
for readme in sys.argv[2:]:
    row = next((line for line in open(readme) if re.match(r"^\| \[motion-explainer\]\(plugins/motion-explainer\) \|", line)), "")
    want = "| [%s](plugins/motion-explainer/CHANGELOG.md) |" % newest
    if want not in row:
        print("%s does not name motion-explainer %s" % (os.path.basename(readme), newest)); sys.exit(1)
PY
)" || return 1
  why=""
}

# The 2.0.5 release names the whole stamp.
motion_explainer_is_released_as_2_0_5_with_the_whole_stamp() {
  need "$PLUGIN/CHANGELOG.md" || return 1
  why="$(python3 - "$PLUGIN" <<'PY'
import os, re, sys
plugin = sys.argv[1]
changelog = open(os.path.join(plugin, "CHANGELOG.md")).read()
section = re.search(r"^## \[2\.0\.5\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)", changelog, re.M | re.S)
if not section or not re.search(r"\bstamp\b", section.group(1), re.I):
    print("CHANGELOG.md has no 2.0.5 release that names the stamp"); sys.exit(1)
PY
)" || return 1
  why=""
}

# The 2.1.0 release names at of a fly.
motion_explainer_is_released_as_2_1_0_with_the_landing_point() {
  need "$PLUGIN/CHANGELOG.md" || return 1
  why="$(python3 - "$PLUGIN" <<'PY'
import os, re, sys
plugin = sys.argv[1]
changelog = open(os.path.join(plugin, "CHANGELOG.md")).read()
section = re.search(r"^## \[2\.1\.0\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)", changelog, re.M | re.S)
if not section or not re.search(r"\bfly\b.*\bat\b|\bat\b.*\bfly\b", section.group(1), re.I | re.S):
    print("CHANGELOG.md has no 2.1.0 release that names at of a fly"); sys.exit(1)
PY
)" || return 1
  why=""
}

# The 2.1.1 release names a flying picture.
motion_explainer_is_released_as_2_1_1_with_the_fly_height() {
  need "$PLUGIN/CHANGELOG.md" || return 1
  why="$(python3 - "$PLUGIN" <<'PY'
import os, re, sys
plugin = sys.argv[1]
changelog = open(os.path.join(plugin, "CHANGELOG.md")).read()
section = re.search(r"^## \[2\.1\.1\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)", changelog, re.M | re.S)
if not section or not re.search(r"\bflying picture\b", section.group(1), re.I):
    print("CHANGELOG.md has no 2.1.1 release that names a flying picture"); sys.exit(1)
PY
)" || return 1
  why=""
}

motion_explainer_is_released_as_2_2_0_with_the_tilt() {
  need "$PLUGIN/CHANGELOG.md" || return 1
  why="$(python3 - "$PLUGIN" <<'PY'
import os, re, sys
plugin = sys.argv[1]
changelog = open(os.path.join(plugin, "CHANGELOG.md")).read()
section = re.search(r"^## \[2\.2\.0\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)", changelog, re.M | re.S)
if not section or not re.search(r"\btilt\b", section.group(1), re.I):
    print("CHANGELOG.md has no 2.2.0 release that names tilt"); sys.exit(1)
PY
)" || return 1
  why=""
}

# An effect word is painted on Sakuga's page-wide canvas.  The probes below wrap sfx before playback, then
# turn the opaque pixels of SakugaFX.paint() with the same size and rotation as sfx.  This deliberately
# judges the painted word rather than a convenient rectangular stand-in.
effect_word_probe() { # effect_word_probe <page> <probe>
  local page="$1" probe="$2"
  js "$probe" <<'JS'
const FX = window.SakugaFX, calls = [], original = FX.sfx;
FX.sfx = function (name, x, y, options) { calls.push({name, x, y, ...options}); return original.apply(this, arguments); };
const rect = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
const textRects = e => { const a = []; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let n; n = w.nextNode();) { const q = new Range(); q.selectNodeContents(n); for (const r of q.getClientRects()) if (r.width && r.height) a.push([r.left, r.top, r.right, r.bottom]); } return a; };
const wordPixels = c => {
  const p = FX.paint(c.name), d = p.getContext('2d').getImageData(0, 0, p.width, p.height).data;
  const s = c.size / FX.words[c.name][0], co = Math.cos(c.rot), si = Math.sin(c.rot), out = [];
  for (let y = 0; y < p.height; y += 2) for (let x = 0; x < p.width; x += 2) if (d[(y * p.width + x) * 4 + 3] > 12) {
    const dx = (x + .5 - p.width / 2) * s, dy = (y + .5 - p.height / 2) * s;
    out.push([c.x + dx * co - dy * si, c.y + dx * si + dy * co]);
  }
  return out;
};
MX.seek(0, true);
const deadline = performance.now() + MX.END + 1500;
while (!calls.length && performance.now() < deadline) await wait(20);
if (calls.length !== 1) throw new Error(`sfx calls were ${calls.length}, want one`);
// Let a show or fly finish before reading the settled word.  Its 0.95 s life still includes this sample.
await wait(450);
for (const a of document.getAnimations()) { try { a.finish(); } catch (e) {} }
out.word = calls[0]; out.pixels = wordPixels(calls[0]);
out.stage = rect(video.querySelector('.cv'));
out.k = video.clientWidth / 896; // engine.js sets k to mx.clientWidth / W, and W is 896.
out.objects = Object.fromEntries([...video.querySelectorAll('.obj[data-object]:not([data-off])')].map(e => [e.dataset.object, rect(e.firstElementChild)]));
out.nodes = Object.fromEntries([...video.querySelectorAll('.node:not([data-off])')].map(e => [e.querySelector('.nlabel').textContent.trim(), rect(e)]));
out.nameTags = [...video.querySelectorAll('.node:not([data-off]) .nlabel, .prop:not([data-off]) .plabel, .holder:not([data-off]) .hlabel')].map(rect);
out.nameTagTexts = [...video.querySelectorAll('.node:not([data-off]) .nlabel, .prop:not([data-off]) .plabel, .holder:not([data-off]) .hlabel')].flatMap(textRects);
out.actors = Object.fromEntries([...video.querySelectorAll('.actor:not([data-off])')].map(e => [e.dataset.actor, rect(e)]));
out.objectPictures = Object.fromEntries([...video.querySelectorAll('.obj[data-object]:not([data-off])')].map(e => {
  const p = e.querySelector('.ppic, .npic, .part.pic'); return [e.dataset.object, p ? rect(p) : null];
}));
out.pictures = Object.values(out.objectPictures).filter(Boolean);
out.texts = [...video.querySelectorAll('.obj:not([data-off])')].flatMap(textRects);
out.cast = [
  ...video.querySelectorAll('.actor:not([data-off]) img'),
  ...video.querySelectorAll('.bubble:not([data-off])')
].map(rect).concat(
  [...video.querySelectorAll('.actor:not([data-off]), .bubble:not([data-off])')].flatMap(textRects)
);
out.lines = [...video.querySelectorAll('.edges path.line:not([data-off]), .links path.line:not([data-off])')].map(p => {
  const svg = p.ownerSVGElement, r = svg.getBoundingClientRect(), q = svg.viewBox.baseVal;
  return { d: p.getAttribute('d'), x: r.left, y: r.top, sx: r.width / q.width, sy: r.height / q.height };
});
const hitsStroke = (p, pixels) => {
  const inverse = p.getScreenCTM().inverse();
  return pixels.some(([x, y]) => p.isPointInStroke(new DOMPoint(x, y).matrixTransform(inverse)));
};
out.edgeHit = [...video.querySelectorAll('.edges path.line:not([data-off]), .links path.line:not([data-off])')].some(p => {
  return hitsStroke(p, out.pixels);
});
const mid = r => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
const script = window.MX_SCRIPT;
const beat = script.scenes.flatMap(scene => scene.beats).find(b => (b.fx && b.fx.word) || (b.land && b.land.word));
const fx = beat && (beat.fx || beat.land);
const targetRect = target => {
  if (!target) return null;
  if (!target.includes('.')) return out.objects[target] || out.actors[target] || null;
  const [object, id] = target.split('.', 2);
  const node = (script.objects[object]?.levels || []).flat().find(n => n.id === id);
  return node && out.nodes[node.label];
};
const first = (() => {
  if (!beat || !fx) return null;
  let p;
  if (beat.do === 'fly') {
    const r = out.objectPictures[beat.to], at = beat.at || [.5, .5];
    p = r && [r[0] + (r[2] - r[0]) * at[0], r[1] + (r[3] - r[1]) * at[1]];
  } else {
    const r = targetRect(beat.fxAt || beat.target || beat.who);
    p = r && mid(r);
  }
  return p && [p[0] + (fx.dx ?? 0) * out.k, p[1] + (fx.dy ?? -46) * out.k];
})();
const covers = pixels => ({
  picture: out.pictures.some(r => pixels.some(p => p[0] >= r[0] - 2 && p[0] <= r[2] + 2 && p[1] >= r[1] - 2 && p[1] <= r[3] + 2)),
  text: out.texts.some(r => pixels.some(p => p[0] >= r[0] - 2 && p[0] <= r[2] + 2 && p[1] >= r[1] - 2 && p[1] <= r[3] + 2)),
  cast: out.cast.some(r => pixels.some(p => p[0] >= r[0] - 2 && p[0] <= r[2] + 2 && p[1] >= r[1] - 2 && p[1] <= r[3] + 2)),
  edge: [...video.querySelectorAll('.edges path.line:not([data-off]), .links path.line:not([data-off])')].some(p => {
      return hitsStroke(p, pixels);
  })
});
out.first = first && {x: first[0], y: first[1]};
out.firstPixels = first ? wordPixels({...calls[0], size: (fx.size ?? 88) * out.k, x: first[0], y: first[1]}) : [];
out.firstCoverage = covers(out.firstPixels); out.coverage = covers(out.pixels);
out.paintedWidth = out.pixels.length ? Math.max(...out.pixels.map(p => p[0])) - Math.min(...out.pixels.map(p => p[0])) : 0;
JS
  probe_js "$page" "$probe" 1000
}

effect_word_precondition() { # effect_word_precondition <probe> <kind>
  local probe="$1" kind="$2"
  judge "$probe" "
if not got['firstCoverage']['$kind']:
    print('the first spot does not cover a $kind'); sys.exit(1)
if any(v for k, v in got['firstCoverage'].items() if k != '$kind'):
    print('the first spot covers something besides the $kind'); sys.exit(1)
"
}

effect_word_judge_clear() { # effect_word_judge_clear <probe> <what> [inside]
  local probe="$1" what="$2" inside="${3:-}"
  judge "$probe" "
def in_rect(p, r, m=2): return r[0]-m <= p[0] <= r[2]+m and r[1]-m <= p[1] <= r[3]+m
def hits(rects): return any(in_rect(p, r) for p in got['pixels'] for r in rects)
if not got['pixels']:
    print('the effect word painted no pixels'); sys.exit(1)
if '$what' != 'stage' and got['coverage']['$what']:
    print('the effect word still covers a $what'); sys.exit(1)
if '$what' == 'stage' and any(got['coverage'].values()):
    print('the effect word still covers something drawn'); sys.exit(1)
if '$what' != 'stage' and any(v for k, v in got['coverage'].items() if k != '$what'):
    print('the effect word still covers something besides the $what'); sys.exit(1)
if '$inside':
    s = got['stage']
    if any(not in_rect(p, s, -2) for p in got['pixels']):
        print('the moved effect word leaves the stage'); sys.exit(1)
"
}

effect_word_variant() { # effect_word_variant <name> <Python that replaces s>
  script_variant "$1" "$2" || return 1
  build "$OUT_THEME" "$WORK/$1/script.json" "$WORK/$1/page.html"
}

an_effect_word_that_would_cover_a_picture_moves_to_the_nearest_free_spot() {
  effect_word_variant word-picture '
s["objects"] = {"left": {"type":"prop", "image":"tag", "width":100}, "right": {"type":"prop", "image":"tag", "width":100}}
s["scenes"] = [{"cast": [], "objects": ["left", "right"], "layout":[["left"], ["right"]], "beats": [{"do":"show", "target":"left", "fx":{"word":"pon", "dx":190, "dy":0}}]}]
s["figures"] = []
' || return 1
  effect_word_probe "$WORK/word-picture/page.html" word-picture || return 1
  effect_word_precondition word-picture picture || return 1
  effect_word_judge_clear word-picture picture || return 1
  judge word-picture '
first = (got["first"]["x"], got["first"]["y"])
if ((got["word"]["x"] - first[0]) ** 2 + (got["word"]["y"] - first[1]) ** 2) ** .5 > got["paintedWidth"] * 2:
    print("the effect word moved farther than two word widths from its first spot"); sys.exit(1)
'
}

an_effect_word_that_would_cover_a_text_moves_off_it() {
  effect_word_variant word-text '
s["objects"] = {"tag": {"type":"prop", "image":"tag", "label":"Named picture", "width":130}}
s["scenes"] = [{"cast": [], "objects": ["tag"], "beats": [{"do":"show", "target":"tag", "fx":{"word":"pon", "size":50, "dy":111}}]}]
s["figures"] = []
' || return 1
  effect_word_probe "$WORK/word-text/page.html" word-text || return 1
  effect_word_precondition word-text text || return 1
  effect_word_judge_clear word-text text
}

an_effect_word_that_would_touch_a_name_tag_moves_clear_of_the_tag() {
  effect_word_variant word-name-tag '
s["objects"] = {"tree": {"type":"nodes", "levels":[[{"id":"tagged", "image":"tag", "label":"I"}]]}}
s["scenes"] = [{"cast": [], "objects": ["tree"], "beats": [{"do":"show", "target":"tree.tagged", "fx":{"word":"pon", "size":18, "dx":20, "dy":45}}]}]
s["figures"] = []
' || return 1
  effect_word_probe "$WORK/word-name-tag/page.html" word-name-tag || return 1
  judge word-name-tag '
def intersects(pixels, rect): return any(rect[0] <= x <= rect[2] and rect[1] <= y <= rect[3] for x, y in pixels)
if len(got["nameTags"]) != 1:
    print("the fixture has %d name tags, want one" % len(got["nameTags"])); sys.exit(1)
if not intersects(got["firstPixels"], got["nameTags"][0]):
    print("the fixture does not cover a tag without its letters"); sys.exit(1)
if any(intersects(got["firstPixels"], rect) for rect in got["nameTagTexts"]):
    print("the fixture does not cover a tag without its letters"); sys.exit(1)
if intersects(got["pixels"], got["nameTags"][0]):
    print("the effect word still touches the name tag"); sys.exit(1)
'
}

an_effect_word_that_would_cover_an_edge_line_moves_off_it() {
  effect_word_variant word-edge '
s["objects"] = {"tree": {"type":"nodes", "rowGap":300, "levels":[[{"id":"parent", "image":"tag", "label":"Parent"}], [{"id":"child", "image":"tag", "label":"Child"}]]}}
s["scenes"] = [{"cast": [], "objects": ["tree"], "beats": [{"do":"show", "target":"tree.child", "fx":{"word":"pon", "size":50, "dx":0, "dy":-208}}]}]
s["figures"] = []
' || return 1
  effect_word_probe "$WORK/word-edge/page.html" word-edge || return 1
  effect_word_precondition word-edge edge || return 1
  judge word-edge '
if not got["lines"]: print("the fixture drew no edge line"); sys.exit(1)
if got["coverage"]["edge"]: print("the effect word covers an edge stroke"); sys.exit(1)
if any(v for k, v in got["coverage"].items() if k != "edge"):
    print("the effect word covers something besides the edge line"); sys.exit(1)
'
}

an_effect_word_that_would_cover_the_cast_moves_off_it() {
  effect_word_variant word-cast '
s["objects"] = {"tag": {"type":"prop", "image":"tag", "width":110}}
s["scenes"] = [{"cast": ["a"], "objects": ["tag"], "beats": [{"do":"say", "who":"a", "text":"A bubble.", "fx":{"word":"pon", "dy":0}}]}]
s["figures"] = []
' || return 1
  effect_word_probe "$WORK/word-cast/page.html" word-cast || return 1
  effect_word_precondition word-cast cast || return 1
  effect_word_judge_clear word-cast cast
}

a_moved_effect_word_stays_inside_the_stage() {
  effect_word_variant word-stage '
s["objects"] = {"left": {"type":"prop", "image":"tag", "width":220}, "middle-left": {"type":"prop", "image":"tag", "width":220}, "middle-right": {"type":"prop", "image":"tag", "width":220}, "right": {"type":"prop", "image":"tag", "width":220}}
s["scenes"] = [{"cast": [], "objects": ["left", "middle-left", "middle-right", "right"], "layout":[["left"], ["middle-left"], ["middle-right"], ["right"]], "beats": [{"do":"show", "target":"right", "fx":{"word":"pon", "size":120, "dx":98, "dy":0}}]}]
s["figures"] = []
' || return 1
  effect_word_probe "$WORK/word-stage/page.html" word-stage || return 1
  effect_word_precondition word-stage picture || return 1
  judge word-stage '
if max(p[0] for p in got["firstPixels"]) <= got["stage"][2]:
    print("the first spot does not reach beyond the stage right edge"); sys.exit(1)
'
  effect_word_judge_clear word-stage stage inside
}

an_effect_word_in_free_space_stays_where_dx_and_dy_put_it() {
  effect_word_variant word-free '
s["objects"] = {"tag": {"type":"prop", "image":"tag", "width":100}}
s["scenes"] = [{"cast": [], "objects": ["tag"], "beats": [{"do":"show", "target":"tag", "fx":{"word":"pon", "dx":0, "dy":-120}}]}]
s["figures"] = []
' || return 1
  effect_word_probe "$WORK/word-free/page.html" word-free || return 1
  judge word-free '
if any(got["firstCoverage"].values()): print("the free first spot covers what is drawn"); sys.exit(1)
want = (got["first"]["x"], got["first"]["y"])
if max(abs(got["word"]["x"]-want[0]), abs(got["word"]["y"]-want[1])) > 1: print("the free effect word did not stay at its first spot"); sys.exit(1)
'
}

an_effect_word_with_no_free_spot_near_stays_at_its_first_spot() {
  effect_word_variant word-full '
s["objects"] = {"wide": {"type":"prop", "image":"tag", "width":760}}
s["scenes"] = [{"cast": [], "objects": ["wide"], "beats": [{"do":"show", "target":"wide", "fx":{"word":"pon", "dy":0}}]}]
s["figures"] = []
' || return 1
  effect_word_probe "$WORK/word-full/page.html" word-full || return 1
  judge word-full '
if not got["firstCoverage"]["picture"]: print("the crowded first spot does not cover the huge picture"); sys.exit(1)
want = (got["first"]["x"], got["first"]["y"])
if max(abs(got["word"]["x"]-want[0]), abs(got["word"]["y"]-want[1])) > 1: print("the crowded effect word did not stay at its first spot"); sys.exit(1)
'
}

a_flying_picture_does_not_move_an_effect_word() {
  effect_word_variant word-fly '
s["objects"] = {"from": {"type":"prop", "image":"tag", "width":100}, "land": {"type":"prop", "image":"tag", "width":70}}
s["scenes"] = [{"cast": [], "objects": ["from", "land"], "layout":[["from"], ["land"]], "beats": [{"do":"fly", "image":"tag", "width":220, "from":"from", "to":"land", "at":[0.5,0], "land":{"word":"pon", "dy":-60}}]}]
s["figures"] = []
' || return 1
  effect_word_probe "$WORK/word-fly/page.html" word-fly || return 1
  judge word-fly '
if any(got["firstCoverage"].values()): print("the flying-picture first spot covers what is drawn without the fly"); sys.exit(1)
want = (got["first"]["x"], got["first"]["y"])
if max(abs(got["word"]["x"]-want[0]), abs(got["word"]["y"]-want[1])) > 1: print("the flying picture moved the effect word from its first spot"); sys.exit(1)
'
}

script_reference_says_how_an_effect_word_avoids_what_is_drawn() {
  why="$(python3 - "$SKILL_DIR/references/script.md" <<'PY'
import re, sys
text = open(sys.argv[1]).read(); section = re.search(r'^## `fx`$(.*?)(?=^## |\Z)', text, re.M | re.S)
if not section or not re.search(r'nearest free spot', section.group(1), re.I) or not re.search(r'first spot', section.group(1), re.I):
    print('the fx reference does not say nearest free spot and first spot'); sys.exit(1)
PY
)" || return 1
  why=""
}

motion_explainer_is_released_as_2_3_0_with_words_that_avoid_what_is_drawn() {
  need "$PLUGIN/CHANGELOG.md" || return 1
  why="$(python3 - "$PLUGIN" <<'PY'
import os, re, sys
plugin = sys.argv[1]; changelog = open(os.path.join(plugin, 'CHANGELOG.md')).read()
section = re.search(r'^## \[2\.3\.0\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)', changelog, re.M | re.S)
if not section or not re.search(r'effect words?.*avoid.*drawn|avoid.*what is drawn', section.group(1), re.I | re.S): print('CHANGELOG.md has no 2.3.0 release about effect words that avoid what is drawn'); sys.exit(1)
PY
)" || return 1
  why=""
}

motion_explainer_is_released_as_2_4_0_with_the_lift() {
  need "$PLUGIN/CHANGELOG.md" || return 1
  why="$(python3 - "$PLUGIN" <<'PY'
import os, re, sys
plugin = sys.argv[1]; changelog = open(os.path.join(plugin, 'CHANGELOG.md')).read()
section = re.search(r'^## \[2\.4\.0\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)', changelog, re.M | re.S)
if not section or not re.search(r'lift', section.group(1), re.I): print('CHANGELOG.md has no 2.4.0 release that names lift'); sys.exit(1)
PY
)" || return 1
  why=""
}

motion_explainer_is_released_as_2_4_1_with_the_ring_around_the_thing() {
  need "$PLUGIN/CHANGELOG.md" || return 1
  why="$(python3 - "$PLUGIN" <<'PY'
import os, re, sys
plugin = sys.argv[1]; changelog = open(os.path.join(plugin, 'CHANGELOG.md')).read()
section = re.search(r'^## \[2\.4\.1\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)', changelog, re.M | re.S)
if not section or not re.search(r'ring', section.group(1), re.I): print('CHANGELOG.md has no 2.4.1 release that names the ring'); sys.exit(1)
PY
)" || return 1
  why=""
}

motion_explainer_is_released_as_2_4_2_with_straight_tree_lines_and_words_off_name_tags() {
  need "$PLUGIN/CHANGELOG.md" "$PLUGIN/.claude-plugin/plugin.json" "$PLUGIN/.codex-plugin/plugin.json" "$PLUGIN/../../README.md" "$PLUGIN/../../README.ja.md" || return 1
  why="$(python3 - "$PLUGIN" "$PLUGIN/../../README.md" "$PLUGIN/../../README.ja.md" <<'PY'
import json, os, re, sys
plugin = sys.argv[1]; changelog = open(os.path.join(plugin, 'CHANGELOG.md')).read()
releases = re.findall(r'^## \[([0-9]+\.[0-9]+\.[0-9]+)\] - [0-9]{4}-[0-9]{2}-[0-9]{2}$', changelog, re.M)
section = re.search(r'^## \[2\.4\.2\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)', changelog, re.M | re.S)
if not section or not re.search(r'tree line', section.group(1), re.I) or not re.search(r'name tag', section.group(1), re.I): print('CHANGELOG.md has no 2.4.2 release that names the tree line and name tag'); sys.exit(1)
newest = releases[0] if releases else ''
if newest != '2.4.2': print('the newest motion-explainer release is %s, want 2.4.2' % (newest or 'missing')); sys.exit(1)
for manifest in ('.claude-plugin/plugin.json', '.codex-plugin/plugin.json'):
    if json.load(open(os.path.join(plugin, manifest))).get('version') != newest: print('%s does not name %s' % (manifest, newest)); sys.exit(1)
for readme in sys.argv[2:]:
    row = next((line for line in open(readme) if re.match(r'^\| \[motion-explainer\]\(plugins/motion-explainer\) \|', line)), '')
    if '| [2.4.2](plugins/motion-explainer/CHANGELOG.md) |' not in row: print('%s does not name motion-explainer 2.4.2' % os.path.basename(readme)); sys.exit(1)
PY
)" || return 1
  why=""
}

motion_explainer_is_released_as_2_4_3_with_rings_around_the_corners_and_charts_that_grow_in_place() {
  need "$PLUGIN/CHANGELOG.md" "$PLUGIN/.claude-plugin/plugin.json" "$PLUGIN/.codex-plugin/plugin.json" "$PLUGIN/../../README.md" "$PLUGIN/../../README.ja.md" || return 1
  why="$(python3 - "$PLUGIN" "$PLUGIN/../../README.md" "$PLUGIN/../../README.ja.md" <<'PY'
import json, os, re, sys
plugin = sys.argv[1]; changelog = open(os.path.join(plugin, 'CHANGELOG.md')).read()
releases = re.findall(r'^## \[([0-9]+\.[0-9]+\.[0-9]+)\] - [0-9]{4}-[0-9]{2}-[0-9]{2}$', changelog, re.M)
section = re.search(r'^## \[2\.4\.3\] - [0-9]{4}-[0-9]{2}-[0-9]{2}\n(.*?)(?=^## \[|\Z)', changelog, re.M | re.S)
if not section or not re.search(r'ring', section.group(1), re.I) or not re.search(r'chart', section.group(1), re.I): print('CHANGELOG.md has no 2.4.3 release that names the ring and chart'); sys.exit(1)
newest = releases[0] if releases else ''
if newest != '2.4.3': print('the newest motion-explainer release is %s, want 2.4.3' % (newest or 'missing')); sys.exit(1)
for manifest in ('.claude-plugin/plugin.json', '.codex-plugin/plugin.json'):
    if json.load(open(os.path.join(plugin, manifest))).get('version') != newest: print('%s does not name %s' % (manifest, newest)); sys.exit(1)
for readme in sys.argv[2:]:
    row = next((line for line in open(readme) if re.match(r'^\| \[motion-explainer\]\(plugins/motion-explainer\) \|', line)), '')
    if '| [2.4.3](plugins/motion-explainer/CHANGELOG.md) |' not in row: print('%s does not name motion-explainer 2.4.3' % os.path.basename(readme)); sys.exit(1)
PY
)" || return 1
  why=""
}

skill_md_tells_how_to_write_the_mp4_and_the_theme_reference_asks_for_3_times() {
  python3 - "$SKILL_DIR/SKILL.md" "$SKILL_DIR/references/theme.md" <<'PY' || { why="SKILL.md does not name record.py for the MP4, or the theme reference does not ask for pictures 3 times the size they show at"; return 1; }
import re, sys
skill = " ".join(open(sys.argv[1]).read().split())
theme = " ".join(open(sys.argv[2]).read().split())
row = next((l for l in open(sys.argv[2]) if l.startswith("| `px` |")), "")
ok = "record.py" in skill and "mp4" in skill.lower() and re.search(r"\b(3|three) times\b", row)
sys.exit(0 if ok else 1)
PY
}

# --- 6. references, SKILL.md, the bundle, and paths --------------------------------------------------

references_describe_every_field_of_a_theme_and_a_script() {
  need "$SCHEMA" "$ENGINE/engine.js" || return 1
  why="$(python3 - "$SCHEMA" "$ENGINE/engine.js" "$SKILL_DIR/references" <<'PY'
import glob, importlib.util, os, re, sys
spec = importlib.util.spec_from_file_location("schema", sys.argv[1])
schema = importlib.util.module_from_spec(spec); spec.loader.exec_module(schema)
engine = open(sys.argv[2]).read()
block = engine[engine.find("const DO = {"):]
block = block[:block.find("\n};")]
runs = set(re.findall(r"^  (\w+)\(", block, re.M))
missing = sorted(runs - set(schema.ACTIONS))
if missing:
    print("the schema does not name the beat actions %s" % missing); sys.exit(1)
rows = "\n".join(line for path in glob.glob(os.path.join(sys.argv[3], "*.md")) for line in open(path) if line.startswith("|"))
named = lambda word: "`%s`" % word in rows
for section, fields in schema.FIELDS.items():
    for field in fields:
        if not named(field):
            print("references/ do not describe %s.%s" % (section, field)); sys.exit(1)
for action, fields in schema.ACTIONS.items():
    for word in [action] + list(fields):
        if not named(word):
            print("references/ do not describe %s of the beat %s" % (word, action)); sys.exit(1)
PY
)" || return 1
  why=""
}

skill_md_walks_composition_script_build_capture_words_check_and_show() {
  python3 - "$SKILL_DIR/SKILL.md" <<'PY' || { why="SKILL.md misses a step or puts them out of order"; return 1; }
import sys
text = open(sys.argv[1]).read().lower()
order = ["plan the composition", "write the script", "build.py", "capture.py", "check the words", "show the page"]
at = [text.find(w) for w in order]
sys.exit(0 if all(a >= 0 for a in at) and at == sorted(at) else 1)
PY
}

skill_md_keeps_code_off_the_screen_and_writes_for_readers_new_to_the_field() {
  why="$(python3 - "$SKILL_DIR/SKILL.md" <<'PY'
import sys
text = open(sys.argv[1]).read()
phrases = (
    "Write the lines of code, a file, a configuration, or a command on screen",
    "as a picture with a short name",
    "Use a term of the field without saying what it is",
    "say what it means in everyday words where it first appears",
    "a line of code or a file name on screen",
)
for phrase in phrases:
    if phrase not in text:
        print("SKILL.md is missing %r" % phrase); sys.exit(1)
rows = [line for line in text.splitlines() if line.lstrip().startswith("|")]
for left, right in ((phrases[0], phrases[1]), (phrases[2], phrases[3])):
    if not any(left in row and right in row for row in rows):
        print("SKILL.md does not keep %r and %r on one table row" % (left, right)); sys.exit(1)
heading = "## 5. Check the words"
start = text.find(heading)
if start < 0:
    print("SKILL.md is missing %r" % heading); sys.exit(1)
next_heading = text.find("\n## ", start + len(heading))
end = len(text) if next_heading < 0 else next_heading
if phrases[4] not in text[start:end]:
    print("SKILL.md does not put %r under %s" % (phrases[4], heading)); sys.exit(1)
PY
)" || return 1
  why=""
}

skill_md_casts_the_guide_as_the_narrator_and_names_the_eight_faces() {
  why="$(python3 - "$SKILL_DIR/SKILL.md" "$PIXEL_FACES" <<'PY'
import sys
lines = open(sys.argv[1]).read().splitlines()
faces = sys.argv[2].split()
if not any("`guide`" in l and "narrator" in l.lower() for l in lines):
    print("no line of SKILL.md casts `guide` as the narrator"); sys.exit(1)
line = next((l for l in lines if all("`%s`" % f in l for f in faces)), None)
if line is None:
    print("no line of SKILL.md names the faces %s" % [f for f in faces if "`%s`" % f not in " ".join(lines)]); sys.exit(1)
# Each face is followed by when to give it, before the next face.
at = sorted((line.find("`%s`" % f), f) for f in faces)
for (i, f), (j, _) in zip(at, at[1:] + [(len(line), None)]):
    if len(line[i + len(f) + 2:j].strip(" ,.;and")) < 8:
        print("SKILL.md does not say when to give `%s`" % f); sys.exit(1)
PY
)" || return 1
  why=""
}

skill_md_keeps_lines_to_one_sentence_and_labels_to_names() {
  python3 - "$SKILL_DIR/SKILL.md" <<'PY' || { why="SKILL.md does not keep a line to one short sentence in a speech bubble and a label to the name of a thing"; return 1; }
import sys
text = " ".join(open(sys.argv[1]).read().lower().split())
sys.exit(0 if all(w in text for w in ("one short sentence", "speech bubble", "the name of a thing")) else 1)
PY
}

no_absolute_path_to_another_repository_or_a_home_folder() {
  # The files carried over from the earlier engine are the ones that pointed at other folders.
  need "$BUILD" "$CAPTURE" "$ENGINE/engine.js" "$ENGINE/engine.css" "$PIXEL/theme.json" "$CACHE_SCRIPT" "$REDELIVERY_SCRIPT" || return 1
  why="$(python3 - "$PLUGIN" <<'PY'
import os, re, sys
home = re.compile("/" + "Users/[^/\"' ]+|/" + "home/[^/\"' ]+|[A-Z]:\\\\" + "Users\\\\|/private/" + "(tmp|var)/|/tmp/" + "claude")
for root, dirs, files in os.walk(sys.argv[1]):
    dirs[:] = [d for d in dirs if d not in (".git", "__pycache__")]
    for name in files:
        path = os.path.join(root, name)
        try:
            text = open(path, encoding="utf-8").read()
        except (UnicodeDecodeError, OSError):
            continue
        m = home.search(text)
        if m:
            print("%s names %s" % (os.path.relpath(path, sys.argv[1]), m.group(0))); sys.exit(1)
PY
)" || return 1
  why=""
}

# --- the page, reduced motion, phone width, light and dark, the bundle, unsafe art --------------------

build_cache() { build "$PIXEL" "$CACHE_SCRIPT" "$WORK/cache-pixel.html"; }

render_writes_one_offline_page() {
  build_cache || return 1
  python3 - "$WORK/cache-pixel.html" "$CACHE_SCRIPT" <<'PY' || { why="the page loads from outside, misses an object, or puts the figures first"; return 1; }
import json, re, sys
from mxpage import held
page = open(sys.argv[1]).read()
script = json.load(open(sys.argv[2]))
if re.search(r'\b(src|href)\s*=\s*["\']?(https?:)?//', page, re.I):
    sys.exit(1)
if re.search(r'url\(\s*["\']?(https?:)?//', page, re.I) or "@import" in page:
    sys.exit(1)
player, figures = page.find('id="me-player"'), page.find('id="me-figures"')
if player < 0 or figures < 0 or player > figures:
    sys.exit(1)
if set((held(page, "MX_SCRIPT") or {}).get("objects", {})) != set(script["objects"]):
    sys.exit(1)
PY
}

# The last line, and the face of each cast member, at the end of every scene of the cache example.
scene_ends() {
  python3 - "$CACHE_SCRIPT" "$WORK/scene-ends.json" <<'PY'
import json, sys
s = json.load(open(sys.argv[1]))
faces = {}
out = []
for sc in s["scenes"]:
    line = None
    for b in sc["beats"]:
        if b["do"] in ("say", "face") and "face" in b:
            faces[b["who"]] = b["face"]
        if b["do"] == "say":
            line = b["text"]
    out.append({"line": line, "faces": dict(faces)})
json.dump(out, open(sys.argv[2], "w"))
PY
}

reduced_motion_shows_each_scene_at_its_end() {
  build_cache || return 1
  scene_ends
  js reduced <<'JS'
const line = () => video.querySelector('.bubble p').textContent;
MX.seek(0, true);
out.scenes = [];
for (let i = 0; i < MX.SCENE_T.length; i++) {
  await wait(Math.max(0, MX.SCENE_T[i] + 200 - MX.now()));
  out.scenes.push({ line: line(), moves: [...video.querySelectorAll('.actor, .obj')].map(e => getComputedStyle(e).transitionDuration).filter(d => !/^0s(, 0s)*$/.test(d)).length });
}
MX.seek(MX.SCENE_T[1] + 10, false);
out.jumped = line();
JS
  probe_js "$WORK/cache-pixel.html" reduced 1000 --reduced-motion || return 1
  judge reduced '
want = json.load(open(os.path.join(os.path.dirname(sys.argv[1]), "scene-ends.json")))
if len(got["scenes"]) != len(want):
    print("the video has %d scenes, want %d" % (len(got["scenes"]), len(want))); sys.exit(1)
for i, (g, w) in enumerate(zip(got["scenes"], want)):
    if g["line"] != w["line"]:
        print("scene %d opens on %r, not its last line %r" % (i, g["line"], w["line"])); sys.exit(1)
    if g["moves"]:
        print("scene %d still moves %d things" % (i, g["moves"])); sys.exit(1)
if got["jumped"] != want[1]["line"]:
    print("a jump into scene 1 shows %r" % got["jumped"]); sys.exit(1)
'
}

reduced_motion_fires_no_effect_and_still_changes_poses() {
  build_cache || return 1
  scene_ends
  js reduced-fx <<'JS'
const log = [], FX = window.SakugaFX, sc = window.MX_SCRIPT, th = window.MX_THEME;
for (const name of ['sfx', 'burst', 'shards', 'puff', 'kira', 'slash', 'ring']) {
  const f = FX[name];
  if (typeof f === 'function') FX[name] = function (...a) { log.push(name); return f.apply(this, a); };
}
MX.seek(0, true);
out.faces = [];
for (let i = 0; i < MX.SCENE_T.length; i++) {
  await wait(Math.max(0, MX.SCENE_T[i] + 200 - MX.now()));
  const shown = {};
  for (const id in sc.cast) {
    const src = video.querySelector(`.actor[data-actor="${id}"] img`).getAttribute('src'), faces = th.characters[sc.cast[id].character].faces;
    shown[id] = Object.keys(faces).find(f => th.images[faces[f]] === src) || null;
  }
  out.faces.push(shown);
}
await wait(MX.END - MX.now() + 1000);
out.fired = log;
JS
  probe_js "$WORK/cache-pixel.html" reduced-fx 1000 --reduced-motion || return 1
  judge reduced-fx '
want = json.load(open(os.path.join(os.path.dirname(sys.argv[1]), "scene-ends.json")))
if got["fired"]:
    print("reduced motion fired %s" % sorted(set(got["fired"]))); sys.exit(1)
for i, (g, w) in enumerate(zip(got["faces"], want)):
    for cid, face in w["faces"].items():
        if g.get(cid) != face:
            print("scene %d: %s shows %r, want %r" % (i, cid, g.get(cid), face)); sys.exit(1)
'
}

a_phone_width_has_no_sideways_scroll_and_readable_scene_text() {
  build_cache || return 1
  js phone <<'JS'
await wait(2500);
const line = document.getElementById('me-line');
out.scrollWidth = document.documentElement.scrollWidth;
out.innerWidth = innerWidth;
out.font = line ? parseFloat(getComputedStyle(line).fontSize) : 0;
out.shown = !!line && line.offsetHeight > 0;
out.line = line ? line.textContent : '';
out.bubble = video.querySelector('.bubble p').textContent;
JS
  probe_js "$WORK/cache-pixel.html" phone 390 || return 1
  judge phone '
if got["scrollWidth"] > got["innerWidth"]:
    print("the page is %d px wide in a %d px window" % (got["scrollWidth"], got["innerWidth"])); sys.exit(1)
if not got["shown"] or got["font"] < 12 or not got["bubble"] or got["bubble"] not in got["line"]:
    print("the line under the video is %r at %s px, while the bubble says %r" % (got["line"], got["font"], got["bubble"])); sys.exit(1)
'
}

the_page_reads_in_light_and_dark() {
  build_cache || return 1
  grep -q 'prefers-color-scheme: dark' "$WORK/cache-pixel.html" || { why="no dark scheme in the page"; return 1; }
  grep -q 'data-theme-choice="dark"' "$WORK/cache-pixel.html" || { why="no theme switch"; return 1; }
  js themes <<'JS'
const read = () => { const s = getComputedStyle(document.body); return { background: s.backgroundColor, color: s.color }; };
document.querySelector('[data-theme-choice="dark"]').click();
out.dark = read();
document.querySelector('[data-theme-choice="light"]').click();
out.light = read();
JS
  probe_js "$WORK/cache-pixel.html" themes 1000 || return 1
  judge themes '
import re
def lum(c):
    r, g, b = [int(x) / 255 for x in re.findall(r"\d+", c)[:3]]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
d, l = got["dark"], got["light"]
if not (lum(d["background"]) < 0.35 and lum(d["color"]) > 0.6 and lum(l["background"]) > 0.8 and lum(l["color"]) < 0.4):
    print("the page does not turn dark and light: %s" % got); sys.exit(1)
'
}

# The bundled core is the upstream file at the pinned commit, its license sits next to it, and the
# page holds the core once.
# unsafe_art <name> <text to put before </svg>>: a copy of the cache example whose first drawing holds
# the text; build must refuse it, name the image, and write nothing.
unsafe_art() {
  local out status
  rm -rf "$WORK/$1"; cp -R "$PLUGIN/examples/cache" "$WORK/$1"
  python3 - "$WORK/$1/art/browser-idle.svg" "$2" <<'PY'
import sys
path, extra = sys.argv[1], sys.argv[2]
svg = open(path).read()
open(path, "w").write(svg.replace("</svg>", extra + "\n</svg>"))
PY
  out="$(python3 "$BUILD" "$PIXEL" "$WORK/$1/script.json" "$WORK/$1/page.html" 2>&1)"; status=$?
  [ "$status" -eq 1 ] || { why="build exited $status for $1"; return 1; }
  printf '%s' "$out" | grep -qF "images.browser-idle.file" || { why="build did not name images.browser-idle.file for $1"; return 1; }
  [ ! -e "$WORK/$1/page.html" ] || { why="build wrote a page with $1"; return 1; }
}

check_refuses_art_that_loads_from_outside_or_runs_a_script() {
  need "$BUILD" "$CACHE_SCRIPT" || return 1
  unsafe_art script '<script>alert(1)</script>' || return 1
  unsafe_art handler '<rect width="2" height="2" onclick="alert(1)"/>' || return 1
  unsafe_art outside '<use href="https://example.com/a.svg#x"/>' || return 1
  unsafe_art outside-url '<rect width="2" height="2" style="fill: url(https://example.com/x)"/>' || return 1
  unsafe_art foreign '<foreignObject width="2" height="2"><div>x</div></foreignObject>' || return 1
}

# --- 7. arrows, the Sakuga VFX controls, and the play check ---------------------------------------------

PLAY="$SKILL_DIR/scripts/play.py"
# The Sakuga VFX files at the pinned commit, as published; the bundled copies must be these files.
SAKUGA_COMMIT="58e1fae697fde98957d4bdad21e9ae8184bed7bf"
SAKUGA_SHA256="core.js=416ba34928fde41aa47011fca8cb1c262da285c7df23a8da305e2bdac0f5eb95 button.js=a44b5b453915ab99dc8f325f51cc11c1d1847fef1f207b6c11f14dbbab3d0fc8 checkbox.js=f179ad64c072024e2056b2eb13a6d96b5ab8ff5b852b880699133cf3338a27c3 progress.js=195ee9641c1267fc159f48dae178dba67b46d779719bd40fbfaf6958274d55b3 tabs.js=58bfdfa6c72ee78fc3704d6a63015b1d4f9f5f895ebb7261651f8509e5cc8682"

# sk_page: the probe script with arrows, the Sakuga controls, and its chapters as tabs. Scene 4 links its
# things and a member of its cast, scene 5 drives a card of controls, and scene 6 holds one small thing
# beside one member of the cast, at its own size.
sk_page() {
  [ -s "$WORK/sk/page.html" ] && return 0
  script_variant sk '
s["chapters"] = "tabs"
s["objects"]["deal"] = {"type": "card", "title": "Deal", "width": 260, "parts": [
    {"type": "text", "id": "amt", "text": "Send 20 USDC now."},
    {"type": "checks", "id": "rules", "look": "sakuga", "items": [{"id": "r1", "text": "Rule one"}, {"id": "r2", "text": "Rule two"}]},
    {"type": "counter", "id": "used", "look": "sakuga", "label": "Used", "start": 0, "total": 10, "unit": " USDC"},
    {"type": "button", "id": "send", "look": "sakuga", "text": "Send"}]}
s["scenes"][4]["links"] = [{"id": "l-go", "from": "box", "to": "note", "label": "goes"},
                           {"id": "l-make", "from": "a", "to": "box", "label": "makes", "dash": True, "tone": "accent"},
                           {"id": "l-late", "from": "note", "to": "pic", "label": "later", "hidden": True}]
s["scenes"].append({"chapter": "Five", "cast": ["a", {"id": "b", "side": "right"}], "objects": ["deal"],
    "links": [{"id": "l-send", "from": "a", "to": "deal", "label": "sends"}],
    "beats": [{"do": "say", "who": "a", "text": "Send 20 USDC now."},
              {"do": "press", "target": "deal.send"},
              {"do": "set", "target": "deal.r1", "state": "ok"},
              {"do": "set", "target": "deal.r2", "state": "ng"},
              {"do": "count", "target": "deal.used", "from": 0, "to": 5, "step": 40},
              {"do": "stamp", "target": "deal", "text": "NO"},
              {"do": "press", "target": "deal.send", "done": True},
              {"do": "say", "who": "b", "text": "It stopped."}]})
s["scenes"].append({"chapter": "Six", "cast": ["a"], "objects": ["box"], "zoom": 1,
    "links": [{"id": "l-open", "from": "a", "to": "box", "label": "opens"}],
    "beats": [{"do": "say", "who": "a", "text": "Next."}]})
' || return 1
  build "$OUT_THEME" "$WORK/sk/script.json" "$WORK/sk/page.html"
}

# The probe body that reads the arrows at the end of a scene: each shown arrow as 41 points along its line
# and the tip of its head, each shown label as its text and box, and the boxes of the things and the cast.
ARROWS_JS='
const arrows = i => {
  MX.seek((MX.SCENE_T[i + 1] ?? MX.END) - 1, false);
  const lines = [...video.querySelectorAll(".links .link")].filter(g => !g.hasAttribute("data-off")).map(g => {
    const p = g.querySelector("path.line"), n = p.getTotalLength();
    const pts = Array.from({ length: 41 }, (_, k) => { const q = p.getPointAtLength(n * k / 40); return [q.x, q.y]; });
    const tip = (g.querySelector("path.head").getAttribute("d") || "").match(/M(-?[\d.]+) (-?[\d.]+)/);
    if (tip) pts.push([+tip[1], +tip[2]]);
    return pts;
  });
  const labels = [...video.querySelectorAll(".linklabels .llabel")].filter(e => !e.hasAttribute("data-off") && +getComputedStyle(e).opacity > 0.1).map(e => [e.textContent, box(e)]);
  const things = {};
  for (const o of video.querySelectorAll(".obj[data-object]")) if (!o.hasAttribute("data-off")) things[o.dataset.object] = box(o.firstElementChild);
  for (const a of video.querySelectorAll(".actor[data-actor]")) if (!a.hasAttribute("data-off")) things[a.dataset.actor] = box(a.querySelector("img"));
  return { lines, labels, things };
};'

a_scene_draws_labeled_arrows_between_its_things_and_its_cast() {
  sk_page || return 1
  { printf '%s\n' "$ARROWS_JS"; echo 'out.s4 = arrows(4);'; } | js arrows
  probe_js "$WORK/sk/page.html" arrows 1000 || return 1
  judge arrows '
s = got["s4"]
def near(p, b, pad=16):
    return b[0] - pad <= p[0] <= b[0] + b[2] + pad and b[1] - pad <= p[1] <= b[1] + b[3] + pad
if len(s["lines"]) != 2:
    print("scene 4 shows %d arrows, want 2 (the hidden one stays off)" % len(s["lines"])); sys.exit(1)
if sorted(t for t, _ in s["labels"]) != ["goes", "makes"]:
    print("scene 4 shows the labels %s, want goes and makes" % [t for t, _ in s["labels"]]); sys.exit(1)
for line, (a, b) in zip(s["lines"], (("box", "note"), ("a", "box"))):
    if not near(line[0], s["things"][a]) or not near(line[-1], s["things"][b]):
        print("the arrow from %s to %s runs from %s to %s" % (a, b, line[0], line[-1])); sys.exit(1)
'
}

build_refuses_a_link_to_something_the_script_does_not_hold() {
  need "$BUILD" || return 1
  script_variant badlink 's["scenes"][0]["links"] = [{"id": "l-x", "from": "chart", "to": "nothing"}]' || return 1
  build_refuses badlink "scenes[0].links[0].to"
}

# play_run <name> <page> [<frames folder>]: runs the play check on the page and keeps what it printed in
# $WORK/<name>.play and its exit status in $WORK/<name>.status.
play_run() {
  need "$PLAY" || return 1
  python3 "$PLAY" "$2" ${3:+"$3"} > "$WORK/$1.play" 2>&1; echo $? > "$WORK/$1.status"
}

no_arrow_label_stays_on_screen_after_its_scene_while_the_page_plays() {
  sk_page || return 1
  play_run skplay "$WORK/sk/page.html" || return 1
  grep -q "^page errors: none" "$WORK/skplay.play" || { why="the play check did not run the page: $(head -2 "$WORK/skplay.play" | tr '\n' ' ')"; return 1; }
  ! grep -q "still shows" "$WORK/skplay.play" || { why="$(grep -m1 "still shows" "$WORK/skplay.play")"; return 1; }
}

an_arrow_label_stands_beside_its_line() {
  sk_page || return 1
  { printf '%s\n' "$ARROWS_JS"; echo 'out.scenes = [4, 5, 6].map(arrows);'; } | js beside
  probe_js "$WORK/sk/page.html" beside 1000 || return 1
  judge beside '
for i, s in zip((4, 5, 6), got["scenes"]):
    if not s["labels"]:
        print("scene %d shows no label" % i); sys.exit(1)
    for text, b in s["labels"]:
        for line in s["lines"]:
            if any(b[0] + 1 < x < b[0] + b[2] - 1 and b[1] + 1 < y < b[1] + b[3] - 1 for x, y in line):
                print("in scene %d the label %r covers its line" % (i, text)); sys.exit(1)
'
}

the_things_center_on_the_frame_when_they_fit_beside_the_cast() {
  sk_page || return 1
  { printf '%s\n' "$ARROWS_JS"; echo 'out.s6 = arrows(6);'; } | js center
  probe_js "$WORK/sk/page.html" center 1000 || return 1
  judge center '
b = got["s6"]["things"]["box"]
mid = b[0] + b[2] / 2
if abs(mid - 448) > 4:
    print("the box of scene 6 centers at x %.1f, want 448 within 4" % mid); sys.exit(1)
'
}

the_pixel_cast_stands_about_140_pixels_tall_with_a_narrower_bubble() {
  build_cache || return 1
  python3 -c 'import json, sys; sys.exit(0 if json.load(open(sys.argv[1])).get("characterScale") == 0.216 else 1)' "$PIXEL/theme.json" \
    || { why="themes/pixel does not set characterScale to 0.216"; return 1; }
  js tall <<'JS'
MX.seek(MX.SCENE_T[1] - 1, false);
out.heights = [...video.querySelectorAll('.actor[data-actor]')].filter(e => !e.hasAttribute('data-off')).map(e => box(e.querySelector('img'))[3]);
const b = video.querySelector('.bubble');
out.bubble = b ? box(b)[2] : null;
JS
  probe_js "$WORK/cache-pixel.html" tall 1000 || return 1
  judge tall '
if not got["heights"] or any(not 125 <= h <= 155 for h in got["heights"]):
    print("the cast stands %s frame pixels tall, want 125 to 155" % ["%.0f" % h for h in got["heights"]]); sys.exit(1)
if got["bubble"] is None or abs(got["bubble"] - 150) > 1:
    print("the bubble is %s frame pixels wide, want 150" % got["bubble"]); sys.exit(1)
'
}

the_sakuga_vfx_files_are_bundled_unmodified_with_their_license_and_pin() {
  why="$(python3 - "$CORE_DIR" "$SAKUGA_COMMIT" "$SAKUGA_SHA256" <<'PY'
import hashlib, json, os, sys
folder, commit, want = sys.argv[1], sys.argv[2], dict(p.split("=") for p in sys.argv[3].split())
try:
    pin = json.load(open(os.path.join(folder, "pin.json")))
    lic = open(os.path.join(folder, "LICENSE")).read()
except (OSError, ValueError) as e:
    print("the bundle is incomplete: %s" % e); sys.exit(1)
if pin.get("repo") != "finktheartist/sakuga-vfx" or pin.get("commit") != commit:
    print("pin.json does not name the repository and the commit %s" % commit[:7]); sys.exit(1)
for name, digest in want.items():
    try:
        got = hashlib.sha256(open(os.path.join(folder, name), "rb").read()).hexdigest()
    except OSError:
        print("there is no vendor/sakuga-vfx/%s" % name); sys.exit(1)
    if got != digest or (pin.get("files") or {}).get(name) != digest:
        print("%s is not the upstream file, or pin.json does not record it" % name); sys.exit(1)
if "MIT License" not in lic or "Permission is hereby granted" not in lic:
    print("LICENSE is not the MIT license"); sys.exit(1)
PY
)" || return 1
  why=""
}

a_page_bundles_only_the_sakuga_controls_its_script_uses() {
  build_cache || return 1
  sk_page || return 1
  script_variant skone 's["objects"]["note"]["parts"].append({"type": "button", "id": "go", "look": "sakuga", "text": "Go"})' || return 1
  build "$OUT_THEME" "$WORK/skone/script.json" "$WORK/skone/page.html" || return 1
  why="$(python3 - "$WORK/cache-pixel.html" "$WORK/sk/page.html" "$WORK/skone/page.html" <<'PY'
import sys
pages = [open(p).read() for p in sys.argv[1:]]
controls = ("button", "checkbox", "progress", "tabs")
def held(page):
    return [c for c in controls if "fx.define('sakuga-%s'" % c in page]
want = ([], list(controls), ["button"])
for name, page, w in zip(("the cache example", "the page with all four", "the page with a button"), pages, want):
    if held(page) != w:
        print("%s holds the controls %s, want %s" % (name, held(page), w)); sys.exit(1)
    if "const api = window.SakugaFX = {" not in page:
        print("%s holds no effects core" % name); sys.exit(1)
if pages[0].count("const api = window.SakugaFX = {") != 1:
    print("the cache example holds the core %d times" % pages[0].count("const api = window.SakugaFX = {")); sys.exit(1)
PY
)" || return 1
  why=""
}

# The probe that plays scene 5 of sk_page into scene 6, then jumps back to the start of scene 5.
sk_controls_probe() {
  [ -s "$WORK/skctl.json" ] && return 0
  sk_page || return 1
  js skctl <<'JS'
const deal = () => video.querySelector('.obj[data-object="deal"]');
let impacts = 0, ticks = 0;
deal().addEventListener('change', e => { if (e.target.tagName === 'SAKUGA-CHECKBOX') ticks++; });
MX.seek(MX.SCENE_T[5], true);
const b = deal().querySelector('sakuga-button');
if (b && b.impact) { const f = b.impact.bind(b); b.impact = () => { impacts++; f(); }; }
await wait(MX.SCENE_T[6] - MX.SCENE_T[5] - 150);
MX.pause();
const pg = deal().querySelector('sakuga-progress');
out.played = { impacts, ticks, checked: [...deal().querySelectorAll('sakuga-checkbox')].map(c => c.checked),
  rows: [...deal().querySelectorAll('.checks li')].map(li => li.dataset.s || ''), goal: pg ? pg.goal : null,
  done: deal().querySelector('sakuga-button') && deal().querySelector('sakuga-button').ok ? deal().querySelector('sakuga-button').ok.to : null };
const card = box(deal().firstElementChild), st = deal().querySelector('.stamp');
out.stamp = { card, stamp: st ? box(st) : null, cross: (() => { const li = deal().querySelector('.checks li[data-s="ng"]'); return li ? getComputedStyle(li, '::after').content : ''; })() };
out.marked = [...deal().querySelectorAll('.checks li[data-s]')].map(li => {
  const c = li.querySelector('sakuga-checkbox'), bx = c && c.shadowRoot && c.shadowRoot.querySelector('.box');
  if (!bx) return { s: li.dataset.s, box: null };
  const r = li.getBoundingClientRect(), b = bx.getBoundingClientRect(), k = r.width / li.offsetWidth, kb = b.width / bx.offsetWidth;
  let x0 = 0, y0 = 0, x1 = 0, y1 = 0;
  for (const m of getComputedStyle(bx).boxShadow.matchAll(/(-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px (-?[\d.]+)px(?! inset)/g)) {
    const [ox, oy, bl, sp] = m.slice(1).map(Number);
    x0 = Math.min(x0, ox - bl - sp); y0 = Math.min(y0, oy - bl - sp); x1 = Math.max(x1, ox + bl + sp); y1 = Math.max(y1, oy + bl + sp);
  }
  return { s: li.dataset.s, row: [(r.left) / k, r.top / k, r.right / k, r.bottom / k],
           box: [(b.left + x0 * kb) / k, (b.top + y0 * kb) / k, (b.right + x1 * kb) / k, (b.bottom + y1 * kb) / k] };
});
MX.play();
await wait(1200);
MX.pause();
out.left = { connected: pg ? pg.isConnected : null, drawing: pg ? !!pg.layer : null };
MX.seek(MX.SCENE_T[5] + 1, false);
await wait(300);
const pg2 = deal().querySelector('sakuga-progress'), b2 = deal().querySelector('sakuga-button');
out.back = { checked: [...deal().querySelectorAll('sakuga-checkbox')].map(c => c.checked), goal: pg2 ? pg2.goal : null, p: pg2 ? pg2.p : null,
  done: b2 && b2.ok ? b2.ok.to : null };
JS
  probe_js "$WORK/sk/page.html" skctl 1000
}

the_sakuga_controls_react_to_the_beats_of_a_script() {
  sk_controls_probe || return 1
  judge skctl '
p = got["played"]
if p["impacts"] != 1:
    print("the button played its impact %d times, want once (the press that is done lands only its check)" % p["impacts"]); sys.exit(1)
if p["done"] != 1:
    print("the button did not land its check on done (%r)" % p["done"]); sys.exit(1)
if p["checked"] != [True, False] or p["rows"] != ["ok", "ng"] or p["ticks"] != 1:
    print("the rows are %s and %s with %d ticks, want the first ticked once and the second not" % (p["checked"], p["rows"], p["ticks"])); sys.exit(1)
if p["goal"] is None or abs(p["goal"] - 0.5) > 0.001:
    print("the bar heads for %r, want 0.5 after counting 5 of 10" % p["goal"]); sys.exit(1)
'
}

the_chapters_show_as_sakuga_tabs_at_the_top() {
  sk_page || return 1
  js tabs <<'JS'
const tabs = video.querySelector('.ttl sakuga-tabs');
out.has = !!tabs;
if (tabs) {
  out.names = [...tabs.shadowRoot.querySelectorAll('button[role=tab]')].map(t => t.textContent);
  MX.seek(MX.SCENE_T[4] - 1, false);
  out.still = tabs.selected;
  out.top = box(tabs)[1];
  let changed = null;
  tabs.addEventListener('change', e => { changed = e.detail.index; });
  MX.seek(MX.SCENE_T[4] - 300, true);
  await wait(1200);
  MX.pause();
  out.played = changed;
}
JS
  probe_js "$WORK/sk/page.html" tabs 1000 || return 1
  judge tabs '
if not got["has"]:
    print("the title holds no Sakuga tabs"); sys.exit(1)
if got["names"] != ["One", "Two", "Three", "Four", "Five", "Six"]:
    print("the tabs are %s, want the six named chapters" % got["names"]); sys.exit(1)
if got["still"] != 2 or got["top"] > 60:
    print("at the end of scene 3 tab %r is raised at y %.0f, want tab 2 at the top" % (got["still"], got["top"])); sys.exit(1)
if got["played"] != 3:
    print("playing into chapter Four raised tab %r with its landing, want 3" % got["played"]); sys.exit(1)
'
}

a_jump_back_resets_the_sakuga_controls() {
  sk_controls_probe || return 1
  judge skctl '
b = got["back"]
if b["checked"] != [False, False] or b["done"] != 0 or b["goal"] != 0 or b["p"] != 0:
    print("after a jump back the controls are %s, want no tick, no check, and an empty bar" % b); sys.exit(1)
'
}

a_progress_bar_stops_drawing_when_its_card_leaves() {
  sk_controls_probe || return 1
  judge skctl '
if got["left"]["connected"] is not False or got["left"]["drawing"]:
    print("the bar of a card that left still draws: %s" % got["left"]); sys.exit(1)
'
}

a_verdict_stamp_sits_on_the_corner_of_a_card_and_a_failed_row_shows_a_cross() {
  sk_controls_probe || return 1
  judge skctl '
s = got["stamp"]
if not s["stamp"]:
    print("the card shows no stamp"); sys.exit(1)
c, t = s["card"], s["stamp"]
cx, cy = t[0] + t[2] / 2, t[1] + t[3] / 2
if cx < c[0] + c[2] * 0.8 or cy > c[1] + c[3] * 0.2:
    print("the stamp centers at (%.0f, %.0f) on a card at %s, want its top right corner" % (cx, cy, [round(v) for v in c])); sys.exit(1)
if "✕" not in s["cross"]:
    print("the failed row shows %r, want a cross" % s["cross"]); sys.exit(1)
'
}

# The shared probe stamps a plain card, plays it into the next scene, then jumps back and forward again.
stamp_card_probe() {
  [ -s "$WORK/stamp-card.json" ] && return 0
  script_variant stamp-card '
s["objects"] = {"marked": {"type": "card", "title": "Marked", "band": "primary", "width": 260,
    "parts": [{"type": "image", "image": "tag", "width": 80}]}}
s["scenes"] = [
    {"chapter": "Stamp", "cast": ["a"], "objects": ["marked"], "zoom": 1,
     "beats": [{"do": "stamp", "target": "marked", "text": "OK", "tone": "ok"}]},
    {"chapter": "After", "cast": ["a"], "objects": ["marked"], "zoom": 1,
     "beats": [{"do": "say", "who": "a", "text": "The verdict has left."}]}]
s["figures"] = []
' || return 1
  build "$OUT_THEME" "$WORK/stamp-card/script.json" "$WORK/stamp-card/page.html" || return 1
  js stamp-card <<'JS'
const object = () => video.querySelector('.obj[data-object="marked"]');
const describe = e => {
  if (!e) return 'nothing';
  const classes = typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().replace(/\s+/g, '.') : '';
  return e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + classes;
};
const rect = e => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
MX.seek(0, true);
await wait(MX.SCENE_T[1] - 500);
MX.pause();
const obj = object(), card = obj && obj.querySelector(':scope > .card'), stamp = obj && obj.querySelector('.stamp');
out.whole = null;
out.corners = null;
if (card && stamp) {
  const c = rect(card), t = rect(stamp), hit = (name, x, y) => {
    const e = document.elementFromPoint(x, y);
    return { name, x, y, seen: describe(e), insideStamp: e === stamp || stamp.contains(e) };
  };
  const cardHit = (name, x, y) => {
    const e = document.elementFromPoint(x, y);
    return { name, x, y, seen: describe(e), insideCard: e === card || card.contains(e) };
  };
  out.whole = { card: c, stamp: t, on: stamp.hasAttribute('data-on'), hits: [
    hit('above the top edge', (t.left + t.right) / 2, c.top - 10),
    hit('past the right edge', c.right + 10, (t.top + t.bottom) / 2)] };
  out.corners = {
    topLeft: cardHit('top-left corner', c.left + 2, c.top + 2),
    bottomLeft: cardHit('bottom-left corner', c.left + 2, c.bottom - 2),
    inside: cardHit('inside the card', c.left + 30, c.top + 30)
  };
}
MX.play();
await wait(Math.max(0, MX.SCENE_T[1] - MX.now()) + 500);
MX.pause();
out.left = { sceneTwo: MX.SCENE_T[1], played: { at: MX.now(), stamps: object().querySelectorAll('.stamp').length } };
MX.seek(MX.SCENE_T[1] - 1, false);
await wait(100);
out.left.back = { stamps: object().querySelectorAll('.stamp').length };
MX.seek(MX.SCENE_T[1] + 1, false);
await wait(100);
out.left.forward = { stamps: object().querySelectorAll('.stamp').length };
JS
  probe_js "$WORK/stamp-card/page.html" stamp-card 1000 || return 1
}

# A stamp remains hit-testable in both parts that sit past a plain card's top-right corner.
a_stamp_shows_whole_on_a_card_without_a_sakuga_control() {
  stamp_card_probe || return 1
  judge stamp-card '
s = got["whole"]
if not s:
    print("the plain card or its stamp was not found after the stamp beat landed"); sys.exit(1)
c, t = s["card"], s["stamp"]
if not s["on"]:
    print("the stamp had not landed after the stamp beat"); sys.exit(1)
if t["top"] >= c["top"] or t["right"] <= c["right"]:
    print("the stamp spans top %.1f and right %.1f on a card ending at top %.1f and right %.1f" % (t["top"], t["right"], c["top"], c["right"])); sys.exit(1)
for p in s["hits"]:
    if not p["insideStamp"]:
        print("%s point (%.1f, %.1f) hit %s, want the stamp" % (p["name"], p["x"], p["y"], p["seen"])); sys.exit(1)
'
}

# A card still clips its contents at both left corners while its inside remains hit-testable.
a_card_clips_its_band_and_parts_at_its_round_corners() {
  stamp_card_probe || return 1
  judge stamp-card '
c = got["corners"]
if not c:
    print("the plain card or its stamp was not found for the round-corner hit test"); sys.exit(1)
for p in (c["topLeft"], c["bottomLeft"]):
    if p["insideCard"]:
        print("%s point (%.1f, %.1f) hit %s inside the card" % (p["name"], p["x"], p["y"], p["seen"])); sys.exit(1)
p = c["inside"]
if not p["insideCard"]:
    print("%s point (%.1f, %.1f) hit %s, want the card or one of its parts" % (p["name"], p["x"], p["y"], p["seen"])); sys.exit(1)
'
}

# The whole object box holds no stamp after playback or a jump enters the following scene.
a_stamp_leaves_with_its_scene() {
  stamp_card_probe || return 1
  judge stamp-card '
s = got["left"]
if s["played"]["at"] < s["sceneTwo"]:
    print("playback stopped at %.0f before the second scene" % s["played"]["at"]); sys.exit(1)
if s["played"]["stamps"]:
    print("after playback entered the second scene, the whole object held %d stamp(s)" % s["played"]["stamps"]); sys.exit(1)
if s["back"]["stamps"] != 1:
    print("after the jump back, the stamp scene held %d stamp(s), want one" % s["back"]["stamps"]); sys.exit(1)
if s["forward"]["stamps"]:
    print("after the jump forward, the whole object held %d stamp(s) in the second scene" % s["forward"]["stamps"]); sys.exit(1)
'
}

# clock_probe <page> <name> [<css>]: opens the page on the virtual clock of record.py, which also moves its
# CSS transitions, and runs the Python body read from standard input. The body can call ev(js), advance(ms),
# and until(js, limit_ms), which advances one frame at a time until js is true, and fills `out`, which is
# saved with the errors of the page to $WORK/<name>.json. The probe of probe_js cannot read a transition
# halfway, since its browser skips the time between its waits. The page shows the frame of record.py, and
# <css> goes after it, such as a rule that brings back the controls the frame hides.
clock_probe() {
  local page="$1" name="$2" css="${3:-}"
  cat > "$WORK/$name.clock.py"
  python3 - "$SKILL_DIR/scripts" "$page" "$WORK/$name.clock.py" "$WORK/$name.json" "$WORK/$name.clock" "$css" > "$WORK/$name.clock.err" 2>&1 <<'PY' \
    || { why="the clock probe failed: $(tail -1 "$WORK/$name.clock.err")"; return 1; }
import json, os, sys
sys.path.insert(0, sys.argv[1])
import browser, record
page, work = open(sys.argv[2], encoding="utf-8").read(), sys.argv[5]
os.makedirs(os.path.join(work, "profile"), exist_ok=True)
copy = os.path.join(work, "page.html")
i = page.find("<head>")
extra = "<style>%s</style>" % sys.argv[6] if sys.argv[6] else ""
open(copy, "w", encoding="utf-8").write(page[:i + 6] + record.CLOCK + record.FRAME_CSS + extra + page[i + 6:])
exe = browser.find()
if not exe:
    print("no browser"); sys.exit(1)
b, out = record.Browser(exe, os.path.join(work, "profile")), {}
FRAME = 1000 / record.FPS
try:
    b.open("file://" + copy)
    ev = b.evaluate
    for _ in range(5):
        ev("__advance(0)")
    def advance(ms):
        while ms > 0:
            ev("__advance(%r)" % min(ms, FRAME)); ms -= FRAME
    def until(js, limit):
        while not ev(js):
            if ev("performance.now()") > limit:
                return False
            ev("__advance(%r)" % FRAME)
        return True
    exec(open(sys.argv[3]).read())
    out["errors"] = ev("window.__errors") or []
finally:
    b.close()
json.dump(out, open(sys.argv[4], "w"))
PY
}

a_new_speakers_bubble_appears_without_sliding_across_the_frame() {
  build_probe || return 1
  clock_probe "$WORK/probe.html" bubble <<'PY' || return 1
seen = until("document.querySelector('.mx .bubble').textContent.includes('Three of them.')", 20000)
out["seen"] = ev("performance.now()") if seen else None
advance(40)
out["dx"] = ev("""(() => {
  const mid = e => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; };
  return mid(document.querySelector('.mx .bubble')) - mid(document.querySelector('.mx .actor[data-actor="b"] img'));
})()""")
PY
  judge bubble '
if got["seen"] is None:
    print("the second line never showed"); sys.exit(1)
if abs(got["dx"]) > 120:
    print("40 ms after the second speaker starts, the bubble is %.0f frame pixels from them" % got["dx"]); sys.exit(1)
'
}

a_thing_that_leaves_fades_out_before_the_next_one_fades_in() {
  build_probe || return 1
  clock_probe "$WORK/probe.html" fades <<'PY' || return 1
arrived = until("!document.querySelector('.mx .obj[data-object=\"folder\"]').hasAttribute('data-off')", 30000)
out["at"] = ev("performance.now()") if arrived else None
advance(90)
out["rail"] = ev("+getComputedStyle(document.querySelector('.mx .obj[data-object=\"rail\"]')).opacity")
out["folder"] = ev("+getComputedStyle(document.querySelector('.mx .obj[data-object=\"folder\"]')).opacity")
PY
  judge fades '
if got["at"] is None:
    print("the folder never arrived"); sys.exit(1)
if not (got["folder"] < 0.05 < got["rail"]):
    print("90 ms into the change the leaving rail is at %.2f and the arriving folder at %.2f" % (got["rail"], got["folder"])); sys.exit(1)
'
}

a_number_and_its_unit_stay_on_one_line() {
  sk_page || return 1
  js units <<'JS'
MX.seek(MX.SCENE_T[5] + 900, false);
out.bubble = video.querySelector('.bubble').textContent;
out.card = video.querySelector('.obj[data-object="deal"] .part').textContent;
JS
  probe_js "$WORK/sk/page.html" units 1000 || return 1
  judge units '
for where in ("bubble", "card"):
    if "20 USDC" not in got[where]:
        print("the %s writes %r, want a no-break space between 20 and USDC" % (where, got[where])); sys.exit(1)
'
}

the_play_check_reports_overlaps_while_the_page_plays() {
  build_probe || return 1
  python3 - "$WORK/probe.html" "$WORK/probe-pushed.html" <<'PY'
import sys
page = open(sys.argv[1]).read()
# The bubble pushed onto the middle of the frame, over the things of every scene.
open(sys.argv[2], "w").write(page.replace("</head>", "<style>#me-player .mx .bubble { left: 330px !important; bottom: 220px !important; }</style></head>", 1))
PY
  play_run plain "$WORK/probe.html" || return 1
  play_run pushed "$WORK/probe-pushed.html" "$WORK/pushed-frames" || return 1
  grep -q "^page errors: none" "$WORK/pushed.play" || { why="the play check did not run the page: $(head -2 "$WORK/pushed.play" | tr '\n' ' ')"; return 1; }
  grep -qE "^scene [0-9]+ .*bubble x obj " "$WORK/pushed.play" || { why="the play check did not report the bubble over the things"; return 1; }
  ! grep -qE "bubble x obj " "$WORK/plain.play" || { why="the play check reports the bubble over a thing in the page as built"; return 1; }
  [ "$(cat "$WORK/pushed.status")" = 1 ] || { why="the play check exited $(cat "$WORK/pushed.status") with an overlap, want 1"; return 1; }
  ls "$WORK/pushed-frames"/*.png > /dev/null 2>&1 || { why="the play check saved no frame"; return 1; }
}

# In the redelivery example the parcel stays and slides while the phone arrives where it slides from, so
# the phone must wait for the slide to end.
both_examples_play_without_an_overlap() {
  need "$CACHE_SCRIPT" "$REDELIVERY_SCRIPT" "$PIXEL/theme.json" || return 1
  build "$PIXEL" "$CACHE_SCRIPT" "$WORK/cache-pixel.html" || return 1
  build "$PIXEL" "$REDELIVERY_SCRIPT" "$WORK/redelivery-pixel.html" || return 1
  local example
  for example in cache redelivery; do
    play_run "play-$example" "$WORK/$example-pixel.html" || return 1
    grep -q "^page errors: none" "$WORK/play-$example.play" || { why="the play check did not run $example: $(head -2 "$WORK/play-$example.play" | tr '\n' ' ')"; return 1; }
    [ "$(cat "$WORK/play-$example.status")" = 0 ] || { why="$example: $(grep -m2 '^scene ' "$WORK/play-$example.play" | tr '\n' ' ')"; return 1; }
  done
}

# The probe body that reads each box of the flow and compare figures: the inside of the box (its box less
# its padding), the box of its picture, the size of the image file, and whether it is a screen picture.
FIGURE_BOXES_JS='
out.boxes = [...document.querySelectorAll("#me-figures figure[data-kind=flow] .me-chip, #me-figures figure[data-kind=compare] .me-chip")].map(c => {
  const r = c.getBoundingClientRect(), s = getComputedStyle(c), i = c.querySelector("img"), p = i.getBoundingClientRect();
  const inner = [r.left + parseFloat(s.paddingLeft), r.top + parseFloat(s.paddingTop), r.right - parseFloat(s.paddingRight), r.bottom - parseFloat(s.paddingBottom)];
  return { kind: c.closest("figure").dataset.kind, target: i.dataset.target, screen: i.classList.contains("top"), inner,
           pic: [p.left, p.top, p.right, p.bottom], nat: [i.naturalWidth, i.naturalHeight], pos: getComputedStyle(i).objectPosition };
});'

# figure_boxes: reads the boxes of the figures in both examples into $WORK/boxes-<example>.json.
figure_boxes() {
  [ -s "$WORK/boxes-redelivery.json" ] && return 0
  need "$CACHE_SCRIPT" "$REDELIVERY_SCRIPT" || return 1
  build "$PIXEL" "$CACHE_SCRIPT" "$WORK/cache-pixel.html" || return 1
  build "$PIXEL" "$REDELIVERY_SCRIPT" "$WORK/redelivery-pixel.html" || return 1
  printf '%s\n' "$FIGURE_BOXES_JS" | js boxes
  local example
  for example in cache redelivery; do
    cp "$WORK/boxes.js" "$WORK/boxes-$example.js"
    probe_js "$WORK/$example-pixel.html" "boxes-$example" 1000 || return 1
  done
}

figure_pictures_fit_inside_their_boxes() {
  figure_boxes || return 1
  local example
  for example in cache redelivery; do
    judge "boxes-$example" '
if not got["boxes"]:
    print("the example shows no box of a flow or compare figure"); sys.exit(1)
for b in got["boxes"]:
    (l, t, r, d), (pl, pt, pr, pd) = b["inner"], b["pic"]
    if not b["screen"] and (pl < l - 0.5 or pt < t - 0.5 or pr > r + 0.5 or pd > d + 0.5):
        print("the %s picture of %s is %.0fx%.0f in a box %.0fx%.0f inside" % (b["kind"], b["target"], pr - pl, pd - pt, r - l, d - t)); sys.exit(1)
' || { why="$example: $why"; return 1; }
  done
}

figure_pictures_keep_their_shape_and_fill_their_boxes() {
  figure_boxes || return 1
  local example
  for example in cache redelivery; do
    judge "boxes-$example" '
for b in got["boxes"]:
    if b["screen"]:
        continue
    (l, t, r, d), (pl, pt, pr, pd), (nw, nh) = b["inner"], b["pic"], b["nat"]
    w, h = pr - pl, pd - pt
    if nw and nh and abs(w / h - nw / nh) > 0.02 * nw / nh:
        print("the %s picture of %s is %.0fx%.0f, not the shape of its %dx%d image" % (b["kind"], b["target"], w, h, nw, nh)); sys.exit(1)
    fits = w <= r - l + 0.5 and h <= d - t + 0.5
    reaches = abs(w - (r - l)) <= 1 or abs(h - (d - t)) <= 1
    if not (fits and reaches):
        print("the %s picture of %s is %.0fx%.0f in a box %.0fx%.0f inside, not the largest size that fits" % (b["kind"], b["target"], w, h, r - l, d - t)); sys.exit(1)
' || { why="$example: $why"; return 1; }
  done
}

a_screen_picture_fills_its_figure_box_from_the_top() {
  need "$BUILD" || return 1
  script_variant screenflow 's["figures"][1]["steps"].append({"target": "page", "text": "Page"})' || return 1
  build "$OUT_THEME" "$WORK/screenflow/script.json" "$WORK/screenflow/page.html" || return 1
  printf '%s\n' "$FIGURE_BOXES_JS" | js screenbox
  probe_js "$WORK/screenflow/page.html" screenbox 1000 || return 1
  judge screenbox '
shots = [b for b in got["boxes"] if b["screen"]]
if not shots:
    print("the flow figure shows no screen picture"); sys.exit(1)
for b in shots:
    (l, t, r, d), (pl, pt, pr, pd) = b["inner"], b["pic"]
    if abs(pt - t) > 0.5 or abs(pl - l) > 0.5 or abs(pr - r) > 0.5 or pd < d - 0.5 or not b["pos"].split()[-1] in ("0%", "0px", "top"):
        print("the screen picture spans %s with object-position %s in a box %s inside" % ([round(v) for v in b["pic"]], b["pos"], [round(v) for v in b["inner"]])); sys.exit(1)
'
}

# bubble_lines <name> <page>: plays the page on the clock of record.py and saves, for each line the bubble
# shows, its text and the places where a new line of the bubble starts, to $WORK/<name>.json.
bubble_lines() {
  [ -s "$WORK/$1.json" ] && return 0
  clock_probe "$2" "$1" <<'PY'
CUTS = r"""(() => {
  const p = document.querySelector('#me-player .mx .bubble p');
  if (!p || !p.textContent) return null;
  const chars = [], w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) for (let i = 0; i < n.data.length; i++) chars.push([n, i]);
  const cuts = []; let last = null;
  chars.forEach(([n, i], k) => {
    const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
    const b = r.getClientRects()[0]; if (!b) return;
    const t = Math.round(b.top); if (last !== null && t > last + 2) cuts.push(k); last = t;
  });
  return { text: chars.map(([n, i]) => n.data[i]).join(''), cuts };
})()"""
out["lines"] = {}
end = ev("MX.END")
while ev("MX.now()") < end:
    got = ev(CUTS)
    if got and got["text"] not in out["lines"]:
        out["lines"][got["text"]] = got["cuts"]
    advance(300)
PY
}

a_japanese_bubble_breaks_its_lines_between_phrases() {
  need "$REDELIVERY_SCRIPT" || return 1
  build "$PIXEL" "$REDELIVERY_SCRIPT" "$WORK/redelivery-pixel.html" || return 1
  bubble_lines jabubble "$WORK/redelivery-pixel.html" || return 1
  judge jabubble '
# ichido (once), uketoreta (could take it), tsunda (loaded), rusu datta (was out), written as escapes so
# the file stays in English.
words, found = ["\u4e00\u5ea6", "\u53d7\u3051\u53d6\u308c\u305f", "\u7a4d\u3093\u3060", "\u7559\u5b88\u3060\u3063\u305f"], set()
for text, cuts in got["lines"].items():
    for w in words:
        i = text.find(w)
        while i >= 0:
            found.add(w)
            if any(i < c < i + len(w) for c in cuts):
                lines = [text[a:b] for a, b in zip([0] + cuts, cuts + [len(text)])]
                print("the bubble breaks %s as %s" % (w, " | ".join(lines))); sys.exit(1)
            i = text.find(w, i + 1)
if set(words) - found:
    print("the redelivery example no longer says %s" % sorted(set(words) - found)); sys.exit(1)
'
}

a_japanese_page_breaks_all_its_text_between_phrases() {
  need "$CACHE_SCRIPT" "$REDELIVERY_SCRIPT" || return 1
  build "$PIXEL" "$CACHE_SCRIPT" "$WORK/cache-pixel.html" || return 1
  build "$PIXEL" "$REDELIVERY_SCRIPT" "$WORK/redelivery-pixel.html" || return 1
  js breaks <<'JS'
const parts = { title: '.me-title', lead: '.me-lead', thing: '#me-player .mx .obj', bubble: '#me-player .mx .bubble p', line: '#me-line', figure: '#me-figures figure p' };
out.lang = document.documentElement.lang;
out.breaks = Object.fromEntries(Object.entries(parts).map(([k, s]) => { const e = document.querySelector(s); return [k, e ? getComputedStyle(e).wordBreak : null]; }));
JS
  local example
  for example in redelivery cache; do
    cp "$WORK/breaks.js" "$WORK/breaks-$example.js"
    probe_js "$WORK/$example-pixel.html" "breaks-$example" 1000 || return 1
    judge "breaks-$example" '
want = "auto-phrase" if got["lang"] == "ja" else "normal"
wrong = {k: v for k, v in got["breaks"].items() if v != want}
if wrong:
    print("the page in %s breaks %s, want %s" % (got["lang"], wrong, want)); sys.exit(1)
' || { why="$example: $why"; return 1; }
  done
}

a_phrase_longer_than_the_bubble_still_wraps_inside_it() {
  need "$BUILD" || return 1
  # A line of one katakana word of 25 characters and a particle, longer than a line of the bubble.
  script_variant longja 's["lang"] = "ja"; s["scenes"][0]["beats"][4]["text"] = "\u30b9\u30fc\u30d1\u30fc\u30ab\u30ea\u30d5\u30e9\u30b8\u30ea\u30b9\u30c6\u30a3\u30c3\u30af\u30a8\u30af\u30b9\u30d4\u30a2\u30ea\u30c9\u30fc\u30b7\u30e3\u30b9\u3060\u3088\u3002"' || return 1
  build "$OUT_THEME" "$WORK/longja/script.json" "$WORK/longja/page.html" || return 1
  js longja <<'JS'
MX.seek(MX.SCENE_T[1] - 1, false);
await wait(300);
const bub = video.querySelector('.bubble'), p = bub.querySelector('p'), b = bub.getBoundingClientRect();
const r = document.createRange(); r.selectNodeContents(p);
const rects = [...r.getClientRects()];
out.text = p.textContent;
out.lines = new Set(rects.map(x => Math.round(x.top))).size;
out.outside = rects.filter(x => x.left < b.left - 1 || x.right > b.right + 1).length;
JS
  probe_js "$WORK/longja/page.html" longja 1000 || return 1
  judge longja '
if "\u30b9\u30fc\u30d1\u30fc" not in got["text"]:
    print("the bubble shows %r, not the long line" % got["text"]); sys.exit(1)
if got["lines"] < 2 or got["outside"]:
    print("the long line takes %d lines with %d pieces outside the bubble" % (got["lines"], got["outside"])); sys.exit(1)
'
}

an_english_bubble_keeps_its_words_whole() {
  need "$CACHE_SCRIPT" || return 1
  build "$PIXEL" "$CACHE_SCRIPT" "$WORK/cache-pixel.html" || return 1
  bubble_lines enbubble "$WORK/cache-pixel.html" || return 1
  judge enbubble '
if not got["lines"]:
    print("the cache example showed no bubble"); sys.exit(1)
for text, cuts in got["lines"].items():
    for c in cuts:
        if text[c - 1].isalnum() and text[c].isalnum():
            print("the bubble splits a word of %r at %d" % (text, c)); sys.exit(1)
'
}

# badge_pauses <name> <page>: plays the video of the page on the clock with the badge shown, pauses once a
# second, and saves to $WORK/<name>.json, for each pause, the box of the badge and every picture, name tag,
# thing, and bubble on screen, in frame pixels.
badge_pauses() {
  [ -s "$WORK/$1.json" ] && return 0
  clock_probe "$2" "$1" '#me-player > .mx .pausebadge { display: grid !important; }' <<'PY'
MEASURE = r"""(() => {
  const mx = document.querySelector('#me-player > .mx'), m = mx.getBoundingClientRect();
  const shown = e => {
    for (let n = e; n && n !== mx; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (n.hasAttribute('data-off') || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false;
    }
    const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0;
  };
  const box = e => { const r = e.getBoundingClientRect(); return [r.left - m.left, r.top - m.top, r.right - m.left, r.bottom - m.top]; };
  const items = [];
  for (const a of mx.querySelectorAll('.actor')) {
    const img = a.querySelector('.inner img'), tag = a.querySelector('.label');
    if (img && shown(img)) items.push(['the picture of ' + a.dataset.actor, box(img)]);
    if (tag && shown(tag)) items.push(['the name tag of ' + a.dataset.actor, box(tag)]);
  }
  for (const o of mx.querySelectorAll('.obj')) if (shown(o)) items.push(['the thing ' + o.dataset.object, box(o)]);
  for (const b of mx.querySelectorAll('.bubble')) if (shown(b)) items.push(['the bubble', box(b)]);
  const badge = mx.querySelector('.pausebadge');
  return { t: MX.now(), paused: mx.hasAttribute('data-paused'), opacity: +getComputedStyle(badge).opacity,
           badge: box(badge), size: [m.width, m.height], items };
})()"""
end, t = ev("MX.END"), 500
out["pauses"] = []
while t < end:
    while ev("MX.now()") < t and ev("MX.playing()"):
        advance(FRAME)
    ev("MX.pause()")
    advance(400)
    out["pauses"].append(ev(MEASURE))
    ev("MX.play()")
    t += 1000
PY
}

the_paused_badge_covers_no_one() {
  need "$REDELIVERY_SCRIPT" "$PIXEL/theme.json" || return 1
  build_probe || return 1
  build "$PIXEL" "$REDELIVERY_SCRIPT" "$WORK/redelivery-pixel.html" || return 1
  local video
  for video in probe redelivery-pixel; do
    badge_pauses "badge-$video" "$WORK/$video.html" || return 1
    judge "badge-$video" '
video = sys.argv[1].rsplit("badge-", 1)[1][:-5]
pauses = got["pauses"]
if len(pauses) < 5:
    print("the video gave only %d pauses" % len(pauses)); sys.exit(1)
if not any(n.startswith("the picture of") and (b[0] + b[2]) / 2 > p["size"][0] / 2 for p in pauses for n, b in p["items"]):
    print("no pause of the %s video found a member of the cast standing on the right" % video); sys.exit(1)
hits = []
for p in pauses:
    if not p["paused"] or p["opacity"] < 0.9:
        print("the badge does not show at the pause at %d ms of the %s video" % (p["t"], video)); sys.exit(1)
    a = p["badge"]
    for n, b in p["items"]:
        if a[0] < b[2] - 0.5 and b[0] < a[2] - 0.5 and a[1] < b[3] - 0.5 and b[1] < a[3] - 0.5:
            hits.append("%s at %d ms" % (n, p["t"]))
if hits:
    print("in the %s video the paused badge covers %s" % (video, ", ".join(hits[:4]))); sys.exit(1)
' || return 1
  done
}

the_paused_badge_sits_at_the_bottom_right_of_the_frame() {
  build_probe || return 1
  badge_pauses badge-probe "$WORK/probe.html" || return 1
  judge badge-probe '
for p in got["pauses"]:
    a = p["badge"]
    w, h = a[2] - a[0], a[3] - a[1]
    if abs(w - 20) > 0.5 or abs(h - 20) > 0.5:
        print("the paused badge is %.1f x %.1f frame pixels, want 20 x 20" % (w, h)); sys.exit(1)
    right, bottom = p["size"][0] - a[2], p["size"][1] - a[3]
    if right < 0 or right > 24:
        print("the paused badge ends %.1f frame pixels from the right edge, want 0 to 24" % right); sys.exit(1)
    if bottom < 0 or bottom > 12:
        print("the paused badge ends %.1f frame pixels from the bottom edge, want 0 to 12" % bottom); sys.exit(1)
'
}

# card_parts: builds a probe page whose last scene holds one card wider than its parts, with a text, a
# picture, plain checks, a plain button, a Sakuga button, and a row that puts a button at its end, and
# saves to $WORK/cards.json the box of the card and of each part at the end of that scene, in the
# pixels of the card at its own size.
card_parts() {
  [ -s "$WORK/cards.json" ] && return 0
  script_variant cards '
s["objects"]["shelf"] = {"type": "card", "title": "Shelf", "width": 300, "parts": [
    {"type": "text", "id": "t", "text": "A short line."},
    {"type": "image", "id": "p", "image": "tag", "width": 50, "height": 40},
    {"type": "checks", "id": "c", "items": [{"id": "c1", "text": "One"}]},
    {"type": "button", "id": "b", "text": "Go"},
    {"type": "button", "id": "k", "look": "sakuga", "text": "Send"},
    {"type": "row", "id": "r", "justify": "end", "parts": [{"type": "button", "id": "rb", "text": "Back"}]}]}
s["scenes"].append({"chapter": "Cards", "cast": ["a"], "objects": ["shelf"], "zoom": 1,
    "beats": [{"do": "say", "who": "a", "text": "A card."}]})
' || return 1
  build "$OUT_THEME" "$WORK/cards/script.json" "$WORK/cards/page.html" || return 1
  js cards <<'JS'
MX.seek(MX.END - 1, false);
await wait(600);
const card = video.querySelector('.obj[data-object="shelf"] .card'), c = box(card), k = c[2] / 300;
const at = e => { if (!e) return null; const b = box(e); return [(b[0] - c[0]) / k, (b[1] - c[1]) / k, b[2] / k, b[3] / k]; };
const q = sel => card.querySelector(sel);
out.card = [c[2] / k, c[3] / k];
out.dot = at(q('.head i'));
out.text = at(q(':scope > p.part'));
out.textAlign = getComputedStyle(q(':scope > p.part')).textAlign;
out.checks = at(q(':scope > .part.checks'));
out.pic = at(q(':scope > .part.pic'));
out.button = at(q(':scope > .part.btn'));
out.sakuga = at(q(':scope > .part.skbtn sakuga-button'));
out.row = at(q(':scope > .part.row'));
out.rowButton = at(q(':scope > .part.row .btn'));
JS
  probe_js "$WORK/cards/page.html" cards 1000
}

the_picture_and_the_buttons_of_a_card_sit_in_its_middle() {
  card_parts || return 1
  judge cards '
mid = got["card"][0] / 2
for name in ("pic", "button", "sakuga"):
    b = got[name]
    if b is None:
        print("the card shows no %s" % name); sys.exit(1)
    if abs(b[0] + b[2] / 2 - mid) > 1:
        print("the %s of the card centers at x %.1f, want the middle of the card at %.1f" % (name, b[0] + b[2] / 2, mid)); sys.exit(1)
'
}

the_title_the_text_and_the_checks_of_a_card_stay_at_the_left() {
  card_parts || return 1
  judge cards '
for name, left in (("dot", 16), ("text", 18), ("checks", 18)):
    b = got[name]
    if b is None or abs(b[0] - left) > 0.5:
        print("the %s of the card starts at x %s, want %d" % (name, b and round(b[0], 1), left)); sys.exit(1)
if got["textAlign"] not in ("start", "left"):
    print("the text of the card is aligned %r, want the left" % got["textAlign"]); sys.exit(1)
'
}

a_card_picture_keeps_the_size_the_script_gives_it() {
  card_parts || return 1
  judge cards '
b = got["pic"]
if b is None or abs(b[2] - 50) > 0.5 or abs(b[3] - 40) > 0.5:
    print("the picture of the card is %s, want 50 x 40" % (b and "%.1f x %.1f" % (b[2], b[3]))); sys.exit(1)
'
}

a_button_in_a_row_keeps_the_place_its_row_gives_it() {
  card_parts || return 1
  judge cards '
r, b = got["row"], got["rowButton"]
if r is None or b is None:
    print("the card shows no row with a button"); sys.exit(1)
if abs((b[0] + b[2]) - (r[0] + r[2])) > 0.5:
    print("the button of a row that ends at x %.1f ends at %.1f, want the end of the row" % (r[0] + r[2], b[0] + b[2])); sys.exit(1)
'
}

# link_looks: reads each arrow shown at the end of scene 4 of the Sakuga probe page: whether the end of its
# line, the cap past it, and both sides of the line there lie inside the fill of its head, and the width,
# filter, colors, and flowing dots of the arrow.
link_looks() {
  [ -s "$WORK/looks.json" ] && return 0
  sk_page || return 1
  js looks <<'JS'
MX.seek(MX.SCENE_T[5] - 1, false);
await wait(300);
out.links = [...video.querySelectorAll('.links .link')].filter(g => !g.hasAttribute('data-off')).map(g => {
  const line = g.querySelector('path.line'), head = g.querySelector('path.head'), flow = g.querySelector('path.flow');
  const n = line.getTotalLength(), e = line.getPointAtLength(n), q = line.getPointAtLength(Math.max(0, n - 1));
  let tx = e.x - q.x, ty = e.y - q.y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
  const w = parseFloat(getComputedStyle(line).strokeWidth) / 2, inside = (x, y) => head.isPointInFill(new DOMPoint(x, y));
  const anim = flow ? flow.getAnimations().find(a => /flow/.test(a.animationName || '')) : null, kf = anim ? anim.effect.getKeyframes() : [];
  return { dash: g.classList.contains('dash'), width: w * 2, filter: getComputedStyle(g).filter,
    ends: [inside(e.x, e.y), inside(e.x + tx * w, e.y + ty * w), inside(e.x - ty * w, e.y + tx * w), inside(e.x + ty * w, e.y - tx * w)],
    line: getComputedStyle(line).stroke, lineDash: getComputedStyle(line).strokeDasharray, head: getComputedStyle(head).fill,
    flowEnd: flow ? (q => [q.x, q.y])(flow.getPointAtLength(flow.getTotalLength())) : null, flowLast: g.lastElementChild === flow,
    tip: (head.getAttribute('d').match(/M(-?[\d.]+) (-?[\d.]+)/) || []).slice(1).map(Number),
    flowInHead: flow ? (q => head.isPointInFill(new DOMPoint(q.x, q.y)))(flow.getPointAtLength(flow.getTotalLength())) : false,
    flow: flow ? { same: flow.getAttribute('d').startsWith(line.getAttribute('d')), stroke: getComputedStyle(flow).stroke,
                   dash: getComputedStyle(flow).strokeDasharray, to: kf.length ? String(kf[kf.length - 1].strokeDashoffset) : null } : null };
});
JS
  probe_js "$WORK/sk/page.html" looks 1000
}

an_arrow_ends_its_line_inside_its_head() {
  link_looks || return 1
  judge looks '
if not got["links"]:
    print("scene 4 shows no arrow"); sys.exit(1)
for k, l in enumerate(got["links"]):
    names = ("the end of the line", "the cap past the end", "one side of the line", "the other side of the line")
    out = [n for n, ok in zip(names, l["ends"]) if not ok]
    if out:
        print("arrow %d leaves %s outside its head" % (k, ", ".join(out))); sys.exit(1)
'
}

an_arrow_draws_an_outline_and_dots_that_flow_toward_its_head() {
  link_looks || return 1
  judge looks '
import re
def lum(c):
    # A mixed color reads as color(srgb r g b) with values from 0 to 1, any other as rgb() from 0 to 255.
    v = [float(x) for x in re.findall(r"[\d.]+", c.replace("srgb", ""))[:3]]
    if c.startswith("color("):
        v = [x * 255 for x in v]
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] if len(v) == 3 else -1
if not any(l["dash"] for l in got["links"]):
    print("scene 4 shows no arrow with dash"); sys.exit(1)
for k, l in enumerate(got["links"]):
    if l["width"] < 7:
        print("arrow %d draws its line %.1f pixels wide, want 7 or more" % (k, l["width"])); sys.exit(1)
    if l["filter"].count("drop-shadow(") < 5:
        print("arrow %d has the filter %r, want an outline of four drop shadows and a shadow below" % (k, l["filter"])); sys.exit(1)
    f = l["flow"]
    if not f or not f["same"]:
        print("arrow %d has no dots on its path" % k); sys.exit(1)
    if lum(f["stroke"]) < 250 or not re.match(r"0(px)?,", f["dash"].replace(" ", "")):
        print("arrow %d draws its dots as %s with the dashes %s, want white dots" % (k, f["stroke"], f["dash"])); sys.exit(1)
    if not f["to"] or not f["to"].strip().startswith("-"):
        print("arrow %d moves its dots to %r, want them to flow toward the head" % (k, f["to"])); sys.exit(1)
    if l["dash"] and (l["lineDash"] != "none" or lum(l["line"]) <= lum(l["head"])):
        print("the dashed arrow draws %s dashes %s against its head %s, want a solid lighter line" % (l["line"], l["lineDash"], l["head"])); sys.exit(1)
'
}

an_arrow_label_stays_clear_of_the_outline_of_its_line() {
  sk_page || return 1
  { printf '%s\n' "$ARROWS_JS"; echo 'out.scenes = [4, 5, 6].map(arrows);'; } | js clear
  probe_js "$WORK/sk/page.html" clear 1000 || return 1
  judge clear '
def gap(b, p):
    dx = max(b[0] - p[0], 0, p[0] - b[0] - b[2])
    dy = max(b[1] - p[1], 0, p[1] - b[1] - b[3])
    return (dx * dx + dy * dy) ** 0.5
for i, s in zip((4, 5, 6), got["scenes"]):
    for text, b in s["labels"]:
        d = min(gap(b, p) for line in s["lines"] for p in line[:41])
        if d < 8:
            print("in scene %d the label %r stands %.1f pixels from the middle of its line, want 8 or more" % (i, text, d)); sys.exit(1)
'
}

a_script_with_chapters_bar_shows_nothing_at_the_top_of_the_frame() {
  script_variant bar 's["chapters"] = "bar"' || return 1
  build "$OUT_THEME" "$WORK/bar/script.json" "$WORK/bar/page.html" || return 1
  js bar <<'JS'
MX.seek(MX.SCENE_T[2] + 500, false);
await wait(300);
const t = video.querySelector('.ttl'), r = t ? t.getBoundingClientRect() : null, cs = t ? getComputedStyle(t) : null;
out.top = t ? { shown: cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0 && r.width > 0 && r.height > 0, text: t.innerText.trim() } : null;
out.tabs = !!video.querySelector('sakuga-tabs');
JS
  probe_js "$WORK/bar/page.html" bar 1000 || return 1
  judge bar '
if got["top"] and got["top"]["shown"]:
    print("the top of the frame shows %r" % got["top"]["text"][:60]); sys.exit(1)
if got["tabs"]:
    print("the frame holds a tab bar"); sys.exit(1)
'
}

the_chosen_chapter_tab_keeps_its_words_in_line_with_the_others() {
  sk_page || return 1
  js tabwords <<'JS'
MX.seek(MX.SCENE_T[2] + 500, false);
await wait(600);
const t = video.querySelector('sakuga-tabs');
out.tabs = t && t.shadowRoot ? [...t.shadowRoot.querySelectorAll('button[role=tab]')].map(b => ({ chosen: b.getAttribute('aria-selected') === 'true', top: b.getBoundingClientRect().top })) : [];
JS
  probe_js "$WORK/sk/page.html" tabwords 1000 || return 1
  judge tabwords '
tabs = got["tabs"]
chosen = [t for t in tabs if t["chosen"]]
others = [t for t in tabs if not t["chosen"]]
if not chosen or not others:
    print("the probe found %d tabs, %d chosen" % (len(tabs), len(chosen))); sys.exit(1)
d = chosen[0]["top"] - others[0]["top"]
if abs(d) > 0.5:
    print("the words of the chosen tab stand %.1f pixels off the others" % d); sys.exit(1)
'
}

build_refuses_a_chapters_value_other_than_tabs_or_bar() {
  script_variant badchapters 's["chapters"] = "top"' || return 1
  build_refuses badchapters chapters
}

a_marked_row_of_sakuga_checks_holds_its_box_and_the_shadow_of_the_box() {
  sk_controls_probe || return 1
  judge skctl '
rows = got.get("marked") or []
if sorted(r["s"] for r in rows) != ["ng", "ok"]:
    print("the card marks the rows %s, want one ok and one ng" % [r["s"] for r in rows]); sys.exit(1)
for r in rows:
    if not r["box"]:
        print("the %s row shows no checkbox" % r["s"]); sys.exit(1)
    a, b = r["row"], r["box"]
    out = max(a[0] + 2 - b[0], a[1] + 2 - b[1], b[2] - (a[2] - 2), b[3] - (a[3] - 2))
    if out > 0:
        print("the box of the %s row and its shadow reach %.1f pixels past the inside of the row" % (r["s"], out)); sys.exit(1)
'
}

# card_pics: builds a probe page whose last scene holds one card with two pictures of the tag, which is taller
# than wide: one with a width alone, and one with a height shorter than the tag at that width. It saves to
# $WORK/cardpics.json, for each picture, the box of the part and of the picture it shows, in the pixels of
# the card at its own size, and the shape of the picture as its height over its width.
card_pics() {
  [ -s "$WORK/cardpics.json" ] && return 0
  script_variant cardpics '
s["objects"]["tags"] = {"type": "card", "title": "Tags", "width": 240, "parts": [
    {"type": "image", "id": "free", "image": "tag", "width": 60},
    {"type": "text", "id": "t", "text": "Under the picture."},
    {"type": "image", "id": "short", "image": "tag", "width": 60, "height": 40}]}
s["scenes"].append({"chapter": "Pics", "cast": ["a"], "objects": ["tags"], "zoom": 1,
    "beats": [{"do": "say", "who": "a", "text": "Two pictures."}]})
' || return 1
  build "$OUT_THEME" "$WORK/cardpics/script.json" "$WORK/cardpics/page.html" || return 1
  js cardpics <<'JS'
MX.seek(MX.END - 1, false);
await wait(600);
const card = video.querySelector('.obj[data-object="tags"] .card'), c = box(card), k = c[2] / 240;
const at = e => { const b = box(e); return [(b[0] - c[0]) / k, (b[1] - c[1]) / k, b[2] / k, b[3] / k]; };
const parts = [...card.querySelectorAll(':scope > .part.pic')];
const read = p => { const im = [...p.querySelectorAll('img')].find(i => +getComputedStyle(i).opacity > 0.5);
  return { box: at(p), pic: im ? at(im) : null, shape: im && im.naturalWidth ? im.naturalHeight / im.naturalWidth : null }; };
out.free = parts[0] ? read(parts[0]) : null;
out.short = parts[1] ? read(parts[1]) : null;
out.text = at(card.querySelector(':scope > p.part'));
JS
  probe_js "$WORK/cardpics/page.html" cardpics 1000
}

a_card_picture_without_a_height_takes_the_shape_of_its_picture() {
  card_pics || return 1
  judge cardpics '
p = got["free"]
if not p or not p["pic"] or not p["shape"]:
    print("the card shows no picture without a height"); sys.exit(1)
b, s = p["box"], p["shape"]
if abs(b[3] - b[2] * s) > 1:
    print("the box of a picture %.1f wide is %.1f tall, want %.1f for its shape %.3f" % (b[2], b[3], b[2] * s, s)); sys.exit(1)
i = p["pic"]
if i[0] < b[0] - 0.5 or i[1] < b[1] - 0.5 or i[0] + i[2] > b[0] + b[2] + 0.5 or i[1] + i[3] > b[1] + b[3] + 0.5:
    print("the picture spans %s, outside its box %s" % ([round(v, 1) for v in i], [round(v, 1) for v in b])); sys.exit(1)
if i[1] + i[3] > got["text"][1] + 0.5:
    print("the picture reaches y %.1f, over the text below it at %.1f" % (i[1] + i[3], got["text"][1])); sys.exit(1)
'
}

a_card_picture_stays_inside_the_box_the_script_gives() {
  card_pics || return 1
  judge cardpics '
p = got["short"]
if not p or not p["pic"] or not p["shape"]:
    print("the card shows no picture with a height"); sys.exit(1)
b, i, s = p["box"], p["pic"], p["shape"]
if abs(b[2] - 60) > 0.5 or abs(b[3] - 40) > 0.5:
    print("the box of the picture is %.1f x %.1f, want 60 x 40" % (b[2], b[3])); sys.exit(1)
if i[0] < b[0] - 0.5 or i[1] < b[1] - 0.5 or i[0] + i[2] > b[0] + b[2] + 0.5 or i[1] + i[3] > b[1] + b[3] + 0.5:
    print("the picture spans %s, outside its box %s" % ([round(v, 1) for v in i], [round(v, 1) for v in b])); sys.exit(1)
if abs(i[3] / i[2] - s) > 0.03:
    print("the picture shows %.1f x %.1f, off its shape %.3f" % (i[2], i[3], s)); sys.exit(1)
'
}

# An arrow label wider than 80 frame pixels in a scene of three columns, between each pair of columns.
an_arrow_label_stands_clear_of_the_things_beside_it_in_a_scene_of_three_columns() {
  script_variant widelabels '
s["scenes"].append({"chapter": "Wide", "cast": ["a", {"id": "b", "side": "right"}], "objects": ["box", "note", "pic"],
    "links": [{"id": "l-w1", "from": "box", "to": "note", "label": "a rather long label"},
              {"id": "l-w2", "from": "note", "to": "pic", "label": "another long label", "dash": True}],
    "beats": [{"do": "say", "who": "a", "text": "Long labels."}]})
' || return 1
  build "$OUT_THEME" "$WORK/widelabels/script.json" "$WORK/widelabels/page.html" || return 1
  { printf '%s\n' "$ARROWS_JS"; echo 'out.s = arrows(MX.SCENE_T.length - 1);'; } | js widelabels
  probe_js "$WORK/widelabels/page.html" widelabels 1000 || return 1
  judge widelabels '
s = got["s"]
if sorted(t for t, _ in s["labels"]) != ["a rather long label", "another long label"]:
    print("the scene shows the labels %s" % [t for t, _ in s["labels"]]); sys.exit(1)
for text, b in s["labels"]:
    if b[2] <= 80:
        print("the label %r is %.1f pixels wide, not wider than 80" % (text, b[2])); sys.exit(1)
    for name, t in s["things"].items():
        dx = min(b[0] + b[2], t[0] + t[2]) - max(b[0], t[0])
        dy = min(b[1] + b[3], t[1] + t[3]) - max(b[1], t[1])
        if dx > 0 and dy > 0:
            print("the label %r overlaps %s by %.1f x %.1f pixels" % (text, name, dx, dy)); sys.exit(1)
'
}

an_arrow_s_dots_flow_on_into_its_head_and_end_near_its_tip() {
  link_looks || return 1
  judge looks '
for k, l in enumerate(got["links"]):
    if not l["flowLast"]:
        print("arrow %d draws its dots under its head" % k); sys.exit(1)
    e, t = l["flowEnd"], l["tip"]
    if not e or len(t) != 2:
        print("arrow %d has no dots or no tip" % k); sys.exit(1)
    d = ((e[0] - t[0]) ** 2 + (e[1] - t[1]) ** 2) ** 0.5
    if d > 6 or not l["flowInHead"]:
        print("the dots of arrow %d end %.1f pixels from its tip, %s its head, want 6 or less inside it" % (k, d, "inside" if l["flowInHead"] else "outside")); sys.exit(1)
'
}

every_arrow_label_stands_clear_of_the_outline_of_every_arrow() {
  sk_page || return 1
  { printf '%s\n' "$ARROWS_JS"; echo 'out.scenes = [4, 5, 6].map(arrows);'; } | js clearall
  probe_js "$WORK/sk/page.html" clearall 1000 || return 1
  judge clearall '
def gap(b, p):
    dx = max(b[0] - p[0], 0, p[0] - b[0] - b[2])
    dy = max(b[1] - p[1], 0, p[1] - b[1] - b[3])
    return (dx * dx + dy * dy) ** 0.5
for i, s in zip((4, 5, 6), got["scenes"]):
    for text, b in s["labels"]:
        d = min(gap(b, p) for line in s["lines"] for p in line)
        if d < 14:
            print("in scene %d the label %r stands %.1f pixels from the middle of an arrow, want 14 or more" % (i, text, d)); sys.exit(1)
'
}

# The probe body that reads the arrows at the end of a scene with their heads: each shown arrow as 41
# points along its line and the corners of its head, each shown label as its text and box.
HEADS_JS='
const heads = i => {
  MX.seek((MX.SCENE_T[i + 1] ?? MX.END) - 1, false);
  const arrows = [...video.querySelectorAll(".links .link")].filter(g => !g.hasAttribute("data-off")).map(g => {
    const p = g.querySelector("path.line"), n = p.getTotalLength();
    const line = Array.from({ length: 41 }, (_, k) => { const q = p.getPointAtLength(n * k / 40); return [q.x, q.y]; });
    const nums = ((g.querySelector("path.head").getAttribute("d") || "").match(/-?[\d.]+/g) || []).map(Number);
    const head = []; for (let k = 0; k + 1 < nums.length; k += 2) head.push([nums[k], nums[k + 1]]);
    return { line, head };
  });
  const labels = [...video.querySelectorAll(".linklabels .llabel")].filter(e => !e.hasAttribute("data-off") && +getComputedStyle(e).opacity > 0.1).map(e => [e.textContent, box(e)]);
  return { arrows, labels };
};'

# The scene of three columns whose labels are wider than 80 pixels: the layout widens each gap just enough
# for its label, so each label spans the head of its arrow.
wide_page() {
  [ -s "$WORK/wide/page.html" ] && return 0
  script_variant wide '
s["scenes"].append({"chapter": "Wide", "cast": ["a", {"id": "b", "side": "right"}], "objects": ["box", "note", "pic"],
    "links": [{"id": "l-w1", "from": "box", "to": "note", "label": "a rather long label"},
              {"id": "l-w2", "from": "note", "to": "pic", "label": "another long label", "dash": True}],
    "beats": [{"do": "say", "who": "a", "text": "Long labels."}]})
' || return 1
  build "$OUT_THEME" "$WORK/wide/script.json" "$WORK/wide/page.html"
}

# The judging code shared by the head checks: the distance from a box to a point, and whether a label
# reaches along its arrow past the back corners of the head, with 10 pixels to spare.
HEAD_PY='
def gap(b, p):
    dx = max(b[0] - p[0], 0, p[0] - b[0] - b[2])
    dy = max(b[1] - p[1], 0, p[1] - b[1] - b[3])
    return (dx * dx + dy * dy) ** 0.5
def edge_points(poly, n=24):
    pts = []
    for k in range(len(poly)):
        a, c = poly[k], poly[(k + 1) % len(poly)]
        pts += [(a[0] + (c[0] - a[0]) * j / n, a[1] + (c[1] - a[1]) * j / n) for j in range(n + 1)]
    return pts
def spans_head(b, arrow):
    start, tip = arrow["line"][0], arrow["head"][0]
    ux, uy = tip[0] - start[0], tip[1] - start[1]
    ul = (ux * ux + uy * uy) ** 0.5 or 1
    ux, uy = ux / ul, uy / ul
    along = lambda p: (p[0] - start[0]) * ux + (p[1] - start[1]) * uy
    back = min(along(v) for v in arrow["head"])
    far = max(along(c) for c in ((b[0], b[1]), (b[0] + b[2], b[1]), (b[0], b[1] + b[3]), (b[0] + b[2], b[1] + b[3])))
    return far + 10 > back
'

an_arrow_label_stands_clear_of_the_head_of_every_arrow() {
  wide_page || return 1
  { printf '%s\n' "$HEADS_JS"; echo 'out.s = heads(MX.SCENE_T.length - 1);'; } | js wideheads
  probe_js "$WORK/wide/page.html" wideheads 1000 || return 1
  judge wideheads "$HEAD_PY"'
s = got["s"]
if len(s["labels"]) != 2 or len(s["arrows"]) != 2:
    print("the scene shows %d labels and %d arrows, want 2 of each" % (len(s["labels"]), len(s["arrows"]))); sys.exit(1)
spanning = 0
for text, b in s["labels"]:
    for arrow in s["arrows"]:
        if len(arrow["head"]) < 4:
            print("an arrow has a head of %d corners" % len(arrow["head"])); sys.exit(1)
        if spans_head(b, arrow):
            spanning += 1
        d = min(gap(b, p) for p in edge_points(arrow["head"]))
        if d < 13:
            print("the label %r stands %.1f pixels from the head of an arrow, want 13 or more" % (text, d)); sys.exit(1)
if not spanning:
    print("no label of the scene reaches over a head, so the scene does not show the shape"); sys.exit(1)
'
}

play_counts_no_label_on_an_arrow_in_a_scene_of_long_labels() {
  need "$PLAY" || return 1
  wide_page || return 1
  python3 "$PLAY" "$WORK/wide/page.html" > "$WORK/wide/play.out" 2>&1
  grep -q '^findings: ' "$WORK/wide/play.out" || { why="play.py did not finish: $(tail -2 "$WORK/wide/play.out" | tr '\n' ' ')"; return 1; }
  local hit; hit=$(grep -E '^scene [0-9]+  label .* x arrow ' "$WORK/wide/play.out" | head -1)
  [ -z "$hit" ] || { why="play.py counts $hit"; return 1; }
}

a_label_beside_a_long_arrow_stays_close_to_its_line() {
  sk_page || return 1
  { printf '%s\n' "$HEADS_JS"; echo 'out.scenes = [4, 5, 6].map(heads);'; } | js skheads
  probe_js "$WORK/sk/page.html" skheads 1000 || return 1
  judge skheads "$HEAD_PY"'
beside = 0
for i, s in zip((4, 5, 6), got["scenes"]):
    for text, b in s["labels"]:
        own = min(s["arrows"], key=lambda a: min(gap(b, p) for p in a["line"]))
        if spans_head(b, own):
            continue
        beside += 1
        d = min(gap(b, p) for p in own["line"])
        if not 14 <= d <= 22:
            print("in scene %d the label %r stands %.1f pixels from the middle of its arrow, want 14 to 22" % (i, text, d)); sys.exit(1)
if not beside:
    print("no label of scenes 4, 5, and 6 ends before the head of its arrow"); sys.exit(1)
'
}

# A scene of two things joined by an arrow with a long label, where the first thing shakes: the shake moves
# it 8 pixels and tilts it, so the gap must hold the reach of the shake on each side of the label.
play_counts_no_label_on_a_thing_that_shakes_beside_it() {
  need "$PLAY" || return 1
  script_variant shaking '
s["scenes"].append({"chapter": "Shake", "cast": ["a", {"id": "b", "side": "right"}], "objects": ["box", "note"],
    "links": [{"id": "l-s", "from": "box", "to": "note", "label": "a rather long label"}],
    "beats": [{"do": "say", "who": "a", "text": "Look."}, {"do": "shake", "target": "box"}, {"do": "shake", "target": "note"},
              {"do": "say", "who": "b", "text": "It shook."}]})
' || return 1
  build "$OUT_THEME" "$WORK/shaking/script.json" "$WORK/shaking/page.html" || return 1
  python3 "$PLAY" "$WORK/shaking/page.html" > "$WORK/shaking/play.out" 2>&1
  grep -q '^findings: ' "$WORK/shaking/play.out" || { why="play.py did not finish: $(tail -2 "$WORK/shaking/play.out" | tr '\n' ' ')"; return 1; }
  local hit; hit=$(grep -E '^scene [0-9]+  label a rather long label x obj ' "$WORK/shaking/play.out" | head -1)
  [ -z "$hit" ] || { why="play.py counts $hit"; return 1; }
}

the_script_reference_says_a_label_stands_clear_of_the_head() {
  grep -qE '^\| `label` \|.*head' "$SKILL_DIR/references/script.md" || { why="the label row of references/script.md does not name the head"; return 1; }
}

# The crossing page: in one scene an arrow runs from the first to the third column across the second, and
# in the next an arrow marked with overlap does the same. A copy of the page moves every label down onto its
# line, so play.py must count the label of the first arrow on its arrow and the first arrow across the
# second thing, and count nothing of the marked arrow or its label.
play_counts_labels_on_arrows_and_arrows_across_things_but_not_a_marked_arrow() {
  need "$PLAY" || return 1
  script_variant crossing '
for lid, label, meant in (("l-x", "across", False), ("l-m", "meant", True)):
    link = {"id": lid, "from": "box", "to": "pic", "label": label}
    if meant:
        link["overlap"] = True
    s["scenes"].append({"chapter": "Cross", "cast": ["a"], "objects": ["box", "note", "pic"], "links": [link],
        "beats": [{"do": "say", "who": "a", "text": "Across."}]})
' || return 1
  build "$OUT_THEME" "$WORK/crossing/script.json" "$WORK/crossing/page.html" || return 1
  python3 - "$WORK/crossing/page.html" "$WORK/crossing/onlines.html" <<'PY'
import sys
page = open(sys.argv[1]).read()
i = page.find("</head>")
open(sys.argv[2], "w").write(page[:i] + "<style>.mx .llabel { margin-top: 30px; }</style>" + page[i:])
PY
  python3 "$PLAY" "$WORK/crossing/onlines.html" > "$WORK/crossing/play.out" 2>&1
  local out; out=$(cat "$WORK/crossing/play.out")
  printf '%s\n' "$out" | grep -q "label across x arrow l-x" || { why="play.py does not count the label across on its arrow: $(printf '%s' "$out" | tail -3 | tr '\n' ' ')"; return 1; }
  printf '%s\n' "$out" | grep -q "obj note x arrow l-x" || { why="play.py does not count the arrow l-x across the note"; return 1; }
  if printf '%s\n' "$out" | grep -q -e "arrow l-m" -e "label meant"; then
    why="play.py counts the marked arrow: $(printf '%s\n' "$out" | grep -e "arrow l-m" -e "label meant" | head -1)"; return 1
  fi
}

build_accepts_overlap_on_a_link_and_refuses_another_field() {
  need "$BUILD" || return 1
  script_variant overlapok 's["scenes"][4]["links"] = [{"id": "l-o", "from": "box", "to": "note", "overlap": True}]' || return 1
  python3 "$BUILD" "$OUT_THEME" "$WORK/overlapok/script.json" "$WORK/overlapok/page.html" > "$WORK/overlapok/out" 2>&1 \
    || { why="build refuses overlap on a link: $(head -2 "$WORK/overlapok/out" | tr '\n' ' ')"; return 1; }
  script_variant overlapbad 's["scenes"][4]["links"] = [{"id": "l-o", "from": "box", "to": "note", "overlaps": True}]' || return 1
  build_refuses overlapbad "scenes[4].links[0]"
}

# The rank-fusion example teaches one search in one order: each chapter is named by its question, and the
# first chapter goes through a running example, how it works, the name after its meaning, the source and
# the part borrowed from it, and how a product uses it. The judge reads what each scene brings on screen:
# its lines, the texts of the objects it shows for the first time, and the parts and tags it shows.
rank_fusion_judge() {
  need "$RANK_SCRIPT" || return 1
  why="$(python3 - "$RANK_SCRIPT" "$1" <<'PY'
import json, re, sys
path, part = sys.argv[1], sys.argv[2]
s = json.load(open(path, encoding="utf-8"))
objects = s.get("objects", {})
def fail(message):
    sys.exit(print(message) or 1)
def part_texts(p):
    out = []
    if p.get("hidden"):
        return out
    for k in ("text", "label", "placeholder"):
        if isinstance(p.get(k), str):
            out.append(p[k])
    for item in p.get("items", []):
        if not item.get("hidden"):
            out.append(item.get("text", ""))
    for q in p.get("parts", []):
        out += part_texts(q)
    return out
def find(oid, pid):
    def walk(parts):
        for p in parts:
            if p.get("id") == pid:
                return [p.get("text", "")] + [i.get("text", "") for i in p.get("items", [])] + [t for q in p.get("parts", []) for t in part_texts(dict(q, hidden=False))]
            for item in p.get("items", []):
                if item.get("id") == pid:
                    return [item.get("text", "")]
            got = walk(p.get("parts", []))
            if got:
                return got
        return []
    return walk(objects.get(oid, {}).get("parts", []))
def card(oid):
    o = objects.get(oid, {})
    return [o.get("title", ""), o.get("note", "")]
seen, scenes = set(), []
for sc in s["scenes"]:
    texts = []
    for col in sc.get("layout", [[o] for o in sc.get("objects", [])]):
        for oid in col:
            if oid not in seen:
                seen.add(oid)
                texts += [(t, oid) for t in card(oid) if t]
                for p in objects.get(oid, {}).get("parts", []):
                    texts += [(t, oid) for t in part_texts(p)]
    for b in sc.get("beats", []):
        if b.get("do") == "say":
            texts.append((b.get("text", ""), None))
        elif b.get("do") == "show" and "." in str(b.get("target", "")):
            oid, pid = b["target"].split(".", 1)
            texts += [(t, oid) for t in find(oid, pid)]
        elif b.get("do") == "text" and b.get("text"):
            texts.append((b["text"], str(b.get("target", "")).split(".")[0]))
    scenes.append((sc.get("chapter"), texts))
chapters = []
for ch, _ in scenes:
    if ch not in chapters:
        chapters.append(ch)
name = re.compile(r"reciprocal rank fusion|\bRRF\b|fusion", re.I)
def first(pattern):
    for i, (_, texts) in enumerate(scenes):
        if any(re.search(pattern, t, re.I) for t, _ in texts):
            return i
    return None
if part == "order":
    if len(chapters) < 2 or not all(isinstance(c, str) and c.endswith("?") for c in chapters):
        fail(f"the chapters are {chapters}, not two or more questions")
    steps = [("running example", r"\bnote a\b"), ("how it works", r"\b60\b.*rank|rank.*\b60\b"),
             ("name", r"reciprocal rank fusion"), ("source", r"Cormack"), ("use in a product", r"\bapp\b")]
    at = []
    for label, pattern in steps:
        i = first(pattern)
        if i is None or scenes[i][0] != chapters[0]:
            fail(f"the first chapter has no scene for {label}")
        at.append(i)
    if at != sorted(at) or len(set(at)) != len(at):
        fail(f"the first chapter takes its steps at scenes {at}, not in order")
elif part == "name":
    at = first(r"reciprocal rank fusion")
    if at is None:
        fail("no scene names the method")
    early = [s.get(k, "") for k in ("title", "subtitle", "lead")] + [c for c in chapters if isinstance(c, str)]
    early += [t for _, texts in scenes[:at] for t, _ in texts]
    hits = [t for t in early if name.search(t)]
    if hits:
        fail(f"the method is named before its scene: {hits[:2]}")
elif part == "numbers":
    real = re.compile(r"\b(60|2009)\b")
    for _, texts in scenes:
        for t, oid in texts:
            if re.search(r"\d", real.sub("", t)) and "example" not in t.lower() \
                    and not (oid and any("example" in c.lower() for c in card(oid))):
                fail(f"{t!r} holds a made-up number but nothing on screen says it is an example")
    for f in s.get("figures", []):
        if f.get("kind") == "table" and "example" not in f.get("question", "").lower():
            if any(re.search(r"\d", real.sub("", str(c))) for row in f.get("rows", []) for c in row):
                fail(f"the table {f.get('question')!r} holds made-up numbers but its question does not say example")
elif part == "sentences":
    for sc in s["scenes"]:
        for b in sc.get("beats", []):
            if b.get("do") == "say" and not re.fullmatch(r"[^.!?]+[.!?]", b.get("text", "").strip()):
                fail(f"the line {b.get('text')!r} is not one sentence")
PY
)" || return 1
  why=""
}
the_rank_fusion_example_builds_with_the_default_theme() {
  need "$RANK_SCRIPT" "$PIXEL/theme.json" || return 1
  build "$PIXEL" "$RANK_SCRIPT" "$WORK/rank-fusion-pixel.html" || return 1
  grep -q "^motion-explainer: built" "$WORK/rank-fusion-pixel.html.out" || { why="build printed: $(head -2 "$WORK/rank-fusion-pixel.html.out" | tr '\n' ' ')"; return 1; }
}
the_rank_fusion_example_plays_without_an_overlap() {
  need "$RANK_SCRIPT" "$PIXEL/theme.json" || return 1
  build "$PIXEL" "$RANK_SCRIPT" "$WORK/rank-fusion-pixel.html" || return 1
  play_run play-rank-fusion "$WORK/rank-fusion-pixel.html" || return 1
  grep -q "^page errors: none" "$WORK/play-rank-fusion.play" || { why="the play check did not run the page: $(head -2 "$WORK/play-rank-fusion.play" | tr '\n' ' ')"; return 1; }
  [ "$(cat "$WORK/play-rank-fusion.status")" = 0 ] || { why="$(grep -m2 '^scene ' "$WORK/play-rank-fusion.play" | tr '\n' ' ')"; return 1; }
}
the_rank_fusion_example_teaches_its_first_chapter_in_order() { rank_fusion_judge order; }
the_rank_fusion_example_names_the_method_after_its_meaning() { rank_fusion_judge name; }
the_rank_fusion_example_marks_every_made_up_number_as_an_example() { rank_fusion_judge numbers; }
the_rank_fusion_example_keeps_every_line_to_one_sentence() { rank_fusion_judge sentences; }
the_pages_name_the_rank_fusion_example() {
  local f
  for f in "$PLUGIN/README.md" "$PLUGIN/README.ja.md" "$SKILL_DIR/SKILL.md"; do
    grep -q 'rank-fusion' "$f" || { why="${f#"$PLUGIN"/} does not name the rank-fusion example"; return 1; }
  done
}

check "build reads a theme folder from outside the plugin" build_reads_a_theme_folder_from_outside_the_plugin
check "render writes one offline page with the player first" render_writes_one_offline_page
check "build refuses a broken script and names the field" build_refuses_a_broken_script_and_names_the_field
check "check refuses art that loads from outside or runs a script" check_refuses_art_that_loads_from_outside_or_runs_a_script
check "build without uv says how to install it" build_without_uv_says_how_to_install_it
check "the default theme casts seven characters with eight faces each" the_default_theme_casts_seven_characters_with_eight_faces_each
check "the art comes only from the theme and the script" the_art_comes_only_from_the_theme_and_the_script
check "a character on the right faces left as a mirror image" a_character_on_the_right_faces_left_as_a_mirror_image
check "the engine draws the rim of a character in light and dark" the_engine_draws_the_rim_of_a_character_in_light_and_dark
check "the cast stands with their tops at one height" the_cast_stands_with_their_tops_at_one_height
check "actors and objects never overlap in any scene" actors_and_objects_never_overlap_in_any_scene
check "chart lines are the same while nodes pop in and at rest" chart_lines_are_the_same_while_nodes_pop_in_and_at_rest
check "a node on screen stays in place when its chart grows" a_node_on_screen_stays_in_place_when_its_chart_grows
check "an object pushed by a new object slides to its new place" an_object_pushed_by_a_new_object_slides_to_its_new_place
check "a clamped row puts the child nearest its parent directly under it" a_clamped_row_puts_the_child_nearest_its_parent_directly_under_it
check "a row that fits under its parent is centered under it" a_row_that_fits_under_its_parent_is_centered_under_it
check "a holder hangs and stands its items on the anchor line" a_holder_hangs_and_stands_its_items_on_the_anchor_line
check "a screen zooms to a rect of a taller page" a_screen_zooms_to_a_rect_of_a_taller_page
check "a beat fires its effect, and a jump fires none" a_beat_fires_its_effect_and_a_jump_fires_none
check "ring starts just outside the picture of the thing" ring_starts_just_outside_the_picture_of_the_thing
check "ring is sized from the picture of the thing" ring_is_sized_from_the_picture_of_the_thing
check "the ring of a rectangular picture starts as a rounded rectangle 8 pixels outside its box" the_ring_of_a_rectangular_picture_starts_as_a_rounded_rectangle_8_pixels_outside_its_box
check "the ring of a round picture starts as a circle 8 pixels outside it" the_ring_of_a_round_picture_starts_as_a_circle_8_pixels_outside_it
check "the ring grows by 12 pixels on every side for a small and a tall picture" the_ring_grows_by_12_pixels_on_every_side_for_a_small_and_a_tall_picture
check "ring grows outward and is removed after it fades" ring_grows_outward_and_is_removed_after_it_fades
check "a jump and reduced motion draw no ring" a_jump_and_reduced_motion_draw_no_ring
check "fly lands at the point at names inside the target picture" fly_lands_at_the_point_at_names_inside_the_target_picture
check "fly fires its land effect at the point at names" fly_fires_its_land_effect_at_the_point_at_names
check "fly at measures on the picture of a prop, a node, and a card part" fly_at_measures_on_the_picture_of_a_prop_a_node_and_a_card_part
check "fly with tilt 0 lands upright" fly_with_tilt_0_lands_upright
check "fly ends turned by the degrees tilt names" fly_ends_turned_by_the_degrees_tilt_names
check "fly without tilt ends turned 8 degrees" fly_without_tilt_ends_turned_8_degrees
check "fly with lift false starts at its landing size and angle" fly_with_lift_false_starts_at_its_landing_size_and_angle
check "fly with lift false and tilt 0 stays upright and full size" fly_with_lift_false_and_tilt_0_stays_upright_and_full_size
check "fly without lift starts turned and smaller" fly_without_lift_starts_turned_and_smaller
check "fly of a picture shown for the first time lands at its at point" fly_of_a_picture_shown_for_the_first_time_lands_at_its_at_point
check "fly of a picture shown for the first time lands at the center of the target" fly_of_a_picture_shown_for_the_first_time_lands_at_the_center_of_the_target
check "fly of a picture shown for the first time starts from the center of from" fly_of_a_picture_shown_for_the_first_time_starts_from_the_center_of_from
check "fly of a text slip lands at the center of the target" fly_of_a_text_slip_lands_at_the_center_of_the_target
check "build refuses an at that is not two numbers from 0 to 1" build_refuses_an_at_that_is_not_two_numbers_from_0_to_1
check "script reference describes at of fly" script_reference_describes_at_of_fly
check "build refuses a tilt that is not a number from -45 to 45" build_refuses_a_tilt_that_is_not_a_number_from_minus_45_to_45
check "script reference describes tilt of fly" script_reference_describes_tilt_of_fly
check "build refuses a lift that is not true or false" build_refuses_a_lift_that_is_not_true_or_false
check "script reference describes lift of fly" script_reference_describes_lift_of_fly
check "script reference describes where the ring is drawn" script_reference_describes_where_the_ring_is_drawn
check "a click the page makes leaves the video playing" a_click_the_page_makes_leaves_the_video_playing
check "a video in a hidden frame waits at its start until the frame shows" a_video_in_a_hidden_frame_waits_at_its_start_until_the_frame_shows
check "the play button shows the play state as an icon" the_play_button_shows_the_play_state_as_an_icon
check "the video plays, pauses, and replays" the_video_plays_pauses_and_replays
check "the row under the video holds the play button, the time bar, the time, and the speed" the_row_under_the_video_holds_the_play_button_the_time_bar_the_time_and_the_speed
check "the time bar moves the video to the point clicked or dragged" the_time_bar_moves_the_video_to_the_point_clicked_or_dragged
check "the time bar marks the start of each step" the_time_bar_marks_the_start_of_each_step
check "the time under the video shows the elapsed and total time" the_time_under_the_video_shows_the_elapsed_and_total_time
check "a speed from the menu plays the beats and motions at that speed" a_speed_from_the_menu_plays_the_beats_and_motions_at_that_speed
check "keys play, pause, and move the video by 5 seconds" keys_play_pause_and_move_the_video_by_5_seconds
check "reduced motion shows each scene at its end" reduced_motion_shows_each_scene_at_its_end
check "reduced motion fires no effect and still changes poses" reduced_motion_fires_no_effect_and_still_changes_poses
check "a phone width has no sideways scroll and readable scene text" a_phone_width_has_no_sideways_scroll_and_readable_scene_text
check "the page reads in light and dark" the_page_reads_in_light_and_dark
check "figures under the video draw from the script's objects" figures_under_the_video_draw_from_the_scripts_objects
check "the Sakuga VFX files are bundled unmodified with their license and pin" the_sakuga_vfx_files_are_bundled_unmodified_with_their_license_and_pin
check "a page bundles only the Sakuga controls its script uses" a_page_bundles_only_the_sakuga_controls_its_script_uses
check "a scene draws labeled arrows between its things and its cast" a_scene_draws_labeled_arrows_between_its_things_and_its_cast
check "build refuses a link to something the script does not hold" build_refuses_a_link_to_something_the_script_does_not_hold
check "no arrow label stays on screen after its scene while the page plays" no_arrow_label_stays_on_screen_after_its_scene_while_the_page_plays
check "an arrow label stands beside its line" an_arrow_label_stands_beside_its_line
check "the things center on the frame when they fit beside the cast" the_things_center_on_the_frame_when_they_fit_beside_the_cast
check "the pixel cast stands about 140 pixels tall with a narrower bubble" the_pixel_cast_stands_about_140_pixels_tall_with_a_narrower_bubble
check "the Sakuga controls react to the beats of a script" the_sakuga_controls_react_to_the_beats_of_a_script
check "the chapters show as Sakuga tabs at the top" the_chapters_show_as_sakuga_tabs_at_the_top
check "a jump back resets the Sakuga controls" a_jump_back_resets_the_sakuga_controls
check "a progress bar stops drawing when its card leaves" a_progress_bar_stops_drawing_when_its_card_leaves
check "a verdict stamp sits on the corner of a card and a failed row shows a cross" a_verdict_stamp_sits_on_the_corner_of_a_card_and_a_failed_row_shows_a_cross
check "a stamp shows whole on a card without a Sakuga control" a_stamp_shows_whole_on_a_card_without_a_sakuga_control
check "a card clips its band and parts at its round corners" a_card_clips_its_band_and_parts_at_its_round_corners
check "a stamp leaves with its scene" a_stamp_leaves_with_its_scene
check "a new speaker's bubble appears without sliding across the frame" a_new_speakers_bubble_appears_without_sliding_across_the_frame
check "a thing that leaves fades out before the next one fades in" a_thing_that_leaves_fades_out_before_the_next_one_fades_in
check "a number and its unit stay on one line" a_number_and_its_unit_stay_on_one_line
check "the play check reports overlaps while the page plays" the_play_check_reports_overlaps_while_the_page_plays
check "both examples play without an overlap" both_examples_play_without_an_overlap
check "figure pictures fit inside their boxes" figure_pictures_fit_inside_their_boxes
check "figure pictures keep their shape and fill their boxes" figure_pictures_keep_their_shape_and_fill_their_boxes
check "a screen picture fills its figure box from the top" a_screen_picture_fills_its_figure_box_from_the_top
check "a Japanese bubble breaks its lines between phrases" a_japanese_bubble_breaks_its_lines_between_phrases
check "a Japanese page breaks all its text between phrases" a_japanese_page_breaks_all_its_text_between_phrases
check "a phrase longer than the bubble still wraps inside it" a_phrase_longer_than_the_bubble_still_wraps_inside_it
check "an English bubble keeps its words whole" an_english_bubble_keeps_its_words_whole
check "the paused badge covers no one" the_paused_badge_covers_no_one
check "the paused badge sits at the bottom right of the frame" the_paused_badge_sits_at_the_bottom_right_of_the_frame
check "the picture and the buttons of a card sit in its middle" the_picture_and_the_buttons_of_a_card_sit_in_its_middle
check "the title, the text, and the checks of a card stay at the left" the_title_the_text_and_the_checks_of_a_card_stay_at_the_left
check "a card picture keeps the size the script gives it" a_card_picture_keeps_the_size_the_script_gives_it
check "a button in a row keeps the place its row gives it" a_button_in_a_row_keeps_the_place_its_row_gives_it
check "an arrow ends its line inside its head" an_arrow_ends_its_line_inside_its_head
check "an arrow draws an outline and dots that flow toward its head" an_arrow_draws_an_outline_and_dots_that_flow_toward_its_head
check "an arrow label stays clear of the outline of its line" an_arrow_label_stays_clear_of_the_outline_of_its_line
check "a script with chapters bar shows nothing at the top of the frame" a_script_with_chapters_bar_shows_nothing_at_the_top_of_the_frame
check "the chosen chapter tab keeps its words in line with the others" the_chosen_chapter_tab_keeps_its_words_in_line_with_the_others
check "build refuses a chapters value other than tabs or bar" build_refuses_a_chapters_value_other_than_tabs_or_bar
check "a marked row of Sakuga checks holds its box and the shadow of the box" a_marked_row_of_sakuga_checks_holds_its_box_and_the_shadow_of_the_box
check "a card picture without a height takes the shape of its picture" a_card_picture_without_a_height_takes_the_shape_of_its_picture
check "a card picture stays inside the box the script gives" a_card_picture_stays_inside_the_box_the_script_gives
check "an arrow label stands clear of the things beside it in a scene of three columns" an_arrow_label_stands_clear_of_the_things_beside_it_in_a_scene_of_three_columns
check "an arrow's dots flow on into its head and end near its tip" an_arrow_s_dots_flow_on_into_its_head_and_end_near_its_tip
check "every arrow label stands clear of the outline of every arrow" every_arrow_label_stands_clear_of_the_outline_of_every_arrow
check "an arrow label stands clear of the head of every arrow" an_arrow_label_stands_clear_of_the_head_of_every_arrow
check "play counts no label on an arrow in a scene of long labels" play_counts_no_label_on_an_arrow_in_a_scene_of_long_labels
check "a label beside a long arrow stays close to its line" a_label_beside_a_long_arrow_stays_close_to_its_line
check "play counts no label on a thing that shakes beside it" play_counts_no_label_on_a_thing_that_shakes_beside_it
check "the script reference says a label stands clear of the head" the_script_reference_says_a_label_stands_clear_of_the_head
check "play counts labels on arrows and arrows across things but not a marked arrow" play_counts_labels_on_arrows_and_arrows_across_things_but_not_a_marked_arrow
check "build accepts overlap on a link and refuses another field" build_accepts_overlap_on_a_link_and_refuses_another_field
check "capture saves scene frames and a sheet and prints page errors" capture_saves_scene_frames_and_a_sheet_and_prints_page_errors
check "both examples build as scripts with the default theme" both_examples_build_as_scripts_with_the_default_theme
check "record writes a 1920x1080 MP4 at 30 fps that covers the whole video" record_writes_a_1920x1080_mp4_at_30_fps_that_covers_the_whole_video
check "the MP4 shows no bar of steps and no pause badge" the_mp4_shows_no_bar_of_steps_and_no_pause_badge
check "record without ffmpeg says how to install it and writes nothing" record_without_ffmpeg_says_how_to_install_it_and_writes_nothing
check "build keeps faces at the width the MP4 shows them and script pictures up to 4800 pixels" build_keeps_faces_at_the_width_the_mp4_shows_them_and_script_pictures_up_to_4800_pixels
check "the redelivery page holds at most half the face bytes of 2.0.1" the_redelivery_page_holds_at_most_half_the_face_bytes_of_2_0_1
check "every face stays within 30 dB of its theme picture at the MP4 size" every_face_stays_within_30_db_of_its_theme_picture_at_the_mp4_size
check "motion-explainer is released as 2.0.2 with the smaller faces" motion_explainer_is_released_as_2_0_2_with_the_smaller_faces
check "motion-explainer is released as 2.0.3 with the fixed play button" motion_explainer_is_released_as_2_0_3_with_the_fixed_play_button
check "motion-explainer is released as 2.0.4 with the plain words rules" motion_explainer_is_released_as_2_0_4_with_the_plain_words_rules
check "motion-explainer is released as 2.0.5 with the whole stamp" motion_explainer_is_released_as_2_0_5_with_the_whole_stamp
check "motion-explainer is released as 2.1.0 with the landing point" motion_explainer_is_released_as_2_1_0_with_the_landing_point
check "motion-explainer is released as 2.1.1 with the fly height" motion_explainer_is_released_as_2_1_1_with_the_fly_height
check "motion-explainer is released as 2.2.0 with the tilt" motion_explainer_is_released_as_2_2_0_with_the_tilt
check "an effect word that would cover a picture moves to the nearest free spot" an_effect_word_that_would_cover_a_picture_moves_to_the_nearest_free_spot
check "an effect word that would cover a text moves off it" an_effect_word_that_would_cover_a_text_moves_off_it
check "an effect word that would touch a name tag moves clear of the tag" an_effect_word_that_would_touch_a_name_tag_moves_clear_of_the_tag
check "an effect word that would cover an edge line moves off it" an_effect_word_that_would_cover_an_edge_line_moves_off_it
check "an effect word that would cover the cast moves off it" an_effect_word_that_would_cover_the_cast_moves_off_it
check "a moved effect word stays inside the stage" a_moved_effect_word_stays_inside_the_stage
check "an effect word in free space stays where dx and dy put it" an_effect_word_in_free_space_stays_where_dx_and_dy_put_it
check "an effect word with no free spot near stays at its first spot" an_effect_word_with_no_free_spot_near_stays_at_its_first_spot
check "a flying picture does not move an effect word" a_flying_picture_does_not_move_an_effect_word
check "script reference says how an effect word avoids what is drawn" script_reference_says_how_an_effect_word_avoids_what_is_drawn
check "motion-explainer is released as 2.3.0 with words that avoid what is drawn" motion_explainer_is_released_as_2_3_0_with_words_that_avoid_what_is_drawn
check "motion-explainer is released as 2.4.0 with the lift" motion_explainer_is_released_as_2_4_0_with_the_lift
check "motion-explainer is released as 2.4.1 with the ring around the thing" motion_explainer_is_released_as_2_4_1_with_the_ring_around_the_thing
check "motion-explainer is released as 2.4.2 with straight tree lines and words off name tags" motion_explainer_is_released_as_2_4_2_with_straight_tree_lines_and_words_off_name_tags
check "motion-explainer is released as 2.4.3 with rings around the corners and charts that grow in place" motion_explainer_is_released_as_2_4_3_with_rings_around_the_corners_and_charts_that_grow_in_place
check "SKILL.md tells how to write the MP4 and the theme reference asks for 3 times" skill_md_tells_how_to_write_the_mp4_and_the_theme_reference_asks_for_3_times
check "references describe every field of a theme and a script" references_describe_every_field_of_a_theme_and_a_script
check "SKILL.md walks composition, script, build, capture, words check, and show" skill_md_walks_composition_script_build_capture_words_check_and_show
check "SKILL.md keeps code off the screen and writes for readers new to the field" skill_md_keeps_code_off_the_screen_and_writes_for_readers_new_to_the_field
check "SKILL.md casts the guide as the narrator and names the eight faces" skill_md_casts_the_guide_as_the_narrator_and_names_the_eight_faces
check "SKILL.md keeps lines to one sentence and labels to names" skill_md_keeps_lines_to_one_sentence_and_labels_to_names
check "no absolute path to another repository or a home folder" no_absolute_path_to_another_repository_or_a_home_folder
check "the rank-fusion example builds with the default theme" the_rank_fusion_example_builds_with_the_default_theme
check "the rank-fusion example plays without an overlap" the_rank_fusion_example_plays_without_an_overlap
check "the rank-fusion example teaches its first chapter in order" the_rank_fusion_example_teaches_its_first_chapter_in_order
check "the rank-fusion example names the method after its meaning" the_rank_fusion_example_names_the_method_after_its_meaning
check "the rank-fusion example marks every made-up number as an example" the_rank_fusion_example_marks_every_made_up_number_as_an_example
check "the rank-fusion example keeps every line to one sentence" the_rank_fusion_example_keeps_every_line_to_one_sentence
check "the pages name the rank-fusion example" the_pages_name_the_rank_fusion_example

echo "[test-motion-explainer] ran: $((PASS + FAIL))"
echo "[test-motion-explainer] PASS: $PASS, FAIL: $FAIL"
if [ "$FAIL" -gt 0 ]; then
  echo "failed cases:"
  for name in "${FAILED[@]}"; do echo "    $name"; done
  exit 1
fi
exit 0
