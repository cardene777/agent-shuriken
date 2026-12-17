"""Check a package against a local list without printing any blocked term."""
import argparse
from pathlib import Path
import re
import sys


def audit(root, words_path):
    if not root.is_dir() or words_path.is_relative_to(root):
        raise ValueError("Supply a package directory and a word list outside the package")
    words = {line.strip().casefold() for line in words_path.read_text().splitlines()
             if line.strip()}
    if not words:
        raise ValueError("The blocked word list is empty")
    match = re.compile("|".join(re.escape(word) for word in sorted(words, key=lambda word: (-len(word), word))))
    violations = 0
    for file in root.rglob("*"):
        if file.is_symlink():
            violations += 1
            continue
        if not file.is_file():
            continue
        name = file.relative_to(root).as_posix().casefold()
        data = file.read_bytes()
        if match.search(name) or any(match.search(data.decode(codec, errors="ignore").casefold())
                                     for codec in ("utf-8", "utf-16-le", "utf-16-be")):
            violations += 1
    return violations


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    parser.add_argument("words", type=Path)
    args = parser.parse_args()
    try:
        count = audit(args.package.resolve(), args.words.resolve())
    except (OSError, ValueError) as error:
        print(f"Privacy check could not run ({type(error).__name__})", file=sys.stderr)
        return 2
    if count:
        print(f"Privacy check found {count} blocked or linked files", file=sys.stderr)
        return 1
    print("Privacy check passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
