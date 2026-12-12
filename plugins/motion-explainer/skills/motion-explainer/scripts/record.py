#!/usr/bin/env python3
"""Records a page built by build.py as an MP4 video, frame by frame on a virtual clock.

Usage:
  record.py <page.html> <out.mp4>
  record.py <page.html> <out.mp4> --scene <number-or-id> [--scale 0.5]

The MP4 is 1920 x 1080 at 30 frames per second and lasts the whole video and 0.7 seconds more. With
`--scene`, it records only the range computed from the embedded script and also saves `<out>-end.png`
at the last drawn frame. `--scale` scales both outputs and is intended to be 0.5 for a quick check. It shows
the stage only: the bar of steps and the pause badge are left out of it, while the page keeps them.
Every timer, animation frame, and CSS animation of the page follows one virtual clock that moves 1/30
of a second per frame, so a slow machine drops no frame.

The browser is the Chromium-based browser browser.py finds, driven over the DevTools protocol on a
pipe, and the frames go to the ffmpeg in MOTION_EXPLAINER_FFMPEG, else the ffmpeg on PATH, which
encodes them with libx264. It prints each error the page threw as `page error: <message>`, then
`page errors: <count>`. It runs on macOS and Linux.

Exit codes:
  0  wrote the MP4, and the page reported no error
  1  the page reported an error (the MP4 is still written), or the browser or ffmpeg failed
  2  called wrongly
  3  ffmpeg is missing; how to install it is printed, and nothing is written

Uses only the Python standard library, starts only the browser and the ffmpeg it finds, writes only
the MP4 and a throwaway folder, which it removes, and connects to nothing.
"""

import base64
import json
import math
import os
import select
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import browser  # noqa: E402
import scene_range  # noqa: E402

W, H = 896, 504
OUT_W, OUT_H, FPS = 1920, 1080, 30
TAIL_MS = 700
FFMPEG_ENV = "MOTION_EXPLAINER_FFMPEG"
USAGE = "usage: record.py <page.html> <out.mp4> [--scene <number-or-id>] [--scale 0.5]"

# Runs before the engine: records the errors of the page and puts its clock, timers, animation frames,
# and CSS animations on one virtual time that only window.__advance(ms) moves.
CLOCK = """<script>(() => {
  window.__errors = [];
  addEventListener('error', e => __errors.push(String(e.message || e)));
  addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));
  let now = 0, next = 1;
  const t0 = Date.now(), timers = new Map(), frames = new Map();
  performance.now = () => now;
  Date.now = () => t0 + now;
  window.setTimeout = (fn, ms = 0, ...a) => { const id = next++; timers.set(id, { at: now + Math.max(0, +ms || 0), fn, a }); return id; };
  window.clearTimeout = id => { timers.delete(id); };
  window.setInterval = (fn, ms = 0, ...a) => {
    const id = next++, every = Math.max(1, +ms || 1);
    const arm = () => timers.set(id, { at: now + every, fn: () => { arm(); fn(...a); }, a: [] });
    arm(); return id;
  };
  window.clearInterval = window.clearTimeout;
  window.requestAnimationFrame = fn => { const id = next++; frames.set(id, fn); return id; };
  window.cancelAnimationFrame = id => { frames.delete(id); };
  window.__advance = dt => {
    const end = now + dt;
    for (;;) {
      let pick = null;
      for (const [id, t] of timers) if (t.at <= end && (!pick || t.at < pick[1].at)) pick = [id, t];
      if (!pick) break;
      timers.delete(pick[0]); now = Math.max(now, pick[1].at);
      try { typeof pick[1].fn === 'function' && pick[1].fn(...pick[1].a); } catch (e) { __errors.push(String(e && e.message || e)); }
    }
    now = end;
    const due = [...frames.values()]; frames.clear();
    for (const fn of due) { try { fn(now); } catch (e) { __errors.push(String(e && e.message || e)); } }
    for (const a of document.getAnimations()) {
      if (a.__start === undefined) { a.__start = now - (a.currentTime || 0); a.pause(); }
      a.currentTime = Math.max(0, now - a.__start);
    }
    return now;
  };
})();</script>"""

# Shows only the stage, at its own size from the first layout, without the bar of steps or the pause badge.
FRAME_CSS = ("<style>html, body { margin: 0 !important; overflow: hidden !important; } .me { max-width: none !important; padding: 0 !important; }"
             " .me > :not(#me-player), #me-player > :not(.mx) { display: none !important; }"
             " #me-player > .mx { width: %dpx !important; max-width: none !important; margin: 0 !important; border-radius: 0 !important; box-shadow: none !important; }"
             " .mx .progress, .mx .pausebadge { display: none !important; }</style>" % W)


def find_ffmpeg():
    chosen = os.environ.get(FFMPEG_ENV)
    if chosen:
        return chosen if os.access(chosen, os.X_OK) else None
    return shutil.which("ffmpeg")


class Browser:
    """One headless browser spoken to over --remote-debugging-pipe: commands on fd 3, replies on fd 4."""

    def __init__(self, exe, profile, scale=1.0):
        import fcntl
        self.scale = scale
        to_r, self.to_w = os.pipe()
        self.from_r, from_w = os.pipe()
        # Lift the child's ends above 4 first, so placing them on 3 and 4 cannot overwrite one another.
        hi_r, hi_w = fcntl.fcntl(to_r, fcntl.F_DUPFD, 10), fcntl.fcntl(from_w, fcntl.F_DUPFD, 10)

        def wire():
            os.dup2(hi_r, 3)
            os.dup2(hi_w, 4)

        args = [exe, "--remote-debugging-pipe", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
                "--hide-scrollbars", "--mute-audio", "--user-data-dir=" + profile, "--window-size=%d,%d" % (W, H)]
        if "headless-shell" not in os.path.basename(exe):
            args.append("--headless=new")
        self.proc = subprocess.Popen(args + ["about:blank"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                     stderr=subprocess.DEVNULL, pass_fds=(3, 4), preexec_fn=wire)
        for fd in (to_r, from_w, hi_r, hi_w):
            os.close(fd)
        self.buf, self.next_id, self.session = bytearray(), 1, None

    def send(self, method, params=None, session=True, timeout=120):
        msg = {"id": self.next_id, "method": method, "params": params or {}}
        if session and self.session:
            msg["sessionId"] = self.session
        self.next_id += 1
        os.write(self.to_w, json.dumps(msg).encode() + b"\0")
        deadline = time.monotonic() + timeout
        while True:
            end = self.buf.find(b"\0")
            while end < 0:
                left = deadline - time.monotonic()
                if left <= 0 or not select.select([self.from_r], [], [], left)[0]:
                    raise RuntimeError("the browser did not answer %s within %d seconds" % (method, timeout))
                chunk = os.read(self.from_r, 1 << 20)
                if not chunk:
                    raise RuntimeError("the browser closed while answering %s" % method)
                self.buf += chunk
                end = self.buf.find(b"\0")
            reply = json.loads(bytes(self.buf[:end]))
            del self.buf[:end + 1]
            if reply.get("id") == msg["id"]:
                if "error" in reply:
                    raise RuntimeError("%s: %s" % (method, reply["error"].get("message", reply["error"])))
                return reply.get("result", {})

    def evaluate(self, expression, await_promise=False):
        got = self.send("Runtime.evaluate", {"expression": expression, "returnByValue": True, "awaitPromise": await_promise})
        if "exceptionDetails" in got:
            raise RuntimeError("the page threw while recording: %s" % got["exceptionDetails"].get("text", ""))
        return got.get("result", {}).get("value")

    def open(self, url):
        page = next((t for t in self.send("Target.getTargets", session=False)["targetInfos"] if t["type"] == "page"), None)
        target = page["targetId"] if page else self.send("Target.createTarget", {"url": "about:blank"}, session=False)["targetId"]
        self.session = self.send("Target.attachToTarget", {"targetId": target, "flatten": True}, session=False)["sessionId"]
        self.send("Emulation.setDeviceMetricsOverride", {"width": W, "height": H,
                  "deviceScaleFactor": OUT_W / W * self.scale, "mobile": False})
        self.send("Page.navigate", {"url": url})
        deadline = time.monotonic() + 60
        while not self.evaluate("document.readyState === 'complete' && !!window.MX && typeof window.__advance === 'function'"):
            if self.evaluate("document.readyState === 'complete' && !window.MX && (window.__errors || []).length > 0"):
                raise RuntimeError("the page did not start: %s" % self.evaluate("window.__errors[0]"))
            if time.monotonic() > deadline:
                raise RuntimeError("the page did not start; is it a page built by build.py?")
            time.sleep(0.05)
        self.evaluate("document.fonts ? document.fonts.ready.then(() => true) : true", await_promise=True)

    def frame(self):
        shot = self.send("Page.captureScreenshot", {"format": "png", "clip": {"x": 0, "y": 0, "width": W, "height": H, "scale": 1}})
        return base64.b64decode(shot["data"])

    def close(self):
        try:
            self.send("Browser.close", session=False, timeout=10)
        except (RuntimeError, OSError):
            pass
        try:
            self.proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        for fd in (self.to_w, self.from_r):
            try:
                os.close(fd)
            except OSError:
                pass


def record(page, out, ffmpeg, exe, work, selector=None, scale=1.0):
    copy = os.path.join(work, "page.html")
    i = page.find("<head>")
    open(copy, "w", encoding="utf-8").write(page[:i + 6] + CLOCK + FRAME_CSS + page[i + 6:])
    profile = os.path.join(work, "profile")
    os.makedirs(profile)
    part = os.path.join(work, "out.mp4")
    # ffmpeg's messages go into a file, so its pipe never fills up while frames go in.
    log = open(os.path.join(work, "ffmpeg.log"), "w+b")
    b = Browser(exe, profile, scale)
    ff = None
    try:
        b.open("file://" + copy)
        for _ in range(5):
            b.evaluate("__advance(0)")
        selected = scene_range.resolve(scene_range.script_from_page(page), selector) if selector else None
        start = selected["start"] if selected else 0
        end = selected["end"] if selected else b.evaluate("MX.END")
        duration = end - start
        step = 1000 / FPS
        total = math.ceil((duration + (0 if selected else TAIL_MS)) / step)
        ff = subprocess.Popen([ffmpeg, "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "png", "-i", "-",
                               "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium", "-movflags", "+faststart",
                               "-f", "mp4", part], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=log)
        sink = ff.stdin
        if sink is None:
            raise RuntimeError("ffmpeg did not open its input")
        started = time.monotonic()
        for f in range(total):
            if selected:
                b.evaluate("MX.seek(%r, false)" % min(end - 1, start + f * step))
            else:
                b.evaluate("__advance(%r)" % (0 if f == 0 else step))
            sink.write(b.frame())
            if f % 300 == 0 and f:
                print("frame %d of %d (%d s)" % (f, total, time.monotonic() - started), file=sys.stderr)
        still = None
        if selected:
            b.evaluate("MX.seek(%r, false)" % (selected["draw_end"] - 1))
            still = b.frame()
        errors = b.evaluate("window.__errors") or []
        sink.close()
    except (RuntimeError, OSError) as e:
        print("motion-explainer: %s" % e, file=sys.stderr)
        if ff:
            ff.kill()
        log.close()
        return 1
    finally:
        b.close()
    status = ff.wait()
    log.seek(0)
    why = log.read().decode("utf-8", "replace").strip()
    log.close()
    if status != 0 or not os.path.isfile(part):
        print("motion-explainer: ffmpeg failed: %s" % (why.splitlines()[-1] if why else "exit %d" % status), file=sys.stderr)
        return 1
    folder = os.path.dirname(os.path.abspath(out))
    os.makedirs(folder, exist_ok=True)
    shutil.move(part, out)
    out_width, out_height = round(OUT_W * scale), round(OUT_H * scale)
    print("saved %s: %d frames at %d fps, %.1f s, %d x %d" %
          (out, total, FPS, total / FPS, out_width, out_height))
    if selected and still is not None:
        still_path = os.path.splitext(out)[0] + "-end.png"
        with open(still_path, "wb") as still_file:
            still_file.write(still)
        print("saved %s at scene %d's last drawn frame" % (still_path, selected["number"]))
    for e in errors:
        print("page error: %s" % e)
    print("page errors: %d" % len(errors))
    return 1 if errors else 0


def main(argv):
    if len(argv) < 2 or not argv[1].lower().endswith(".mp4"):
        print(USAGE, file=sys.stderr)
        return 2
    page_path, out = argv[:2]
    selector, scale, rest = None, 1.0, argv[2:]
    while rest:
        if rest[0] == "--scene" and len(rest) > 1:
            selector, rest = rest[1], rest[2:]
        elif rest[0] == "--scale" and len(rest) > 1:
            try:
                scale = float(rest[1])
            except ValueError:
                scale = 0
            rest = rest[2:]
        else:
            print(USAGE, file=sys.stderr)
            return 2
    if not 0 < scale <= 1:
        print("motion-explainer: --scale must be above 0 and at most 1", file=sys.stderr)
        return 2
    try:
        page = open(page_path, encoding="utf-8").read()
    except OSError as e:
        print("motion-explainer: %s cannot be read: %s" % (page_path, e.strerror), file=sys.stderr)
        return 1
    if page.find("<head>") < 0:
        print("motion-explainer: %s has no <head>" % page_path, file=sys.stderr)
        return 1
    if selector:
        try:
            scene_range.resolve(scene_range.script_from_page(page), selector)
        except ValueError as error:
            print("motion-explainer: %s" % error, file=sys.stderr)
            return 1
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        print("motion-explainer: ffmpeg is missing; install ffmpeg (macOS: brew install ffmpeg; Debian or Ubuntu: sudo apt install ffmpeg)"
              " or set %s to an ffmpeg, then run record.py again" % FFMPEG_ENV, file=sys.stderr)
        return 3
    if os.name != "posix":
        print("motion-explainer: record.py runs on macOS and Linux", file=sys.stderr)
        return 1
    exe = browser.find()
    if not exe:
        print("motion-explainer: no Chromium-based browser found; install Google Chrome or set %s" % browser.ENV, file=sys.stderr)
        return 1
    work = tempfile.mkdtemp(prefix="motion-explainer-record.")
    try:
        try:
            return record(page, out, ffmpeg, exe, work, selector, scale)
        except ValueError as error:
            print("motion-explainer: %s" % error, file=sys.stderr)
            return 1
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
