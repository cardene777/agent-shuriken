# How it works

## Project files

The scaffold copies the engine and creates `story.json` in a new directory. Every chapter and scene has a unique lowercase ID. A scene contains one or more captions. Each caption has a spoken line, a short board label, and an icon from `src/videos/whiteboard/board/icons.ts`.

Plan around one `question` and connect adjacent chapters through the same text in `flow.toNext` and `flow.fromPrevious`. Use `null` at the outer ends. In `follows` and `openingFollows`, give the earlier `line` ID and a `relation` of `answer`, `reason`, `consequence`, `contrast`, `next step`, or `example`. Use `question` for the first link, `<chapter-id>:opening` for an opening, and `<scene-id>-caption-1` for a scene's first line. Each example ID in `introduces` must occur in a later line's `uses`.

For a phrase pointing to the board, add `pointsTo` with the literal `phrase` and all of its `ink` group IDs. The video check requires every target fully drawn and visible at the first sound of the aligned phrase. For a counted reference to source documents, name one source group per document. Use `draws: true` only for an announcement of a drawing that finishes by the end of the line.

The board model turns each chapter into a 3840 × 2160 sheet with up to four scenes. A scene can specify two cards, each with an icon, title, and up to two short lines. Card styles include a question bubble, a folded document, and a marked result. A final caption with `"view": "whole"` pulls back to show the whole sheet and its overview strip.

For approved composed stops, `retained-canvas.cjs` places the title and caption tiles in a reading-order grid and frames every scene from those coordinates. It generates consecutive readable groups when a scene needs them. The checks cover order, gutter and enclosure clearance, caption-derived links, complete tiles at rest, and the length of blank travel. Canvas approvals use the `canvas` phase of the ledger, which also requires the existing still approvals.

Run `python3 examples/knowledge-graph/render-canvas-sample.py <review> <scratch>/ch3-canvas` from the plugin directory to build the chapter 3 sample. It reads the approved stills under `<review>` and uses Pillow, Fontconfig and FFmpeg to measure rendered text and camera frames. The review HTML is written next to the asset folder.

The model uses the pen strokes, camera, hold, wipe, and page turn primitives under `src/videos/whiteboard/`. The Remotion composition `whole-whiteboard` joins the sheets with a page turn. The render command takes its selected scene from the corresponding chapter timeline. Edit `src/boards.ts` when a scene needs a custom layout.

For a persistent sheet, the pen check verifies a single path per continuous mark and checks every frame for an uninterrupted drawing. Put an arrow and its label in the same ink group. When erasing a box, erase the connected arrow groups and their highlights too.
For a connected chapter, set `persistentSheet` in the story and board. Give `sourceDocuments` one drawing group per source document. The checks track the sheet's ink across camera moves, verify source lines and closed outlines, and inspect the centers, kind tags, and gaps of graph boxes. A chapter's `terms` can record each technical `word`, the caption `line` that introduces it, and an `explanation` quoted from before the word in that line.

For a group with a heading, set `after` on its content strokes to the underline stroke ID or the heading stroke ID. Board and video checks reject content that begins before that stroke is complete. They also reject a new text-bearing box when a previous box still needs its text. Use the box as the text mark's direct parent or set `nameOf` to the box ID.

## Outputs

| Command | Reads | Writes |
|---|---|---|
| `npm run storyboard` | Story | Offline storyboard at `out/storyboard.html` |
| `npm run picture-proof -- --chapter <chapter-id>` | Method introduction review | Remotion stills with captions and linked papers under `out/review/` |
| `npm run check:boards` | Story, timeline and stroke geometry | Diagnostics on the terminal |
| `npm run check:video` | Timeline and visible ink every 0.25 seconds | Caption and text overlap diagnostics on the terminal |
| `npm run stills` | Story, timeline, drawing code, existing stills | One PNG per selected caption under `out/review/stills/` and the shared `out/review/index.html` |
| `npm run scene-list` | Story and matching PNG paths | `out/review/index.html` |
| `npm run render -- --scene rule-pattern` | Story, timeline, drawing code | `out/video/rule-pattern.mp4` after the video check passes |

The still and video commands bundle locally and run a Chromium browser on the same machine. The first run can download the browser or render binaries via Remotion. Preview HTML uses relative image links and an inline chapter filter. It needs no server, package install, or network connection.

`python3 scripts/conte.py rule-pattern` writes editable SVG storyboard panels for that scene. `python3 scripts/subset-font.py /path/to/font.ttf` uses an existing FontTools installation with WOFF2 support to write a subset of a local font to `out/story-font.woff2`. The default board uses system fonts.

## Narration

In Japanese, use *tsūru* for software and services and *raiburari* for libraries in captions, narration, board labels, and credits. Reserve *dōgu* for physical implements. The story check flags software names followed by *to iu dōgu*. See the [Japanese wording guidance](how-it-works.ja.md).

Write natural Japanese with normal kanji in each caption's `narration`. The synthesizer uses that line. The video caption uses the caption's `text`. Follow the Japanese writing and speaking skills before drafting either one, then have a fresh reader identify unfamiliar words. Match board phrases to wording the narration says or explains. In the project's `scripts/voice-readings.json`, list unclear words and their replacements in `avoid`. Add a word or phrase and its intended kana to `expected`. A longer phrase takes precedence where context changes the pronunciation. Standalone *bun* is allowed when the phoneme check confirms *bun* in the audio. Keep its kanji in the first synthesis and retry in kana after a recurring misread. A clip that still reads *fumi* fails.

Sudachi identifies word boundaries and ambiguous readings before synthesis. Rendering names the line and stops for avoided words or unresolved readings. The existing `speak` table is read as `expected` when opening an older project. Older `speechInput` values are ignored during synthesis.

The local HuBERT recognizer compares phonemes across the whole line, then across segments split at silences if needed. Rendering tries up to four seeds with the original spelling. When the same word shows a recurring phoneme substitution, the renderer tries that word in kana and checks the resulting clip again. Add a confirmed kana spelling to `overrides` under the full affected line. A Latin name with an explicit `expected` reading or a word with an override can retry in kana when that word mismatches across all seeds. The report records each seed, `voiceInput`, expected and decoded phonemes, and which check passed. A remaining mismatch stops the render and names its line.

Run `npm run voice:setup` once with local AivisSpeech running to download the pinned Irodori-TTS v5 Small model, codec, SilentCipher watermark, and HuBERT phoneme model. The default female voice uses three reference clips generated with Rinne Eru Normal. Use `--voice male` with `render` and `check:video` for the three Shoujou Hakase Chat references and the male narration style caption. The [plugin notice](../NOTICE.md) credits Irodori-TTS (MIT), AivisSpeech, and the reference voices (ACML 1.0). The phoneme model is Apache 2.0. Add `--reuse-audio` to rerender a voice using the verified clips in its existing narration report. Follow the voice terms and distinguish the synthesized narration from official voice material.

Use `check:video -- --visual-only` to check drawings before audio exists. The timeline follows measured speech lengths and includes short gaps between lines and scenes. The mix targets −16 LUFS and contains speech and silence.

The opening line starts as the chapter title is drawn. Scene numbers appear beside headings in the review body. The sidebar shows the open chapter, with a number and period on its title and a playback marker beside each unnumbered scene. The video continues directly between the teaching drawings. The renderer records each voice's line bounds and aligns drawing and pointing phrases to phoneme onsets. A draw step's `at` can name one phrase or list one phrase per ink group. The schedule uses the same pen speed in both voices. The video check measures the encoded audio at −45 dBFS and allows 0.5 seconds of silence at the start or between lines and 0.8 seconds at scene changes.

Regenerate the scene list after rendering each voice. Its local player preloads both versions and switches on the voice button or `V`, including in full screen. It keeps the line and fraction, playback state, speed, and volume. The browser remembers the choice for all chapters in the page. The default is the female voice.

## Privacy audit

Run `python3 tools/privacy-audit.py . /path/to/blocked-words.txt` from the plugin root. Put one case-insensitive literal per line in a private file outside the folder under audit. The command scans packaged file names and contents and reports a count without showing the blocked terms.
