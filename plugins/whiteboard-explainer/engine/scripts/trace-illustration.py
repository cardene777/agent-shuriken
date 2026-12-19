"""Turn a monochrome PNG into ordered centreline paths for the board renderer."""

import argparse
from hashlib import sha256
import json
from math import atan2, degrees, dist
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps


def neighbors(point):
    x, y = point
    return [(x + dx, y + dy) for dx, dy in
            ((1, 0), (0, 1), (-1, 0), (0, -1), (1, 1), (-1, 1), (1, -1), (-1, -1))]


def skeleton(image):
    # Zhang-Suen thinning keeps the centre of the line and preserves its joins.
    work = np.pad(image, 1)
    center = work[1:-1, 1:-1]
    ring = [work[:-2, 1:-1], work[:-2, 2:], work[1:-1, 2:], work[2:, 2:],
            work[2:, 1:-1], work[2:, :-2], work[1:-1, :-2], work[:-2, :-2]]
    changed = True
    while changed:
        changed = False
        for step in (0, 1):
            count = sum(ring)
            transitions = sum(~a & b for a, b in zip(ring, ring[1:] + ring[:1]))
            north, east, south, west = ring[::2]
            blocked = ((north & east & south) | (east & south & west)) if step == 0 else (
                (north & east & west) | (north & south & west))
            drop = center & (count >= 2) & (count <= 6) & (transitions == 1) & ~blocked
            if drop.any():
                center[drop] = False
                changed = True
    return center


def polylines(image):
    pixels = {(int(x), int(y)) for y, x in np.argwhere(image)}
    links = {}
    for point in pixels:
        adjacent = neighbors(point)
        # Avoid artificial diagonal shortcuts around right angles.
        links[point] = {q for q in adjacent[:4] if q in pixels}
        for x, y in adjacent[4:]:
            if (x, y) in pixels and (x, point[1]) not in pixels and (point[0], y) not in pixels:
                links[point].add((x, y))
    lines = []
    nodes = sorted(pixels, key=lambda point: (len(links[point]) != 1, point[1], point[0]))
    for start in nodes:
        while links[start]:
            line = [start]
            while links[line[-1]]:
                point = line[-1]
                if len(line) == 1:
                    next_point = min(links[point])
                else:
                    dx, dy = (point[i] - line[-2][i] for i in (0, 1))
                    next_point = min(links[point], key=lambda q: (
                        -(dx * (q[0] - point[0]) + dy * (q[1] - point[1])) / dist(point, q), q))
                links[point].remove(next_point)
                links[next_point].remove(point)
                line.append(next_point)
            if sum(dist(a, b) for a, b in zip(line, line[1:])) >= 6:
                lines.append(line)
    return lines


def simplify(points, tolerance):
    first, last = points[0], points[-1]
    dx, dy = last[0] - first[0], last[1] - first[1]
    span = dx * dx + dy * dy
    distances = []
    for x, y in points[1:-1]:
        ratio = min(1, max(0, ((x - first[0]) * dx + (y - first[1]) * dy) / span)) if span else 0
        distances.append(dist((x, y), (first[0] + ratio * dx, first[1] + ratio * dy)))
    if not distances or max(distances) <= tolerance:
        return [first, last]
    split = distances.index(max(distances)) + 1
    return simplify(points[:split + 1], tolerance)[:-1] + simplify(points[split:], tolerance)


def trace(path, axes):
    with Image.open(path) as source:
        if source.format != "PNG":
            raise ValueError("Expected a PNG")
        picture = ImageOps.exif_transpose(source).convert("RGBA")
        picture = Image.alpha_composite(Image.new("RGBA", picture.size, "white"), picture).convert("RGB")
    picture.thumbnail((384, 384), Image.Resampling.LANCZOS)
    rgb = np.array(picture, dtype=np.int16)
    dark = rgb.mean(axis=2) < 150
    points = np.argwhere(dark)
    if not len(points) or dark.mean() > 0.24 or np.percentile(rgb.max(axis=2)[dark] - rgb.min(axis=2)[dark], 95) > 20:
        raise ValueError("Use sparse neutral line art on white paper")
    top, left = points.min(axis=0)
    bottom, right = points.max(axis=0)
    height, width = dark.shape
    margin = min(left / width, top / height, (width - 1 - right) / width, (height - 1 - bottom) / height)
    if margin < .04 or min(right - left, bottom - top) < 45 or np.quantile(rgb.mean(axis=2), .5) < 239:
        raise ValueError("Expected a centered drawing with empty white margins")
    center = ((left + right) / 2, (top + bottom) / 2)
    scale = 94 / max(right - left, bottom - top)
    lines = [[tuple(round((value - origin) * scale, 1) for value, origin in zip(point, center))
              for point in simplify(line, 1.35)] for line in polylines(skeleton(dark))]
    lines.sort(key=lambda line: (-sum(dist(a, b) for a, b in zip(line, line[1:])), line[0]))
    segments = [(dist(a, b), abs(degrees(atan2(b[1] - a[1], b[0] - a[0]))) % 180)
                for line in lines for a, b in zip(line, line[1:])]
    alignments = {}
    for axis in axes:
        angles = [(length, min(angle, 180 - angle) if axis == "h" else abs(90 - angle))
                  for length, angle in segments if length >= 12]
        evidence = sum(length for length, angle in angles if angle <= 5)
        tilted = sum(length for length, angle in angles if 5 < angle <= 18)
        if evidence < 23 or tilted > evidence:
            raise ValueError(f"Insufficient level edges on the {axis} axis")
        alignments[axis] = round(evidence, 1)
    points = sum(map(len, lines))
    if not 1 <= len(lines) <= 34 or points > 260:
        raise ValueError(f"Too much detail for board scale ({len(lines)} strokes, {points} points)")
    paths = ["M" + " L".join(f"{x:g} {y:g}" for x, y in line) for line in lines]
    return {"sourceSha256": sha256(path.read_bytes()).hexdigest(), "paths": paths,
            "metrics": {"strokes": len(lines), "points": points, "margin": round(float(margin), 3),
                        "alignedLength": alignments}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("png", type=Path)
    parser.add_argument("--axes", choices=["", "h", "v", "hv"], default="hv",
                        help="long axes visibly present on the object; omit only for curved subjects")
    arguments = parser.parse_args()
    print(json.dumps(trace(arguments.png, arguments.axes), indent=2))
