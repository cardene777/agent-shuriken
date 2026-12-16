"""Render the retained-canvas proof using the already approved chapter artwork."""

from html import escape
import json
import math
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import quote

from PIL import Image, ImageDraw, ImageFont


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
    scene_figures = "".join(figure(group["id"] + ".png", group["title"]) for group in canvas["scenes"])
    chapter = figure("chapter.png", "4場面を見渡す", "<p>場面ごとの代表の絵を1枚ずつ見せます。</p>", lazy=False)
    board_map = figure("canvas-map.png", "板に残した絵の配置", "<p>色枠は場面の区別、点線は章末にカメラが映す範囲です。</p>")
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
    <section id="scenes"><h2>場面ごとの引き</h2><div class="stills">{scene_figures}</div></section>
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
plan = json.loads(subprocess.check_output([
    "node", engine / "retained-canvas.cjs", here / "chapter-three-canvas.json", proof, here / "approved.json",
]))
canvas, preview = plan["canvas"], plan["preview"]
WIDTH, HEIGHT = canvas["width"], canvas["height"]
PAPER = (255, 254, 248)
INK = "#343d3c"
QUIET = "#74758d"
accents = ["#5147ba", "#167f8c", "#996621", "#68747c"]
font_path = subprocess.check_output(["fc-match", "-f", "%{file}", "sans:lang=ja"], text=True)


def font(size):
    return ImageFont.truetype(font_path, max(1, round(size)))


full = {tile["id"]: Image.open(review / "ch3-stills" / (tile["id"] + ".png")).convert("RGB") for tile in canvas["tiles"]}
ink = {}
for key, artwork in full.items():
    image = artwork.copy()
    # Captions are viewport chrome. Keep the drawn headings on the world tile.
    ImageDraw.Draw(image).rectangle((0, 980, WIDTH, HEIGHT), fill=PAPER)
    ink[key] = image


def frame(camera, links=(), outlines=(), stop=None, map_view=False, link_labels=None):
    scale = WIDTH / camera["w"]

    def project(x, y):
        return (round((x - camera["x"]) * scale), round((y - camera["y"]) * scale))

    if stop:
        return full[stop]
    image = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
    draw = ImageDraw.Draw(image)
    boxes = {}
    for tile in canvas["tiles"]:
        x, y = project(tile["x"], tile["y"])
        right, bottom = project(tile["x"] + tile["w"], tile["y"] + tile["h"])
        if right <= 0 or bottom <= 0 or x >= WIDTH or y >= HEIGHT:
            continue
        image.paste(ink[tile["id"]].resize((right - x, bottom - y), Image.Resampling.LANCZOS), (x, y))
        boxes[tile["id"]] = (x, y, right, bottom)

    def stroke(points, color=INK, width=None):
        points = list(points)
        weight = width or max(2, round(7 * scale))
        draw.line(points, fill=color, width=weight, joint="curve")
        for x, y in (points[0], points[-1]):
            r = weight / 2
            draw.ellipse((x-r, y-r, x+r, y+r), fill=color)

    for link in links:
        x, y = project(*link["from"])
        end_x, end_y = project(*link["to"])
        dx, dy = end_x - x, end_y - y
        length = math.hypot(dx, dy)
        ux, uy = dx / length, dy / length
        # A shallow freehand arc, with a head symmetric about the end tangent.
        stroke((x + dx*t - uy*4*math.sin(t*math.pi), y + dy*t + ux*4*math.sin(t*math.pi))
               for t in (i/26 for i in range(27)))
        angle = math.atan2(dy, dx) - math.atan2(4*math.pi, length)
        head = 31 * scale
        stroke([(end_x - head*math.cos(angle+.49), end_y - head*math.sin(angle+.49)),
                (end_x, end_y),
                (end_x - head*math.cos(angle-.49), end_y - head*math.sin(angle-.49))])
        anchor = "mb" if abs(dx) > abs(dy) else "lm"
        lift = 21 if abs(dx) > 2 * abs(dy) else 24
        at = ((x + end_x) / 2, (y + end_y) / 2 - lift) if anchor == "mb" else ((x + end_x) / 2 + 15, (y + end_y) / 2)
        typeface = font(65 * scale)
        if link_labels is not None:
            left, top, right, bottom = draw.textbbox(at, link["verb"], font=typeface, anchor=anchor)
            if left < 0 or right > WIDTH or top < 0 or bottom > HEIGHT or any(
                left < r and right > l and top < b and bottom > t for l, t, r, b in boxes.values()
            ):
                raise ValueError(f'Arrow label leaves its corridor: {link["verb"]}')
            link_labels.append((left, top, right, bottom))
        draw.text(at, link["verb"], font=typeface, fill=INK, anchor=anchor)

    for group in outlines:
        left, top = project(group["x"], group["y"])
        right, bottom = project(group["x"] + group["w"], group["y"] + group["h"])
        w, h = right - left, bottom - top
        # Two rounded freehand strokes leave openings near opposite corners.
        for x, y, dx, dy, start in [(left, top, 1, 1, .28), (right, bottom, -1, -1, .29)]:
            points = [(x + dx * w * start, y + dy * 8), (x + dx * 33, y + dy * 4),
                      (x + dx * 12, y + dy * 12), (x + dx * 4, y + dy * 32),
                      (x + dx * 3, y + dy * h * .45), (x + dx * 7, y + dy * (h - 25)),
                      (x + dx * 22, y + dy * (h - 6)), (x + dx * w * .42, y + dy * h)]
            stroke(points, QUIET)

    if map_view:
        for i, scene in enumerate(canvas["scenes"]):
            members = [tile for tile in canvas["tiles"] if tile.get("scene") == scene["id"]]
            positions = [boxes[tile["id"]] for tile in members]
            x, y = min(a[0] for a in positions), min(a[1] for a in positions)
            draw.text((x, y - 10), f'{i + 1}  {scene["title"]}', font=font(22), fill=accents[i], anchor="lb")
            for ordinal, tile in enumerate(members, 1):
                l, t, r, b = boxes[tile["id"]]
                draw.rounded_rectangle((l + 1, t + 1, r - 1, b - 1), 6, outline=accents[i], width=2)
                draw.text((l + 7, b - 5), str(ordinal), font=font(15), fill=accents[i], anchor="lb")
        x, y = project(canvas["chapter"]["camera"]["x"], canvas["chapter"]["camera"]["y"])
        right, bottom = project(canvas["chapter"]["camera"]["x"] + canvas["chapter"]["camera"]["w"],
                                canvas["chapter"]["camera"]["y"] + canvas["chapter"]["camera"]["h"])
        for at in range(x, right, 12):
            draw.line((at, y, min(at+6, right), y), fill=INK, width=2)
            draw.line((at, bottom, min(at+6, right), bottom), fill=INK, width=2)
        for at in range(y, bottom, 12):
            draw.line((x, at, x, min(at+6, bottom)), fill=INK, width=2)
            draw.line((right, at, right, min(at+6, bottom)), fill=INK, width=2)
    return image


# Check the projected text in the artwork, including the new arrow labels.
stops = {stop["id"]: stop for stop in json.loads(proof.read_text())["stops"]}
by_id = {tile["id"]: tile for tile in canvas["tiles"]}
measurements = {}
for group in [*canvas["scenes"], canvas["chapter"]]:
    camera = group["camera"]
    bounds = []
    image = frame(camera, group["links"], group["enclosures"], link_labels=bounds)
    image.save(out / (group["id"] + ".png"))
    scale = WIDTH / camera["w"]
    for id in group["tiles"]:
        tile = by_id[id]
        for mark in stops[id]["textBounds"]:
            columns = [(tile["x"] + mark[edge] - camera["x"]) * scale for edge in ("left", "right")]
            rows = [(tile["y"] + mark[edge] - camera["y"]) * scale for edge in ("top", "bottom")]
            bounds.append((math.floor(columns[0]), math.floor(rows[0]), math.ceil(columns[1]), math.ceil(rows[1])))
    dark = image.convert("L").point(lambda value: 255 if value < 178 else 0)
    boxes = [dark.crop(box).getbbox() for box in bounds]
    heights = [box[3] - box[1] if box else 0 for box in boxes]
    measurements[group["id"]] = min(heights)
    if min(heights) < canvas["minimum"]:
        raise ValueError(f'{group["id"]} has glyphs below {canvas["minimum"]} px: {min(heights)} px')
frame(canvas["map"], map_view=True).save(out / "canvas-map.png")

movie = out / "camera-path.mp4"
encoder = subprocess.Popen([
    "ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}",
    "-r", str(preview["fps"]), "-i", "-", "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "20",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(movie),
], stdin=subprocess.PIPE)
minimum_ink = 1
try:
    for i, shot in enumerate(preview["frames"]):
        image = frame(shot["camera"], canvas["scenes"][0]["links"], stop=shot.get("stop"))
        board = image.crop((0, 0, WIDTH, 980)).convert("L").resize((240, 122))
        coverage = sum(board.histogram()[:180]) / (240 * 122)
        minimum_ink = min(minimum_ink, coverage)
        if coverage < .003:
            raise ValueError(f'Unexpected near-blank camera frame {i}: {coverage:.4f}')
        encoder.stdin.write(image.tobytes())
finally:
    encoder.stdin.close()
    status = encoder.wait()
if status:
    raise SystemExit(status)
plan.pop("preview")
plan["measuredTextPx"] = measurements
plan["motion"]["lowestInkCoverage"] = minimum_ink
plan["motion"]["silent"] = True
(out / "checks.json").write_text(json.dumps(plan, ensure_ascii=False, indent=2) + "\n")
(out.parent / "ch3-canvas.html").write_text(review_page(plan))
print(json.dumps({"minimumText": measurements, **plan["motion"]}, ensure_ascii=False))
