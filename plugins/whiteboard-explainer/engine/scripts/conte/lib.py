"""SVG primitives for a quick board sketch."""
from html import escape


def label(text, x, y, size=44, color="#24343a"):
    return (f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" '
            f'text-anchor="middle" dominant-baseline="central">{escape(text)}</text>')


def icon(paths, x, y):
    shapes = ''.join(f'<path d="{escape(path, quote=True)}"/>' for path in paths)
    return (f'<g transform="translate({x} {y})" fill="none" stroke="#167f8c" '
            f'stroke-width="7" stroke-linecap="round" stroke-linejoin="round">{shapes}</g>')


def panel(scene_title, caption, paths):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" '
            'role="img" font-family="system-ui, sans-serif">'
            '<rect width="960" height="540" rx="14" fill="#f6fbf7"/>'
            + label(scene_title, 480, 72, color="#b8892a")
            + icon(paths, 480, 244) + label(caption["label"], 480, 342)
            + label(caption["text"], 480, 490, size=22) + '</svg>')
