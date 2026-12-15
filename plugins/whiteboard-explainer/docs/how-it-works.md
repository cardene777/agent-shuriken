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

## Narration

Set `narration` on every caption in a Japanese chapter. The video and scene list display this exact line. A caption may set `speechInput` to an equivalent spelling to help synthesis. Sudachi checks its reading before Irodori-TTS runs. Kotoba Whisper transcribes each clip on MPS where available, and Sudachi compares its reading with the caption. After four seeds without a match, rendering stops and reports the caption and mismatched words.

Run `npm run voice:setup` once with local AivisSpeech running. Pass `--voice male` to `render` and `check:video` to select the male voice. The female voice is the default. `check:video -- --visual-only` checks drawings before audio exists. A narrated render always checks the audio. The timeline follows measured speech lengths, with short gaps between lines and scenes. The mix targets −16 LUFS and contains speech and silence.

## Privacy audit

Run `python3 tools/privacy-audit.py . /path/to/blocked-words.txt` from the plugin root. Put one case-insensitive literal per line in a private file outside the folder under audit. The command scans packaged file names and contents and reports a count without showing the blocked terms.
