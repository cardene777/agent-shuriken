#!/usr/bin/env python3
"""Checks the board fields of a whiteboard script, for schema.py.

A script that names `board` in its scenes draws on sheets. This module refuses what the sheets cannot keep:
a coordinate or a size, a sheet that ends without its whole view, a link to a thing not drawn yet, and a
formula with no scene that says why it is calculated that way. Uses only the Python standard library.
"""

import os
import re

import board_plan

PICTURES = {
    "chapterDoor": ("title", "question"),
    "steps": ("heading", "things"),
    "split": ("heading", "from", "to", "into"),
    "compare": ("heading", "left", "right"),
    "grid": ("heading", "things"),
    "formula": ("heading", "formula", "terms"),
    "reason": ("heading", "example", "without", "with"),
}
THING = ("id", "icon", "text", "note", "color")
SIDE = ("title", "things")
RESULT = ("title", "id", "icon", "text", "note", "color")
COLORS = ("ink", "sub", "teal", "gold", "vermilion")
# How many parts each arrangement of a large sheet takes.
ARRANGEMENTS = {"flow": (2, 4), "branch": (3, 3), "compare": (2, 2), "rows": (2, 2)}
PLACED = ("x", "y", "width", "height", "w", "h", "size", "scale")
COUNTS = {"things": {"steps": (2, 6), "grid": (2, 8)}, "to": (2, 3), "terms": (1, 4), "side": (1, 2)}
FORMULA = re.compile(r"[0-9\uff10-\uff19]\s*(?:[\u518a\u65e5\u4eba\u4ef6\u56de\u500b])?\s*[×÷+\uff0b=\uff1d]")
PATH = re.compile(r"[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s-]+\Z")
ICONS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "engine", "icons.js")


def icon_names():
    """The icons the engine holds, read from engine/icons.js so the list has one home."""
    with open(ICONS, encoding="utf-8") as source:
        return re.findall(r"^  ([a-zA-Z]+): \[", source.read(), re.M)


def is_text(value):
    return isinstance(value, str) and bool(value.strip())


def count_in(value, limits):
    return isinstance(value, list) and limits[0] <= len(value) <= limits[1]


class Boards:
    def __init__(self, problems, script):
        self.p = problems
        self.script = script
        self.scenes = script.get("scenes") if isinstance(script.get("scenes"), list) else []
        own = script.get("icons", {})
        self.icons = set(icon_names())
        if not isinstance(own, dict):
            self.p.add("icons", "must map each icon name to its SVG paths")
            own = {}
        for name, paths in own.items():
            where = "icons.%s" % name
            if name in self.icons:
                self.p.add(where, "is already an icon of the engine")
            if not isinstance(paths, list) or not paths or not all(is_text(d) and PATH.match(d) for d in paths):
                self.p.add(where, "must list one or more SVG path strings drawn in a 100 x 100 box")
            self.icons.add(name)

    def unplaced(self, where, value):
        """Refuses a coordinate or a size anywhere in a board scene."""
        if isinstance(value, dict):
            for key, item in value.items():
                if key in PLACED:
                    self.p.add("%s.%s" % (where, key), "a board takes no coordinates or sizes; the engine places and sizes things")
                else:
                    self.unplaced("%s.%s" % (where, key), item)
        elif isinstance(value, list):
            for index, item in enumerate(value):
                self.unplaced("%s[%d]" % (where, index), item)

    def known(self, where, value, fields):
        if not isinstance(value, dict):
            self.p.add(where, "must be an object")
            return False
        for key in value:
            if key not in fields and key not in PLACED:
                self.p.add("%s.%s" % (where, key), "is not a field; the fields are %s" % ", ".join(fields))
        return True

    def thing(self, where, value, ids, fields=THING):
        if not self.known(where, value, fields):
            return
        if not is_text(value.get("text")):
            self.p.add(where + ".text", "must name the thing")
        if "icon" in value and value["icon"] not in self.icons:
            self.p.add(where + ".icon", "names %r, which is neither an icon of the engine nor of the script" % (value["icon"],))
        if "color" in value and value["color"] not in COLORS:
            self.p.add(where + ".color", "must be one of %s" % ", ".join(COLORS))
        if "id" in value:
            if not is_text(value["id"]) or "." in value["id"] or value["id"] in ids:
                self.p.add(where + ".id", "must name the thing once in its scene, without a dot")
            else:
                ids.add(value["id"])

    def things(self, where, value, limits, ids):
        if not count_in(value, limits):
            self.p.add(where, "must hold %d to %d things" % limits)
            return
        for index, item in enumerate(value):
            self.thing("%s[%d]" % (where, index), item, ids)

    def picture(self, where, scene):
        """Checks what one scene draws, and returns the ids of its things."""
        ids = set()
        name = scene.get("picture")
        if name not in PICTURES:
            self.p.add(where + ".picture", "must be one of %s, not %r" % (", ".join(PICTURES), name))
            return ids
        data = scene.get("data")
        at = where + ".data"
        if not self.known(at, data, PICTURES[name]):
            return ids
        for key in ("heading", "title", "question", "formula"):
            if key in PICTURES[name] and (key in data or name in ("chapterDoor", "formula") and key != "heading"):
                if not is_text(data.get(key)):
                    self.p.add("%s.%s" % (at, key), "must hold its text")
        if name in ("steps", "grid"):
            self.things(at + ".things", data.get("things"), COUNTS["things"][name], ids)
        elif name == "split":
            self.thing(at + ".from", data.get("from"), ids)
            self.things(at + ".to", data.get("to"), COUNTS["to"], ids)
            if "into" in data:
                self.thing(at + ".into", data["into"], ids)
        elif name == "compare":
            for side in ("left", "right"):
                if self.known("%s.%s" % (at, side), data.get(side), SIDE):
                    if not is_text(data[side].get("title")):
                        self.p.add("%s.%s.title" % (at, side), "must name the side")
                    self.things("%s.%s.things" % (at, side), data[side].get("things"), COUNTS["side"], ids)
        elif name == "formula":
            if "terms" in data:
                self.things(at + ".terms", data["terms"], COUNTS["terms"], ids)
        elif name == "reason":
            self.thing(at + ".example", data.get("example"), ids)
            for side in ("without", "with"):
                part = "%s.%s" % (at, side)
                self.thing(part, data.get(side), ids, RESULT)
                if isinstance(data.get(side), dict) and not is_text(data[side].get("title")):
                    self.p.add(part + ".title", "must say which way of calculating the result belongs to")
        if name not in ("formula", "reason"):
            for text in board_plan.written(data):
                if FORMULA.search(text):
                    self.p.add(at, "holds the formula %r; draw it with the formula picture and follow it with its reason" % text)
        return ids

    def reasons(self):
        for index, scene in enumerate(self.scenes):
            if not isinstance(scene, dict) or scene.get("picture") != "formula":
                continue
            following = self.scenes[index + 1] if index + 1 < len(self.scenes) else None
            if not isinstance(following, dict) or following.get("picture") != "reason":
                self.p.add("scenes[%d].picture" % index, "a formula or a fixed number must be followed by a scene whose picture "
                           "is reason, which shows the same example without it and with it")

    def sheets(self):
        """Checks the order of the scenes on each large sheet, and the links between its parts."""
        sheets = self.script.get("sheets", {})
        if not isinstance(sheets, dict):
            self.p.add("sheets", "must map each large sheet to its arrangement")
            sheets = {}
        for name, spec in sheets.items():
            if self.known("sheets.%s" % name, spec, ("arrangement",)) and spec.get("arrangement") not in ARRANGEMENTS:
                self.p.add("sheets.%s.arrangement" % name, "must be one of %s" % ", ".join(ARRANGEMENTS))
        left, drawn, current, parts = set(), {}, None, 0
        for index, scene in enumerate(self.scenes + [None]):
            where = "scenes[%d]" % index
            sheet = board_plan.sheet_of(scene) if isinstance(scene, dict) else None
            if sheet != current or scene is None:
                if current is not None:
                    before = self.scenes[index - 1]
                    if not board_plan.is_whole(before):
                        self.p.add("scenes[%d].board" % (index - 1), "the large sheet %r must end with its whole view "
                                   "before another board starts" % current)
                    limits = ARRANGEMENTS.get((sheets.get(current) or {}).get("arrangement"), (2, 4))
                    if not limits[0] <= parts <= limits[1]:
                        self.p.add("sheets.%s" % current, "must hold %s parts, not %d" %
                                   ("%d" % limits[0] if limits[0] == limits[1] else "%d to %d" % limits, parts))
                    left.add(current)
                current, drawn, parts = sheet, {}, 0
                if sheet is not None and sheet in left:
                    self.p.add(where + ".board.sheet", "the page of %r has turned; name another sheet" % sheet)
                if sheet is not None and sheet not in sheets:
                    self.p.add(where + ".board.sheet", "names %r, which is not in sheets" % sheet)
            if not isinstance(scene, dict):
                continue
            if board_plan.is_whole(scene):
                if not parts:
                    self.p.add(where + ".board.view", "shows a sheet on which nothing is drawn")
                for key in ("picture", "data", "link"):
                    if key in scene:
                        self.p.add("%s.%s" % (where, key), "a whole view draws nothing new")
                continue
            if sheet is not None and board_plan.is_whole(self.scenes[index - 1]) and board_plan.sheet_of(self.scenes[index - 1]) == sheet and index:
                self.p.add(where + ".board", "nothing is drawn on a sheet after its whole view")
            ids = self.picture(where, scene)
            link = scene.get("link")
            if link is not None:
                self.link(where + ".link", link, sheet, drawn, ids)
            if sheet is not None:
                area = scene["board"].get("area")
                if not is_text(area) or "." in area or area in drawn:
                    self.p.add(where + ".board.area", "must name this part once on its sheet, without a dot")
                else:
                    drawn[area] = ids
                parts += 1
                if scene.get("picture") == "chapterDoor":
                    self.p.add(where + ".picture", "a chapter starts on a small sheet")

    def link(self, where, link, sheet, drawn, ids):
        if not self.known(where, link, ("from", "to", "text")):
            return
        if sheet is None:
            self.p.add(where, "only a part of a large sheet links to an earlier part")
            return
        area, _, thing = str(link.get("from", "")).partition(".")
        if area not in drawn or thing not in drawn[area]:
            self.p.add(where + ".from", "names %r, which is not a thing drawn earlier on this sheet, written as area.thing" % (link.get("from"),))
        if link.get("to") not in ids:
            self.p.add(where + ".to", "names %r, which is not the id of a thing of this scene" % (link.get("to"),))
        if not is_text(link.get("text")):
            self.p.add(where + ".text", "must hold a short label")

    def check(self):
        for index, scene in enumerate(self.scenes):
            if not isinstance(scene, dict):
                continue
            where = "scenes[%d]" % index
            if "board" not in scene or "pattern" in scene:
                self.p.add(where + ".board", "one script uses boards in every scene or patterns in every scene, not both")
                continue
            board = scene["board"]
            if isinstance(board, dict):
                self.known(where + ".board", board, ("sheet", "area", "view"))
                if not is_text(board.get("sheet")):
                    self.p.add(where + ".board.sheet", "must name a large sheet")
                if board.get("view", "whole") != "whole" or ("view" in board) == ("area" in board):
                    self.p.add(where + ".board", 'must name either an area or "view": "whole"')
            elif board != "small":
                self.p.add(where + ".board", 'must be "small" or name a sheet and an area')
            for key in ("board", "data", "link"):
                self.unplaced("%s.%s" % (where, key), scene.get(key))
            if not scene.get("lines"):
                self.p.add(where + ".lines", "must hold one or more caption lines")
        words = self.script.get("avoidWords", [])
        if not isinstance(words, list) or not all(is_text(word) for word in words):
            self.p.add("avoidWords", "must list words")
        self.sheets()
        self.reasons()


def check(problems, script):
    Boards(problems, script).check()
