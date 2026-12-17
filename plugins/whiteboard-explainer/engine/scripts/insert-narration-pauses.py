"""Insert planned silence without renormalizing the approved spoken audio."""

import json
import subprocess
import sys
import wave


def insert_pauses(previous, output, plan):
    rate = 48000
    samples = subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-i", previous, "-map", "0:a:0",
        "-ac", "1", "-ar", str(rate), "-f", "s16le", "-",
    ])

    def size(frames):
        return round(frames * rate / plan["fps"]) * 2

    if len(plan["previous"]) != len(plan["cues"]):
        raise ValueError("The approved speech cue count changed")
    written = 0
    final_size = size(plan["frames"])
    with wave.open(output, "wb") as voice:
        voice.setparams((1, 2, rate, 0, "NONE", ""))
        for old, cue in zip(plan["previous"], plan["cues"]):
            start, end = size(cue["start"]), size(cue["end"])
            old_start, old_end = size(old["start"]), size(old["end"])
            if (old["id"] != cue["id"] or old_end - old_start != end - start
                    or not 0 <= old_start < old_end <= len(samples) or not written <= start < end <= final_size):
                raise ValueError("Cannot place approved speech cue " + cue["id"])
            voice.writeframesraw(bytes(start - written))
            voice.writeframesraw(samples[old_start:old_end])
            written = end
        voice.writeframesraw(bytes(final_size - written))


if __name__ == "__main__":
    insert_pauses(sys.argv[1], sys.argv[2], json.loads(sys.argv[3]))
