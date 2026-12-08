#!/usr/bin/env python3
"""Finish a guide page after dragon exports it.

Usage: finish.py <page.html> <outline.json>

The script rewrites the HTML in place. It draws a dragon figure marked by a `// still` comment before its
head line without controls, removes dragon's lists of page names and answers from topic maps, replaces the
overview route with one icon row per topic, and installs the CSS for those rows.
The installed style also centers the column of a topic page beside the menu on a wide screen, hides any token
carried in a still figure, and keeps the header's buttons on one row on a narrow screen.

The script refuses the page and leaves it byte for byte when a topic cannot be matched to an outline chapter,
a chapter has no known icon, a `// still` comment is outside a dragon fence, or a marked figure has no head
line. Every refusal is printed before the script returns.

Exit codes: 0 the page was finished, 1 the page was refused, 2 usage error (a missing file, unreadable JSON,
or missing templates/icons.json).
"""

import html
import json
import re
import sys
from pathlib import Path
from typing import NoReturn


HERE = Path(__file__).resolve().parent
ICONS = HERE.parent / "templates" / "icons.json"
UI = HERE.parent / "templates" / "ui.json"

DRAGON = re.compile(r'<pre class="dragon"(?P<attrs>[^>]*)>(?P<source>.*?)</pre>', re.S)
TOPIC_START = re.compile(r'<section class="pg-topic" id="(?P<id>[^"]+)" style="(?P<style>[^"]*)">')
FINISH_STYLE = """.pg-route{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px;max-width:880px}
.pg-route li{display:flex;align-items:center;gap:16px;border:1px solid var(--pg-hair);border-radius:16px;background:var(--pg-surf);padding:16px 20px;box-shadow:0 1px 2px #221e180d}
.pg-route-tile{flex:none;width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,var(--cc) 14%,var(--pg-surf));color:var(--c)}
.pg-route-tile svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.pg-route-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.pg-route-name{font-size:15px;font-weight:700;line-height:1.5;color:var(--pg-ink)}
.pg-route-lead{font-size:14px;line-height:1.7;color:var(--pg-ink2,var(--pg-ink))}
.pg-route-go{flex:none;display:inline-flex;align-items:center;gap:6px;border:1px solid color-mix(in srgb,var(--cc) 45%,transparent);border-radius:999px;padding:6px 16px;font-size:14px;font-weight:600;line-height:1.5;color:var(--c);background:color-mix(in srgb,var(--cc) 8%,var(--pg-surf));text-decoration:none}
.pg-route-go:hover{background:color-mix(in srgb,var(--cc) 18%,var(--pg-surf))}
.pg-route-go:focus-visible{outline:2px solid var(--pg-t-blue);outline-offset:2px}
@media (max-width:600px){.pg-route li{flex-wrap:wrap}.pg-route-text{flex-basis:calc(100% - 60px)}.pg-route-go{margin-left:auto}}
.dragon-still .dg-env,.dragon-still .dg-env-in,.dragon-still .dg-slot{display:none}
@media (max-width:860px){.pg-head{column-gap:8px}.pg-head .pg-head-title{flex:1 1 0;min-width:0}.pg-head .pg-theme{margin:0}}
.pg-split>.pg-top,.pg-split>.pg-overview,.pg-split>.pg-start,.pg-split>.pg-main{justify-self:center}"""


def usage(message: str) -> NoReturn:
    print("finish: " + message, file=sys.stderr)
    print("usage: finish.py <page.html> <outline.json>", file=sys.stderr)
    sys.exit(2)


def read_json(path: Path, label: str):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        usage("%s does not exist" % path)
    except (OSError, ValueError) as error:
        usage("cannot read %s: %s" % (label, error))


def visible(value: str) -> str:
    """Return collapsed visible text from a small HTML fragment."""
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", value)).split())


def chapter_name(value: object) -> str:
    return " ".join(str(value or "").replace("`", "").split())


def still_state(source: str):
    """Return whether the source is marked still and whether it has a head line."""
    marked = False
    for line in html.unescape(source).splitlines():
        line = line.strip()
        if not line or line.startswith("//"):
            if line == "// still":
                marked = True
            continue
        return marked, True
    return marked, False


def topic_parts(page: str):
    """Read topic ids, styles, names, and first lead paragraphs in page order."""
    starts = list(TOPIC_START.finditer(page))
    topics = []
    for index, start in enumerate(starts):
        end = starts[index + 1].start() if index + 1 < len(starts) else len(page)
        body = page[start.end():end]
        name = re.search(r'<h2 class="pg-topic-title">(.*?)</h2>', body, re.S)
        lead_box = re.search(
            r'<div class="pg-topic-lead"(?=[\s>])[^>]*>(.*?)</div>', body, re.S
        )
        lead = None
        if lead_box:
            paragraph = re.search(r"<p(?:\s[^>]*)?>(.*?)</p>", lead_box.group(1), re.S)
            if paragraph:
                lead = re.split(r"<br\b", paragraph.group(1), maxsplit=1, flags=re.I)[0]
        topics.append({
            "id": start.group("id"),
            "style": start.group("style"),
            "name_html": name.group(1) if name else "",
            "name": visible(name.group(1)) if name else start.group("id"),
            "lead": lead,
        })
    return topics


def nearest_id(page: str, position: int) -> str:
    found = None
    pattern = re.compile(r'<(?:section|h[1-6])\b[^>]*\bid="([^"]+)"[^>]*>', re.I)
    for match in pattern.finditer(page, 0, position):
        found = match.group(1)
    return found or "the page"


def stray_still_problems(page: str):
    masked = list(page)
    excluded = re.compile(
        r'<pre class="dragon"(?=[\s>])[^>]*>.*?</pre>|<script\b[^>]*>.*?</script>|<style\b[^>]*>.*?</style>|<code\b[^>]*>.*?</code>',
        re.I | re.S,
    )
    for match in excluded.finditer(page):
        for index in range(match.start(), match.end()):
            if masked[index] != "\n":
                masked[index] = " "
    text = "".join(masked)
    return [
        "// still is outside a dragon fence near %s; put the line inside the dragon fence before the head line"
        % nearest_id(page, match.start())
        for match in re.finditer(
            r"(?:\A|(?<=\n)|(?<=>))[^\S\r\n]*//[^\S\r\n]+still[^\S\r\n]*(?=<|\r?\n|\Z)",
            text,
        )
    ]


def first_sentence(fragment: str) -> str:
    text = visible(fragment)
    match = re.search(r"。|[.?!](?=\s|$)", text)
    return text[:match.end()] if match else text


def make_rows(topics, chapters, icons, words):
    by_name = {chapter_name(chapter.get("name")): chapter for chapter in chapters if isinstance(chapter, dict)}
    rows = []
    for topic in topics:
        chapter = by_name[topic["name"]]
        icon = icons[chapter["icon"]]
        label = words["row_label"].replace("{name}", topic["name"])
        lead = ""
        if topic["lead"] is not None:
            lead = '<span class="pg-route-lead">%s</span>' % html.escape(first_sentence(topic["lead"]))
        rows.append(
            '<li style="%s"><span class="pg-route-tile" aria-hidden="true"><svg viewBox="0 0 24 24">%s</svg></span>'
            '<div class="pg-route-text"><span class="pg-route-name">%s</span>%s</div>'
            '<a class="pg-route-go" href="#%s" title="%s" aria-label="%s">%s<span aria-hidden="true">→</span></a></li>'
            % (
                topic["style"], icon, topic["name_html"], lead, topic["id"],
                html.escape(label, quote=True), html.escape(label, quote=True), html.escape(words["row_open"]),
            )
        )
    return "".join(rows)


def replace_route(page: str, rows: str, words):
    overview = re.search(r'<section class="pg-overview"(?=[\s>]).*?</section>', page, re.S)
    if not overview:
        return page
    section = overview.group(0)
    route = re.search(r'<ol class="pg-route" aria-label="([^"]*)">.*?</ol>', section, re.S)
    if route:
        replacement = '<ol class="pg-route" aria-label="%s">%s</ol>' % (route.group(1), rows)
        section = section[:route.start()] + replacement + section[route.end():]
    else:
        replacement = '<ol class="pg-route" aria-label="%s">%s</ol>' % (
            html.escape(words["rows"], quote=True), rows,
        )
        text = re.search(r'<div class="pg-overview-text"(?=[\s>])[^>]*>.*?</div>', section, re.S)
        pager = re.search(r'<nav class="pg-pager"(?=[\s>])', section)
        if text:
            at = text.end()
        elif pager:
            at = pager.start()
        else:
            at = section.rfind("</section>")
        section = section[:at] + replacement + section[at:]
    return page[:overview.start()] + section + page[overview.end():]


def add_still_attributes(match: re.Match) -> str:
    marked, _ = still_state(match.group("source"))
    opening = match.group(0).split(">", 1)[0]
    if not marked or "data-still" in opening:
        return match.group(0)
    attrs = match.group("attrs")
    header = re.match(r'(\s+data-header(?:=(?:"[^"]*"|\'[^\']*\'|[^\s>]+))?)', attrs)
    at = header.end() if header else 0
    attrs = attrs[:at] + ' data-still data-palette="paper"' + attrs[at:]
    return '<pre class="dragon"%s>%s</pre>' % (attrs, match.group("source"))


def install_css(page: str) -> str:
    for selector in (".pg-route", ".pg-route li", ".pg-route li+li::before", ".pg-route a", ".pg-route a:hover"):
        page = re.sub(re.escape(selector) + r"\{[^{}]*\}", "", page)
    page = re.sub(
        r'<style id="mechanism-explainer-finish">.*?</style>(?:\r?\n)?', "", page, flags=re.S
    )
    style = '<style id="mechanism-explainer-finish">%s</style>\n' % FINISH_STYLE
    return page.replace("</head>", style + "</head>", 1)


def finish(page: str, outline, icons, ui):
    topics = topic_parts(page)
    chapters = outline.get("chapters", []) if isinstance(outline, dict) else []
    chapter_names = [chapter_name(c.get("name")) for c in chapters if isinstance(c, dict)]
    by_name = {chapter_name(c.get("name")): c for c in chapters if isinstance(c, dict)}
    problems = []
    for topic in topics:
        if topic["name"] not in by_name:
            problems.append(
                'topic "%s" has no outline chapter of the same name; outline chapters are %s'
                % (topic["name"], ", ".join(chapter_names) or "none")
            )
    for chapter in chapters:
        if not isinstance(chapter, dict):
            continue
        name = chapter_name(chapter.get("name")) or "<unnamed>"
        icon = chapter.get("icon")
        if not isinstance(icon, str) or not icon.strip():
            problems.append('chapter "%s" has no icon; give it an icon from templates/icons.json' % name)
        elif icon not in icons:
            problems.append('icon "%s" of chapter "%s" is not in templates/icons.json' % (icon, name))
    problems.extend(stray_still_problems(page))
    for number, figure in enumerate(DRAGON.finditer(page), 1):
        marked, has_head = still_state(figure.group("source"))
        if marked and not has_head:
            problems.append("marked dragon figure %d has no head line after // still" % number)
    if problems:
        return None, problems, (0, 0, 0)

    language = "ja" if re.search(r'<html\b[^>]*\blang="ja(?:-[^"]*)?"', page, re.I) else "en"
    words = ui[language]
    rows = make_rows(topics, chapters, icons, words)
    marked_count = sum(1 for figure in DRAGON.finditer(page) if still_state(figure.group("source"))[0])
    answer_count = len(re.findall(r'<ol class="pg-map-list"(?=[\s>])[^>]*>.*?</ol>', page, re.S))
    page = DRAGON.sub(add_still_attributes, page)
    page = re.sub(r'<ol class="pg-map-list"(?=[\s>])[^>]*>.*?</ol>', "", page, flags=re.S)
    page = replace_route(page, rows, words)
    page = install_css(page)
    return page, [], (marked_count, len(topics), answer_count)


def main(argv):
    if len(argv) != 2:
        usage("give one HTML page and one outline file")
    page_path = Path(argv[0])
    outline_path = Path(argv[1])
    try:
        page = page_path.read_text(encoding="utf-8")
    except FileNotFoundError:
        usage("%s does not exist" % page_path)
    except OSError as error:
        usage("cannot read %s: %s" % (page_path, error))
    outline = read_json(outline_path, str(outline_path))
    icons = read_json(ICONS, "templates/icons.json")
    ui = read_json(UI, "templates/ui.json")
    result, problems, counts = finish(page, outline, icons, ui)
    if problems:
        for problem in problems:
            print("finish: refused: " + problem, file=sys.stderr)
        print("finish: %d problems, the page was not changed" % len(problems), file=sys.stderr)
        return 1
    page_path.write_text(result, encoding="utf-8")
    still, rows, answers = counts
    print(
        "finish: finished %s (%d still figure%s, %d topic row%s, %d answer list%s removed)"
        % (page_path, still, "" if still == 1 else "s", rows, "" if rows == 1 else "s", answers, "" if answers == 1 else "s")
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
