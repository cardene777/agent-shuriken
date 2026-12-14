"""Check the scene list from a small script and a locally opened copy of its export."""

import json
from pathlib import Path
import re
import shutil
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import browser
import record


def make_fixture(path):
    script = json.loads(path.read_text(encoding="utf-8"))
    script["scenes"] = [script["scenes"][index] for index in (0, 1, 8)]
    script.pop("figures", None)
    first = script["scenes"][0]
    first["id"] = "opening-question"
    first["beats"].append({**first["beats"][-1], "text": 'Look up "A & B" <first>.'})
    path.write_text(json.dumps(script), encoding="utf-8")


PROBES = {
    "captions": """
        const captions = [...document.querySelectorAll('figcaption')].map(node => node.textContent.trim());
        check(captions.length === 4, 'expected four captions');
        check(captions[0] === 'A person asks the notes for the invoice cutoff day.', 'wrong first caption');
        check(captions[1] === 'Look up "A & B" <first>.', 'wrong second caption or escaped text lost');
        check(document.querySelector('article h3').textContent.includes('opening-question'), 'scene title missing');
        const figures = [...document.querySelectorAll('figure')];
        check(figures.length === 4 && figures.every(figure => {
          const [still, caption] = figure.children;
          return still.matches('img') && still.naturalWidth > 0 && caption.matches('figcaption');
        }), 'a still failed to load or lacks a caption below it');
        check(new Set(figures.map(figure => figure.querySelector('img').src)).size === 4, 'stills are reused');
    """,
    "chapters": """
        const select = document.querySelector('select');
        const visible = () => [...document.querySelectorAll('article')].filter(scene => scene.offsetHeight > 0);
        check(select.options.length === 2 && visible().length === 2, 'wrong default chapter');
        select.selectedIndex = 1;
        select.dispatchEvent(new Event('change'));
        check(visible().length === 1 &&
              visible()[0].closest('section').textContent.includes(select.selectedOptions[0].textContent),
              'wrong scenes after switching chapters');
    """,
    "offline": """
        const stills = [...document.images];
        check(stills.length === 4 && stills.every(img => {
          const src = img.getAttribute('src');
          return src && !/^([a-z]+:|[/]|\\.\\.\\/)/i.test(src) && img.naturalWidth > 0;
        }), 'a still does not load by a relative path');
        check(performance.getEntriesByType('resource').every(entry => entry.name.startsWith('file:')),
              'the copied page requested a non-local resource');
    """,
}


def probe(mode, page):
    html = page.read_text(encoding="utf-8")
    script = """<script>addEventListener('load', () => {
      const check = (ok, message) => { if (!ok) throw new Error(message); };
      try {
    """ + PROBES[mode] + """
        document.body.dataset.probe = 'pass';
      } catch (error) { document.body.dataset.probe = error.message; }
    });</script>"""
    copy = page.with_name("probe.html")
    copy.write_text(html.replace("</body>", script + "</body>"), encoding="utf-8")
    result = browser.run(copy.as_uri(), "1000x900", False, 1000, ["--dump-dom"])
    assert result and result.returncode == 0, "could not open the exported list"
    dom = result.stdout.decode()
    assert 'data-probe="pass"' in dom, next((line for line in dom.splitlines() if "data-probe=" in line), "probe did not run")


def check_colors(page, work):
    html = page.read_text(encoding="utf-8")
    # Browser.open uses these two globals to wait for the test page to finish loading.
    ready = "<script>window.MX = {}; window.__advance = () => {};</script>"
    copy = page.with_name("colors.html")
    copy.write_text(html.replace("</body>", ready + "</body>"), encoding="utf-8")
    client = record.Browser(browser.find(), str(work / "profile"), scale=1)
    try:
        client.open(copy.as_uri())
        colors = []
        for scheme in ("light", "dark"):
            client.send("Emulation.setEmulatedMedia", {
                "features": [{"name": "prefers-color-scheme", "value": scheme}],
            })
            background = client.evaluate("getComputedStyle(document.body).backgroundColor")
            colors.append(int(background.split("(", 1)[1].split(",", 1)[0]))
        assert colors[0] > 200 and colors[1] < 80, "colors do not follow the browser scheme"
    finally:
        client.close()


def main(mode, path):
    if mode == "fixture":
        make_fixture(path)
    elif mode == "skill":
        skill = path.read_text(encoding="utf-8")
        assert re.search(r"^## .*scene list.*\n[\s\S]*?scene_list\.py[\s\S]*?^## .*Write the MP4",
                         skill, re.M | re.I), "scene list step must precede the MP4 step"
    else:
        with tempfile.TemporaryDirectory() as folder:
            work = Path(folder) / "copied export"
            shutil.copytree(path.parent, work)
            copy = work / path.name
            probe(mode, copy)
            if mode == "chapters":
                check_colors(copy, Path(folder))


if __name__ == "__main__":
    main(sys.argv[1], Path(sys.argv[2]))
