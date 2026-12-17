"""Render the retained-canvas proof using the already approved chapter artwork."""

from html import escape
import json
import math
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import quote

from PIL import Image, ImageChops, ImageDraw, ImageFont


here = Path(__file__).resolve().parent
review = Path(sys.argv[1]).resolve()
out = Path(sys.argv[2]).resolve()
out.mkdir(parents=True, exist_ok=True)
engine = here.parent.parent / "engine" / "scripts"


def review_page(manifest):
    canvas = manifest["canvas"]
    header = escape(canvas["chapter"]["title"])
    css = re.search(r"<style>(.*?)</style>", (engine.parent / "templates" / "scene-list.html").read_text(), re.S)[1]
    assets = quote(out.name) + "/"

    def figure(file, title, description="", lazy=True):
        path = assets + file
        title = escape(title)
        loading = ' loading="lazy"' if lazy else ""
        return (f'<figure><a href="{path}" aria-label="{title}を原寸で開く">'
                f'<img src="{path}" width="1920" height="1080" alt="{title}"{loading}></a>'
                f'<figcaption>{title}{description}</figcaption></figure>')

    sections = [("motion", "カメラの移動"), ("chapter", "章末の引き"), ("scenes", "場面ごとの引き"), ("map", "板の配置")]
    menu = "".join(f'<li><a href="#{key}"><span class="scene-marker" aria-hidden="true"></span>{label}</a></li>'
                   for key, label in sections)
    scene_figures = []
    for i, scene in enumerate(canvas["scenes"], 1):
        cards = "".join(figure(group["id"] + ".png", f'絵 {group["first"]}–{group["last"]}'
                              if group["first"] != group["last"] else f'絵 {group["first"]}') for group in scene["groups"])
        cards += figure(scene["id"] + ".png", "場面全体")
        scene_figures.append(f'<article><h3>{i}. {escape(scene["title"])}</h3><div class="stills">{cards}</div></article>')
    chapter = figure("chapter.png", "4場面を見渡す", "<p>章末は板に残したすべての絵を見渡します。</p>", lazy=False)
    board_map = figure("canvas-map.png", "板に残した絵の配置", "<p>題字から始まり、各場面は左から右へ、次の段へ進みます。</p>")
    return f"""<!doctype html>
<html lang="ja">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{header} | カメラの移動と引き</title>
<style>{css}
  header a,.evidence a{{color:#4338b8;font-size:.88rem}}
  main{{min-width:0}}
  section+section{{margin-top:32px}}
  section>h2{{margin-bottom:10px;font-size:clamp(1.15rem,2.4vw,1.55rem)}}
  .stills{{--columns:2;margin-top:0}}
  article h3{{margin-bottom:8px}}
  .video-proof{{background:#fff;border:1px solid var(--border);border-radius:12px;overflow:hidden}}
  video{{width:100%;display:block;aspect-ratio:16/9;background:#fffef8}}
  .video-proof .playback{{background:#242435;color:white;border-radius:0}}
  .evidence{{margin-top:24px}}
  @media(max-width:860px){{.toc{{display:block}}.toc ol{{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}}}
  @media(max-width:540px){{.stills{{--columns:1}}}}
</style>
<body>
<header>
  <h1>第3章　カメラの移動と引き</h1>
  <a href="index.html#chapter-extract-without-patterns">本編レビュー</a>
</header>
<div class="layout">
  <aside class="rail">
    <nav class="toc" aria-label="見本の目次"><h2>3. {header}</h2><ol>{menu}</ol></nav>
  </aside>
  <main>
    <section id="motion" aria-labelledby="motion-heading">
      <h2 id="motion-heading">カメラの移動</h2>
      <figure class="video-proof">
        <video id="preview" playsinline preload="metadata" poster="{assets}verb-triples.png" aria-label="第1場面のカメラ移動。音声なし">
          <source src="{assets}camera-path.mp4" type="video/mp4">
          <a href="{assets}camera-path.mp4">動画を開く</a>
        </video>
        <div class="playback" role="group" aria-label="再生の操作">
          <button type="button" id="play-preview" aria-controls="preview">再生</button>
          <input type="range" id="seek-preview" data-seek min="0" max="1" step="0.05" value="0" aria-label="再生位置">
          <span data-position id="preview-time">0:00</span>
        </div>
        <figcaption>第1場面「動詞でつなぐ組」の移動と引き。音声なし。</figcaption>
      </figure>
    </section>
    <section id="chapter"><h2>章末の引き</h2>{chapter}</section>
    <section id="scenes"><h2>場面ごとの引き</h2>{''.join(scene_figures)}</section>
    <section id="map"><h2>板の配置</h2>{board_map}</section>
    <p class="evidence"><a href="{assets}checks.json">検査結果を開く</a></p>
  </main>
</div>
<script>
  const video = document.getElementById('preview');
  const play = document.getElementById('play-preview');
  const seek = document.getElementById('seek-preview');
  const time = document.getElementById('preview-time');
  const clock = seconds => Number.isFinite(seconds)
    ? Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
    : '0:00';
  const updateTime = () => {{
    seek.value = video.currentTime;
    time.textContent = clock(video.currentTime) + ' / ' + clock(video.duration);
  }};
  play.addEventListener('click', () => video.paused ? video.play() : video.pause());
  video.addEventListener('play', () => {{ play.textContent = '一時停止'; }});
  video.addEventListener('pause', () => {{ play.textContent = '再生'; }});
  video.addEventListener('loadedmetadata', () => {{ seek.max = video.duration; updateTime(); }});
  video.addEventListener('timeupdate', updateTime);
  seek.addEventListener('input', () => {{ video.currentTime = Number(seek.value); }});
</script>
</body>
</html>
"""


if "--page-only" in sys.argv[3:]:
    manifest = json.loads((out / "checks.json").read_text())
    (out.parent / "ch3-canvas.html").write_text(review_page(manifest))
    raise SystemExit

proof = review / "ch3-storyboard-checks.json"
PAPER = (255, 254, 248)
INK = "#343d3c"
QUIET = "#74758d"
ACCENTS = ["#5147ba", "#167f8c", "#996621", "#68747c"]
HEADER_BOTTOM = 224
CAPTION_TOP = 980
font_path = subprocess.check_output(["fc-match", "-f", "%{file}", "sans:lang=ja"], text=True)


def font(size):
    return ImageFont.truetype(font_path, max(1, round(size)))

spec_path = here / "chapter-three-canvas.json"
spec = json.loads(spec_path.read_text())
label_widths = {"scene": {}, "chapter": {}}
for level, links, size in (("scene", [link for scene in spec["scenes"] for link in scene.get("links", [])], 83),
                           ("chapter", spec.get("chapterLinks", []), 185)):
    for link in links:
        label = link.get("label", link["phrase"])
        left, _, right, _ = font(size).getbbox(label)
        label_widths[level][label] = right - left
plan = json.loads(subprocess.check_output([
    "node", engine / "retained-canvas.cjs", spec_path, proof, here / "approved.json", "-",
], input=json.dumps(label_widths).encode()))
canvas, preview = plan["canvas"], plan["preview"]
WIDTH, HEIGHT = canvas["width"], canvas["height"]

full = {tile["id"]: Image.open(review / "ch3-stills" / (tile["id"] + ".png")).convert("RGB") for tile in canvas["tiles"]}
by_id = {tile["id"]: tile for tile in canvas["tiles"]}
ink, screen_headings = {}, {}
for key, artwork in full.items():
    image = artwork.copy()
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, CAPTION_TOP, WIDTH, HEIGHT), fill=PAPER)
    if by_id[key]["screenHeading"]:
        strip = artwork.crop((0, 0, WIDTH, HEADER_BOTTOM))
        # Transparent overlay using the approved heading pixels at their original screen position.
        paper = Image.new("RGB", strip.size, PAPER)
        mask = ImageChops.difference(strip, paper).convert("L").point(lambda value: 255 if value > 2 else 0)
        screen_headings[key] = (strip, mask, mask.getbbox())
        draw.rectangle((0, 0, WIDTH, HEADER_BOTTOM - 1), fill=PAPER)
    ink[key] = image

world_headings = []
for scene in canvas["scenes"]:
    image, mask, bounds = screen_headings[scene["headingTile"]]
    world_headings.append((scene, image.crop(bounds), mask.crop(bounds), (scene["x"] + 148, scene["artTop"] + 42)))


def rectangle_edges(left, top, right, bottom):
    return [(left, top, right, top + 2), (left, bottom - 2, right, bottom),
            (left, top, left + 2, bottom), (right - 2, top, right, bottom)]


def frame(camera, view=None, stop=None, map_view=False, heading=None, overlay=0, audit=None):
    scale = WIDTH / camera["w"]

    def project(x, y):
        return (round((x - camera["x"]) * scale), round((y - camera["y"]) * scale))

    if stop:
        return full[stop]
    image = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
    draw = ImageDraw.Draw(image)
    boxes = {}
    tile_border = (view or {}).get("border", 2)
    border_strength = min(1, max(0, (camera["w"] / WIDTH - 1.14) * 2))
    if view or map_view:
        border_strength = 1
    scene_indices = {scene["id"]: scene["index"] for scene in canvas["scenes"]}
    for tile in canvas["tiles"]:
        x, y = project(tile["x"], tile["y"])
        right, bottom = project(tile["x"] + tile["w"], tile["y"] + tile["h"])
        if right <= 0 or bottom <= 0 or x >= WIDTH or y >= HEIGHT:
            continue
        image.paste(ink[tile["id"]].resize((right - x, bottom - y), Image.Resampling.LANCZOS), (x, y))
        boxes[tile["id"]] = (x, y, right, bottom)
        if border_strength:
            accent = ACCENTS[scene_indices[tile["scene"]] % len(ACCENTS)] if map_view else "#aaaab4"
            rgb = tuple(int(accent[i:i + 2], 16) for i in (1, 3, 5))
            color = tuple(round(a + (b - a) * border_strength) for a, b in zip(PAPER, rgb))
            draw.rounded_rectangle((x, y, right - 1, bottom - 1), radius=max(3, round(17 * scale)),
                                   outline=color, width=tile_border)

    def stroke(points, color=INK, width=None):
        points = list(points)
        weight = width or max(2, round(7 * scale))
        draw.line(points, fill=color, width=weight, joint="curve")
        for x, y in (points[0], points[-1]):
            r = weight / 2
            draw.ellipse((x-r, y-r, x+r, y+r), fill=color)

    def in_view(box):
        l, t, r, b = box
        return 0 <= l < r <= WIDTH and 0 <= t < b <= HEIGHT

    wide = map_view or (view or {}).get("kind") == "chapter"
    enclosure_boxes = []
    if wide:
        for scene in canvas["scenes"]:
            area = scene["enclosure"]
            left, top = project(area["x"], area["y"])
            right, bottom = project(area["x"] + area["w"], area["y"] + area["h"])
            enclosure_boxes.append((left, top, right, bottom))
            draw.rounded_rectangle((left, top, right, bottom), radius=max(7, round(100 * scale)), outline=QUIET, width=2)
    # Tile links are reading details. The chapter-scale layer carries the scene bridges.
    links = canvas["chapterLinks"] if wide else canvas["sceneLinks"]
    drawn_lines = [edge for bounds in [*enclosure_boxes, *boxes.values()] for edge in rectangle_edges(*bounds)]
    label_boxes = []
    for link in links:
        if link["level"] == "scene" and not {link["from"], link["to"]} <= boxes.keys():
            continue
        x, y = project(*link["start"])
        end_x, end_y = project(*link["end"])
        dx, dy = end_x - x, end_y - y
        length = math.hypot(dx, dy)
        if length < 1:
            continue
        ux, uy = dx / length, dy / length
        wobble = 9 * scale
        stroke((x + dx*t - uy*wobble*math.sin(t*math.pi), y + dy*t + ux*wobble*math.sin(t*math.pi))
               for t in (i/26 for i in range(27)))
        angle = math.atan2(dy, dx) - math.atan2(wobble*math.pi, length)
        head = max(8, 42 * scale)
        stroke([(end_x - head*math.cos(angle+.49), end_y - head*math.sin(angle+.49)),
                (end_x, end_y),
                (end_x - head*math.cos(angle-.49), end_y - head*math.sin(angle-.49))])
        anchor = "mb" if dx else "lm"
        whole_link = link["level"] == "chapter"
        clearance = 33 if whole_link else max(9, 24 * scale)
        at = ((x + end_x) / 2, (y + end_y) / 2 - clearance) if dx else ((x + end_x) / 2 + clearance, (y + end_y) / 2)
        typeface = font((185 if whole_link else 83) * scale)
        label = link["label"]
        left, top, right, bottom = draw.textbbox(at, label, font=typeface, anchor=anchor)
        if audit is not None:
            if not in_view((left, top, right, bottom)) or any(
                left < r and right > l and top < b and bottom > t for l, t, r, b in boxes.values()
            ):
                raise ValueError(f'Arrow label leaves its corridor: {label}')
            audit["links"].append((link["level"], (left, top, right, bottom)))
        if whole_link:
            drawn_lines.append((min(x, end_x) - 2, min(y, end_y) - 6, max(x, end_x) + 2, max(y, end_y) + 6))
            label_boxes.append((label, (left, top, right, bottom)))
        draw.text(at, label, font=typeface, fill=INK, anchor=anchor)

    if audit is not None:
        audit["labelLinePx"] = json.loads(subprocess.check_output([
            "node", engine / "retained-canvas.cjs", "--check-label-clearance",
        ], input=json.dumps({"labels": label_boxes, "lines": drawn_lines}).encode())) if label_boxes else {}

    for scene, art, mask, (world_x, world_y) in world_headings:
        x, y = project(world_x, world_y)
        w, h = max(1, round(art.width * scale * 2.8)), max(1, round(art.height * scale * 2.8))
        if x >= WIDTH or y >= HEIGHT or x + w <= 0 or y + h <= 0:
            continue
        if audit is not None:
            if not in_view((x, y, x + w, y + h)):
                raise ValueError(f'Partial scene heading: {scene["id"]}')
            audit["headings"].append(scene["id"])
        image.paste(art.resize((w, h), Image.Resampling.LANCZOS), (x, y),
                    mask.resize((w, h), Image.Resampling.LANCZOS))
    if heading in screen_headings:
        strip, mask, _ = screen_headings[heading]
        image.paste(strip, (0, 0), mask.point(lambda value: round(value * overlay)))
    if map_view:
        for tile in canvas["tiles"]:
            l, t, _, _ = boxes[tile["id"]]
            color = ACCENTS[scene_indices[tile["scene"]] % len(ACCENTS)]
            draw.text((l + 7, t + 4), str(tile["index"] + 1), font=font(17), fill=color, anchor="lt")
        for scene in canvas["scenes"]:
            x, y = project(scene["enclosure"]["x"], scene["artTop"] + 85)
            color = ACCENTS[scene["index"] % len(ACCENTS)]
            draw.text((x - 12, y), str(scene["index"] + 1), font=font(18), fill=color, anchor="rm")
    if audit is not None:
        audit["boxes"] = boxes
    return image


# Inspect the projected pixels from the shared canvas renderer at every planned stop.
stops = {stop["id"]: stop for stop in json.loads(proof.read_text())["stops"]}
measurements = {}
views = {view["id"]: view for scene in canvas["scenes"] for view in [*scene["groups"], scene["block"]]}
views["chapter"] = canvas["chapter"]
for view in views.values():
    camera = view["camera"]
    bounds = []
    evidence = {"links": [], "headings": []}
    image = frame(camera, view=view, audit=evidence)
    scale = WIDTH / camera["w"]
    for tile_id in view["tiles"]:
        tile = by_id[tile_id]
        tile_scale = tile["w"] / WIDTH
        for mark in stops.get(tile_id, {}).get("textBounds", []):
            columns = [(tile["x"] + mark[edge] * tile_scale - camera["x"]) * scale for edge in ("left", "right")]
            rows = [(tile["y"] + mark[edge] * tile_scale - camera["y"]) * scale for edge in ("top", "bottom")]
            bounds.append((math.floor(columns[0]), math.floor(rows[0]), math.ceil(columns[1]), math.ceil(rows[1])))
    bounds.extend(box for level, box in evidence["links"] if level == "scene")
    gray = image.convert("L")
    dark = gray.point(lambda value: 255 if value < 178 else 0)
    artwork_mask = gray.point(lambda value: 255 if value < 150 else 0)
    boxes = [dark.crop(box).getbbox() for box in bounds]
    heights = [box[3] - box[1] if box else 0 for box in boxes]
    if not heights:
        # The title art has no word boxes in the storyboard proof.
        heights = [round(by_id[view["tiles"][0]]["minText"] * scale)]
    required_headings = ({view["scene"]} if view["kind"] == "scene"
                         else {scene["id"] for scene in canvas["scenes"]} if view["kind"] == "chapter" else None)
    if required_headings is not None and sorted(evidence["headings"]) != sorted(required_headings):
        raise ValueError(f'{view["id"]} needs one heading per scene block')
    border_runs, shape_sizes = [], []
    for left, top, right, bottom in evidence["boxes"].values():
        mid = (left + right) // 2
        border = image.getpixel((mid, top))
        run = next((i for i in range(8) if image.getpixel((mid, top + i)) != border), 8)
        border_runs.append(run if border != PAPER else 0)
        shape = artwork_mask.crop((left + 4, top + 4, right - 4, bottom - 4)).getbbox()
        shape_sizes.append((shape[2] - shape[0], shape[3] - shape[1]) if shape else (0, 0))
    minimum_shape = [min(size[axis] for size in shape_sizes) for axis in (0, 1)]
    if min(border_runs) < view["border"] or minimum_shape[0] < 18 or minimum_shape[1] < 12:
        raise ValueError(f'{view["id"]} has a faint or undersized overview tile: {minimum_shape}')
    chapter_labels = [dark.crop(box).getbbox() for level, box in evidence["links"] if level == "chapter"]
    if any(not box or box[3] - box[1] < canvas["minimum"] for box in chapter_labels):
        raise ValueError('Chapter arrow labels are below the readable minimum')
    measurements[view["id"]] = {"textPx": min(heights), "textWaived": view.get("textWaived", False),
                                "borderPx": min(border_runs), "minShapePx": minimum_shape,
                                "headings": evidence["headings"], "fill": view["fill"],
                                "chapterLabelClearancePx": evidence["labelLinePx"]}
    if not view.get("textWaived") and min(heights) < canvas["minimum"]:
        raise ValueError(f'{view["id"]} has text below {canvas["minimum"]} px: {min(heights)} px')
    image.save(out / (view["id"] + ".png"))
frame(canvas["map"], map_view=True).save(out / "canvas-map.png")

movie = out / "camera-path.mp4"
encoder = subprocess.Popen([
    "ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}",
    "-r", str(preview["fps"]), "-i", "-", "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "20",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(movie),
], stdin=subprocess.PIPE)
minimum_ink = 1
near_blank = longest_blank = 0
try:
    for i, shot in enumerate(preview["frames"]):
        image = frame(shot["camera"], view=views.get(shot.get("pullback")), stop=shot.get("stop"),
                      heading=shot.get("heading"), overlay=shot.get("overlay", 0))
        board = image.crop((0, 0, WIDTH, CAPTION_TOP)).convert("L")
        coverage = sum(board.histogram()[:150]) / (WIDTH * CAPTION_TOP)
        minimum_ink = min(minimum_ink, coverage)
        near_blank = near_blank + 1 if coverage < .0015 else 0
        longest_blank = max(longest_blank, near_blank)
        if longest_blank > preview["fps"] / 2:
            raise ValueError(f'Unexpected near-blank camera passage ending at frame {i}')
        encoder.stdin.write(image.tobytes())
finally:
    encoder.stdin.close()
    status = encoder.wait()
if status:
    raise SystemExit(status)
plan.pop("preview")
plan["measurements"] = measurements
plan["motion"]["lowestInkCoverage"] = minimum_ink
plan["motion"]["longestNearBlankSeconds"] = longest_blank / preview["fps"]
plan["motion"]["silent"] = True
(out / "checks.json").write_text(json.dumps(plan, ensure_ascii=False, indent=2) + "\n")
(out.parent / "ch3-canvas.html").write_text(review_page(plan))
print(json.dumps({"minimumText": measurements, **plan["motion"]}, ensure_ascii=False))
