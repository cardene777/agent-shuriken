#!/usr/bin/env python3
"""Checks that examples written on a script's board or captions occur in its source files.

Usage:
  sources.py <script.json>

`source` paths are relative to the script. Missing source material is a warning and exit 0. When a
date, amount, counted value, or marked person's name is absent from every source, the command names
its scene and text and exits 1. Uses only the Python standard library.
"""

import json
import os
import re
import sys

TEXT_SUFFIXES = {".md", ".txt", ".json", ".csv"}
DATE = re.compile(r"(?:[12][0-9]{3}[-/.][01]?[0-9][-/\.][0-3]?[0-9]|(?:[12][0-9]{3}\u5e74)?[01]?[0-9]\u6708[0-3]?[0-9]\u65e5)")
AMOUNT = re.compile(r"(?:[$\u00a5\u20ac\u00a3]\s?[0-9][0-9,]*(?:\.[0-9]+)?|[0-9][0-9,]*(?:\.[0-9]+)?\s?(?:\u5186|USD|JPY|EUR|GBP))")
COUNT = re.compile(r"[0-9][0-9,]*(?:\.[0-9]+)?\s*(?:\u4ef6|\u518a|\u4eba|\u56de|\u500b|\u65e5)")


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from strings(item)
    elif isinstance(value, dict):
        for item in value.values():
            yield from strings(item)


def person_names(data):
    found = []

    def visit(value, people_context=False):
        if isinstance(value, list):
            for item in value:
                visit(item, people_context)
        elif isinstance(value, dict):
            marked = (people_context or "canOpen" in value
                      or (value.get("icon") == "person" and isinstance(value.get("name"), str))
                      or ("badge" in value and "date" in value and "name" in value))
            if marked:
                name = value.get("name") or value.get("text")
                if isinstance(name, str) and name:
                    found.append(name)
            for key, item in value.items():
                visit(item, key == "people")

    visit(data)
    return found


def examples(scene):
    values = []
    seen = set()
    board = scene.get("data", {})
    captions = list(scene.get("lines", []))
    captions.append((scene.get("link") or {}).get("text", ""))
    captions.extend(beat.get("text", "") for beat in scene.get("beats", [])
                    if isinstance(beat, dict) and beat.get("do") == "caption")
    for text in list(strings(board)) + captions:
        for pattern in (DATE, AMOUNT, COUNT):
            for match in pattern.finditer(text):
                value = match.group(0)
                if value not in seen:
                    seen.add(value)
                    values.append(value)
    for name in person_names(board):
        if name not in seen:
            seen.add(name)
            values.append(name)
    return values


def check(script, folder):
    paths = script.get("source")
    if paths is None:
        print("motion-explainer: warning: source is not named; example values were not checked", file=sys.stderr)
        return 0
    if not isinstance(paths, list) or not paths or not all(isinstance(path, str) and path for path in paths):
        print("motion-explainer: source: must hold one or more text file paths", file=sys.stderr)
        return 1
    material = []
    root = os.path.realpath(folder)
    for relative in paths:
        full = os.path.realpath(os.path.join(folder, relative))
        if os.path.commonpath((root, full)) != root or os.path.splitext(full)[1].lower() not in TEXT_SUFFIXES:
            print("motion-explainer: source: %s is not a text file inside the script folder" % relative, file=sys.stderr)
            return 1
        try:
            with open(full, encoding="utf-8") as source_file:
                material.append(source_file.read())
        except OSError as error:
            print("motion-explainer: source: %s cannot be read: %s" % (relative, error.strerror), file=sys.stderr)
            return 1
    corpus = "\n".join(material)
    missing = []
    for index, scene in enumerate(script.get("scenes", []), 1):
        for value in examples(scene):
            if value not in corpus:
                missing.append((index, value))
    for scene, value in missing:
        print("motion-explainer: scene %d: source does not contain %s" % (scene, value), file=sys.stderr)
    return 1 if missing else 0


def main(argv):
    if len(argv) != 1:
        print("usage: sources.py <script.json>", file=sys.stderr)
        return 2
    try:
        with open(argv[0], encoding="utf-8") as script_file:
            script = json.load(script_file)
    except (OSError, ValueError) as error:
        print("motion-explainer: %s: %s" % (argv[0], error), file=sys.stderr)
        return 1
    return check(script, os.path.dirname(os.path.abspath(argv[0])))


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
