"""Subset a user-supplied font to the characters in the project story."""
import argparse
import json
from pathlib import Path
from shutil import which
import subprocess
import tempfile


def texts(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from texts(item)
    elif isinstance(value, dict):
        for item in value.values():
            yield from texts(item)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("font", type=Path, help="Local font file")
    args = parser.parse_args()
    subset = which("pyftsubset")
    if not subset:
        parser.error("pyftsubset from FontTools is required for this optional command")
    root = Path(__file__).resolve().parents[1]
    story = json.loads((root / "story.json").read_text())
    chars = sorted(set("".join(texts(story)) + " "))
    out = root / "out"
    out.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out) as temporary:
        work = Path(temporary)
        char_file = work / "characters.txt"
        char_file.write_text("".join(chars))
        font_file = work / "story-font.woff2"
        subprocess.run([subset, str(args.font.resolve()), f"--text-file={char_file}",
                        f"--output-file={font_file}", "--flavor=woff2"], check=True)
        font_file.replace(out / font_file.name)
    print("Wrote out/story-font.woff2")


if __name__ == "__main__":
    main()
