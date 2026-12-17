# Review after each production step

Generate the output for one step, review it, fix the findings and review it again. Start the next step when every point passes. Where a reviewer without the generation context is available, give them the output and this checklist. Preserve their findings and the recheck evidence. Review one chapter at a time.

Keep a Markdown log at `review-log/<chapter>.md`. Use the columns Step, Round, Point, Finding, Fix and Result, in that order. Record a row for each checklist point, with `open` or `pass` in Result. Add a later round to close a finding. Name the check, measurement or reviewed output in the Fix column even when the first round passes. Before starting step N, run `node scripts/review-gate.cjs <log> N` from the scaffolded project. Use 6 before delivery. The gate checks the latest result for every required point and requires each previous step to be reviewed.

## 1. Narration

| Point | Review |
|---|---|
| `sources` | Compare every factual claim, year and author against public primary sources. Separate an illustrative example from a historical claim or a measured model result. Keep internal data out of the script. |
| `japanese` | Read aloud using the Japanese writing skill. Keep the language clear to a non-engineer. Introduce established field terms once and use them consistently. Use `node` for the graph entity and the established term for confidence. Run the terminology check against the narration and untimed review copy. |
| `continuity` | Compare names, terms, colors and characters with earlier chapters. Pick up the previous question, give each idea a reason to follow, and end with the next question. |
| `captions` | Read every line and compare captions with speech text. Measure captions with the shared one-line caption layout. Split overlong lines at sentence boundaries in the script. |

## 2. Parts and structure

| Point | Review |
|---|---|
| `breaks` | Start from the reviewed narration. Mark natural breaks and assign every cue once in spoken order. |
| `structure` | State each part's relationship in one or two lines. Review whether the composition shows that specific relationship. |
| `scope` | Review the plan for one free drawing per part. Give a large drawing space only when the explanation needs related elements together. Separate unrelated explanations. |

## 3. Drawings

| Point | Review |
|---|---|
| `artwork` | Inspect every rendered still and its contact sheet. Use the approved illustrated parts, hand-drawn strokes and palette. Check that related marks stay close, drawings remain legible and well occupied, and the chapter starts with just its numbered title. |
| `lettering` | Use the original Gothic font and check size and 4.5:1 contrast. Use a short heading that names the drawing. Check headings for Japanese commas and full stops. Use the opening question as the heading when the part answers it. Review for repeated headlines, unattached labels and natural wording. |
| `geometry` | Check actual painted bounds for collisions, orphan strokes, misplaced labels and compressed or stretched groups. Check arrow heads, endpoints, port spacing and natural curves. Use separate connected arrows for merges and splits. Compare both strokes of a red cross for length and aspect. Measure filled bullets at 40–50% of cap height and review their left alignment. Check every box for a bound arrow or leader. A heading, attached label, source document or structured list or pattern slot can stand without an arrow if its role is visible. Remove a boxed aside that has no relation to the drawing, or put its words in a nearby note or list. |
| `visual-reference` | Compare the rendered stills at reading size with approved chapters 1–3. Check the hierarchy, line weight, illustration quality, legibility and meaningful use of space. |

## 4. Motion and camera plan

| Point | Review |
|---|---|
| `camera` | Inspect intermediate and settled proof frames. Frame the finished ink with its heading on the whole 16:9 center, within 1.5% per axis. Clear the caption area by at least 24 px at 1920 × 1080. Keep one camera and the final ink positions throughout the drawing. Allow one reasoned pull-back before drawing additional ink that cannot fit. Use the outlined eraser between parts. |
| `ink-order` | Replay the stroke schedule. Start with the title alone, then erase it before the explanation. Finish the text before highlighting it. Draw markers, labels and annotations at their spoken phrases. Draw numbered, row, column and timeline items in reading order. Start a connector only when both true endpoint items exist. Check intermediate frames for stray stubs. |
| `speech-timing` | Use verified local narration. Check that explanatory ink starts within one second of each spoken line and that references mark the existing words. A section heading alone does not count. Match the 0.15 s marker and label window. Draw within speech, lift the pen in pauses and keep line gaps at or below 0.6 s. Audit every wipe and the closing hold. |

## 5. Rendered video

| Point | Review |
|---|---|
| `video-evidence` | Inspect decoded contact sheets sampled every two seconds for each voice and frames around markers, annotations, wipes and camera moves. Run the board, caption, fixed-camera, no-foreign-ink, silence, pen, end-frame and browser-safe delivery checks. |
| `both-voices` | Use local Irodori only. Use the approved fictional character references supplied by their authorized creators. Check phonemes, speech sync and identical caption wording in both voices. Keep references, weights and audio out of Git. |
| `regression` | Change only the affected part of an existing chapter. Run the full gate for every part and both voices. Compare untouched final frames to their pixel references and retain the prior passes. |
| `review-player` | Play each track from the review page, check the chapter and voice switches, and match video and cue files. Show one chapter at a time. Keep credits out of the player UI and record them in the local notice. |
