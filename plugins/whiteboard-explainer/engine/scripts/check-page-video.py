"""Check decoded reading views without treating captions or drawing tools as board ink."""
import argparse
import json
from pathlib import Path
import subprocess

import numpy as np


WIDTH = 480
HEIGHT = 270
ART_HEIGHT = 240
PIXELS = WIDTH * HEIGHT


def ink(data):
    return np.frombuffer(data, dtype=np.uint8).reshape(HEIGHT, WIDTH)[:ART_HEIGHT] < 180


def spread(mask, radius):
    rows = np.pad(mask, ((radius, radius), (0, 0)))
    vertical = np.logical_or.reduce([rows[i:i + ART_HEIGHT] for i in range(2 * radius + 1)])
    cols = np.pad(vertical, ((0, 0), (radius, radius)))
    return np.logical_or.reduce([cols[:, i:i + WIDTH] for i in range(2 * radius + 1)])


def reference(file):
    return ink(subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-i", file, "-frames:v", "1",
        "-vf", f"scale={WIDTH}:{HEIGHT}:flags=area,format=gray", "-f", "rawvideo", "-",
    ]))


def mark_mask(stop, marks):
    camera = stop["camera"]
    scale = WIDTH / camera["width"]
    result = np.zeros((ART_HEIGHT, WIDTH), dtype=bool)
    for point in stop.get("pointsTo", []):
        for mark_id in point["markIds"]:
            box = marks[mark_id]["bounds"]
            left, right = ((box["x"] + edge - camera["x"]) * scale for edge in (0, box["width"]))
            top, bottom = ((box["y"] + edge - camera["y"]) * scale for edge in (0, box["height"]))
            result[max(0, int(top)):min(ART_HEIGHT, int(np.ceil(bottom))),
                   max(0, int(left)):min(WIDTH, int(np.ceil(right)))] = True
    return result


def check(video, directory):
    proof = json.loads((directory / "checks.json").read_text())
    audio = json.loads(Path(str(video) + ".narration.json").read_text())
    timing = audio["retainedBoard"]
    stops = proof["plan"]["stops"]
    views, cues = timing["views"], audio["cues"]
    fps = audio["fps"]
    step = max(1, fps // 6)
    duration = views[-1]["end"]
    frames = set(range(0, duration, step))
    # The last pan frame may fall between regular samples.
    frames.update(c["start"] - 1 for c, v in zip(cues, views) if c["start"] > v["start"])
    indices = sorted(frames)
    extra = [n for n in indices if n % step]
    select = f"not(mod(n\\,{step}))" + "".join(f"+eq(n\\,{n})" for n in extra)
    expected = {v["id"]: reference(directory / (v["id"] + ".png"))
                for v, s in zip(views, stops) if s["mode"] not in ("compare", "overview")}
    samples = 0
    problems = {}
    view_index = 0
    cached = None
    with subprocess.Popen([
        "ffmpeg", "-nostdin", "-v", "error", "-i", video, "-an", "-vf",
        f"select={select},scale={WIDTH}:{HEIGHT}:flags=area,format=gray",
        "-fps_mode", "passthrough", "-f", "rawvideo", "-",
    ], stdout=subprocess.PIPE) as process:
        for at in indices:
            data = process.stdout.read(PIXELS)
            if len(data) != PIXELS:
                raise RuntimeError("Incomplete decoded page samples")
            while at >= views[view_index]["end"]:
                view_index += 1
                cached = None
            view, cue, stop = views[view_index], cues[view_index], stops[view_index]
            if view["id"] not in expected or at >= view.get("holdEnd", view["end"]):
                continue
            previous_view = views[view_index - 1] if view_index else None
            prior_recap = previous_view and any(recap["id"] == previous_view["id"] for recap in timing.get("recaps", []))
            same_page = view_index > 0 and not prior_recap and stops[view_index - 1]["area"] == stop["area"] and previous_view["id"] in expected
            settling = at == cue["start"] - 1 and cue["start"] > view["start"]
            if at < cue["start"] and not (same_page or settling):
                continue
            if any(wipe["start"] <= at < wipe["end"] for wipe in timing["wipes"]):
                continue
            if cached is None:
                final = expected[view["id"]]
                previous = expected[previous_view["id"]] if same_page else np.zeros_like(final)
                if stop.get("erase"):
                    previous = previous & final
                new = (final & ~spread(previous, 1)) | mark_mask(stop, proof["plan"]["ink"])
                # The longest tool sprite is 65 board units at 1.6× presentation scale.
                tool_radius = int(np.ceil(65 * 1.6 * WIDTH / stop["camera"]["width"])) + 3
                rest_mask = spread(final, 1)
                cached = (previous, rest_mask, rest_mask | spread(new, tool_radius))
            previous, rest_mask, drawing_mask = cached
            actual = ink(data)
            samples += 1
            missing = int(np.count_nonzero(previous & ~spread(actual, 1)))
            if same_page and missing > max(10, np.count_nonzero(previous) * .035):
                problems.setdefault((view["id"], "page ink moved or disappeared"), (at, missing))
            allowed = rest_mask if at >= view["rest"] or settling else drawing_mask
            unexpected = int(np.count_nonzero(actual & ~allowed))
            if unexpected > 7:
                problems.setdefault((view["id"], "unexpected or foreign ink"), (at, unexpected))
        if process.stdout.read(1) or process.wait():
            raise RuntimeError("Decoded frame count differs from the delivery timeline")
    return {
        "sampleRate": fps / step,
        "settledSamples": samples,
        "problems": [{"cue": cue, "problem": problem, "frame": frame, "seconds": round(frame / fps, 3), "pixels": pixels}
                     for (cue, problem), (frame, pixels) in problems.items()],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("video", type=Path)
    parser.add_argument("board", type=Path)
    args = parser.parse_args()
    print(json.dumps(check(args.video, args.board)))
