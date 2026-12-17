"""Measure the decoded speech offset against each approved local WAV."""
import json
import subprocess
import sys

import numpy as np


RATE = 8000


def decode(file, seconds=None):
    duration = [] if seconds is None else ["-t", str(seconds)]
    raw = subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-i", file, *duration,
        "-vn", "-ac", "1", "-ar", str(RATE), "-f", "s16le", "-",
    ])
    return np.frombuffer(raw, dtype="<i2").astype(np.float64)


def main():
    video = decode(sys.argv[1])
    report = json.load(sys.stdin)
    results = []
    for cue in report["cues"]:
        source = decode(report["clips"][cue["id"]]["file"], .9)
        # Use actual speech well inside the clip to avoid leading breath or a sliced boundary.
        start = min(RATE // 6, len(source) // 8)
        reference = source[start:]
        center = round(cue["start"] * RATE / report["fps"]) + start
        radius = min(center, RATE // 20)
        excerpt = video[center - radius:center + radius + len(reference)]
        if len(excerpt) < len(reference) or not np.any(reference):
            raise ValueError(f'{cue["id"]}: missing decoded speech')
        dot = np.correlate(excerpt, reference, mode="valid")
        energy = np.cumsum(np.r_[0, excerpt ** 2])
        window_energy = energy[len(reference):] - energy[:-len(reference)]
        scores = dot / np.sqrt(np.maximum(1, window_energy * (reference @ reference)))
        match = int(scores.argmax())
        offset = (match - radius) * 1000 / RATE
        if abs(offset) > 1000 / report["fps"] or scores[match] < .8:
            raise ValueError(f'{cue["id"]}: speech offset {offset:.2f} ms and match {scores[match]:.3f}')
        results.append(offset)
    print(json.dumps({"checkedCues": len(results), "maximumOffsetMs": max(map(abs, results))}))


if __name__ == "__main__":
    main()
