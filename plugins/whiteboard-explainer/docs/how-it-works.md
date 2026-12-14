# How it works

## Project files

The scaffold copies the engine and creates `story.json` in a new directory. Every chapter and scene has a unique lowercase ID. A scene contains one or more captions. Each caption has a spoken line, a short board label, and an icon from `src/videos/whiteboard/board/icons.ts`.

The board model turns the captions into timed drawing instructions. It uses the pen strokes, camera, hold, wipe, and page turn primitives under `src/videos/whiteboard/`. Edit `src/boards.ts` when a scene needs a custom layout or a camera move.

## Outputs

| Command | Reads | Writes |
|---|---|---|
| `npm run storyboard` | Story | Offline storyboard at `out/storyboard.html` |
| `npm run check:boards` | Story, timeline and stroke geometry | Diagnostics on the terminal |
| `npm run stills` | Story, timeline, drawing code | One PNG per caption under `out/review/stills/` |
| `npm run scene-list` | Story and matching PNG paths | `out/review/index.html` |
| `npm run render -- --scene copy-the-number` | Story, timeline, drawing code | `out/video/copy-the-number.mp4` |

The still and video commands bundle locally and run a Chromium browser on the same machine. The first run can download the browser or render binaries via Remotion. Preview HTML uses relative image links and an inline chapter filter. It needs no server, package install, or network connection.

`python3 scripts/conte.py copy-the-number` writes editable SVG storyboard panels for that scene. `python3 scripts/subset-font.py /path/to/font.ttf` uses an existing FontTools installation with WOFF2 support to write a subset of a local font to `out/story-font.woff2`. The default board uses system fonts.

## Privacy audit

Run `python3 tools/privacy-audit.py . /path/to/blocked-words.txt` from the plugin root. Put one case-insensitive literal per line in a private file outside the folder under audit. The command scans packaged file names and contents and reports a count without showing the blocked terms.
