"""Locate an existing sentence boundary in a verified local recording."""
from hashlib import file_digest
import json
from pathlib import Path
import sys

from voice_phonemes import PhonemeRecognizer, word_phones
from voice_reading import load_readings, prepare


def main():
    clip = json.load(sys.stdin)
    _, expected = prepare(clip["text"], load_readings())
    verified = clip["trials"][-1]["expected"]
    direct = " ".join(phone for word in expected for phone in word_phones(word)) == verified
    source = clip.get("source") if "phrases" in clip and not direct else None
    if source:
        with open(source["file"], "rb") as audio:
            if file_digest(audio, "sha256").hexdigest() != source["sha256"]:
                raise ValueError("Verified source audio has changed")
    text = source["text"] if source else clip["text"]
    offset = text.index(clip["text"]) if source else 0
    _, expected = prepare(text, load_readings())
    groups = [word_phones(word) for word in expected]
    phones = [phone for group in groups for phone in group]
    if " ".join(phones) != verified:
        raise ValueError("Verified source clip has a different reading")
    starts = PhonemeRecognizer(Path(sys.argv[1]) / "phoneme-asr").align(source["file"] if source else clip["file"], phones)

    def boundary(index):
        position = sum(len(group) for word, group in zip(expected, groups) if word.end <= offset + index)
        if position == len(starts):
            return clip["seconds"]
        shift = source["start"] if source else 0
        return min(clip["seconds"], max(0, starts[position] - shift))

    if "phrases" in clip:
        print(json.dumps({phrase: [boundary(index), boundary(index + len(phrase))]
                          for phrase in clip["phrases"] for index in [clip["text"].index(phrase)]}))
    else:
        print(boundary(clip["boundary"]))


if __name__ == "__main__":
    main()
