#!/usr/bin/env python3
"""Works out what each scene of a board script does, and when, from the boards its scenes name.

A scene names only its board: a small sheet, one part of a large sheet, or the whole view of a large sheet.
This module turns that into steps, so a script cannot wipe a board and then move the camera, or turn a page
that was never shown whole:

  small sheet      draw, hold, erase everything                    the camera never moves
  part of a sheet  camera to the part, draw, hold                  nothing is erased
    with a link    camera back a little, draw the link, hold
  whole view       camera back to everything drawn, hold           4 s or more
  next board       the sheet turns like a page, and drawing starts

build.py puts the plan into the page, and scene_range.py reads it, so the engine, the recorder, and the
checks share one set of times. Uses only the Python standard library.
"""

CAMERA_MS = 1400
LINK_MS = 1800
WHOLE_CAMERA_MS = 1800
WHOLE_HOLD_MS = 5000
HOLD_MS = 2500
ERASE_MS = 2600
DOOR_ERASE_MS = 1300
TURN_MS = 1400
LINE_MS = 5000
DRAW_MS = (3000, 9000)
SKIP = ("id", "icon", "color", "box")


def uses_boards(script):
    scenes = script.get("scenes") if isinstance(script, dict) else None
    return isinstance(scenes, list) and any(isinstance(scene, dict) and "board" in scene for scene in scenes)


def is_whole(scene):
    board = scene.get("board")
    return isinstance(board, dict) and board.get("view") == "whole"


def sheet_of(scene):
    """The large sheet a scene is drawn on, or None for a small sheet."""
    board = scene.get("board")
    return board.get("sheet") if isinstance(board, dict) else None


def written(value, key=""):
    """Every piece of text a scene writes on its board."""
    if isinstance(value, str):
        if key not in SKIP:
            yield value
    elif isinstance(value, list):
        for item in value:
            yield from written(item, key)
    elif isinstance(value, dict):
        for name, item in value.items():
            yield from written(item, name)


def draw_ms(scene):
    words = list(written(scene.get("data", {})))
    low, high = DRAW_MS
    return max(low, min(high, 600 + 900 * len(words) + 50 * sum(len(word) for word in words)))


def plan(script):
    """One entry per scene: its start, its end, the end of its drawing, and its steps in order."""
    out = []
    scenes = script.get("scenes", [])
    at = 0
    for index, scene in enumerate(scenes):
        steps = []
        previous = scenes[index - 1] if index else None
        sheet = sheet_of(scene)
        if previous is not None and sheet_of(previous) is not None and sheet_of(previous) != sheet:
            steps.append({"do": "turn", "ms": TURN_MS})
        turning = sum(step["ms"] for step in steps)
        if is_whole(scene):
            steps.append({"do": "camera", "to": "whole", "ms": WHOLE_CAMERA_MS})
            steps.append({"do": "hold", "ms": WHOLE_HOLD_MS})
        else:
            if sheet is not None and previous is not None and sheet_of(previous) == sheet:
                steps.append({"do": "camera", "to": "part", "ms": CAMERA_MS})
            steps.append({"do": "draw", "ms": draw_ms(scene)})
            if scene.get("link"):
                steps.append({"do": "hold", "ms": 900})
                steps.append({"do": "camera", "to": "link", "ms": CAMERA_MS})
                steps.append({"do": "link", "ms": LINK_MS})
            steps.append({"do": "hold", "ms": HOLD_MS})
        hold = steps[-1]
        lines = max(1, len(scene.get("lines") or []))
        spoken = sum(step["ms"] for step in steps) - turning
        hold["ms"] += max(0, lines * LINE_MS - spoken)
        if sheet is None and index < len(scenes) - 1:
            steps.append({"do": "erase", "ms": DOOR_ERASE_MS if scene.get("picture") == "chapterDoor" else ERASE_MS})
        start = at
        drawn = start
        for step in steps:
            step["at"] = at
            at += step["ms"]
            if step["do"] in ("draw", "link", "camera"):
                drawn = at
        out.append({"start": start, "end": at, "drawEnd": drawn, "steps": steps})
    return out
