---
name: whiteboard-explainer
description: Build a hand-drawn whiteboard explainer with a storyboard, a caption-by-caption scene list, and optional per-scene or chapter video.
---

# Whiteboard Explainer

Talk to the user in the language they write in.

1. Before planning any board, follow the `structure` of the `explaining` skill. If `musubi` is available, run `musubi check` before reading and stop if it fails. Open `explaining` by name and read the file it names for `structure`. If it is absent, use one running example and the chapter order below.
2. From this skill, go up two directories to find `scaffold.mjs`. Run `node /path/to/scaffold.mjs ".context/<explainer>"`. Add `--example knowledge-graph` for a scene that turns three public teaching sentences into a graph. Use that same project folder for every scene and chapter.
3. In `story.json`, record the question the explainer answers and the handoff between chapters. After the numbered opening, ask a concrete question in the first teaching line. Show why the example cannot answer it yet, solve it, name the steps the viewer just saw, explain why they matter, and lead into the next chapter. Give each caption one spoken line, a short board label, and an icon. Record what earlier line each line follows, how it follows, and where any new example item is used again. Read the narration alone from beginning to end before drawing. Rewrite any jump or unused example. Explain why the result follows and let the pen show the drawing. Run `npm run storyboard` and settle the scene order using `out/storyboard.html`.
4. Run `pnpm install --ignore-scripts` from the project folder. Build one scene. Use shapes, nodes, arrows, highlights, and movement to show the mechanism on one connected sheet. Put explanations and first-use definitions in the captions. Draw only the example's source words, names, or short values. Follow the [board rules](../../docs/board-rules.md).
5. Run `npm run check:boards -- --chapter <chapter-id>`, then `npm run stills -- --scene <scene-id>`. Apply the [review skill](../whiteboard-review/SKILL.md) and show `.context/<explainer>/out/review/index.html` to the owner. Wait for approval of that scene before drawing the rest of its chapter.
6. After scene approval, draw the rest of that chapter and run `npm run stills -- --chapter <chapter-id>`. Each partial run keeps the other stills and refreshes the same page. Use the dropdown to switch among chapters with rendered scenes or show all of them. Wait for approval of the chapter before drawing other chapters. Run the same commands after changes and copy the whole `out/review/` folder to share the page with its stills.
7. Write a video only when the user asks for one. Run `npm run render -- --scene <scene-id>` or `npm run render -- --chapter <chapter-id>` from the project. Before writing an MP4 under `out/video/`, the command checks every ink entrance and samples the selected timeline every 0.25 seconds for readability. Run `npm run check:video` to run those checks by themselves.

Everything enters by being drawn. Schedule boxes, arrows, words, icons, and highlights with `draw` in the caption's reading order. Trace outlines, pull arrows from tail to head, and write words from left to right. Pan between drawings on the same sheet with `camera`. An existing highlighted word can move into a node whose outline is drawn. A `replace` step or an opacity change cannot introduce new ink.
Finish fading or moving outgoing text before introducing text in the same space. Keep erases between captions and at or below 0.5 seconds. Start drawing the next board within 0.3 seconds of the scene change or wait to show its caption until its ink is visible.
Open each chapter video by drawing the scene list's chapter number and title then erase within 0.5 seconds. Put its `point` in the opening caption. Keep underline overhang at or below 8% of the title width per side. For narrated chapters, set a natural `openingNarration` that says the number, title, and point. Draw each scene's number and title from the scene list before its first teaching drawing.
For custom animated strokes, put moving bounds in `markAt`, fades in `opacityAt`, and changes to pen progress in `progressAt` so rendering and the video check use the same state.
Annotate pointing phrases such as “this diagram” and “this document” with their ink groups using `pointsTo`. Finish those groups before speech starts. Use `narrateAfterDrawing` on a slide when its ink must be ready before its line. Mark a target `draws: true` only when the line announces that drawing.

For Japanese narration, write a natural line with normal kanji in `narration`. The video displays that line, and Irodori-TTS v5 Small receives the same wording. In [the reading table](../../engine/scripts/voice-readings.json), copied to `scripts/voice-readings.json`, `avoid` lists words to rephrase, such as standalone *bun* to *bunshou*. Use `expected` to specify the intended reading of an ambiguous word or longer phrase. Use `overrides` to record a confirmed kana spelling for a word in the full affected line.

Run `npm run voice:setup` with local AivisSpeech for the reference voices. Render with the default female voice or `--voice male`. The local phoneme recognizer checks the whole line and, if needed, clips split at silences. Rendering tries four seeds with the original spelling, then retries with kana for a word whose mismatch recurs. It stops and names any line that still differs. Run `npm run scene-list` after rendering both voices to show the switch.

Open each scene by showing the idea with the running example. Introduce the paper or implementation only after the viewer has seen what the idea does. Use a caption that ties the source to the action or result just shown. From that point on, keep the method name and year in a corner while the method is on the board. Use the publication year or the documented implementation year where available.
Record each chapter's references under `chapter.sources` in `story.json` and cite their IDs in `scene.sources`. Use the verified links from the project's source notes. Use `sourceCards` and `pinnedSources` from `src/videos/whiteboard/board/sourceCards.ts` in the drawing.
End each chapter with a short “Papers and implementations in this chapter” scene. Set `sourceSummary: true` and draw the chapter's references with `sourceTimeline`. Arrange papers by year above the implementation row. Include the paper name, authors, venue, and year on scene cards, in the timeline, and in the scene list links.

Use the scene list in `engine/templates/scene-list.html` as the review handout. Keep its contents sidebar, chapter dropdown, and language switch. Preserve the chapter and scene numbers from their positions in `story.json`, including on partial exports.

| Heading | Content immediately beneath it |
| --- | --- |
| Page title | The explainer's one-sentence `point`. |
| Numbered chapter | The chapter's one-sentence `point`, followed by its linked references. |
| Numbered scene | The scene's one-sentence `point`, followed by its stills. |
| Still start time | The full caption. Use scene-relative time. |

In Japanese, end points and captions with a Japanese full stop. Leave that mark and the Japanese comma out of headings. The stills use equal sizes, at most three columns, and open in a viewer with previous and next controls.

Draw only short labels of up to 12 full-width units. Write sentences in the caption and avoid repeating any on-board text of six or more characters in that caption. Keep teaching documents on the board as material declared in `story.example.material` and mark those strokes with `mark.material: true`. Use at most six text-bearing boxes and 96 full-width text units in a frame. Replace label-and-value rows and slash-separated strips with marks that show the relationship. Center the content in the area above the caption bar within 4% of its width and 3% of its height.

Fill at least 60% of either board dimension by zooming in on the group or enlarging the type. Keep the gaps short as you scale. Use `boxSeries` for boxes of the same role in a row or column. They share the width of the widest text plus padding and line up along a common center line. Align outside labels with their boxes and center text in the space beside a side icon. Keep panels within 1.5 times their content width plus 64 board pixels. Keep arrows between boxes at or below 1.15 times the wider box and gaps between connected columns within the arrow label width plus 64 board pixels. Draw at least 16 characters or 900 board pixels per second. Use a hold after drawing to cover the remaining speech.

- Good still. Three evenly aligned document cards hug the longest line in the stack, and the camera makes the stack fill most of the board height.
- Bad still. Three document cards step in and out at the edges, and their labels sit at different distances from the cards.
