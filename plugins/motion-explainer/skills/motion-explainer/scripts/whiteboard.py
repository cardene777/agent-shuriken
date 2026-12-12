#!/usr/bin/env python3
"""Checks a built whiteboard page every sixth of a second on its virtual clock.

Usage:
  whiteboard.py <page.html>

At every step the check names visible text over other visible text or a visible part of a drawn line, and
visible marks from an earlier scene after the eraser finishes. Once a scene is fully drawn, it also checks
the pattern's shape rules and connector ends, edge-following runs, and crossings against the real outlines
of circles, diamonds, rounded boxes, and robot pictures. A label may cross only its own card outline, and
only when the label lies at least 8 px inside that card. Findings are grouped by scene and show the first
and last seconds they were visible.

A page whose scenes are drawn on boards goes through board_check.py instead, which numbers the scenes from 1.

It uses only the Python standard library and the browser browser.py finds, opens a throwaway browser
profile, connects to nothing, and removes the profile.
"""

import json
import math
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import board_check  # noqa: E402
import browser  # noqa: E402
import record  # noqa: E402

USAGE = "usage: whiteboard.py <page.html>"
EVERY_CHECK = 5  # frames at 30 per second: one check every 1/6 s

PROBE = r"""(() => {
  const root = document.querySelector('#me-player .mx .cv');
  const shown = e => {
    let opacity = 1;
    for (let node = e; node && node !== root; node = node.parentElement) opacity *= +getComputedStyle(node).opacity;
    return opacity > .15;
  };
  const texts = [...root.querySelectorAll('[data-wb-kind="text"]')].filter(shown).map(e => {
    const b = e.getBBox();
    return { id: e.dataset.wbId, card: e.dataset.wbCard || '', scene: +(e.closest('[data-scene]') || {}).dataset?.scene,
      x: b.x, y: b.y, w: b.width, h: b.height };
  });
  const lines = [...root.querySelectorAll('path.wb-line')].filter(shown).map(e => {
    const length = e.getTotalLength();
    const offset = Math.max(0, Math.min(1, +(e.style.strokeDashoffset || 0)));
    const visibleLength = length * (1 - offset);
    const count = Math.max(2, Math.ceil(visibleLength / 5));
    const b = e.getBBox();
    return { id: e.dataset.wbId, kind: e.dataset.wbKind, scene: +(e.closest('[data-scene]') || {}).dataset?.scene,
      strokeWidth: parseFloat(getComputedStyle(e).strokeWidth) || 0,
      x: b.x, y: b.y, w: b.width, h: b.height,
      points: Array.from({length: count + 1}, (_, i) => { const p = e.getPointAtLength(visibleLength * i / count); return [p.x, p.y]; }) };
  });
  const state = MX.whiteboardState();
  const marks = [...root.querySelectorAll('.wb-scene [data-wb-kind]')];
  const fullyDrawn = marks.length > 0 && marks.every(e => shown(e) && (e.tagName !== 'path' || +(e.style.strokeDashoffset || 0) <= .001));
  return { t: MX.now(), scene: state.scene, meta: state.meta, erasing: state.erasing, fullyDrawn, texts, lines,
    visibleScenes: [...new Set([...texts, ...lines].map(e => e.scene).filter(Number.isFinite))],
    errors: window.__errors || [] };
})()"""


def overlaps(a, b):
    return (min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]) > 1
            and min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"]) > 1)


def point_in(box, point, margin=1):
    return (box["x"] - margin <= point[0] <= box["x"] + box["w"] + margin
            and box["y"] - margin <= point[1] <= box["y"] + box["h"] + margin)


def inside_card(text, line):
    return (text.get("card") == line["id"] and line["kind"] == "box"
            and text["x"] >= line["x"] + 8 and text["y"] >= line["y"] + 8
            and text["x"] + text["w"] <= line["x"] + line["w"] - 8
            and text["y"] + text["h"] <= line["y"] + line["h"] - 8)


def xy(point):
    # The page reports points as {x, y} objects or [x, y] pairs.
    return (point["x"], point["y"]) if isinstance(point, dict) else (point[0], point[1])


def segment_distance(point, first, second):
    point, first, second = xy(point), xy(first), xy(second)
    dx = second[0] - first[0]
    dy = second[1] - first[1]
    length_sq = dx * dx + dy * dy
    if not length_sq:
        return math.hypot(point[0] - first[0], point[1] - first[1])
    amount = max(0, min(1, ((point[0] - first[0]) * dx + (point[1] - first[1]) * dy) / length_sq))
    return math.hypot(point[0] - first[0] - amount * dx, point[1] - first[1] - amount * dy)


def box_outline(shape):
    x, y, width, height = shape["x"], shape["y"], shape["w"], shape["h"]
    radius = min(shape.get("radius", 0), width / 2, height / 2)
    if not radius:
        return [(x, y), (x + width, y), (x + width, y + height), (x, y + height)]
    points = []
    for cx, cy, start in ((x + width - radius, y + radius, -90),
                          (x + width - radius, y + height - radius, 0),
                          (x + radius, y + height - radius, 90),
                          (x + radius, y + radius, 180)):
        for step in range(5):
            angle = math.radians(start + step * 22.5)
            points.append((cx + math.cos(angle) * radius, cy + math.sin(angle) * radius))
    return points


def shape_edge_distance(shape, point):
    if shape["kind"] == "circle":
        return abs(math.hypot(point[0] - shape["x"], point[1] - shape["y"]) - shape["r"])
    outline = shape.get("corners") or box_outline(shape)
    return min(segment_distance(point, outline[index], outline[(index + 1) % len(outline)])
               for index in range(len(outline)))


def inside_shape(shape, point):
    if shape["kind"] == "circle":
        return math.hypot(point[0] - shape["x"], point[1] - shape["y"]) < shape["r"] - 1
    if shape["kind"] == "diamond":
        return (abs(point[0] - shape["x"]) / (shape["w"] / 2)
                + abs(point[1] - shape["y"]) / (shape["h"] / 2)) < .98
    return (shape["x"] + 1 < point[0] < shape["x"] + shape["w"] - 1
            and shape["y"] + 1 < point[1] < shape["y"] + shape["h"] - 1)


def sampled_segments(points, step=2):
    for first, second in zip(points, points[1:]):
        length = math.hypot(second[0] - first[0], second[1] - first[1])
        count = max(1, math.ceil(length / step))
        for index in range(count):
            start = index / count
            end = (index + 1) / count
            yield ([first[0] + (second[0] - first[0]) * start,
                    first[1] + (second[1] - first[1]) * start],
                   [first[0] + (second[0] - first[0]) * end,
                    first[1] + (second[1] - first[1]) * end])


def connector_findings(facts):
    shapes = {shape["id"]: shape for shape in facts.get("shapes", [])}
    hits = []
    for connector in facts.get("connectors", []):
        points = [xy(point) for point in connector.get("points") or []]
        source = shapes.get(connector.get("from"))
        target = shapes.get(connector.get("to"))
        if len(points) < 2 or not source or not target:
            continue
        if shape_edge_distance(source, points[0]) > 16 or shape_edge_distance(target, points[-1]) > 16:
            hits.append("connector %s ends more than 16 px from the real edge of a joined shape" % connector["id"])
        for shape in shapes.values():
            along = 0
            longest = 0
            crossed = False
            for first, second in sampled_segments(points):
                midpoint = ((first[0] + second[0]) / 2, (first[1] + second[1]) / 2)
                length = math.hypot(second[0] - first[0], second[1] - first[1])
                if shape_edge_distance(shape, midpoint) <= 6:
                    along += length
                    longest = max(longest, along)
                else:
                    along = 0
                # A shape that holds the line's start or end, such as the overview around the ringed part of a
                # zoom, is the line's own container, not a shape it passes over.
                related = (shape["id"] in (connector.get("from"), connector.get("to"))
                           or inside_shape(shape, points[0]) or inside_shape(shape, points[-1]))
                if not related and inside_shape(shape, midpoint):
                    crossed = True
            if longest > 40:
                hits.append("connector %s runs within 6 px along shape %s edge for more than 40 px" %
                            (connector["id"], shape["id"]))
            if crossed:
                hits.append("connector %s crosses unrelated %s %s" %
                            (connector["id"], shape["kind"], shape["id"]))
    return hits


def inspect_frame(frame):
    scene = frame["scene"]
    texts = frame["texts"]
    hits = []
    for i, first in enumerate(texts):
        for second in texts[i + 1:]:
            if overlaps(first, second):
                hits.append("text %s x text %s" % (first["id"], second["id"]))
    for text in texts:
        for line in frame["lines"]:
            margin = max(1, line.get("strokeWidth", 0) / 2)
            if not inside_card(text, line) and any(point_in(text, point, margin) for point in line["points"]):
                hits.append("text %s x line %s" % (text["id"], line["id"]))
    if not frame["erasing"] and any(index < scene for index in frame["visibleScenes"]):
        hits.append("visible element from an earlier scene remains after the eraser")
    if not frame["fullyDrawn"]:
        return sorted(set(hits))
    meta = frame.get("meta") or {}
    facts = meta.get("facts") or {}
    pattern = meta.get("pattern")
    if pattern == "branch" and not facts.get("hasDiamond"):
        hits.append("branch: branching path has no diamond question")
    if pattern == "balance" and not facts.get("heavyPanLower"):
        hits.append("balance: the heavier pan is not lower")
    if pattern == "dialogue":
        for bubble in facts.get("bubbles", []):
            if bubble.get("tailLength", 0) > 40 or not bubble.get("pointsAtSpeaker"):
                hits.append("dialogue: a bubble tail is longer than 40 px or does not point at its speaker")
    hits.extend(connector_findings(facts))
    return sorted(set(hits))


def check(page, exe, work):
    copy = os.path.join(work, "page.html")
    at = page.find("<head>")
    open(copy, "w", encoding="utf-8").write(page[:at + 6] + record.CLOCK + page[at + 6:])
    profile = os.path.join(work, "profile")
    os.makedirs(profile)
    findings = {}
    page_errors = []
    client = record.Browser(exe, profile)
    try:
        client.open("file://" + copy)
        for _ in range(5):
            client.evaluate("__advance(0)")
        if client.evaluate("Boolean(window.MX && MX.boardState)"):
            found, page_errors = board_check.check(client, client.evaluate("window.MX_SCRIPT"))
            return report(["scene %d  %s  %.1f s" % (scene + 1, text, at / 1000) for scene, text, at in found], page_errors)
        end = client.evaluate("MX.END")
        starts = client.evaluate("MX.SCENE_T")
        if not isinstance(end, (int, float)) or not isinstance(starts, list):
            raise RuntimeError("the page does not expose whiteboard scenes")
        step = 1000 / record.FPS
        for frame_number in range(int((end + record.TAIL_MS) / step)):
            client.evaluate("__advance(%r)" % (0 if frame_number == 0 else step))
            if frame_number % EVERY_CHECK:
                continue
            frame = client.evaluate(PROBE)
            for hit in inspect_frame(frame):
                findings.setdefault((frame["scene"], hit), []).append(frame["t"])
        page_errors = client.evaluate("window.__errors") or []
    except (RuntimeError, OSError, json.JSONDecodeError) as error:
        print("motion-explainer: %s" % error, file=sys.stderr)
        return 1
    finally:
        client.close()
    return report(["scene %d  %s  %.1f-%.1f s (%d samples)" % (scene, finding, times[0] / 1000, times[-1] / 1000, len(times))
                   for (scene, finding), times in sorted(findings.items())], page_errors)


def report(lines, page_errors):
    for line in lines:
        print(line)
    print("findings: %d" % len(lines))
    for error in page_errors:
        print("page error: %s" % error)
    print("page errors: %s" % (len(page_errors) or "none"))
    return 1 if lines or page_errors else 0


def main(argv):
    if len(argv) != 1 or not argv[0].lower().endswith(".html"):
        print(USAGE, file=sys.stderr)
        return 2
    exe = browser.find()
    if not exe:
        print("motion-explainer: no Chromium-based browser found; install Google Chrome or set %s" % browser.ENV, file=sys.stderr)
        return 1
    try:
        page = open(argv[0], encoding="utf-8").read()
    except OSError as error:
        print("motion-explainer: %s cannot be read: %s" % (argv[0], error.strerror), file=sys.stderr)
        return 1
    if page.find("<head>") < 0:
        print("motion-explainer: %s has no <head>" % argv[0], file=sys.stderr)
        return 1
    work = tempfile.mkdtemp(prefix="motion-explainer-whiteboard.")
    try:
        return check(page, exe, work)
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
