"""Re-use verified PCM, shortening long pauses without synthesizing speech."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import wave


def silence(file, threshold="-40dB", duration=.05):
    command = ["ffmpeg", "-nostdin", "-hide_banner", "-i", str(file), "-vn",
               "-af", f"silencedetect=n={threshold}:d={duration}", "-f", "null", "-"]
    log = subprocess.run(command, text=True, capture_output=True, check=True).stderr
    return [(float(a), float(b)) for a, b in re.findall(
        r"silence_start: (-?[\d.]+).*?silence_end: (-?[\d.]+)", log, re.S)]


def edit(id, clip, folder):
    if "speechEdit" in clip:
        return clip
    file = Path(clip["file"])
    with wave.open(str(file), "rb") as source:
        channels, width, rate, count = source.getparams()[:4]
        samples = source.readframes(count)
    quiet = [(max(0, round(a * rate)), min(count, round(b * rate)))
             for a, b in silence(file, "-42dB")]
    removed = []
    for a, b in quiet:
        if a == 0:
            removed.append((0, max(0, b - round(.025 * rate))))
        elif b >= count - 2:
            removed.append((min(count, a + round(.025 * rate)), count))
        elif b - a >= round(.34 * rate):
            margin = round(.065 * rate)
            removed.append((a + margin, b - margin))
    removed = [(a, b) for a, b in removed if b > a]
    block = channels * width
    path = folder / (id + '-' + clip["sha256"][:12] + '.wav')
    with wave.open(str(path), "wb") as output:
        output.setparams((channels, width, rate, 0, "NONE", ""))
        cursor = 0
        for a, b in removed:
            output.writeframesraw(samples[cursor * block:a * block])
            cursor = b
        output.writeframesraw(samples[cursor * block:])
    def adjusted(sample):
        return (sample - sum(max(0, min(b, sample) - a) for a, b in removed)) / rate

    onset = adjusted(quiet[0][1]) if quiet and quiet[0][0] == 0 else 0
    ends = adjusted(quiet[-1][0]) if quiet and quiet[-1][1] >= count - 2 else adjusted(count)
    pauses = [[adjusted(a), adjusted(b)] for a, b in quiet
              if a > 0 and b < count - 2 and adjusted(b) - adjusted(a) >= .20]
    return {**clip, "file": str(path), "seconds": adjusted(count), "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            "speechEdit": {"originalSha256": clip["sha256"], "removed": [[a/rate, b/rate] for a, b in removed],
                           "onset": onset, "ends": ends, "pauses": pauses}}



if __name__ == "__main__":
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    print(json.dumps({id: edit(id, clip, folder) for id, clip in json.load(sys.stdin).items()}))
