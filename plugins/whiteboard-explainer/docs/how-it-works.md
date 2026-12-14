# How it works

## Project files

The scaffold copies the engine and creates `story.json` in a new directory. Every chapter and scene has a unique lowercase ID. A scene contains one or more captions. Each caption has a spoken line, a short board label, and an icon from `src/videos/whiteboard/board/icons.ts`.

The board model turns each chapter into a 3840 × 2160 sheet with up to four scenes. A scene can specify two cards, each with an icon, title, and up to two short lines. Card styles include a question bubble, a folded document, and a marked result. A final caption with `"view": "whole"` pulls back to show the whole sheet and its overview strip.

The model uses the pen strokes, camera, hold, wipe, and page turn primitives under `src/videos/whiteboard/`. The Remotion composition `whole-whiteboard` joins the sheets with a page turn. The render command takes its selected scene from the corresponding chapter timeline. Edit `src/boards.ts` when a scene needs a custom layout.

## Outputs

| Command | Reads | Writes |
|---|---|---|
| `npm run storyboard` | Story | Offline storyboard at `out/storyboard.html` |
| `npm run check:boards` | Story, timeline and stroke geometry | Diagnostics on the terminal |
| `npm run check:video` | Timeline and visible ink every 0.25 seconds | Caption and text overlap diagnostics on the terminal |
| `npm run stills` | Story, timeline, drawing code, existing stills | One PNG per selected caption under `out/review/stills/` and the shared `out/review/index.html` |
| `npm run scene-list` | Story and matching PNG paths | `out/review/index.html` |
| `npm run render -- --scene rule-pattern` | Story, timeline, drawing code | `out/video/rule-pattern.mp4` after the video check passes |

The still and video commands bundle locally and run a Chromium browser on the same machine. The first run can download the browser or render binaries via Remotion. Preview HTML uses relative image links and an inline chapter filter. It needs no server, package install, or network connection.

`python3 scripts/conte.py rule-pattern` writes editable SVG storyboard panels for that scene. `python3 scripts/subset-font.py /path/to/font.ttf` uses an existing FontTools installation with WOFF2 support to write a subset of a local font to `out/story-font.woff2`. The default board uses system fonts.

## Privacy audit

Run `python3 tools/privacy-audit.py . /path/to/blocked-words.txt` from the plugin root. Put one case-insensitive literal per line in a private file outside the folder under audit. The command scans packaged file names and contents and reports a count without showing the blocked terms.
