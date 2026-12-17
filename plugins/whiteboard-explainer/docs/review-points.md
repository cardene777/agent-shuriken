# Review after each production step

Work through one chapter at a time. Generate each step, review, fix and recheck it until all required points pass. The [owner feedback index](owner-feedback.md) traces individual decisions to this checklist.

In `review-log/<chapter>.md`, record Step, Round, Role, Point, Finding, Fix or Evidence, and Result. Use `generator`, `independent`, or `first-viewer` for the role and `open` or `pass` for the result. Steps 3 and 5 require both reviewers to pass in the current round. Both recheck the resulting artifact after a fix.
Before each step, run `node scripts/review-gate.cjs <log> <next-step>` in the scaffolded project. Use 5 before rendering or 6 before delivery, followed by `<approved.json> <chapter-id>`.

## 1. Narration

| Point | Review |
|---|---|
| <a id="sources"></a>`sources` | Compare every factual claim, year and author against public primary sources. Separate an illustrative example from a historical claim or a measured model result. Keep internal data out of the script. [OF-039](owner-feedback.md#of-039) [OF-081](owner-feedback.md#of-081) [OF-082](owner-feedback.md#of-082) |
| <a id="japanese"></a>`japanese` | Read aloud using the Japanese writing skill. Keep the language clear to a non-engineer. Introduce established field terms once and use them consistently. Use `node` for the graph entity and the established term for confidence. Run the terminology check against the narration and untimed review copy. [OF-079](owner-feedback.md#of-079) [OF-080](owner-feedback.md#of-080) |
| <a id="continuity"></a>`continuity` | Compare names, terms, colors and characters with earlier chapters. Pick up the previous question, give each idea a reason to follow, and end with the next question. [OF-083](owner-feedback.md#of-083) [OF-084](owner-feedback.md#of-084) |
| <a id="captions"></a>`captions` | Read every line and compare captions with speech text. Measure captions with the shared one-line caption layout. Split overlong lines at sentence boundaries in the script. [OF-032](owner-feedback.md#of-032) [OF-033](owner-feedback.md#of-033) [OF-034](owner-feedback.md#of-034) |

## 2. Parts and structure

| Point | Review |
|---|---|
| `breaks` | Start from the reviewed narration. Mark natural breaks and assign every cue once in spoken order. |
| <a id="structure"></a>`structure` | State each part's relationship in one or two lines. Review whether the composition shows that specific relationship. [OF-015](owner-feedback.md#of-015) [OF-058](owner-feedback.md#of-058) [OF-059](owner-feedback.md#of-059) [OF-063](owner-feedback.md#of-063) |
| <a id="scope"></a>`scope` | Review the plan for one free drawing per part. Give a large drawing space only when the explanation needs related elements together. Separate unrelated explanations. [OF-016](owner-feedback.md#of-016) [OF-017](owner-feedback.md#of-017) [OF-018](owner-feedback.md#of-018) [OF-021](owner-feedback.md#of-021) |

## 3. Drawings

| Point | Review |
|---|---|
| <a id="artwork"></a>`artwork` | Inspect every rendered still and its contact sheet. Use the approved illustrated parts, hand-drawn strokes and palette. Check that related marks stay close, drawings remain legible and well occupied, and the chapter starts with just its numbered title. [OF-012](owner-feedback.md#of-012) [OF-013](owner-feedback.md#of-013) [OF-014](owner-feedback.md#of-014) [OF-026](owner-feedback.md#of-026) [OF-035](owner-feedback.md#of-035) [OF-036](owner-feedback.md#of-036) [OF-037](owner-feedback.md#of-037) [OF-038](owner-feedback.md#of-038) [OF-044](owner-feedback.md#of-044) [OF-046](owner-feedback.md#of-046) [OF-062](owner-feedback.md#of-062) |
| <a id="lettering"></a>`lettering` | Use the original Gothic font and check size and 4.5:1 contrast. Use a short heading that names the drawing. Check headings for Japanese commas and full stops. Use the opening question as the heading when the part answers it. Review for repeated headlines, unattached labels and natural wording. [OF-028](owner-feedback.md#of-028) [OF-029](owner-feedback.md#of-029) [OF-030](owner-feedback.md#of-030) [OF-031](owner-feedback.md#of-031) [OF-040](owner-feedback.md#of-040) [OF-064](owner-feedback.md#of-064) |
| <a id="geometry"></a>`geometry` | Check actual painted bounds for collisions, orphan strokes, misplaced labels and compressed or stretched groups. Check arrow heads, endpoints, port spacing and natural curves. Use separate connected arrows for merges and splits. Compare both strokes of a red cross for length and aspect. Measure filled bullets at 40–50% of cap height and review their left alignment. Check every box for a bound arrow or leader. A heading, attached label, source document or structured list or pattern slot can stand without an arrow if its role is visible. Remove a boxed aside that has no relation to the drawing, or put its words in a nearby note or list. [OF-001](owner-feedback.md#of-001) [OF-011](owner-feedback.md#of-011) [OF-022](owner-feedback.md#of-022) [OF-041](owner-feedback.md#of-041) [OF-042](owner-feedback.md#of-042) [OF-043](owner-feedback.md#of-043) [OF-045](owner-feedback.md#of-045) [OF-047](owner-feedback.md#of-047) [OF-048](owner-feedback.md#of-048) [OF-051](owner-feedback.md#of-051) [OF-052](owner-feedback.md#of-052) [OF-053](owner-feedback.md#of-053) [OF-054](owner-feedback.md#of-054) [OF-055](owner-feedback.md#of-055) [OF-056](owner-feedback.md#of-056) [OF-057](owner-feedback.md#of-057) [OF-060](owner-feedback.md#of-060) [OF-061](owner-feedback.md#of-061) [OF-065](owner-feedback.md#of-065) [OF-066](owner-feedback.md#of-066) [OF-067](owner-feedback.md#of-067) |
| `visual-reference` | Compare the rendered stills at reading size with approved chapters 1–3. Check the hierarchy, line weight, illustration quality, legibility and meaningful use of space. |

## 4. Motion and camera plan

| Point | Review |
|---|---|
| <a id="camera"></a>`camera` | Inspect intermediate and settled proof frames. Frame the finished ink with its heading on the whole 16:9 center, within 1.5% per axis. Clear the caption area by at least 24 px at 1920 × 1080. Keep one camera and the final ink positions throughout the drawing. Allow one reasoned pull-back before drawing additional ink that cannot fit. Use the outlined eraser between parts. [OF-002](owner-feedback.md#of-002) [OF-003](owner-feedback.md#of-003) [OF-004](owner-feedback.md#of-004) [OF-005](owner-feedback.md#of-005) [OF-006](owner-feedback.md#of-006) [OF-007](owner-feedback.md#of-007) [OF-008](owner-feedback.md#of-008) [OF-009](owner-feedback.md#of-009) [OF-010](owner-feedback.md#of-010) [OF-019](owner-feedback.md#of-019) [OF-020](owner-feedback.md#of-020) |
| <a id="ink-order"></a>`ink-order` | Replay the stroke schedule. Start with the title alone, then erase it before the explanation. Finish the text before highlighting it. Draw markers, labels and annotations at their spoken phrases. Draw numbered, row, column and timeline items in reading order. Start a connector only when both true endpoint items exist. Check intermediate frames for stray stubs. [OF-024](owner-feedback.md#of-024) [OF-025](owner-feedback.md#of-025) [OF-027](owner-feedback.md#of-027) [OF-049](owner-feedback.md#of-049) [OF-050](owner-feedback.md#of-050) [OF-068](owner-feedback.md#of-068) [OF-069](owner-feedback.md#of-069) [OF-070](owner-feedback.md#of-070) [OF-071](owner-feedback.md#of-071) |
| <a id="speech-timing"></a>`speech-timing` | Use verified local narration. Check that explanatory ink starts within one second of each spoken line and that references mark the existing words. A section heading alone does not count. Match the 0.15 s marker and label window. Draw within speech, lift the pen in pauses and keep line gaps at or below 0.6 s. Audit every wipe and the closing hold. [OF-072](owner-feedback.md#of-072) [OF-073](owner-feedback.md#of-073) [OF-074](owner-feedback.md#of-074) [OF-075](owner-feedback.md#of-075) |

## 5. Rendered video

| Point | Review |
|---|---|
| <a id="video-evidence"></a>`video-evidence` | Inspect decoded contact sheets sampled every two seconds for each voice and frames around markers, annotations, wipes and camera moves. Run the board, caption, fixed-camera, no-foreign-ink, silence, pen, end-frame and browser-safe delivery checks. [OF-023](owner-feedback.md#of-023) [OF-076](owner-feedback.md#of-076) [OF-077](owner-feedback.md#of-077) [OF-078](owner-feedback.md#of-078) |
| <a id="both-voices"></a>`both-voices` | Use local Irodori only. Use the approved fictional character references supplied by their authorized creators. Check phonemes, speech sync and identical caption wording in both voices. Keep references, weights and audio out of Git. [OF-085](owner-feedback.md#of-085) [OF-086](owner-feedback.md#of-086) |
| <a id="regression"></a>`regression` | Change only the affected part of an existing chapter. Run the full gate for every part and both voices. Compare untouched final frames to their pixel references and retain the prior passes. [OF-091](owner-feedback.md#of-091) [OF-092](owner-feedback.md#of-092) [OF-093](owner-feedback.md#of-093) |
| <a id="review-player"></a>`review-player` | Play each track from the review page, check the chapter and voice switches, and match video and cue files. Show one chapter at a time. Keep credits out of the player UI and record them in the local notice. [OF-087](owner-feedback.md#of-087) [OF-088](owner-feedback.md#of-088) [OF-089](owner-feedback.md#of-089) [OF-090](owner-feedback.md#of-090) |

## First-viewer review and owner handoff

| Point | Review |
|---|---|
| <a id="independent"></a>`independent` | At steps 3 and 5, require a separate reviewer outside the generation team. Review every still, the two-second sheets from both videos, and exact key frames. Record their result under the role of the same name. [OF-094](owner-feedback.md#of-094) |
| <a id="first-viewer"></a>`first-viewer` | Start a different reviewer without inherited context. Give them only the stills or both rendered videos, their two-second contact sheets and key frames, and the owner feedback index. Withhold the script, plan and review log. Ask them to explain what they understood as a non-engineering CEO. Require drawing or time and reasons for confusing elements, imbalance, crowding, unreadable text, awkward headings, unclear connectors, spoken or drawing-only dead time, boring holds and chapter inconsistencies. Review every indexed item and mark each ID pass, open, or not applicable with a reason. [OF-095](owner-feedback.md#of-095) [OF-096](owner-feedback.md#of-096) |
| <a id="owner-handoff"></a>`owner-handoff` | Show the still page only when the required reviews have zero open findings. Record the owner's approval or explicit waiver for that chapter in `approved.json` under `stillApprovals` before rendering either video. Share the video only after the required reviews and delivery gate pass with zero open findings. [OF-097](owner-feedback.md#of-097) |
