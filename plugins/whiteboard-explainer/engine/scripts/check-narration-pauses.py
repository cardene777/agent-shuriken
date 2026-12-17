"""Compare exported speech windows to the previous verified narration."""

from array import array
import json
import math
import subprocess
import sys

RATE = 8000


def samples(file):
    return array("h", subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-i", file, "-map", "0:a:0",
        "-ac", "1", "-ar", str(RATE), "-f", "s16le", "-",
    ]))


def correlation(a, b):
    if len(a) != len(b) or not a:
        return 0
    denominator = math.sqrt(sum(x*x for x in a) * sum(y*y for y in b))
    return sum(x*y for x, y in zip(a, b)) / denominator if denominator else 0


def check(previous, output):
    def report(file):
        with open(file + ".narration.json", encoding="utf-8") as source:
            return json.load(source)

    approved, released = report(previous), report(output)
    original, delivered = samples(previous), samples(output)
    fps = released["fps"]

    def at(frame):
        return round(frame * RATE / fps)

    if len(approved["cues"]) != len(released["cues"]):
        raise ValueError("Narration cue count changed")
    results = []
    for old, new in zip(approved["cues"], released["cues"]):
        if old["id"] != new["id"] or old["end"] - old["start"] != new["end"] - new["start"]:
            raise ValueError("Changed narration cue: " + old["id"])
        speech = original[at(old["start"]):at(old["end"])]
        start = at(new["start"])
        ratio = max(correlation(speech, delivered[start + lag:start + lag + len(speech)])
                    for lag in (-1, 0, 1) if start + lag >= 0)
        if ratio < .97:
            raise ValueError(f'{new["id"]}: audio differs at the approved timestamp ({ratio:.3f})')
        results.append(ratio)
    for entry in released.get("storyboard", {}).get("pauses", []):
        start, end = entry["outputAt"], entry["outputAt"] + entry["frames"]
        margin = min(2, entry["frames"] // 4)
        pause = delivered[at(start + margin):at(end - margin)]
        if not pause or math.sqrt(sum(sample*sample for sample in pause) / len(pause)) > 90:
            raise ValueError(entry["after"] + ": the declared pause is not silent")
    print(json.dumps({"cues": len(results), "minimumCorrelation": min(results),
                      "pauses": released.get("storyboard", {}).get("pauses", [])}))


if __name__ == "__main__":
    check(sys.argv[1], sys.argv[2])
