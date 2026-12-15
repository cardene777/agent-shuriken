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

Write natural Japanese with normal kanji in each caption's `narration`. The video and scene list display that line. In the project's `scripts/voice-readings.json`, add unclear words and the wording to use under `avoid`. Put a word or phrase and its kana under `speak`. The table gives *bunshou* in place of standalone *bun* and gives the voice the kana for *onaji hito*. A longer phrase can override a shorter reading where context changes the pronunciation.

Before synthesis, Sudachi checks token boundaries and looks for multiple readings in its core dictionary. An avoided word or unresolved reading stops the render with the word and line ID. Dictionary coverage and tokenization determine which alternatives the check can see. An existing `speechInput` must have the same reading and still passes through the table. If a misreading slips through, add the word with its intended reading or replace the wording, then rerender and listen again.

Kotoba Whisper compares the transcript for omissions or changed words, and rendering stops after four unsuccessful seeds. A separate local WavLM model decodes kana from the WAV. The narration report keeps `voiceInput`, expected kana, detected kana, and mismatches. The render lists lines for listening when WavLM differs or its weights are missing. Kotoba Whisper alone can miss a misreading when the two readings share the same written word.

Run `npm run voice:setup` once with local AivisSpeech running to download the pinned voice and recognition weights. Pass `--voice male` to `render` and `check:video` to select the male voice. The female voice is the default. `check:video -- --visual-only` checks drawings before audio exists. The timeline follows measured speech lengths, with short gaps between lines and scenes. The mix targets −16 LUFS and contains speech and silence.

## Privacy audit

Run `python3 tools/privacy-audit.py . /path/to/blocked-words.txt` from the plugin root. Put one case-insensitive literal per line in a private file outside the folder under audit. The command scans packaged file names and contents and reports a count without showing the blocked terms.
