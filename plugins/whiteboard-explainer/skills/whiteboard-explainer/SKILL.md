---
name: whiteboard-explainer
description: Build a hand-drawn whiteboard explainer with a storyboard, a caption-by-caption scene list, and optional per-scene or chapter video.
---

# Whiteboard Explainer

Use one shared Node installation (`WHITEBOARD_NODE_HOME`) and one shared voice installation
(`WHITEBOARD_VOICE_HOME`). Keep these outside the workspace. Reuse the existing runtime, model,
decoder, phoneme recognizer and references. Keep a local transcription model in the same voice
installation when pronunciation review needs it. Do not create a workspace-specific dependency copy.

Leave frames, temporary encodes, bundles and unused synthesis candidates in the job scratch directory
under `.context/whiteboard-tmp/`. The render commands clear it when they exit and remove abandoned
jobs when the next run starts. Inspect or clean this directory with
`node engine/scripts/scratch.mjs size <workspace>` or `node engine/scripts/scratch.mjs clean <workspace>`.
Preserve approved stills, final videos, chosen audio, cue records and review records.

Talk to the user in the language they write in.

## Choose the source

Before writing the script, look for earlier surveys, evaluations and decisions about the subject. Record what you searched, what each finding supports, and why any record was excluded. Resolve the [research inventory](../../docs/intake.md) before first-viewer review. Open the original paper or product report to verify its names, date, test and outcome. 調査や比較の記録は台本を書く前に探し、使い道か除外理由を記録します。

Put each evidence view directly after the mechanism it tests. Explain what should improve, what was compared, what the result supports and what remains difficult. Introduce the next method from that limitation. Read the narration straight through without the stills during both reviews. 手法のすぐ後に根拠を置き、次の手法が必要になる理由を前の手法の弱点から話します。独立役と初見役は静止画を見る前に台詞だけを続けて読みます。

Reuse a drawing of the actual mechanism. Put the short source tag in a consistent secondary position. Use proportional, zero-based bars for two quantities and a linear number line with marked zero for an interval. With qualitative evidence, draw the difference between the conditions. Review warnings for consecutive drawings that differ only in wording or coordinates. 比べる数は長さが比例する棒にします。推定の範囲は0を示した数直線に描きます。出典札は主役から離れた定位置にそろえ、同じ構成が続く警告を確かめます。

- For a topic, use `start-explainer.mjs topic "<theme>" <working-folder> <slug>`. Research public primary sources such as official documentation and papers. Cite the exact source and section beside the explanation that uses it.
- For a local implementation, use `start-explainer.mjs local <source-folder> <slug>`. Choose only the code and documentation needed to trace the mechanism. Use the local-source checks and record only relative references to those files. Keep production under the source folder’s Git-ignored `.context/`. List names and verbatim question or answer text to exclude in the local `privacy.json`. Check the narration, artwork and pointing text for these values and credential patterns before showing stills or generating audio. Keep secrets and company data out of the production and its review materials.

Use the same review stages for either entry. See [the two production routes](../../docs/intake.md) for the authored files and commands.

## Review every generation step

Work one chapter at a time. Generate, review and fix the narration, structure, drawings, motion plan and both rendered videos. Apply the [review points](../../docs/review-points.md) and the [owner feedback index](../../docs/owner-feedback.md). Record each round with its role in `review-log/<chapter>.md`. Pass `scripts/review-gate.cjs` before advancing.

Require independent and first-viewer reviews at steps 3 and 5. Start the first-viewer reviewer without inherited context. Give them only the stills or both videos, their decoded two-second contact sheets and key frames, and the owner feedback checklist. The reviewer watches as a non-engineer encountering the subject for the first time and returns time, perceived meaning and findings. Review every indexed item. Require a three-second first impression for every rendered still from the first viewer. Record its takeaway, reading entry, any remaining problem or a specific reason it passes, and its artwork hash in `review-log/chN-first-viewer.json`. Distinguish a disconnected warning or label from a real annotation. Test whether the heading preserves the main point and whether the evidence reads together. Keep the two roles separate from generation and from each other. If either reviewer cannot inspect the artifacts, leave their point open. After each repair, both review the resulting artifact in the current round. In a revision, give the first viewer the previous and new rendering of every edited drawing at the same scale. Keep the previous design when the new one makes the main point harder to read. Record the comparison and bind it to the previous image hash. Require every framed box to belong to a bound line or a drawn bracket or enclosure. Proximity by itself can only identify a short unboxed label.

Show only artifacts whose required reviews have zero open findings. Fix each substantive first-viewer finding or keep it open and ask the owner to decide whether to retain it. Earlier approval of the artwork does not resolve a later finding about what viewers understand. Show the reviewed stills to the owner before generating audio, motion proofs or video for either voice. Record the owner's approval for the reviewed chapter page and its digest in `approved.json`. Use the [handoff and delivery gates](../../docs/review-points.md#owner-handoff).

When the owner finds a defect, index it in both languages with its source, review point, and mechanical or named visual check. Add the missing check or review point before closing the finding. A new defect in an old result opens a new review round.

Share all chapters in the generated `review/index.html`, using the single template `engine/templates/scene-list.html` for still review and video delivery. Start on chapter one. Put the project title and chapter dropdown in the header. Keep the open chapter's contents sidebar, chapter heading and one-sentence point, then the player, then the stills grouped by section. Place verbatim narration and linked sources below each still and keep the shared enlarged viewer with previous and next. The overview and sources are choices in the same dropdown. Show language controls only when the series supports another language. During still review, leave out the player until videos exist.

Use the shared player for play, seek, elapsed time, speed, volume, voice and fullscreen. Use each track's recorded narration cues for sidebar seeking. On a voice change, keep the corresponding spoken position, playback speed and playing or paused state. Check keyboard navigation and seek behavior in a muted headless browser. The generated page check rejects missing controls and a second review template. Use `render-explainer-stills.mjs <workspace> --review-only` to update the page from existing assets.

At 1440 px, measure three equal-width still columns with 14 px gaps in the shared content area. Align images and equalize card height per row. When each section owns one still, place its numbered card beside the others in the same grid. Use the accent section numbers from the chapter and section indices. Measure every closed chapter choice at 1440 px and require its full title on one line. Keep the overview and sources unnumbered.

Compare revisions at the same display scale. During first-viewer review, ask which document or line each note points to, which words need emphasis, what the main illustration explains, and whether any connector looks forced.

Ask a first viewer to identify familiar subjects within three seconds, first with labels covered. Use a recognizable photographic frame for a still image and a screen with a play mark for video. Depict a person or a verification mark for a reviewer. Place equivalent illustrations at matching size above their labels. Put parallel arrow labels on the same side. Put a shared action label between the converging lines. Separate arrowheads when alternative routes return to the same subject.

Read one complete sentence per narration cue. Explain the mechanism and its reason directly. Use a number only when its value and unit add to the explanation and agree across speech and artwork. Describe synchronization before defining export or another subsequent operation. Use verb phrases for recap arrows. Record preferred terminology and disallowed alternatives, then check the titles, headings, speech and board labels together.

Write counted quantities in the narration with Arabic digits followed by the counter, including sheets and items. Check counts anywhere in a cue. Preserve the spelling of established words and names.

Use one teaching heading, centered at a fixed screen height in the approved 64 px type. Keep ordinary body text at or below that size. Center the drawing in both axes of the area below the heading and above the caption clearance. Only a declared pull-back may move the heading. Point narration markers at board content, never at a heading. Draw an illustration only when its subject and purpose are immediately apparent. Use the established depiction for a named person and verify its identity and gender against the explanation. Keep the chapter opening as the title alone.

Before showing a previous version, show the current still by itself for the three-second first glance. Record whether the heading is readable, whether the drawing reads as a centered group, and what the illustration represents and contributes. Record why no illustration is needed when the diagram stands on its own. A better comparison cannot turn an unsuccessful standalone reading into a pass. Keep Japanese example sentences as continuous text when they have no styled spans. Sample brackets and leaders against text bounds.

At review size, have the first viewer identify where a pictured route starts, passes through and ends. Show complete endpoints and continuous links into each intermediate stop. Match the scale of illustrations that serve parallel roles. Remove any grouping bracket whose purpose is unclear. When the bracket explains a grouping, label the relationship and visibly bind its branches to the members' box edges or drawing outlines.

Connect facing box sides at their centers. Use a horizontal or vertical line or a single curve with no reversal. Keep arrowhead clearance and attach statements of missing evidence to their own document with a visible leader. Mark the words the narration is explaining at their spoken phrase.
When several distinct relations connect the same two items, use symmetric lanes at least 20 drawing px apart around the facing edge centers. Give each shaft its own arrowhead.

## Draw the explanation first

1. Start with the narration. Read the sentences aloud in order. Follow the `connecting` reference of the `japanese-writing` skill. Name the cause, contrast, example or next action where the connection would otherwise be implicit. Explain the cause before giving its result. Use a conjunction where it helps and a reference back to the preceding idea where it is clear. Give a first viewer the spoken lines alone and record their answer about why the conclusion follows before setting the structure.
2. Split it at natural breaks in the explanation.
3. State each part's structure in one or two lines. Name what relates to what and how it changes.
4. Make one free whiteboard drawing per part at its natural size and aspect ratio. Give branches and other relationships room when they must be seen together. Keep a simple idea small. Put unrelated material in its own drawing and review each drawing with its narration and structure.
5. End each chapter with a short recap on its own page. Reuse the preceding drawings' subjects and labels to trace what the viewer has just learned. Identify those pages in the plan and run the recap check. Ask the first viewer what the recap helped them remember.
6. Plan the camera after the drawings are approved. Frame the completed drawing on one screen whenever its lettering remains readable.

Use the field's established terms in narration and on the board. Explain each term once in plain language at its first use. Record each term, its defining phrase and cue in `terms.json`, along with any shape words being replaced. Check narration in chapter order for first use and reject the listed shape words. Keep standalone review copy in the words a viewer knows before pressing play. Timed transcripts can use terms in their spoken order. For example, introduce a name in a frame as a node and then call it a node.

Open with the shared chapter number, title and underline alone. Erase that card with the outlined eraser before the first content caption. Between separate illustrations, erase with that same tool and begin the next drawing in place.

Compose the finished part with its heading before the first stroke. Draw every item at its final location and hold that camera through the entire drawing, including pauses between cues. The only exception is one recorded pull-back when the current frame cannot contain the new ink. Pull back before drawing it. Center completed teaching artwork within 1.5% of each axis of the area below its heading. Center the opening card on the whole 16:9 frame. Keep ink at least 24 px above the subtitle band and board text at least 32 px at 1920×1080. Check all settled frames for drift and subtitle clearance. Intermediate ink can be asymmetrical as the drawing grows.

Let narration set the drawing time. Start and finish the pen work inside the spoken line, and lift the pen during a detectable pause. Fit the work by speeding up only as needed within the readable limit. When it still does not fit, distribute it over related spoken lines within the same part. Keep gaps between lines at 0.6 seconds or less. Wipe during that gap or under the start of the next line. Keep a completed closing drawing visible while the voice is still speaking and through the last second. Reuse verified speech samples and shorten only quiet spans. In the default video check, reject pen or eraser movement in any decoded silent span of 0.8 seconds or longer and reject silence over one second outside the opening title and last second.

Start a relevant stroke, label or marker within one second of the onset of each spoken line. When a line refers to existing lettering, mark those words as the matching phrase is spoken. A section heading by itself does not cover an explanation. Audit all lines in both voices, using verified speech onsets.

Before speech synthesis, audit every cue against the drawing plan. If an approved drawing has no new ink for a line, declare the existing elements and why that line refers to them. Temporarily deepen their ink while they are being discussed, then restore it without moving the camera. If the line changes subject or contrasts an absent method with a benchmark on the board, declare a matching phrase and use its verified speech interval. Check that every target already exists, that the emphasis appears within its declared speech interval, and that completed drawings match their approved frames. Review the relationship between each line and its targets. Record cues that have no relevant element and continue the unaffected chapters.

A chapter may declare one `closingTeaser` on its completed recap drawing. It starts or ends with the next-chapter wording. Allow it on the final line, or where it continues the immediately preceding emphasis on the same drawing. Keep its finished ink and camera unchanged. The spoken-ink check still applies to every other line.

Inspect phoneme differences at the affected word. Correct established alternate spellings only for the named word. For an actual pronunciation difference, vary kana, seed or phrase boundaries. Use the same references and style across stitched phrases. Check the pause, amplitude jump and level at each join. Keep phoneme mismatches distinct from a finding supported by unprompted local transcription of the affected words. For an explicitly authorized local review, `--allow-unverified-preview` permits the nearest remaining take, labels the track in the review player and reports the unresolved cues. Delivery checks still run and the normal verified path rejects that take.

On a memory-constrained machine, finish one model run before loading another or rendering a video. Use `WHITEBOARD_RENDER_CONCURRENCY=1` for local frame rendering when swap is high.

In a new authored drawing, establish both subjects before drawing their connector. Write the connector's label after the ink it names. Write a shared label after both inputs reach the destination. During motion review, inspect the incomplete drawing as well as the finished diagram to catch labels that temporarily float.

Limit a fix to the reported flaw. Run the approved checks on every part, including parts outside the change. The default video check replays every camera transform and compares the decoded video with the proof. Compare every untouched part's completed proof pixels against the approved final-frame reference. Update only the references for parts whose completed artwork the change is meant to alter.

Use the original system Gothic stack (`system-ui, sans-serif`) for board text, including chapter titles, headings, labels, boxes and example sentences. Set the font size and weight for readability and keep at least 4.5:1 contrast. Keep the shared caption bar and its type unchanged.

Finish lettering before starting a marker or a colored name wash. Start the mark within 0.15 seconds of the verified spoken phrase. Declare the exact source and target of each connector, including leaders. Start it only after both items are complete and when their relationship is spoken. Leaders touch both items. Arrows use the shared arrowhead clearance. Keep extracted names beside or directly below their own document from the first appearance. Replay each drawing step and check attachment to the declared items and the true source, including when only the first document is visible. Use individual hand-drawn arrows from distinct ports for splits and merges. Use two equal red-pen strokes for a cross and check its bounding aspect ratio at delivery. Before encoding, inspect a contact sheet of the settled views and camera paths.

Declare ordered peer items and draw each item to completion in its visible reading order. Use the numbers, the top-to-bottom or left-to-right arrangement, or the timeline. If speech visits those items in another order, draw the full series first and follow the spoken order with the marker. Audit the actual stroke schedule against the declared series.

When a line explains several independent relationships in order, finish each pair and its arrow before moving to the next pair. Put the strokes in that order in `cues` and include the cue ID in `authoredStrokeOrder`. Check the rendered drawing in the middle of the line. The connector endpoint and label checks still apply.

Declare the subject and spoken phrase for each supplementary annotation and each label taught separately from its drawing. Finish the subject's artwork and text first. Start introduced labels at the verified phrase onset or within 0.15 seconds after it. Write related labels in reading order before the phrase ends. Audit the complete schedule and compare frames before and after the pen work.

Name what the drawing shows in a short, natural heading. Leave Japanese commas and full stops out of it. Use the opening question as the only headline when the part answers it. Check repeated headline text and review paraphrases and phrasing by eye.

Use local ink coordinates. Align labels with their own subjects, keep related marks close, and keep a sequence moving in one reading direction. Check painted bounds for overlap, orphan strokes, nearest-subject labels, short clear leaders, arrow geometry and at least 4.5:1 text contrast. Give each free-drawing stroke an owning part and declare how the parts connect to the main drawing. The sample renderer checks reachability and measures the gap at each declared attachment. Inspect each drawing at full size before sharing.

Check boxes independently of drawing-group attachments. Use a bound arrow or leader for each node. Give connector-free boxes a visible purpose such as a heading, a label beside its subject, or a slot in a pattern or structured list. Put an aside in an unboxed note or a bullet list. The free-drawing render audit checks each box against declared connector endpoints and checks the proximity of declared labels, headings and slots.

The page layout, continuous-board placement, minimum screen fill and gutter checks below maintain earlier exports. They apply to those export paths only. Free drawings are reviewed and measured on their own.

Review new arrow designs in the full-size gallery before applying them to any chapter. Measure the 7 px board pen, 120 px minimum shaft, 22 px minimum wing, 40–50 degree opening and 10–14 px target clearance. Audit the visible paint path of each shaft at the final reading zoom. Give rounded elbows at least 90 px in each direction. Keep relation labels half a text height from the route. Bind other labels to their parts and leave one box height between sibling boxes. Allow shared junctions where a fan or merge declares one. Compare the shaft and each wing with equal-length box strokes for high-frequency deviation and width variance. See the parts reference for all seven kinds.

Use the shared entity palette across chapters. Color an entity’s label and box by type, and use the destination type for a relation arrow and its label. Keep source wording in dark ink over the matching 20% wash. Thing words have the chapter one teal wash and gray entity ink. Reserve red for judgments and the view’s single focus. Check text contrast at 4.5:1 or higher.

Show one chapter at a time in the review. Use a keyboard-accessible chapter disclosure and segmented language buttons in the header. In the sidebar, show the open chapter as `1. Chapter title`, followed by its unnumbered scene headings. Use a dot for each scene and mark the scene at the current playback time. Keep narration credits out of the review page. Record them in [NOTICE.md](../../NOTICE.md) or in a local notice alongside the outputs for local voices.

Draw modern connectors with the shared arrowhead geometry. Aim symmetric wings along the true terminal tangent, and leave the tip just outside the target stroke. Check the wings at rest. Use a closed outline for a signpost banner. Keep the complete artwork visible through the last resting frame and wait for each narration cue to finish before erasing its final view.

Record each new owner approval in the project's `approved.json`. Give it a stable ID, one observable decision, a named machine check and the phase that can prove it. Run the proof gate before showing stills or motion samples. Run the video gate on the full export.

Show counts up to five by drawing the items once each. Give researcher and paper groups 48 px of separation. Use facing center ports in trees and directed flows, within 8 px.

Update the pen on every frame at fractional stroke progress. Follow the actual curve and its tangent with the approved stroke timing. In retained-board exports, keep completed explanations on the board and erase specific replacements with the camera stationary. Between separate free drawings, erase before starting the next drawing in place.

The chapter-one pen pace check and added drawing holds apply to earlier retained-board exports. For new free drawings, use the spoken-time rules above. Reuse verified local WAV clips and use a verified speech boundary when a caption is one part of an existing recording. Compare the decoded audio to those clips and the resting frames to the approved stills.

Identify diagrams and essential labels the viewer must read before erasure. Record them as `readingTargets`. Hold the fully marked drawing for at least 0.8 seconds. Give the diagram and its essential text the greater of 0.8 seconds and one second per 12 letters or digits in their respective reading targets, rounded up to a frame. The diagram's reading time begins once its content is complete. A timed highlight may still be added during that hold. Start the necessary ink earlier in its spoken interval. Check the completed drawing at the start and end of the hold in the encoded video. Leave a visible route when the narration follows a graph edge in reverse. Attach any source of an identity merge to the named person or the answer it supports, independently of the sources for the individual graph edges.

Review each line that introduces a relationship against frames at its spoken phrase and at the end of that line. The named participants and the ink that shows their relationship must be visible by the end of the line. In a recap, show the steps the current line summarizes before introducing the next steps.

Before laying out a new drawing, check the parts gallery for artwork marked for existing drawings only. The authored still check rejects those definitions. Select an illustration whose visible details explain its use here. A tool silhouette must show the operation it represents. In a comparison, give each method its own input, action and result. Place qualifiers on their own connector or on a scope that visibly includes exactly the elements they describe.

Use the shared frame regions when planning the approved drawing's camera. Keep the title and caption legible and clear of the artwork shown at that point.

Keep a sentence-like row compact. Neighbours stay within one text height and related source and pattern rows within two. Attach each judgment mark to its target or the line that compares its targets. Follow the [board rules](../../docs/board-rules.md).

When a shared drawing part changes, regenerate and re-audit the affected drawings. For an existing video, recheck all camera views affected by a change to the frame regions. Keep a 5% safe inset at reading zoom. Connect parts only where a cue states the relationship and record its ID and phrase.

Bind a reference to its exact text. Use a stronger translucent chisel marker on the lower half of the letters, within 8 px of both ends. Start within 0.15 s of the verified spoken phrase onset and finish by its end. Maintain 4.5:1 text contrast. Use the fine pen for regular ink and red for judgments. Show the active tool at the stroke tip. Keep the camera still throughout the part, including pauses between its lines.

Name the old marks, the replacement and the cue for every redraw. Remove dependent marks with their targets and verify the completed wipe against the surviving ink. Finish the redraw at reading zoom before moving. Preserve the rest of the page, including examples still used in the explanation.

For a grouping comparison, run `npm run grouping:proof -- --chapter <chapter-id>` to review the current layout beside a tighter layout with open outlines or short dividers.

When the plan calls for a chapter recap, add loose open enclosures where they clarify the relationships. Hold the last completed drawing with the pen gone for at least 2.5 seconds and end at least one second after closing speech. Compare the final second with the approved last view. Review the board, every caption stop and the annotated camera path.

Use the named engine parts for researchers, bubbles, papers, stacks, computers, sentences, slots, graph nodes and edges, pairs, result marks, tools, short connectors and labels. Each part's parameters, normal size, drawing order and still are in the [parts reference](../../docs/parts.md) and [Japanese parts reference](../../docs/parts.ja.md). When the drawing plan needs an unregistered subject, follow [whiteboard illustration creation](../whiteboard-illustration-creation/SKILL.md) before adding it to the board. After changing a definition, regenerate the gallery from the live definitions and chapter artwork.

Keep the text that teaches the method. Show source sentences in full when demonstrating extraction, retain the words in patterns, and write names and kind tags in graph nodes. Use a picture or icon where it gives the viewer information, such as a wrench for a tool.

1. Before planning any board, follow the `structure` of the `explaining` skill. If `musubi` is available, run `musubi check` before reading and stop if it fails. Open `explaining` by name and read the file it names for `structure`. If it is absent, use one running example and the chapter order below.
2. Use the source route above to open a workspace. Keep its chapter files and artifacts together.
3. Record each chapter's question and handoff in its authored story file. Show the problem, the action that solves it, and what changes. Keep captions verbatim to speech. Read the spoken script for jumps, then check what each line lets the viewer see.
4. Run `node setup-runtime.mjs <workspace>` from the installed plugin to share one Node dependency installation. Use shapes, figures, arrows and markers to show the mechanism of each part. Put explanations and first-use definitions in the narration and captions.
5. Render and inspect every natural-size drawing with the [review skill](../whiteboard-review/SKILL.md). Return the unified stills page first.
6. Record the owner's reviewed chapter, round, page hash and project-specific reference in that workspace's `approved.json`. Reuse the approved drawing parts and compare new chapters against that project's approved frames.
7. After the owner approves the stills, use `render-explainer.mjs` to create the verified local narration and the two motion proofs. Run the motion review before exporting either video. Run `check:video` and visually review both exports before handing them back.

For each explanation part, draw the shape of its relation. Use connecting slots, branches, mirror symmetry, or process flow as the idea requires. Let licensed illustrations lead and keep labels next to their subjects.

For existing `continuousProof` exports, use `npm run picture-proof -- --chapter <chapter-id>` before audio or video. Check each screen and the final wide view.

For an animated continuous drawing, name one of the storyboard's `screens` in each completed video view and let the engine use that screen's camera and artwork. Give intermediate teaching steps their own explicit windows. Run `check:video` after export. It samples the decoded video throughout every hold and compares its board ink, scale, and lettering with the still rendered for that view. It also checks how much of the screen the drawing fills and whether it stays inside the safe area.

Set a uniform camera and part scale. Check the entire part, including its labels, against the safe area above the shared caption band. Keep words inside their sentence or box, beside what they name, or joined to it by a short stroke. Use `picture-proof -- --chapter <chapter-id> --captioned` with verified narration timing to inspect every settled frame and its actual video caption before export. Keep playback controls beneath the video.

For Japanese, before writing narration or board words, follow `japanese-writing/rules` and `japanese-speaking/narration` in `musubi.json`. Open both skills by name and follow their writing and spoken review steps. If either skill is absent, read the script aloud, put one idea in each sentence, and use the same everyday verb phrases on the board and in speech. Ask a fresh reader to list every word they cannot explain from the narration. Replace clipped or coined nouns. Explain technical terms in everyday words, then say what they are called. Record each unfamiliar term in `chapter.terms` with `word`, its caption `line`, and the preceding `explanation` quoted from that line. Use `spokenAs` for a board label's spoken inflection or plain paraphrase.

Use *tsūru* for software and online services and *raiburari* for software libraries in Japanese captions, narration, labels, and source cards. Reserve *dōgu* for physical implements. Follow the [Japanese wording guidance](../../docs/how-it-works.ja.md).

Everything enters by being drawn. Write the group's heading and underline first. Draw visible series in reading order and let narration introduce the remaining details. Use `draw` to finish each box with its icon, text, and tag before starting the next box. Add a kind tag later when the narration introduces it then. Set `after` on the group's content strokes to the heading's underline stroke ID, or to the heading stroke ID if there is no underline. Finish each outline, underline, joining line, and arrow in one continuous pen movement. Draw an arrow from the source box edge to the target edge and finish its head without lifting the pen. Write its label before starting the next arrow. Pan between drawings on the same sheet with `camera`. An existing highlighted word can move into a node whose outline is drawn. A `replace` step or an opacity change cannot introduce new ink.
Set `chapter.persistentSheet` and the board's `persistentSheet` to true for continuous ink. Bring earlier content back with the camera when the narration needs it. Pan to fresh board space for the next teaching unit. On a rewrite, erase each affected arrow in full with its head, label, and any highlight. Draw the complete replacement arrow and its label in place. Preserve unrelated ink. Use an eraser sweep long enough to follow. Keep full wipes at or below 0.5 seconds. Start drawing the next board within 0.3 seconds of the scene change or wait to show its caption until its ink is visible.

For existing exports that use `teachingView`, retain their `frameTeachingSlides` framing and verify their settled views with the legacy video checks.

Mark the heading and every item of a drawing that belongs together with the same `writingGroup`, even if the items span captions. Hold the camera from its first stroke through its last item. Move the camera between completed groups. Keep the main drawing and the labels centered when there is little ink. The reading camera stops zooming at one screen pixel per board pixel and can leave more space around a small drawing. Use at most three body-text line heights for a picture's longer side, except when the picture itself is the subject. A picture drawn with several strokes shares a `picture` ID. Mark a subject picture with `mainPicture`.

Keep the camera fixed while the viewer reads a finished drawing. Time moves to the spoken explanation. Keep small drawings as small as their idea needs.

For a worked example with a drawing above its source sentence, keep the sentence in one document row at body size and place each bracket under the words it names. Center the two rows and use about 60–75% of the usable height. Set `minInkHeight: .6` on the reading camera. The video check decodes the rendered MP4 every half second during that hold and verifies coverage, centering, and that the ink stays in place. When adjusting a transition, extract frames on both sides so the review also shows when drawing and erasing begin.

Give each free-standing icon or mark a `depicts` phrase from the narration under which it appears, or attach the icon to the ink it identifies. Give each teaching arrow a source and a target that are drawn on the sheet, with the arrow's ends close to them.

For stacked lists of parallel items, draw a round, filled dot in the same ink immediately before writing each line. Use a diameter of 40–50% of the line's cap height, center it vertically on the text, and leave half a character of space before the first word. Align the dots and the starts of the lines in two columns and center the list with the drawing.

Choose recognizable subjects from the icon set and draw the concrete object when it explains more than a symbol. Use a sheet for a paper, a wrench for a tool, a computer for the reader, and a stack to show a large set of documents.

Use generic person and object icons for deliberately wrong example pairs. Use named pairs only when the source establishes their relationship.
Open each chapter video by drawing the scene list's chapter number and title then erase within 0.5 seconds. Put its `point` in the opening caption. Keep underline overhang at or below 8% of the title width per side. For narrated chapters, set a natural `openingNarration` that says the number, title, and point. Start the opening line with the first pen stroke of the title. Keep scene numbers and titles in the scene list. Continue directly into each scene's drawing, carrying forward ink that the next scene uses.
For custom animated strokes, put moving bounds in `markAt`, fades in `opacityAt`, and changes to pen progress in `progressAt` so rendering and the video check use the same state.
Annotate pointing phrases such as “this diagram” and “this document” with their ink groups using `pointsTo`. Use the phoneme timing to finish those groups by the moment the phrase is spoken. Move the drawing earlier when the narration has already introduced it, preserve ink from the preceding scene, or simplify optional marks when a target arrives late. Start earlier to preserve every line of a marked source document and every complete outline. Mark a target `draws: true` only when the line announces that drawing.

For Japanese narration, write a natural line with normal kanji in `narration`. The video uses `text` for the caption and Irodori-TTS v5 Small receives `narration`. In [the reading table](../../engine/scripts/voice-readings.json), copied to `scripts/voice-readings.json`, `avoid` lists words to rephrase. Use `expected` to specify the intended reading of an ambiguous word or longer phrase. Standalone *bun* is allowed when the generated speech passes the phoneme check for *bun*. Synthesize it in kanji first and try kana if it is misread. Reject a final clip that reads it as *fumi*. Use `overrides` to record a confirmed kana spelling for a word in the full affected line.

Run `npm run voice:setup` with local AivisSpeech for the Rinne Eru references. Use references from fictional voices that are not modeled on real people, or from speakers who have explicitly consented. Irodori-TTS requires consent for voice cloning, and ACML 1.0 prohibits impersonation. The local phoneme recognizer checks the whole line and, if needed, clips split at silences. Rendering tries four seeds with the original spelling, then retries with kana for a word whose mismatch recurs. A line with an explicit `speechInput` uses the same approved phones and can try additional seeds. It stops and names any line that still differs. Use `--reuse-audio` to retain the verified clips from the last render. Run `npm run scene-list` after rendering the narration. When sharing the player, keep the chapter MP4 files in the sibling `out/video/` directory.

Keep the default narration as `female`. Use `--voice <name>` for an allowed local reference voice and follow the [narration setup](../../docs/how-it-works.md#narration) for its private profile and output.

When the narration names a method's researchers, draw them large inside the scene, gesturing at or holding a paper with its short title and year. Use symbolic characters with simple expressions and distinct neutral outlines. Keep names clear of shoulders and titles clear of the paper fold. A short speech bubble can clarify the gesture. Give a software tool a wrench and its name. The proof checks that the relevant figures and paper or tool appear in the scene of the naming line.

Use the approved references in `story.json` and the survey for names, dates, titles, and venues. Put full paper titles in the linked references under the relevant stills. Show the researcher and paper beside the method on the board.

Name each study or case in the narration. Say who published it, when, what was tested, what it was compared with and what they observed. Put the method or title, publisher and year on a source tag visibly tied to the test and result. A product report without a measured outcome can establish the demonstrated use. Use numbers only when the primary source identifies the dataset, measure and comparison. 台詞で題か手法名、出した所、年、試したことと結果を述べ、板の出典札を方法と結果に結びます。

Use the comparison part for thick, softly filled bars on a common zero scale. Use gray for the baseline and green for the method. Leave at least twice the label-to-bar gap between the chart title and its first label. Keep value labels inside the plot width and center the complete drawing vertically. Have the reviewer identify what the evidence illustration depicts and how it relates to the method or measure. In stacked picture rows, leave more space above each illustration than between it and its own box. Leave separate clearance for captions beside a chart, below their illustration and outside the plot. 棒は0をそろえ、太く描いて薄く塗ります。基準は灰色、手法は緑です。比較図の見出しと最初の棒の名前は、名前と棒の間の2倍以上離します。値は軸の幅に収め、図全体を上下中央に置きます。絵が手法や測った物を表しているかを見ます。上下に並べる絵は、上の箱より自分の箱に近づけます。絵の下の札は絵にも軸にも触れないようにします。

Declare stacked picture rows as `pictureRows` with the illustration and box ink IDs. Declare each plot-side illustration caption as `pictureCaptions` with the illustration, caption and axis ink IDs. Check the drawn bounds during still generation. 上下に並べた絵と箱の線の識別子を`pictureRows`に記録します。比較図の脇に置く絵、札、軸の識別子は`pictureCaptions`に記録します。静止画を作る時に、描いた線と字の外接範囲を使って間隔を検査します。

Use the scene list in `engine/templates/scene-list.html` as the review handout. Keep its contents sidebar and chapter dropdown. Show the language switch for bilingual series. Preserve the chapter and scene numbers from their positions in `story.json`, including on partial exports.

| Heading | Content immediately beneath it |
| --- | --- |
| Page title | The explainer's one-sentence `point`. |
| Numbered chapter | The chapter's one-sentence `point`, followed by its linked references. |
| Numbered scene | The scene's one-sentence `point`, followed by its stills. |
| Still start time | The full caption. Use scene-relative time. |

In Japanese, end points and captions with a Japanese full stop. Leave that mark and the Japanese comma out of headings. The stills use equal sizes, at most three columns, and open in a viewer with previous and next controls.

Draw short labels of up to 12 full-width units. Declare full item names in `story.example.terms` to write those exact names even when they are longer or also spoken. Write sentences in the caption and avoid repeating any on-board text of six or more characters in that caption. Keep teaching documents on the board as material declared in `story.example.material` and mark those strokes with `mark.material: true`. List the group for each source document in `chapter.sourceDocuments`, in the same order as `story.example.material`. Close the outline of every box. Center graph names in both directions, allow a gap of at least 48 board pixels between boxes, and use `kindTag` for a compact icon and kind word on the top-right border. Use at most six text-bearing boxes and 96 full-width text units in an isolated view. In a persistent sheet overview, preserve spacing and readable sizes. Replace label-and-value rows and slash-separated strips with marks that show the relationship. Center the content in the area above the caption bar within 4% of its width and 3% of its height.

Declare supplementary teaching passages in `chapter.teachingMaterial` and set `mark.material: true` on their text. Give them a separate location and heading if the chapter also reuses the original source documents.

On a persistent source-document sheet, measure the rendered type in each resting 1920 × 1080 view. In a focused reading view use at least 48 px for body and box text, 60 px for headings, and 34 px for tags and arrow labels. Keep text at 24 px or more in the dedicated whole-sheet overview. Use `boardHeading` for an underline that extends up to 8% past each edge of the text. Leave at least 1.5 times the gap between boxes below the underline.

Use `sourceDocumentPage`, `graphBox`, `graphArrow`, `jobLabel`, `liftedWord`, and `pageCell` from `teachingParts.ts` for the approved drawings. Pass content and placement and let the engine set widths, text sizes, spacing, and kind tags. Center source sentences in the space beside the paper icon. Wrap only when the entire sentence exceeds that space at the normal text size. Keep panels within 1.5 times their content width plus 64 board pixels. Keep arrows between boxes at or below 1.15 times the wider box and gaps between connected columns within the arrow label width plus 64 board pixels. Use a straight arrow between aligned ports and a smooth curve with a level entrance between offset rows. Separate outgoing ports so the arrows stay apart. Place each label above its own arrow, clear of the ink, and trace the same continuous path when highlighting it.

Set the draw step's `at` to the exact phrase that mentions the ink. A pointing phrase names every visible target in `pointsTo` and requires those targets to be complete at its first spoken sound. If the approved pace needs more time, start the drawing under earlier narration or simplify it. Draw one element at a time using 24 characters/s or 2,100 board px/s as the chapter-wide targets. The video check allows 19–29 characters/s and 1,680–2,520 board px/s, with frame rounding, and rejects abrupt changes between nearby marks. Let completed ink stay while the narration continues. Run `check:video` against the rendered audio and keep silence to 0.5 seconds at the start and between lines in a scene, and 0.8 seconds at scene changes.

- Good still. Three evenly aligned document cards hug the longest line in the stack, and the camera makes the stack fill most of the board height.
- Bad still. Three document cards step in and out at the edges, and their labels sit at different distances from the cards.

### Chapter presentation

Draw the chapter number, title and highlighter underline from an empty board first. Draw each scene’s purple, hand-underlined heading inside the heading band and keep it visible across that scene’s views. Start each new body drawing empty and show the marker at the active stroke tip. Use the shared caption component and one shared text scale. Keep captions on one line within 1664 px at 1920 × 1080. Shorten a long cue or split it in the script. Reserve one line before composing artwork and keep timed caption text identical to speech. Review the captioned stills and opening card before rendering video.
