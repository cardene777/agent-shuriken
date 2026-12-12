#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = [
#   "Pillow==13.0.0",
# ]
# ///
"""Captures frames of a page built by build.py, so the video can be checked by eye before it is shown.

Usage:
  capture.py scenes <page.html> <out-dir>
  capture.py scene <page.html> <scene-number-or-id> <out-dir> [--scale 0.5]
  capture.py sheet <page.html> <out.png> [--every <ms>] [--cols <n>]
  capture.py views <page.html> <out-dir>

scenes saves the middle and the end of every scene as scene-<NN>-mid.png and scene-<NN>-end.png.
scene computes its range from the script embedded in the page, then saves frames of only that scene
every 500 ms and its last drawn frame. `--scale` scales those files, with 0.5 intended for a quick check.
The full-size frames are
896 x 504 each. sheet saves one picture with a frame every <ms> milliseconds (1000 unless --every
says otherwise), <cols> to a row (4 unless --cols says otherwise), each with its time under it.
views is for a page whose scenes are drawn on boards: it saves every view that stands still at the end of
its hold, at 1920 x 1080, as scene-<NN>.png, with scene-<NN>-part.png before a link is drawn. It uses one
browser for all of them and does not play the page.

Both first play the page through once in a headless browser and print the errors it reported, one
`page error: <message>` per line, then `page errors: <count>`. Frames are taken with the
Chromium-based browser browser.py finds, at times the page's window.MX names, and the sheet is tiled
with Pillow, which uv fetches for one run (scripts/with_pillow.py).

Exit codes:
  0  saved the frames, and the page reported no error
  1  the page reported an error (the frames are still saved), or the browser failed
  2  called wrongly
  3  uv is missing
"""

import html
import json
import math
import os
import re
import shutil
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import board_plan  # noqa: E402
import browser  # noqa: E402
import record  # noqa: E402
import scene_range  # noqa: E402
import with_pillow  # noqa: E402

W, H = 896, 504
USAGE = ("usage: capture.py scenes <page.html> <out-dir>\n"
         "       capture.py scene <page.html> <scene-number-or-id> <out-dir> [--scale 0.5]\n"
         "       capture.py sheet <page.html> <out.png> [--every <ms>] [--cols <n>]\n"
         "       capture.py views <page.html> <out-dir>")

# Records errors before the engine runs, and runs animation frames on timers, which run on virtual time.
WATCH = ("<script>window.__errors = []; addEventListener('error', e => __errors.push(String(e.message || e)));"
         " addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));"
         " window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 16);"
         " window.cancelAnimationFrame = id => clearTimeout(id);</script>")
# Plays the video through once, then reports its times and the errors.
REPORT = ("<pre id=\"mx-capture\"></pre><script>(async () => { const wait = ms => new Promise(r => setTimeout(r, ms));"
          " const out = {}; await wait(800);"
          " if (window.MX) { out.end = MX.END; out.scenes = MX.SCENE_T; MX.seek(0, true); await wait(MX.END + 1500); }"
          " out.errors = window.__errors; document.getElementById('mx-capture').textContent = JSON.stringify(out); })();</script>")
# Shows only the video, at its own size, without the pause badge.
FRAME_CSS = ("<style>html, body { margin: 0 !important; overflow: hidden !important; } .me { max-width: none !important; padding: 0 !important; }"
             " .me > :not(#me-player), #me-player > :not(.mx) { display: none !important; }"
             " #me-player > .mx { width: %dpx !important; border-radius: 0 !important; box-shadow: none !important; }"
             " .mx .pausebadge { display: none !important; }</style>" % W)


def insert(page, head="", tail=""):
    i, j = page.find("<head>"), page.rfind("</body>")
    if i < 0 or j < 0:
        return None
    return page[:i + 6] + head + page[i + 6:j] + tail + page[j:]


def report(page, work):
    """Plays the page once and returns what it reported: end, scenes, and errors."""
    path = os.path.join(work, "report.html")
    open(path, "w", encoding="utf-8").write(insert(page, WATCH, REPORT))
    done = browser.run("file://" + path, "%dx%d" % (W, H), False, 900000, ["--dump-dom"])
    if done is None or done.returncode != 0:
        return None
    m = re.search(r'<pre id="mx-capture">(.*?)</pre>', done.stdout.decode("utf-8", "replace"), re.S)
    return json.loads(html.unescape(m.group(1))) if m and m.group(1).strip() else None


def frames(page, work, times, names, scale=1.0):
    """Saves a screenshot of the video at each time; returns the paths, in order."""
    def one(job):
        t, name = job
        copy = os.path.join(work, "frame-%d.html" % t)
        open(copy, "w", encoding="utf-8").write(insert(page, FRAME_CSS + "<script>window.SHOT_T = %d;</script>" % t))
        if browser.shot("file://" + copy, name, "%dx%d" % (W, H), False, budget=4000) != 0:
            return None
        if scale != 1:
            from PIL import Image
            with Image.open(name) as image:
                image.resize((round(W * scale), round(H * scale)), Image.Resampling.LANCZOS).save(name)
        return name
    with ThreadPoolExecutor(max_workers=4) as pool:
        return list(pool.map(one, zip(times, names)))


def errors_of(got):
    for e in got["errors"]:
        print("page error: %s" % e)
    print("page errors: %d" % len(got["errors"]))
    return 1 if got["errors"] else 0


def scenes(page, out_dir, work):
    got = report(page, work)
    if got is None:
        print("motion-explainer: the page did not report its scenes; is it a page built by build.py?", file=sys.stderr)
        return 1
    if "end" not in got:
        errors_of(got)
        return 1
    os.makedirs(out_dir, exist_ok=True)
    starts, end = got["scenes"], got["end"]
    times, names = [], []
    for i, t0 in enumerate(starts):
        t1 = (starts[i + 1] if i + 1 < len(starts) else end) - 1
        for when, t in (("mid", (t0 + t1) // 2), ("end", t1 - 1)):
            times.append(t)
            names.append(os.path.join(out_dir, "scene-%02d-%s.png" % (i + 1, when)))
    saved = frames(page, work, times, names)
    if None in saved:
        print("motion-explainer: the browser did not save every frame", file=sys.stderr)
        return 1
    print("saved %d frames of %d scenes to %s" % (len(saved), len(starts), out_dir))
    return errors_of(got)


def scene(page, selector, out_dir, work, scale):
    try:
        chosen = scene_range.resolve(scene_range.script_from_page(page), selector)
    except ValueError as error:
        print("motion-explainer: %s" % error, file=sys.stderr)
        return 1
    os.makedirs(out_dir, exist_ok=True)
    times = list(range(chosen["start"], chosen["end"], 500))
    prefix = "scene-%02d" % chosen["number"]
    names = [os.path.join(out_dir, "%s-%06d.png" % (prefix, time - chosen["start"])) for time in times]
    times.append(chosen["draw_end"] - 1)
    names.append(os.path.join(out_dir, prefix + "-end.png"))
    saved = frames(page, work, times, names, scale)
    if None in saved:
        print("motion-explainer: the browser did not save every frame", file=sys.stderr)
        return 1
    print("saved %d frames and the last drawn frame of scene %d to %s at scale %g" %
          (len(saved) - 1, chosen["number"], out_dir, scale))
    return 0


def sheet(page, out, every, cols, work):
    from PIL import Image, ImageDraw
    got = report(page, work)
    if got is None:
        print("motion-explainer: the page did not report its scenes; is it a page built by build.py?", file=sys.stderr)
        return 1
    if "end" not in got:
        errors_of(got)
        return 1
    times = list(range(0, got["end"] + 1, every))
    names = [os.path.join(work, "sheet-%06d.png" % t) for t in times]
    saved = frames(page, work, times, names)
    if None in saved:
        print("motion-explainer: the browser did not save every frame", file=sys.stderr)
        return 1
    tw, th, label = W // 2, H // 2, 22
    rows = math.ceil(len(times) / cols)
    board = Image.new("RGB", (cols * tw + (cols + 1) * 8, rows * (th + label) + (rows + 1) * 8), "#ffffff")
    draw = ImageDraw.Draw(board)
    for n, (t, name) in enumerate(zip(times, saved)):
        x, y = 8 + (n % cols) * (tw + 8), 8 + (n // cols) * (th + label + 8)
        board.paste(Image.open(name).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS), (x, y))
        draw.text((x + 4, y + th + 4), "%d ms" % t, fill="#222222")
    folder = os.path.dirname(os.path.abspath(out))
    os.makedirs(folder, exist_ok=True)
    board.save(out)
    print("sheet: %d frames every %d ms, saved to %s" % (len(times), every, out))
    return errors_of(got)


def views(page, out_dir, work):
    script = scene_range.script_from_page(page)
    if not board_plan.uses_boards(script):
        print("motion-explainer: the scenes of this page are not drawn on boards; use capture.py scenes", file=sys.stderr)
        return 1
    stops = []
    for number, entry in enumerate(script["plan"], 1):
        holds = [step for step in entry["steps"] if step["do"] == "hold"]
        for step in holds:
            last = step is holds[-1]
            stops.append((step["at"] + step["ms"] - 1, "scene-%02d%s.png" % (number, "" if last else "-part")))
    exe = browser.find()
    if not exe:
        print("motion-explainer: no Chromium-based browser found; install Google Chrome or set %s" % browser.ENV, file=sys.stderr)
        return 1
    copy, profile = os.path.join(work, "views.html"), os.path.join(work, "profile")
    os.makedirs(profile)
    os.makedirs(out_dir, exist_ok=True)
    with open(copy, "w", encoding="utf-8") as page_file:
        page_file.write(insert(page, record.CLOCK + record.FRAME_CSS))
    client = record.Browser(exe, profile)
    try:
        client.open("file://" + copy)
        for at, name in stops:
            client.evaluate("MX.seek(%d, false)" % at)
            with open(os.path.join(out_dir, name), "wb") as still:
                still.write(client.frame())
        errors = client.evaluate("window.__errors") or []
    except (RuntimeError, OSError) as error:
        print("motion-explainer: %s" % error, file=sys.stderr)
        return 1
    finally:
        client.close()
    print("saved %d held views of %d scenes to %s" % (len(stops), len(script["plan"]), out_dir))
    return errors_of({"errors": errors})


def main(argv):
    if len(argv) < 3 or argv[0] not in ("scenes", "scene", "sheet", "views"):
        print(USAGE, file=sys.stderr)
        return 2
    command, page_path = argv[:2]
    if command == "scene":
        if len(argv) < 4:
            print(USAGE, file=sys.stderr)
            return 2
        selector, out, rest = argv[2], argv[3], argv[4:]
    else:
        selector, out, rest = None, argv[2], argv[3:]
    every, cols, scale = 1000, 4, 1.0
    while rest:
        if command == "sheet" and rest[0] in ("--every", "--cols") and len(rest) > 1 and rest[1].isdigit() and int(rest[1]) > 0:
            every, cols = (int(rest[1]), cols) if rest[0] == "--every" else (every, int(rest[1]))
            rest = rest[2:]
        elif command == "scene" and rest[0] == "--scale" and len(rest) > 1:
            try:
                scale = float(rest[1])
            except ValueError:
                scale = 0
            rest = rest[2:]
        else:
            print(USAGE, file=sys.stderr)
            return 2
    if not 0 < scale <= 1:
        print("motion-explainer: --scale must be above 0 and at most 1", file=sys.stderr)
        return 2
    try:
        page = open(page_path, encoding="utf-8").read()
    except OSError as e:
        print("motion-explainer: %s cannot be read: %s" % (page_path, e.strerror), file=sys.stderr)
        return 1
    if insert(page) is None:
        print("motion-explainer: %s has no <head> or </body>" % page_path, file=sys.stderr)
        return 1
    work = tempfile.mkdtemp(prefix="motion-explainer-capture.")
    try:
        if command == "views":
            return views(page, out, work)
        if command == "scenes":
            return scenes(page, out, work)
        if command == "scene":
            return scene(page, selector, out, work, scale)
        return sheet(page, out, every, cols, work)
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    if len(sys.argv) < 4 or sys.argv[1] not in ("scenes", "scene", "sheet", "views"):
        print(USAGE, file=sys.stderr)
        sys.exit(2)
    if sys.argv[1] == "scene":
        if len(sys.argv) < 5:
            print(USAGE, file=sys.stderr)
            sys.exit(2)
        try:
            with open(sys.argv[2], encoding="utf-8") as page_file:
                scene_range.resolve(scene_range.script_from_page(page_file.read()), sys.argv[3])
        except (OSError, ValueError) as error:
            print("motion-explainer: %s" % error, file=sys.stderr)
            sys.exit(1)
    with_pillow.ensure(__file__)
    sys.exit(main(sys.argv[1:]))
