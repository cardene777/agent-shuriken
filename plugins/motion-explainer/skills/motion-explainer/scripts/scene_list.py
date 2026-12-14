#!/usr/bin/env python3
"""Export an offline scene list from a built motion-explainer page."""

import argparse
from html import escape
from pathlib import Path
from string import Template
import tempfile

import browser
import capture
import record
import scene_range

TEMPLATE = Path(__file__).resolve().parents[1] / "templates" / "scene-list.html"


def beat_hold(beat):
    # Match the clock in engine.js, including the different character counts for typing and speech.
    action = beat["do"]
    if action in ("fill", "count"):
        step = beat.get("step", 200 if action == "fill" else 60)
        return (beat["to"] - beat.get("from", 0)) * step + 400
    if action == "type":
        return (len(beat["text"]) + 3) * beat.get("step", 90) + 200
    if beat.get("hold"):
        return beat["hold"]
    if action == "say":
        units = len(beat["text"].encode("utf-16-le")) // 2
        return max(1300, min(3800, units * 105 + 700))
    return {"fly": 950, "stamp": 1300, "enter": 800, "exit": 600, "show": 800,
            "press": 650, "set": 750, "shake": 600, "focus": 1100, "tap": 1100}.get(action, 500)


def pixel_lines(scene, start):
    lines = []
    hold = 700
    for beat in scene["beats"]:
        start += beat.get("wait", hold)
        hold = beat_hold(beat)
        if beat["do"] == "say":
            # A paused seek includes beats strictly before its time.
            lines.append((start + 0.001, beat["text"]))
    return lines or [(start + hold - 0.001, "")]


def scene_lines(script, number, start, whiteboard):
    scene = script["scenes"][number]
    if not whiteboard:
        return pixel_lines(scene, start)
    lines = scene_range.caption_lines(scene)
    if "plan" in script:
        entry = script["plan"][number]
        first = entry["steps"][0]
        start = first["at"] + first["ms"] if first["do"] == "turn" else entry["start"]
        duration = (entry["end"] - start) / len(lines)
    else:
        start += scene_range.ERASE_MS if number else 0
        duration = scene_range.LINE_MS
    # Use the last millisecond of the line's display so the whiteboard drawing can finish.
    return [(start + (index + 1) * duration - 1, line) for index, line in enumerate(lines)]


def save_stills(page, script, stage, work, exe):
    source = work / "source.html"
    prepared = capture.insert(page, record.CLOCK + record.FRAME_CSS)
    if prepared is None:
        raise ValueError("expected a page built by build.py")
    source.write_text(prepared, encoding="utf-8")
    profile = work / "profile"
    profile.mkdir()
    client = record.Browser(exe, str(profile), scale=record.W / record.OUT_W)
    chapters = {}
    try:
        client.open(source.as_uri())
        starts, whiteboard = client.evaluate("[MX.SCENE_T, typeof MX.whiteboardState === 'function']")
        stills = stage / "stills"
        stills.mkdir()
        for index, (scene, start) in enumerate(zip(script["scenes"], starts)):
            number = index + 1
            figures = []
            for line_number, (at, line) in enumerate(scene_lines(script, index, start, whiteboard), 1):
                client.evaluate("MX.seek(%s, false)" % at)
                filename = "scene-%02d-line-%02d.png" % (number, line_number)
                (stills / filename).write_bytes(client.frame())
                figures.append((filename, line))
            title = scene.get("title") or scene.get("id")
            chapters.setdefault(scene.get("chapter") or "", []).append((number, title, figures))
        if len(starts) != len(script["scenes"]):
            raise ValueError("the page did not report a start for every scene")
        for error in client.evaluate("window.__errors") or []:
            raise ValueError("the page reported an error: %s" % error)
    finally:
        client.close()
    return chapters


def fallback(key, text, variable=""):
    value = ' data-number="%s"' % variable if variable else ""
    return '<span data-ui="%s"%s>%s</span>' % (key, value, text)


def render(script, chapters):
    options, sections = [], []
    for index, (chapter, scenes) in enumerate(chapters.items()):
        label = escape(chapter)
        if chapter:
            options.append('<option value="%d">%s</option>' % (index, label))
        else:
            options.append('<option value="%d" data-ui="untitled">Untitled chapter</option>' % index)
            label = fallback("untitled", "Untitled chapter")
        articles = []
        for number, title, figures in scenes:
            heading = escape(title) if title else fallback("scene", "Scene %d" % number, number)
            cards = []
            for filename, line in figures:
                caption = escape(line)
                cards.append('<figure><img src="stills/%s" width="%d" height="%d" alt="">'
                             '<figcaption>%s</figcaption></figure>' % (filename, record.W, record.H, caption))
            articles.append("<article><h3>%s</h3><div class=\"stills\">%s</div></article>" %
                            (heading, "\n".join(cards)))
        sections.append('<section id="chapter-%d"%s><h2>%s</h2>%s</section>' %
                        (index, " hidden" if index else "", label, "\n".join(articles)))
    return Template(TEMPLATE.read_text(encoding="utf-8")).substitute(
        title=escape(script["title"]), options="\n".join(options), sections="\n".join(sections))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("page", type=Path, help="HTML built by build.py")
    cli.add_argument("output", type=Path, help="new or empty folder for index.html and stills")
    args = cli.parse_args()
    try:
        page = args.page.read_text(encoding="utf-8")
        script = scene_range.script_from_page(page)
        if not isinstance(script.get("scenes"), list) or not script["scenes"]:
            raise ValueError("the built page has no scenes")
        output = args.output.absolute()
        if output.exists() and (not output.is_dir() or any(output.iterdir())):
            raise ValueError("the output folder must be new or empty: %s" % output)
        exe = browser.find()
        if not exe:
            raise ValueError("no Chromium-based browser found; install Google Chrome or set %s" % browser.ENV)
        output.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=output.parent, prefix=".scene-list-") as folder:
            work = Path(folder)
            stage = work / "export"
            stage.mkdir()
            chapters = save_stills(page, script, stage, work, exe)
            (stage / "index.html").write_text(render(script, chapters), encoding="utf-8")
            stage.rename(output)
    except (KeyError, OSError, RuntimeError, ValueError) as error:
        cli.exit(1, "motion-explainer: %s\n" % error)
    scenes = sum(len(scenes) for scenes in chapters.values())
    images = sum(len(figures) for scenes in chapters.values() for _, _, figures in scenes)
    print("saved %d stills from %d scenes in %d chapters to %s" % (images, scenes, len(chapters), output / "index.html"))


if __name__ == "__main__":
    main()
