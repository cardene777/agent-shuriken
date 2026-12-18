"""Create and measure the chapter-three paper plan without invoking a renderer."""

import argparse
import html
import json
from pathlib import Path
from itertools import combinations
import subprocess

from PIL import Image, ImageDraw, ImageFont


HERE = Path(__file__).resolve().parent
ART = (96, 224, 1824, 980)
INK, PURPLE, PAPER = "#283330", "#5b52ad", "#fffef8"

# Each tuple names a board part, its short label, and an optional supporting line.
UNITS = [
    ("章の問い", "型を用意せずに、文書から名前とつながりを拾えるかを示す。",
     ("title", "opening"), [
        [("heading", "型を決めずに拾う", "")],
        [("pages", "文書", ""), ("verb", "動詞", ""), ("table", "分かっている事実", "")],
    ], "題と手がかりを同じ画面に置く。"),
    ("動詞から組を作る", "原文の2つの名前と、それを結ぶ動詞を1組にし、ほかの文にも同じ操作を使う。",
     ("verb-triples-1", "verb-triples-7"), [
        [("quote", "ピエール・キュリーはラジウムを発見した。", "")],
        [("person", "ピエール・キュリー", ""), ("verb", "発見した", ""), ("entity", "ラジウム", "")],
        [("paper", "TextRunner", "バンコたち　2007年"), ("paper", "ReVerb", "2011年"),
         ("tool", "CoreNLP", "試せるツール")],
    ], "文と取り出した組を近くに置き、論文とツールは下段で紹介する。"),
    ("言い回しで矢印が分かれる", "同じ意味の三つの動詞が別々の矢印になると、質問でどれを選ぶか決まらない。",
     ("split-relations-1", "split-relations-2"), [
        [("question", "どの矢印をたどる？", "")],
        [("verb", "発見した", ""), ("verb", "見つけた", ""), ("verb", "見いだした", "")],
    ], "三つの矢印と問いを同時に読める。"),
    ("事実の表から学ぶ例を集める", "事実の表にある名前で学習例を集めると、違う言い回しを学べる一方で、別の内容も混ざる。",
     ("learn-from-facts-1", "learn-from-facts-7"), [
        [("table", "ピエール・キュリー　発見した　ラジウム", "")],
        [("pages", "学ぶ例が集まる", ""), ("paper", "ミンツたち　2009年", "")],
        [("warning", "ラジウムについて講演した", "同じ名前でも別の内容")],
    ], "表と集め方、その例外を並べず上下に重ねて読める。"),
    ("組ごとの信頼度", "拾った組の信頼度を見て、残す組と確かめ直す組を分ける。",
     ("score-triples-1", "score-triples-6"), [
        [("person", "ピエール・キュリー", ""), ("entity", "ラジウム", "")],
        [("verb", "発見した　確か", ""), ("warning", "講演した　要確認", "")],
        [("paper", "NELL", "次の学びに使う"), ("paper", "Knowledge Vault", "読み方の結果を合わせる"),
         ("tool", "DeepDive", "信頼度を計算する")],
    ], "同じ二つの名前で判定の違いを比べ、実例は下段に置ける。"),
    ("別名を残したまま次へ", "組を集めても同じ人が別名で残ることを示し、次の章へつなぐ。",
     ("score-triples-7", "score-triples-8"), [
        [("person", "キュリー夫人", ""), ("question", "＝？", ""), ("person", "マリー・キュリー", "")],
        [("pages", "次の章　文を読むモデル", "")],
    ], "二つのノードが残る問題は、信頼度の判定とは別の説明としてここで見せる。"),
]


def sketch(rows, font_path, path):
    image = Image.new("RGB", (1920, 1080), PAPER)
    draw = ImageDraw.Draw(image)
    font = {role: ImageFont.truetype(font_path, size) for role, size in
            (("body", 67), ("note", 46))}
    for face in font.values():
        try:
            axes = face.get_variation_axes()
        except OSError:
            continue
        face.set_variation_by_axes([min(aj["maximum"], max(aj["minimum"], 560))
                                    if aj["name"] == b"Weight" else aj["default"] for aj in axes])
    measurements, groups = [], []

    def label(value, x, y, role="body", color=INK):
        bounds = draw.textbbox((x, y), value, font=font[role], anchor="mm")
        mask = font[role].getmask(value)
        ink_box = mask.getbbox()
        height = ink_box[3] - ink_box[1]
        measurements.append(height if role == "body" else None)
        assert height >= (48 if role == "body" else 34), (value, height)
        draw.text((x, y), value, font=font[role], fill=color, anchor="mm")
        return bounds

    def icon(kind, x, y, color):
        if kind == "person":
            draw.ellipse((x-25, y-37, x+25, y+13), outline=color, width=5)
            draw.arc((x-47, y+9, x+47, y+71), start=183, end=357, fill=color, width=5)
        elif kind in ("paper", "pages", "quote"):
            offsets = {"paper": (0,), "pages": (8, 0), "quote": (16, 8, 0)}
            for offset in offsets[kind]:
                draw.rectangle((x-59+offset, y-33-offset, x+59+offset, y+35-offset),
                               fill=PAPER, outline=color, width=5)
            for j in (-14, 4, 22):
                draw.line((x-36, y+j, x+29, y+j-2), fill=color, width=4)
        elif kind == "table":
            draw.rectangle((x-66, y-32, x+66, y+34), outline=color, width=5)
            draw.line((x-66, y, x+66, y), fill=color, width=4)
            for dx in (-22, 22):
                draw.line((x+dx, y-31, x+dx, y+32), fill=color, width=4)
        elif kind == "entity":
            draw.line((x-17, y-35, x+17, y-35, x+17, y-12, x+41, y+34, x-41, y+34,
                       x-17, y-12, x-17, y-35), fill=color, width=5, joint="curve")
        elif kind == "verb":
            draw.line((x-60, y+3, x+60, y-3), fill=color, width=5)
            draw.line((x+40, y-16, x+60, y-3, x+41, y+12), fill=color, width=5, joint="curve")
        elif kind == "warning":
            draw.line((x-22, y-22, x+22, y+20), fill=color, width=6)
            draw.line((x+19, y-20, x-23, y+24), fill=color, width=6)
        elif kind == "tool":
            draw.rounded_rectangle((x-54, y-28, x+54, y+21), radius=7, outline=color, width=5)
            draw.line((x, y+22, x, y+35), fill=color, width=5)
            draw.line((x-26, y+35, x+26, y+35), fill=color, width=5)

    for i, row in enumerate(rows):
        centers = {1: (960,), 2: (557, 1363), 3: (414, 960, 1506)}
        y = 341 + i*235 if len(rows) == 3 else 602 + (i - (len(rows)-1)/2)*295
        for x, (kind, title, note) in zip(centers[len(row)], row, strict=True):
            color = "#a63f23" if kind == "warning" else INK
            icon(kind, x, y-65, color)
            a = label(title, x, y+25, color=color)
            if kind in ("entity", "person"):
                draw.rounded_rectangle((a[0]-17, a[1]-9, a[2]+17, a[3]+9), radius=12, outline=color, width=4)
            b = label(note, x, y+98, "note", PURPLE) if note else a
            groups.append((min(x-69, a[0]-20, b[0]), y-112, max(x+69, a[2]+20, b[2]), max(a[3]+11, b[3])))

    left, top = min(g[0] for g in groups), min(g[1] for g in groups)
    right, bottom = max(g[2] for g in groups), max(g[3] for g in groups)
    gaps = [max(a[0]-b[2], b[0]-a[2], a[1]-b[3], b[1]-a[3])
            for a, b in combinations(groups, 2)]
    gap = min(gaps, default=999)
    width, height = right-left, bottom-top
    assert width <= ART[2]-ART[0] and height <= ART[3]-ART[1], (path, width, height)
    assert gap >= 48, (path, gap)
    centered = Image.new("RGB", image.size, PAPER)
    centered.paste(image.crop((int(left), int(top), int(right+1), int(bottom+1))),
                   (round((ART[0]+ART[2]-width)/2), round((ART[1]+ART[3]-height)/2)))
    centered.save(path, optimize=True)
    return {"width": width, "height": height,
            "body": min(v for v in measurements if v is not None), "gap": int(gap)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="local review directory")
    parser.add_argument("--font", required=True, help="Japanese outline font, e.g. Noto Sans JP")
    args = parser.parse_args()
    chapter = json.loads((HERE/"chapter-three.json").read_text())
    cues = dict(zip(("title", "opening"), chapter["openingCaptions"], strict=True))
    cues.update((line["id"], line["text"]) for scene in chapter["scenes"] for line in scene["captions"])
    images = args.output/"ch3-units"
    images.mkdir(parents=True, exist_ok=True)
    cards, proof, cue_order = [], [], []
    e = html.escape
    for number, (title, explanation, (first, last), rows, reason) in enumerate(UNITS, 1):
        ids = list(cues)[list(cues).index(first):list(cues).index(last)+1]
        cue_order.extend(ids)
        name = f"unit-{number}.png"
        fit = sketch(rows, args.font, images/name)
        proof.append({"cues": ids, "pages": 1, "fit": fit, "redraws": [], "pullback": []})
        cards.append(f"""<section><h2>{e(title)}</h2><p>{e(explanation)}</p>
          <a href="ch3-units/{name}"><img src="ch3-units/{name}" width="1920" height="1080" alt="{e(title)}の下絵"></a>
          <p class="fit">1ページに収まる　{fit['width']} × {fit['height']} px ／ 本文 {fit['body']} px以上
          ／ 部品間 {fit['gap']} px以上</p><p>{e(reason)} 描き直しと引きはなし。</p>
          <details><summary>対象字幕 {len(ids)}件</summary>
          <ol>{''.join('<li>'+e(cues[id])+'</li>' for id in ids)}</ol></details></section>""")
    assert cue_order == list(cues)
    data = {"expectedCues": list(cues), "units": proof, "chapterPullback": None}
    proof_path = images/"plan.json"
    proof_path.write_text(json.dumps(data, ensure_ascii=False, indent=2)+"\n")
    scripts = HERE.parents[1]/"engine"/"scripts"
    subprocess.run(["node", "-e", """
        const [scripts, ledger, plan] = process.argv.slice(1);
        const {verifyApprovals} = require(scripts + '/approved-proofs.cjs');
        const {planEvidence} = require(scripts + '/unit-plan.cjs');
        verifyApprovals(ledger, planEvidence(require(plan)), 'plan');
        """, str(scripts), str(HERE/"approved.json"), str(proof_path.resolve())], check=True)
    (args.output/"ch3-units.html").write_text('''<!doctype html><html lang="ja"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>第3章の説明計画</title>
    <style>
      *{box-sizing:border-box}body{margin:auto;max-width:1160px;padding:32px 20px;color:#181925;background:#f7f7f9;font:16px/1.55 system-ui,sans-serif}
      h1{margin:0;font-size:2rem}header p{max-width:64ch;margin:8px 0 24px}
      main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,430px),1fr));gap:18px}
      section{background:white;border:1px solid #e8e8e8;border-radius:14px;padding:18px}
      h2{margin:0;font-size:1.25rem}p{margin:8px 0}img{display:block;width:100%;height:auto;border-radius:8px;border:1px solid #e8e8e8}
      summary{cursor:pointer;color:#5045bb}li{margin:0 0 7px}.fit{font-weight:650;color:#514696}
    </style><header><h1>第3章　型を決めずに拾う</h1>
    <p>説明5つと冒頭。1920 × 1080の下絵で、描画領域1728 × 756 px、本文48 px以上、文献などの添え字34 px以上、部品間48 px以上を確認した。誤って集まる例は比較に残す。章末は別名の問いで止める。</p>
    </header><main>'''+''.join(cards)+"</main></html>\n")


if __name__ == "__main__":
    main()
