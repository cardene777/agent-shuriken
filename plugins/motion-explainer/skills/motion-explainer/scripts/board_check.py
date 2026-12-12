#!/usr/bin/env python3
"""Checks a page whose scenes are drawn on boards. whiteboard.py calls it when the page holds a board plan.

It stops the page at moments of its own timeline and measures what the browser shows there, in the pixels of
a 1920 x 1080 view:

  when a scene is drawn   things that overlap, gaps under 48 px, text closer than 24 px to its own frame,
                          arrow shafts under 120 px, and a picture whose center is more than 60 px from x 960
  in every held view      text under 30 px (28 px in a whole view), and text or an icon cut by an edge of the
                          view or hidden by the caption band
  over time               a camera move between a full erase and the next drawing, ink left after an erase, an
                          erase out of view, and a page turn that no view of everything drawn came before
  in the words            a comma or a full stop in a heading, a forbidden mark, and a word of `avoidWords`

Each finding names its scene and its time once. Uses only the Python standard library and the browser of record.py.
"""

W, H, READ_H = 1920, 1080, 976
GAP, PAD, SHAFT, OFF_CENTER = 48, 24, 120, 60
TEXT, WHOLE_TEXT, WHOLE_HOLD = 30, 28, 4000
MARKS = ("\uff5c", "|", "\u30fb", ":", "\uff1a")
STOPS = ("\u3001", "\u3002")

PROBE = r"""(() => {
  const stage = document.querySelector('.wb-stage').getBoundingClientRect();
  const scale = 1920 / stage.width;
  const box = e => { const b = e.getBoundingClientRect();
    return {x: (b.left - stage.left) * scale, y: (b.top - stage.top) * scale, w: b.width * scale, h: b.height * scale}; };
  const inked = e => +(e.style.opacity || 1) > .15;
  const drawings = [...document.querySelectorAll('.wb-world > .wb-drawing')]
    .filter(g => g.style.display !== 'none' && !g.closest('.wb-page'));
  const of = (g, role) => [...g.querySelectorAll(`[data-wb-role="${role}"]`)].filter(e =>
    [...e.querySelectorAll('path, text')].some(inked));
  const state = MX.boardState();
  const view = state.camera;
  return {state, scenes: drawings.map(g => +g.dataset.scene),
    ink: drawings.map(g => [...g.querySelectorAll('path, text')].filter(inked).length),
    clipped: drawings.some(g => g.hasAttribute('clip-path')),
    items: drawings.flatMap(g => ['thing', 'heading', 'title', 'label', 'arrow', 'icon'].flatMap(role => of(g, role).map(e => ({
      id: e.dataset.wbItem, role, scene: +g.dataset.scene, shaft: e.dataset.wbShaft ? +e.dataset.wbShaft : null, ...box(e)})))),
    texts: drawings.flatMap(g => [...g.querySelectorAll('text')].filter(inked).map(e => { const b = e.getBBox();
      const s = 1920 / view.w; const thing = e.closest('[data-wb-role="thing"]');
      const frame = thing && thing.querySelector('[data-wb-frame]');
      return {id: e.dataset.wbId, text: e.textContent, role: e.dataset.wbText, scene: +g.dataset.scene,
        size: +e.dataset.wbSize * s, frame: frame && e.dataset.wbId.endsWith('-note') === false ? box(frame) : null,
        x: (b.x - view.x) * s, y: (b.y - view.y) * s, w: b.width * s, h: b.height * s}; })),
    eraser: (() => { const e = document.querySelector('.wb-wiper'); return e.hasAttribute('data-on') ? {...box(e), width: e.offsetWidth, height: e.offsetHeight} : null; })(),
    caption: document.querySelector('.wb-line span').textContent,
    errors: window.__errors || []};
})()"""


def overlap(a, b):
    return (min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]),
            min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"]))


def parts_findings(frame, scene):
    """The layout of the scene just drawn, measured in the view it was drawn in."""
    hits = []
    items = [item for item in frame["items"] if item["scene"] == scene]
    solid = [item for item in items if item["role"] in ("thing", "heading", "title")]
    for index, first in enumerate(solid):
        for second in solid[index + 1:]:
            across, down = overlap(first, second)
            if across > 1 and down > 1:
                hits.append("%s and %s overlap" % (first["id"], second["id"]))
            # A heading or a side's title belongs to what stands under it, so only separate things keep the wide gap.
            elif first["role"] == second["role"] == "thing" and across > -GAP + 1 and down > -GAP + 1:
                hits.append("%s and %s are less than %d px apart" % (first["id"], second["id"], GAP))
    for item in items:
        if item["role"] == "arrow":
            if item["shaft"] < SHAFT:
                hits.append("the shaft of %s is %d px, under %d" % (item["id"], item["shaft"], SHAFT))
            for text in frame["texts"]:
                across, down = overlap({**item, "x": item["x"] + 4, "y": item["y"] + 4, "w": item["w"] - 8, "h": item["h"] - 8}, text)
                if text["scene"] == scene and across > 1 and down > 1 and min(item["w"], item["h"]) < 70:
                    hits.append("%s crosses the text %s" % (item["id"], text["text"]))
    for text in frame["texts"]:
        box = text["frame"]
        if text["scene"] == scene and box:
            room = min(text["x"] - box["x"], box["x"] + box["w"] - text["x"] - text["w"],
                       text["y"] - box["y"], box["y"] + box["h"] - text["y"] - text["h"])
            if room < PAD:
                hits.append("the text %s is %d px from its frame, under %d" % (text["text"], max(0, round(room)), PAD))
    if solid:
        left = min(item["x"] for item in solid)
        right = max(item["x"] + item["w"] for item in solid)
        if abs((left + right) / 2 - W / 2) > OFF_CENTER:
            hits.append("the center of the picture is %d px from the middle, over %d" % (abs((left + right) / 2 - W / 2), OFF_CENTER))
    return hits


def view_findings(frame):
    """What a viewer can read in a view that stands still."""
    hits = []
    least = WHOLE_TEXT if frame["state"]["whole"] else TEXT
    icons = [item for item in frame["items"] if item["role"] == "icon"]
    for text in frame["texts"]:
        seen = overlap(text, {"x": 0, "y": 0, "w": W, "h": H})
        if min(seen) > 1 and text["size"] < least - .5:
            hits.append("the text %s is %d px on screen, under %d" % (text["text"], text["size"], least))
    for part in [dict(text, name="the text " + text["text"]) for text in frame["texts"]] + [dict(icon, name=icon["id"]) for icon in icons]:
        across, down = overlap(part, {"x": 0, "y": 0, "w": W, "h": H})
        if across <= 1 or down <= 1:
            continue
        if across < part["w"] - 1 or down < part["h"] - 1:
            hits.append("%s is cut by the edge of the view" % part["name"])
        elif part["y"] + part["h"] > READ_H + 1:
            hits.append("%s is under the caption band" % part["name"])
    return hits


def word_findings(script):
    avoid = script.get("avoidWords", [])
    out = []

    def visit(scene, value, key=""):
        if isinstance(value, dict):
            for name, item in value.items():
                visit(scene, item, name)
        elif isinstance(value, list):
            for item in value:
                visit(scene, item, key)
        elif isinstance(value, str) and key not in ("id", "icon", "color", "from", "to"):
            if key in ("heading", "title", "question") and any(stop in value for stop in STOPS):
                out.append((scene, "the heading %s holds a comma or a full stop" % value))
            for mark in MARKS:
                if mark in value:
                    out.append((scene, "the text %s holds the mark %s" % (value, mark)))
            for word in avoid:
                if word in value:
                    out.append((scene, "the text %s holds %s, which the script avoids" % (value, word)))

    for index, scene in enumerate(script["scenes"]):
        visit(index, scene.get("data", {}))
        visit(index, {"text": (scene.get("link") or {}).get("text", "")})
    return out


def plan_findings(script):
    """Steps whose order breaks the model of the boards, read from the plan the page plays."""
    out = []
    wiped = False
    moving = None
    shown_whole = {}
    for index, entry in enumerate(script["plan"]):
        board = script["scenes"][index].get("board")
        sheet = board.get("sheet") if isinstance(board, dict) else None
        for step in entry["steps"]:
            if step["do"] == "camera":
                if wiped:
                    out.append((index, "the camera moves between an erase and the next drawing"))
                moving = step.get("to")
            elif step["do"] in ("draw", "link"):
                wiped = False
                if sheet:
                    shown_whole[sheet] = False
            elif step["do"] == "erase":
                wiped = True
            elif step["do"] == "hold" and sheet and moving == "whole":
                shown_whole[sheet] = step["ms"] >= WHOLE_HOLD
            elif step["do"] == "turn":
                before = script["scenes"][index - 1].get("board")
                name = before.get("sheet") if isinstance(before, dict) else None
                if not shown_whole.get(name):
                    out.append((index, "the page turns without a view of everything drawn, held for 4 s or more"))
            if step["do"] not in ("camera", "hold"):
                moving = None
    return out


def check(client, script):
    """Returns the findings as (scene, text, milliseconds), and the errors of the page."""
    found = {}

    def add(scene, text, at):
        found.setdefault((scene, text), at)

    def look(at):
        client.evaluate("MX.seek(%r, false)" % at)
        return client.evaluate(PROBE)

    for scene, text in word_findings(script) + plan_findings(script):
        add(scene, text, script["plan"][scene]["start"])
    errors = []
    for index, entry in enumerate(script["plan"]):
        drawn = False
        for step in entry["steps"]:
            end = step["at"] + step["ms"] - 1
            if step["do"] == "draw":
                frame = look(end + 1)
                for text in parts_findings(frame, index):
                    add(index, text, end)
                drawn = True
            elif step["do"] == "hold" and (drawn or script["scenes"][index]["board"] != "small"):
                frame = look(end)
                for text in view_findings(frame):
                    add(index, text, end)
                if frame["state"]["whole"]:
                    for item in frame["items"]:
                        across, down = overlap(item, {"x": 0, "y": 0, "w": W, "h": H})
                        if across < item["w"] - 1 or down < item["h"] - 1:
                            add(index, "%s is outside the whole view" % item["id"], end)
            elif step["do"] == "erase":
                for share in (.1, .3, .5, .7, .9):
                    frame = look(step["at"] + step["ms"] * share)
                    eraser = frame["eraser"]
                    if not eraser or overlap(eraser, {"x": 0, "y": 0, "w": W, "h": H})[0] <= 0:
                        add(index, "the eraser works out of view", step["at"])
                following = script["plan"][index + 1]["start"] if index + 1 < len(script["plan"]) else end + 1
                frame = look(following + 1)
                if any(scene <= index and count for scene, count in zip(frame["scenes"], frame["ink"])):
                    add(index, "something drawn is left after the erase", following)
        errors = client.evaluate("window.__errors") or []
    return [(scene, text, at) for (scene, text), at in sorted(found.items())], errors
