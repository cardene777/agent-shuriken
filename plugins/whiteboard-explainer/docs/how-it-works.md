# How it works

## Authored explainers

The [intake workflow](intake.md) defines the public-topic and local-implementation modes. The still generator reads the chapter plans, artwork, narration and evidence, and writes drawings and one offline review page. The video generator reads the still approval, builds or reuses verified audio and its cue manifest, then renders and checks the chapter. The review page uses the same chapter template before and after delivery.

Initialize shared Node dependencies with `node setup-runtime.mjs <workspace>`. The renderer can use a compatible local Chromium or let Remotion fetch its browser and render binaries. The shared voice setup fetches the pinned runtime and weights and creates references over the local AivisSpeech connection. Synthesis and phoneme checks run locally. Render intermediates are removed on exit or at the next run if the process was interrupted. See the [third-party notices](../NOTICE.md).

## Scaffolded scene format

The scaffold copies the engine and creates `story.json` in a new directory. Every chapter and scene has a unique lowercase ID. A scene contains one or more captions. Each caption has a spoken line, a short board label, and an icon from `src/videos/whiteboard/board/icons.ts`.

Plan around one `question` and connect adjacent chapters through the same text in `flow.toNext` and `flow.fromPrevious`. Use `null` at the outer ends. In `follows` and `openingFollows`, give the earlier `line` ID and a `relation` of `answer`, `reason`, `consequence`, `contrast`, `next step`, or `example`. Use `question` for the first link, `<chapter-id>:opening` for an opening, and `<scene-id>-caption-1` for a scene's first line. Each example ID in `introduces` must occur in a later line's `uses`.

For a phrase pointing to the board, add `pointsTo` with the literal `phrase` and all of its `ink` group IDs. The video check requires every target fully drawn and visible at the first sound of the aligned phrase. For a counted reference to source documents, name one source group per document. Use `draws: true` only for an announcement of a drawing that finishes by the end of the line.

Plan each teaching unit on one 16:9 reading page. Measure whether everything fits and add only the continuation pages that the explanation needs. The board rules define when to wipe and when a unit earns a pull-back. The earlier renderer uses a 3840 × 2160 sheet and supports the historical `"view": "whole"` cue for existing exports.

The accumulating-board planner assigns each piece of ink a permanent position and a single drawing event. It checks which marks exist at each stop, whether a return revisits referenced ink, and whether a wider view is a narrated comparison or the chapter ending. A discard removes only its declared marks.

Run `node examples/knowledge-graph/render-continuous-board.mjs <project> <scratch>/ch3-board <still-approval-json>` from the plugin directory. The sample uses the approved chapter artwork parts and Remotion. It writes the stills, whole board, camera map and silent preview, and opens the rendered still measurements in the review page.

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

## Visual review records

The gate reads the chapter Markdown review log and, before video production and delivery, the owner's still decision in `approved.json`. Each chapter entry in `stillApprovals` has a `decision` of `approved` or `waived`, the approved still review `round`, and a short `evidence` description of the owner's decision. This record is local to the project. The gate neither sends media nor launches the reviewer. The production skill gives reviewers the local artifacts and records their results. See the [review points](review-points.md) and [owner feedback index](owner-feedback.md).

## Narration

In Japanese, use *tsūru* for software and services and *raiburari* for libraries in captions, narration, board labels, and credits. Reserve *dōgu* for physical implements. The story check flags software names followed by *to iu dōgu*. See the [Japanese wording guidance](how-it-works.ja.md).

Write natural Japanese with normal kanji in each caption's `narration`. The synthesizer uses that line. The video caption uses the caption's `text`. Follow the Japanese writing and speaking skills before drafting either one, then have a fresh reader identify unfamiliar words. Match board phrases to wording the narration says or explains. In the project's `scripts/voice-readings.json`, list unclear words and their replacements in `avoid`. Add a word or phrase and its intended kana to `expected`. A longer phrase takes precedence where context changes the pronunciation. Standalone *bun* is allowed when the phoneme check confirms *bun* in the audio. Keep its kanji in the first synthesis and retry in kana after a recurring misread. A clip that still reads *fumi* fails.

Sudachi identifies word boundaries and ambiguous readings before synthesis. Rendering names the line and stops for avoided words or unresolved readings. The existing `speak` table is read as `expected` when opening an older project. Older `speechInput` values are ignored during synthesis.

The local HuBERT recognizer compares phonemes across the whole line, then across segments split at silences if needed. Rendering tries up to four seeds with the original spelling. When the same word shows a recurring phoneme substitution, the renderer tries that word in kana and checks the resulting clip again. Add a confirmed kana spelling to `overrides` under the full affected line. A Latin name with an explicit `expected` reading or a word with an override can retry in kana when that word mismatches across all seeds. The report records each seed, `voiceInput`, expected and decoded phonemes, and which check passed. A remaining mismatch stops the render and names its line.

Run `npm run voice:setup` once with local AivisSpeech running to download the pinned Irodori-TTS v5 Small model, codec, SilentCipher watermark, and HuBERT phoneme model. The narration uses three synthetic Rinne Eru (Normal) references. See [NOTICE.md](../NOTICE.md) for attribution.

Use references from fictional voices that are not modeled on real people, or from speakers who have explicitly consented. Irodori-TTS requires consent for voice cloning, and ACML 1.0 prohibits impersonation.

To render with a local voice, pass `--voice <name>`. Use a name of up to 64 lowercase ASCII letters, digits, hyphens or underscores, starting with a letter or digit. Put the three WAVs and `voice.json` in `~/.local/share/whiteboard-explainer/voices/<name>`. `WHITEBOARD_VOICE_HOME` overrides the base directory. Set `"styleCaption"` to the delivery instructions and optionally set `"referenceClips"` to three WAV filenames in order. The filename defaults are `1.wav`, `3.wav` and `4.wav`. Keep profiles, reference clips, model weights and renders outside Git. The default voice remains `female`.

A named render appends `-<name>` to its MP4 filename. Use the same `--voice <name>` for `check:video` and for reuse of verified audio. The review generator offers alternate tracks when a local MP4 has a matching narration report and the same cue IDs and text as the default track. Switching tracks preserves the position within the current cue.

The retained-board and free-drawing renderers also accept `--voice <name>` and use that voice's verified narration report. Generate and inspect a separate free-drawing proof for each voice because the timing can differ. Keep local voice attribution in a local `NOTICE.md` alongside the outputs.

Use `check:video -- --visual-only` to check drawings before audio exists. The timeline follows measured speech lengths and includes short gaps between lines and scenes. The mix targets −16 LUFS and contains speech and silence.

The opening line starts as the chapter title is drawn. Scene numbers appear beside headings in the review body. The sidebar shows the open chapter, with a number and period on its title and a playback marker beside each unnumbered scene. The video continues directly between the teaching drawings. The renderer records the narration’s line bounds and aligns drawing and pointing phrases to phoneme onsets. A draw step's `at` can name one phrase or list one phrase per ink group. The schedule keeps the approved pen speed. The video check measures the encoded audio at −45 dBFS and allows 0.5 seconds of silence at the start or between lines and 0.8 seconds at scene changes.

Regenerate the scene list after rendering narration. It provides one player per chapter, with scene seeking and playback controls below the video.

## Privacy audit

Run `python3 tools/privacy-audit.py . /path/to/blocked-words.txt` from the plugin root. Put one case-insensitive literal per line in a private file outside the folder under audit. The command scans packaged file names and contents and reports a count without showing the blocked terms.
