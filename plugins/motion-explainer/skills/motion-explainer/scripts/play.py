#!/usr/bin/env python3
"""Plays a page built by build.py on the virtual clock of record.py, the way the MP4 is made, and checks the
frames while they play.

Usage:
  play.py <page.html> [<frames-dir>]

Every sixth of a second it lists the boxes that overlap among the arrow labels, the things, the cast, the
bubble, and the chapter tabs, the labels that come within 7 pixels of an arrow, the arrows that run across a
thing, a cast member, the bubble, or the tabs they do not join, and the boxes that reach outside the frame. An
arrow the script marks with `overlap` is not counted, nor is its label. A label whose arrow went off but
that is still visible is reported as one that still shows. With <frames-dir>, it also saves the frame every
half second as frame-<ms>.png, 896 x 504 at the scale of the MP4, so the frames can be read by eye.

It prints one line per finding, `scene <n>  <a> x <b>  <from>-<to> s (<samples> samples)`, with the scene
and the seconds it was seen, then `findings: <count>`, each error the page threw as `page error: <message>`,
and `page errors: none` or `page errors: <count>`. The bubble standing over its speaker is not an overlap.

Unlike capture.py scenes, which jumps to the end of each scene, this plays every frame in order, so it sees
what a jump resets: an animation that holds a label after its scene, a bubble that slides, a fade that
crosses another.

Exit codes:
  0  no finding, and the page reported no error
  1  a finding or a page error, or the browser failed
  2  called wrongly

Uses only the Python standard library and the browser browser.py finds, writes only the frames and a
throwaway folder, which it removes, and connects to nothing.
"""

import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import browser  # noqa: E402
import record  # noqa: E402

USAGE = "usage: play.py <page.html> [<frames-dir>]"
EVERY_CHECK, EVERY_FRAME = 5, 15  # frames at 30 per second: a check every 1/6 s, a saved frame every 1/2 s

PROBE = r"""(() => {
  const cv = document.querySelector('#me-player .mx .cv'), c = cv.getBoundingClientRect(), k = c.width / 896;
  const box = e => { const r = e.getBoundingClientRect(); return { x: (r.left - c.left) / k, y: (r.top - c.top) / k, w: r.width / k, h: r.height / k }; };
  const seen = e => { let o = 1; for (let n = e; n && n !== cv; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o > 0.15; };
  const vis = e => !!e && !e.closest('[data-off]') && seen(e);
  const items = [], hits = [];
  const bub = cv.querySelector('.bubble'); if (vis(bub)) items.push(['bubble', box(bub)]);
  const tabs = cv.querySelector('.ttl sakuga-tabs'); if (vis(tabs)) items.push(['tabs', box(tabs)]);
  cv.querySelectorAll('.llabel').forEach(e => {
    if (vis(e)) items.push(['label ' + e.textContent, box(e), { label: true, meant: e.hasAttribute('data-overlap') }]);
    else if (e.hasAttribute('data-off') && seen(e)) hits.push('label ' + e.textContent + ' still shows after its arrow went off');
  });
  cv.querySelectorAll('.objs > .obj').forEach(e => vis(e) && items.push(['obj ' + e.dataset.object, box(e.firstElementChild), { id: e.dataset.object }]));
  cv.querySelectorAll('.actors > .actor').forEach(e => vis(e) && items.push(['actor ' + e.dataset.actor, box(e.querySelector('img')), { id: e.dataset.actor }]));
  const ov = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const [na, a, ma = {}] = items[i], [nb, b, mb = {}] = items[j];
    if (na === 'bubble' && nb.startsWith('actor ')) continue;
    if (ma.meant || mb.meant) continue;
    if (ov(a, b) > 6) hits.push(na + ' x ' + nb);
  }
  for (const [n, a] of items) if (a.x < -1 || a.y < -1 || a.x + a.w > 897 || a.y + a.h > 505) hits.push(n + ' outside the frame');
  // Each arrow is read as points along its line and around its head. A label stays 7 pixels clear of every
  // arrow, which is the outline of the line and a little room, and an arrow stays clear of the things, the
  // cast, the bubble, and the tabs it does not join. An arrow the script marks with overlap is not counted.
  const near = (p, b, r) => { const dx = Math.max(b.x - p[0], 0, p[0] - b.x - b.w), dy = Math.max(b.y - p[1], 0, p[1] - b.y - b.h); return dx * dx + dy * dy < r * r; };
  cv.querySelectorAll('.links .link').forEach(g => {
    if (!vis(g) || g.hasAttribute('data-overlap')) return;
    const pts = [];
    for (const [sel, n] of [['path.line', 40], ['path.head', 12]]) {
      const p = g.querySelector(sel), len = p.getTotalLength();
      for (let k = 0; k <= n; k++) { const q = p.getPointAtLength(len * k / n); pts.push([q.x, q.y]); }
    }
    const name = 'arrow ' + g.dataset.link;
    for (const [n, b, m = {}] of items) {
      if (m.meant || m.id === g.dataset.from || m.id === g.dataset.to) continue;
      if (pts.some(p => near(p, b, m.label ? 7 : 4))) hits.push(n + ' x ' + name);
    }
  });
  return { t: MX.now(), scene: Math.max(0, MX.SCENE_T.filter(s => s <= MX.now()).length - 1), hits };
})()"""


def play(page, frames_dir, exe, work):
    copy = os.path.join(work, "page.html")
    i = page.find("<head>")
    open(copy, "w", encoding="utf-8").write(page[:i + 6] + record.CLOCK + record.FRAME_CSS + page[i + 6:])
    profile = os.path.join(work, "profile")
    os.makedirs(profile)
    if frames_dir:
        os.makedirs(frames_dir, exist_ok=True)
    found = {}
    b = record.Browser(exe, profile)
    try:
        b.open("file://" + copy)
        for _ in range(5):
            b.evaluate("__advance(0)")
        end = b.evaluate("MX.END")
        step = 1000 / record.FPS
        for f in range(int((end + record.TAIL_MS) / step)):
            b.evaluate("__advance(%r)" % (0 if f == 0 else step))
            if f % EVERY_CHECK == 0:
                got = b.evaluate(PROBE)
                for h in got["hits"]:
                    found.setdefault((got["scene"], h), []).append(got["t"])
            if frames_dir and f % EVERY_FRAME == 0:
                open(os.path.join(frames_dir, "frame-%06d.png" % round(f * step)), "wb").write(b.frame())
        errors = b.evaluate("window.__errors") or []
    except RuntimeError as e:
        print("motion-explainer: %s" % e, file=sys.stderr)
        return 1
    finally:
        b.close()
    for (scene, h), ts in sorted(found.items()):
        print("scene %d  %s  %.1f-%.1f s (%d samples)" % (scene, h, ts[0] / 1000, ts[-1] / 1000, len(ts)))
    print("findings: %d" % len(found))
    for e in errors:
        print("page error: %s" % e)
    print("page errors: %s" % (len(errors) or "none"))
    return 1 if found or errors else 0


def main(argv):
    if len(argv) not in (1, 2) or not argv[0].lower().endswith(".html"):
        print(USAGE, file=sys.stderr)
        return 2
    exe = browser.find()
    if not exe:
        print("motion-explainer: no Chromium-based browser found; install Google Chrome or set %s" % browser.ENV, file=sys.stderr)
        return 1
    try:
        page = open(argv[0], encoding="utf-8").read()
    except OSError as e:
        print("motion-explainer: %s cannot be read: %s" % (argv[0], e.strerror), file=sys.stderr)
        return 1
    if page.find("<head>") < 0:
        print("motion-explainer: %s has no <head>" % argv[0], file=sys.stderr)
        return 1
    work = tempfile.mkdtemp(prefix="motion-explainer-play.")
    try:
        return play(page, argv[1] if len(argv) == 2 else None, exe, work)
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
