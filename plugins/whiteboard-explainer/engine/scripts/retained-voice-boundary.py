"""Locate an existing sentence boundary in a verified local recording."""
import json
from pathlib import Path
import sys

from voice_phonemes import PhonemeRecognizer, word_phones
from voice_reading import load_readings, prepare


def main():
    clip = json.load(sys.stdin)
    _, expected = prepare(clip["text"], load_readings())
    groups = [word_phones(word) for word in expected]
    phones = [phone for group in groups for phone in group]
    if " ".join(phones) != clip["trials"][-1]["expected"]:
        raise ValueError("Verified source clip has a different reading")
    position = sum(len(group) for word, group in zip(expected, groups) if word.end <= clip["boundary"])
    starts = PhonemeRecognizer(Path(sys.argv[1]) / "phoneme-asr").align(clip["file"], phones)
    print(starts[position])


if __name__ == "__main__":
    main()
