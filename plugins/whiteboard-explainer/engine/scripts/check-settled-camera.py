"""Measure the decoded ink centre on every settled frame."""
import json
import subprocess
import sys

import numpy as np


def check(file, ranges, contract, completed):
    source_width, source_height = contract["width"], contract["height"]
    width, height = source_width // 2, source_height // 2
    limit = contract["captionTop"] - contract["captionClearance"]
    tolerance = contract["centerTolerance"]
    expression = "+".join(f"between(n,{view['decoded']},{view['end']-1})" for view in ranges)
    command = [
        "ffmpeg", "-nostdin", "-v", "error", "-i", file,
        "-vf", f"select='{expression}',scale={width}:{height}:flags=area",
        "-fps_mode", "passthrough", "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
    ]
    samples = 0
    maxima = [0.0, 0.0]
    max_ink_changes = 0
    minimum_clearance = contract["captionTop"]
    with subprocess.Popen(command, stdout=subprocess.PIPE) as process:
        for rest in ranges:
            resting_ink = None
            for index in range(rest["decoded"], rest["end"]):
                raw = process.stdout.read(width * height * 3)
                if not raw:
                    raise ValueError("Missing settled frames")
                pixels = np.frombuffer(raw, dtype=np.uint8).reshape(height, width, 3)
                ink = pixels.sum(axis=2) < 540
                if resting_ink is None:
                    resting_ink = ink
                changed = int(np.count_nonzero(ink != resting_ink))
                if changed > max(144, np.count_nonzero(resting_ink) * .025):
                    raise ValueError(f"{rest['id']}: drift or unexpected ink at settled frame {index}")
                max_ink_changes = max(max_ink_changes, changed)
                ys, xs = np.nonzero(ink)
                if not xs.size:
                    raise ValueError(f"{rest['id']}: empty settled frame {index}")
                x_offset = abs((xs.min() + xs.max() + 1) / width - 1) / 2
                y_offset = abs((ys.min() + ys.max() + 1) / height - 1) / 2
                region = contract.get("readingArt")
                if region and rest["part"] and rest["id"] in completed:
                    top = round(region["top"] * height / source_height)
                    base = round(region["bottom"] * height / source_height)
                    body_y, body_x = np.nonzero(ink[top:])
                    if not body_x.size:
                        raise ValueError(f"{rest['id']}: missing art below the heading")
                    # The planned reading region locates the center. The caption
                    # clearance below is the actual keep-out line for rendered ink.
                    x_offset = abs((body_x.min() + body_x.max() + 1) / width - 1) / 2
                    y_offset = abs((body_y.min() + body_y.max() + 1) / (base - top) - 1) / 2
                bottom = (ys.max() + 1) * source_height / height
                minimum_clearance = min(minimum_clearance, contract["captionTop"] - bottom)
                if bottom > limit:
                    raise ValueError(f"{rest['id']}: frame {index} ink ends at y={bottom:g}, past the caption clearance at y={limit:g}")
                margin = min(xs.min(), ys.min(), width - 1 - xs.max())
                if (rest["id"] in completed and (x_offset > tolerance or y_offset > tolerance)) or margin < 10:
                    raise ValueError(f"{rest['id']}: frame {index} centre offset {x_offset:.2%} horizontally, {y_offset:.2%} vertically")
                if rest["id"] in completed:
                    maxima[0] = max(maxima[0], x_offset)
                    maxima[1] = max(maxima[1], y_offset)
                samples += 1
        if process.stdout.read(1) or process.wait():
            raise ValueError("Unexpected decoded settled frames")
    return {"frames": samples, "maxOffsetPercent": [round(item * 100, 2) for item in maxima],
            "minCaptionClearancePixels": minimum_clearance, "maxChangedInkPixels": max_ink_changes}


if __name__ == "__main__":
    request = json.load(sys.stdin)
    print(json.dumps(check(sys.argv[1], request["rests"], request["contract"], set(request["completed"]))))
