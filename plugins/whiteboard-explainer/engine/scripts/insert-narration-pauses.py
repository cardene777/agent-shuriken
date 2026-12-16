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

    cursor = written = 0
    final_size = size(plan["frames"])
    with wave.open(output, "wb") as voice:
        voice.setparams((1, 2, rate, 0, "NONE", ""))
        for pause in plan["pauses"]:
            position = size(pause["at"])
            if position < cursor or position > len(samples):
                raise ValueError("Pause must follow an existing speech cue")
            span = samples[cursor:position]
            silence = size(pause["frames"])
            voice.writeframesraw(span)
            voice.writeframesraw(bytes(silence))
            written += len(span) + silence
            cursor = position
        tail = samples[cursor:cursor + final_size - written]
        voice.writeframesraw(tail)
        voice.writeframesraw(bytes(final_size - written - len(tail)))


if __name__ == "__main__":
    insert_pauses(sys.argv[1], sys.argv[2], json.loads(sys.argv[3]))
