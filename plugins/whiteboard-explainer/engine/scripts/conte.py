"""Export editable SVG panels for the caption beats of a scene."""
import argparse
import json
from pathlib import Path
import re

from conte.lib import drawing_panel, panel


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scene", help="Scene ID from story.json")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z][a-z0-9-]*", args.scene):
        parser.error("Use a lowercase scene ID")
    root = Path(__file__).resolve().parents[1]
    story = json.loads((root / "story.json").read_text())
    icons = json.loads((root / "src/videos/whiteboard/board/icon-strokes.json").read_text())
    match = next(((chapter, scene) for chapter in story["chapters"] for scene in chapter["scenes"]
                  if args.scene == scene["id"]), None)
    if match is None:
        parser.error("No scene has that ID")
    chapter, scene = match
    if any(item["icon"] not in icons for item in scene["captions"] + scene.get("cards", [])):
        parser.error("The scene contains an unknown icon")
    out = root / "out" / "storyboard-panels" / args.scene
    out.mkdir(parents=True, exist_ok=True)
    for index, caption in enumerate(scene["captions"], start=1):
        if "drawing" in scene:
            drawing = drawing_panel(chapter, scene, caption, icons)
        else:
            drawing = panel(scene["title"], caption, icons[caption["icon"]], scene.get("cards"), icons)
        (out / f"panel-{index}.svg").write_text(drawing)
    print(f"Wrote {len(scene['captions'])} panels to out/storyboard-panels/{args.scene}")


if __name__ == "__main__":
    main()
