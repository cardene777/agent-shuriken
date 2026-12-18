"""Register traced board artwork after independent recognition and style checks."""

import argparse
from hashlib import sha256
import json
from math import atan2, degrees, dist
from pathlib import Path
import re


def fingerprint(paths):
    return sha256(json.dumps(paths, separators=(",", ":")).encode()).hexdigest()


def read(path):
    return json.loads(path.read_text())


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=True, indent=2) + "\n")


def check_paths(paths, metrics, key):
    point = r"(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)"
    ordered = []
    for path in paths:
        if not re.fullmatch(rf"M{point}(?: L{point})+(?: Z)?", path):
            raise ValueError(f"Expected normalized centerlines for {key}")
        ordered.append([tuple(map(float, pair)) for pair in re.findall(point, path)])
    count = sum(map(len, ordered))
    if len(paths) != metrics["strokes"] or not 1 <= len(paths) <= 34 or count != metrics["points"] or count > 260:
        raise ValueError(f"Trace complexity changed for {key}")
    if any(abs(value) > 55 for line in ordered for pair in line for value in pair):
        raise ValueError(f"Paths extend beyond the drawing area for {key}")
    for axis in metrics["alignedLength"]:
        angles = [(dist(a, b), abs(degrees(atan2(b[1] - a[1], b[0] - a[0]))) % 180)
                  for line in ordered for a, b in zip(line, line[1:]) if dist(a, b) >= 12]
        deviations = [(length, abs(90 - angle) if axis == "v" else min(angle, 180 - angle))
                      for length, angle in angles]
        level = sum(length for length, angle in deviations if angle <= 5)
        skew = sum(length for length, angle in deviations if 5 < angle <= 18)
        if axis not in ("h", "v") or level < 23 or skew > level:
            raise ValueError(f"Cleaned drawing has no level {axis} axis for {key}")


def approved_assets(candidates, review):
    accepted = []
    for family, entries in candidates.items():
        if family not in ("illustrations", "icons"):
            raise ValueError(f"Unknown family {family}")
        for name, candidate in entries.items():
            key = f"{family}/{name}"
            if not re.fullmatch(r"[a-z][a-z0-9-]*", name):
                raise ValueError(f"Invalid definition name {key}")
            paths = candidate["paths"]
            metrics = candidate["metrics"]
            check_paths(paths, metrics, key)
            if not re.fullmatch(r"[a-f0-9]{64}", candidate["sourceSha256"]) or metrics["margin"] < .04:
                raise ValueError(f"Missing clean source evidence for {key}")
            result = review.get(key, {})
            first = result.get("firstViewer", {})
            independent = result.get("independent", {})
            if first.get("recognized") is not True or first.get("usualShape") is not True or independent.get("stylePass") is not True:
                continue
            if result.get("pathsSha256") != fingerprint(paths):
                raise ValueError(f"Review is for a different drawing: {key}")
            if not (first.get("answer") and first.get("shapeReason") and independent.get("reason") and first.get("reviewer") and
                    independent.get("reviewer") and first["reviewer"] != independent["reviewer"]):
                raise ValueError(f"Need separate recognition and comparison records for {key}")
            accepted.append((family, name, candidate))
    return accepted


def register(candidates, review, engine):
    labels_path = engine / "scripts" / "parts-gallery-labels.json"
    labels = read(labels_path)
    board = engine / "src" / "videos" / "whiteboard" / "board"
    files = {family: board / f"generated-{family}.json" for family in labels}
    definitions = {family: read(path) for family, path in files.items()}
    changed = set()
    accepted = approved_assets(candidates, review)
    for family, name, candidate in accepted:
        label = candidate.get("label") or labels[family].get(name)
        if not isinstance(label, list) or len(label) != 2 or not all(isinstance(text, str) and text.strip() for text in label):
            raise ValueError(f"Missing Japanese label and meaning for {family}/{name}")
        definitions[family][name] = candidate["paths"]
        labels[family][name] = label
        changed.add(family)
    for family in sorted(changed):
        write(files[family], definitions[family])
    if changed:
        write(labels_path, labels)
    return [f"{family}/{name}" for family, name, _ in accepted]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidates", type=Path)
    parser.add_argument("review", type=Path)
    args = parser.parse_args()
    print(json.dumps(register(read(args.candidates), read(args.review), Path(__file__).resolve().parent.parent)))
