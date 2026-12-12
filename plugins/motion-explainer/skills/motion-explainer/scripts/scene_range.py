#!/usr/bin/env python3
"""Computes whiteboard scene ranges from a script or a page built by build.py.

The calculation mirrors engine/whiteboard.js and uses only the Python standard library. Each caption
gets at least five seconds, its parts draw during the first 2.5 seconds, the last 2.5 seconds remain
for reading, and every scene after the first starts with the 760 ms board erase. A script whose scenes
name `board` takes its times from board_plan.py instead.
"""

import json
import re

import board_plan

DRAW_MS = 2500
LINE_MS = 5000
HOLD_MS = 2500
ERASE_MS = 760
TAIL_MS = 300


def script_from_page(page):
    marker = "window.MX_SCRIPT ="
    start = page.find(marker)
    if start < 0:
        raise ValueError("page does not hold window.MX_SCRIPT")
    start += len(marker)
    try:
        value, _ = json.JSONDecoder().raw_decode(page[start:].lstrip())
    except (TypeError, ValueError) as error:
        raise ValueError("page has an unreadable window.MX_SCRIPT: %s" % error) from error
    if not isinstance(value, dict):
        raise ValueError("window.MX_SCRIPT is not an object")
    return value


def caption_lines(scene):
    lines = scene.get("lines")
    if isinstance(lines, list) and lines:
        return lines
    return [beat.get("text", "") for beat in scene.get("beats", [])
            if isinstance(beat, dict) and beat.get("do") == "caption"] or [""]


def ranges(script):
    if board_plan.uses_boards(script):
        return [{
            "index": index,
            "number": index + 1,
            "id": scene.get("id"),
            "chapter": scene.get("chapter", ""),
            "start": entry["start"],
            "draw_start": entry["start"],
            "draw_end": entry["drawEnd"],
            "end": entry["end"],
        } for index, (scene, entry) in enumerate(zip(script["scenes"], board_plan.plan(script)))]
    result = []
    start = 0
    for index, scene in enumerate(script.get("scenes", [])):
        erase = ERASE_MS if index else 0
        line_count = len(caption_lines(scene))
        duration = max(DRAW_MS + HOLD_MS, line_count * LINE_MS)
        end = start + erase + duration
        result.append({
            "index": index,
            "number": index + 1,
            "id": scene.get("id"),
            "chapter": scene.get("chapter", ""),
            "start": start,
            "draw_start": start + erase,
            "draw_end": start + erase + (line_count - 1) * LINE_MS + DRAW_MS,
            "end": end,
        })
        start = end
    return result


def resolve(script, selector):
    values = ranges(script)
    text = str(selector)
    if re.fullmatch(r"[1-9][0-9]*", text):
        number = int(text)
        if number <= len(values):
            return values[number - 1]
    for value in values:
        if value["id"] is not None and str(value["id"]) == text:
            return value
    raise ValueError("unknown scene %s" % text)


def total(script):
    values = ranges(script)
    return (values[-1]["end"] if values else 0) + TAIL_MS
