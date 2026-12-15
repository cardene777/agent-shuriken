"""Place verified PCM clips at their video frame offsets."""

import json
import sys
import wave


def mix(plan, output):
    with wave.open(plan["cues"][0]["file"]) as first:
        channels, width, rate = first.getparams()[:3]
    if width != 2 or channels != 1:
        raise ValueError("Expected 16-bit mono narration")
    cursor = 0
    with wave.open(output, "wb") as stream:
        stream.setparams((channels, width, rate, 0, "NONE", ""))
        for cue in plan["cues"]:
            target = round(cue["start"] * rate / plan["fps"])
            with wave.open(cue["file"]) as clip:
                if clip.getparams()[:3] != (channels, width, rate) or cursor > target:
                    raise ValueError("Incompatible or overlapping narration: " + cue["id"])
                stream.writeframes(b"\x00" * ((target - cursor) * width))
                frames = clip.getnframes()
                stream.writeframes(clip.readframes(frames))
            cursor = target + frames
        end = round(plan["frames"] * rate / plan["fps"])
        if cursor > end:
            raise ValueError("Narration extends past the video")
        stream.writeframes(b"\x00" * ((end - cursor) * width))


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8") as source:
        mix(json.load(source), sys.argv[2])
