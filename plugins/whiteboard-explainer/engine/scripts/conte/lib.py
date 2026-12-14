"""SVG primitives for an editable board sketch."""
import html

TEAL, ROSE, GOLD, INK, SUB, VIO = '#1a7f8a', '#c8553d', '#b8892a', '#181925', '#555663', '#5b52e0'
W, H = 1920, 1080

def t(x, y, s, size=44, color=INK, weight=700, anchor='middle'):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" font-weight="{weight}" text-anchor="{anchor}" dominant-baseline="middle">{html.escape(s)}</text>'

def box(x, y, w, h, color=TEAL, fill='none', sw=6):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="22" fill="{fill}" stroke="{color}" stroke-width="{sw}"/>'

def labelbox(cx, cy, w, h, lines, color=TEAL, sizes=None):
    out = [box(cx - w / 2, cy - h / 2, w, h, color)]
    sizes = sizes or [44] * len(lines)
    gap = 62
    y0 = cy - gap * (len(lines) - 1) / 2
    for i, (line, size) in enumerate(zip(lines, sizes)):
        col = line[1] if isinstance(line, tuple) else INK
        txt = line[0] if isinstance(line, tuple) else line
        out.append(t(cx, y0 + i * gap, txt, size, col))
    return ''.join(out)

def person(cx, cy, name=None, color=TEAL, r=34):
    s = (f'<circle cx="{cx}" cy="{cy - r}" r="{r}" fill="none" stroke="{color}" stroke-width="7"/>'
         f'<path d="M{cx - r * 1.6},{cy + r * 1.9} Q{cx - r * 1.6},{cy + r * 0.45} {cx},{cy + r * 0.45} Q{cx + r * 1.6},{cy + r * 0.45} {cx + r * 1.6},{cy + r * 1.9} Z" fill="none" stroke="{color}" stroke-width="7"/>')
    if name:
        s += t(cx, cy + r * 2.9, name, 42)
    return s

def doc(cx, cy, w=150, h=190, color=TEAL):
    x, y = cx - w / 2, cy - h / 2
    return (f'<path d="M{x},{y} h{w - 40} l40,40 v{h - 40} h{-w} Z" fill="none" stroke="{color}" stroke-width="6"/>'
            f'<path d="M{x + w - 40},{y} v40 h40" fill="none" stroke="{color}" stroke-width="6"/>')

def tile(cx, cy, mark, name, color=TEAL):
    return (box(cx - 60, cy - 90, 120, 120, color) + t(cx, cy - 30, mark, 40, color)
            + t(cx, cy + 70, name, 36))

def arrow(x1, y1, x2, y2, label=None, color=TEAL, above=True):
    import math
    ang = math.atan2(y2 - y1, x2 - x1)
    hx, hy = x2 - 30 * math.cos(ang), y2 - 30 * math.sin(ang)
    p1 = (hx + 16 * math.sin(ang), hy - 16 * math.cos(ang))
    p2 = (hx - 16 * math.sin(ang), hy + 16 * math.cos(ang))
    s = (f'<line x1="{x1}" y1="{y1}" x2="{hx}" y2="{hy}" stroke="{color}" stroke-width="6"/>'
         f'<polygon points="{x2},{y2} {p1[0]},{p1[1]} {p2[0]},{p2[1]}" fill="{color}"/>')
    if label:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        s += t(mx, my - 38 if above else my + 40, label, 34, color)
    return s

def bubble(cx, cy, w, h, text, color=VIO, size=38):
    return (box(cx - w / 2, cy - h / 2, w, h, color)
            + f'<polygon points="{cx - 30},{cy + h / 2 - 3} {cx + 10},{cy + h / 2 - 3} {cx - 40},{cy + h / 2 + 40}" fill="#fbfbf8" stroke="{color}" stroke-width="6"/>'
            + f'<line x1="{cx - 28}" y1="{cy + h / 2}" x2="{cx + 8}" y2="{cy + h / 2}" stroke="#fbfbf8" stroke-width="8"/>'
            + t(cx, cy, text, size, color))

def lock(cx, cy, color=ROSE):
    return (f'<path d="M{cx - 22},{cy - 8} v-22 a22,22 0 0 1 44,0 v22" fill="none" stroke="{color}" stroke-width="6"/>'
            f'<rect x="{cx - 34}" y="{cy - 10}" width="68" height="56" rx="8" fill="none" stroke="{color}" stroke-width="6"/>')

def db(cx, cy, label):
    return (f'<ellipse cx="{cx}" cy="{cy - 90}" rx="120" ry="34" fill="none" stroke="{TEAL}" stroke-width="6"/>'
            f'<path d="M{cx - 120},{cy - 90} v180 a120,34 0 0 0 240,0 v-180" fill="none" stroke="{TEAL}" stroke-width="6"/>'
            + t(cx, cy + 20, label, 44))


from html import escape


def label(text, x, y, size=44, color="#24343a"):
    return (f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" '
            f'text-anchor="middle" dominant-baseline="central">{escape(text)}</text>')


def icon(paths, x, y):
    shapes = ''.join(f'<path d="{escape(path, quote=True)}"/>' for path in paths)
    return (f'<g transform="translate({x} {y})" fill="none" stroke="#167f8c" '
            f'stroke-width="7" stroke-linecap="round" stroke-linejoin="round">{shapes}</g>')


def panel(scene_title, caption, paths, cards=None, icon_index=None):
    board = icon(paths, 480, 244) + label(caption["label"], 480, 342)
    if cards:
        board = arrow(394, 267, 561, 267, color=TEAL)
        for index, card in enumerate(cards):
            x = 235 if index == 0 else 725
            color = TEAL if index == 0 else VIO
            style = card.get("style")
            if style == "question":
                board += bubble(x, 242, 320, 198, card["title"], color, size=28)
                board += person(x - 108, 182, color=color, r=12)
            else:
                board += labelbox(x, 242, 320, 198, [], color)
                board += label(card["title"], x + 21, 188, 29)
                shapes = icon_index[card["icon"]]
                board += (f'<g transform="translate({x - 111} 188) scale(.4)">'
                          + icon(shapes, 0, 0) + '</g>')
                if style == "document":
                    board += doc(x + 114, 290, 36, 40, color)
            for line_index, line in enumerate(card["lines"]):
                board += t(x, 281 + 33 * line_index, line, 27, color)
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" '
            'role="img" font-family="system-ui, sans-serif">'
            '<rect width="960" height="540" rx="14" fill="#f6fbf7"/>'
            + label(scene_title, 480, 72, color="#b8892a")
            + board
            + label(caption["text"], 480, 490, size=22) + '</svg>')
