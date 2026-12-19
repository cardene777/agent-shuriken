# Board rules

## Draw from the explanation

1. Start with the approved narration.
2. Split it at natural breaks in the explanation.
3. State each part's structure in one or two lines. Name what relates to what and what changes.
4. Draw that structure once, freely, at the size and aspect ratio its content needs. Keep a small idea small. Give a branch, comparison or other relationship room to show all the pieces it needs. Give unrelated parts their own drawings.
5. Review the drawings with their narration. After approval, plan settled views that fit at reading size.

Use established field terms in speech and on the board. At first use, define each term in plain language, then use it consistently. Record the chapter, cue and defining phrase in `terms.json` and list any words that describe the drawn shape in place of the term. The script check walks the narration in order, requires the first mention to be in the defining cue and flags the listed shape words. Use plain language in standalone review headings, leads and other copy visible before playback. Keep the original wording in caption transcripts. For example, introduce a framed name as a node.

Declare labels that the narration introduces separately, such as the kind of a node, along with their subjects and introducing phrase. Finish the subjects first. Start the labels during the phrase, no more than 0.15 seconds after its onset. Finish them in reading order before the phrase ends. Review the frame just before the first stroke and the one after the last stroke.

Show each drawing at its natural size. Check for unintended overlaps against painted bounds, orphan strokes, labels closer to another subject than their own, changes of direction in a sequence, arrow geometry and text contrast. Use the shared licensed illustrations, ink, marker and judgment pen. A camera note may describe which relationships to reveal without setting the artwork's size.

When parallel items form a stack of text lines, draw a round, filled dot in the same ink immediately before writing each line. Make the dot 40–50% of the line's cap height across. Center it vertically on the text and leave half a character of space before the first word. Align the dots and the text starts in two columns. Center the list with the drawing.

Frame the finished part and its heading before the first stroke. Draw each item at its final position and hold the same camera through the entire drawing, including pauses between narrated steps. The sole exception is a single pull-back to fit new ink that would fall outside the current frame. Record what needs room and complete the move before starting the new ink. If the complete drawing cannot fit at a readable size, split it into parts.

Center finished ink on the whole 16:9 frame to within 1.5% of each axis. Leave at least 24 px above the caption band and keep board text at least 32 px at 1920×1080. Check caption clearance and drift on every decoded settled frame, including intermediate states. The camera stays fixed while an intermediate composition is still incomplete.

Schedule pen work during the line it illustrates. Lift the pen in longer gaps within that line. Use normal stroke durations when they fit and accelerate only to fit readable animation into the available speech. If that cannot fit, distribute the work over consecutive lines that discuss the same item. Place the wipe in the pause or at the start of the following line. Keep the gap between lines at 0.6 seconds or less. Trim long quiet spans when reusing verified audio and preserve the speech samples. Complete the closing drawing while the narration is still speaking so it can hold through the final second.

Start a stroke, label, or marker relevant to the current line within one second of its spoken onset. Use a marker on existing words when the line refers back. Check both voices with the verified speech boundaries. Section headings alone do not satisfy this check.

The default video check aligns actions to speech and measures the decoded audio at −40 dB. A silent span of at least 0.8 seconds fails when the pen or eraser moves. A silent span over one second fails outside the opening title and last second. Start the final hold at the measured end of speech, excluding quiet clip padding. Allow two frames of timing tolerance only for the silence that reaches the end of the encoded audio.

Scope every fix to the reported flaw and run the approved checks on every part before delivery. The default video check replays all recorded camera transforms. It checks every part's completed proof with the pixel hash in `approved-final-frames.json` and compares the emitted video to the proof. Keep the approved reference from the previous revision for every untouched part. Refresh only the approved reference for a part whose final appearance is intentionally changed.

Set board text in the original system Gothic stack (`system-ui, sans-serif)), including chapter titles, headings, labels, box text and example sentences. Use the authored font sizes and weights and keep the contrast against the board at least 4.5:1. Use the existing shared caption type and bar.

Draw the chapter number and title alone using the shared title component. Wipe the title and confirm a clean frame before speaking the first content line. Use the single outlined eraser between separate drawings and start the next illustration in place.

Finish writing a label before drawing either its marker or its colored wash. Align the mark onset to the verified phrase within 0.15 seconds. Declare each connector's two ink anchors in the drawing data. Place an extracted name beside or below its own document as soon as it appears. A later document must never sit between an earlier source and its label. Check every intermediate drawing state against the stroke timeline. Both endpoint items must be complete before a leader or arrow begins. A leader touches its declared items and an arrow keeps the shared small clearance, except at an explicitly bound junction. Check that a name drawn from a document occurs in that same document. Give each split or merge branch its own arrow. Draw a red cross with two strokes of equal length and measure its rendered width and height. Review the full contact sheet before encoding and check the decoded last second against the final still.

In the chapter 3 example, run `render-free-drawing.mjs <project> <verified-narration.json> <output> --reuse-audio --proof` to generate the sheets. After reviewing them, use `--render` in place of `--proof`. The renderer checks the reused audio against the verified clip hashes.

## Checks for earlier export paths

The frame, page layout and continuous-board packing checks in the following sections preserve existing exports. A natural-size drawing has no assigned cell, aspect ratio, viewport fill target, or neighboring drawing to pack against. Apply typography, contact, arrow and ink checks to the drawing itself. Apply screen and timing checks later when an approved drawing is filmed.

Record each approval in the project ledger with a named check and a proof or video phase. Before sharing the output, run the matching phase against the current rendition. A missing check result fails the gate.

Draw each item in a count of up to five. Give neighbouring researcher and paper groups at least 48 px between their measured bounds. Center body ink within 3% of art width and height. Keep the difference between top and bottom gaps within 5% of art height.

Connect a tree's parent bottom center to the child top center. Use facing edge centers for directed flows, with up to 8 px of endpoint error. Check the path and arrowhead for collisions with other parts.

Sample every drawing frame at fractional progress along the original curve. The pen follows its tangent. Compare turns between adjacent pen-tip positions against turns on the source stroke. An intended corner in the ink permits the corresponding turn.

For the earlier retained-board delivery path, keep the chapter one drawing cadence within 5% in every scene, including imported artwork. If speech ends first, add only the silence needed to finish drawing before the next view. Shift later cues and their captions together. Hide the caption when its cue ends, and verify the exported audio and captions at the shifted times.

For the preserved chapter one export, identify ledger checks that inherit approved legacy artwork. Verify the preserved pixels independently of the new pen and audit its actual captions, title, eraser events and drawing schedule.

Deliver H.264 High video in `yuv420p` at CRF 17 with the fast preset. Keep AAC sound and place the MP4 metadata before the media data. Check the delivered file's profile, pixel format, atom order and duration-based size, then confirm playback advances and presents decoded frames in the review player.

Erase only ink that the explanation replaces. Name the original marks, the replacement and the cue. Keep the camera still while the single eraser wipes and while the replacement is drawn. Finish both before moving. Check one frame during each wipe and the first complete frame afterwards.

Choose the caption’s relation shape. Declare the items, lay them out with the matching function in `compositionLayout.cjs`, then audit the result. The engine defines the safe area, heading band, art area and caption band in `presentation-layout.json`. Author items in their own coordinates and let the layout compute their positions and arrow ports. Never place parts by hand against the full frame.

Lay out correspondence in aligned rows, growth in tree levels, comparison in mirrored slots, processes in flow order, loops as cycles, and a single focus as a centered group. A layout may uniformly scale its items within its minimum size and spacing. If it cannot fit, split the view. Keep the layout guards for overlap, arrows under parts, and top-down tree order.

Keep neighbours within one text height in a sentence or pattern row. In a compact source-to-pattern comparison, leave at most two text heights between related rows. Start with normal word spacing and enlarge the complete group uniformly up to the first fill limit. If the group misses the fill range, revise its proportions or split the view. Put ×, ✓, =? or ? on its connector, inside its target, or within 24 px of its target. For a verb mismatch, mark the line between the two verbs and use plain ink for the matching slots.

A shared region or part change invalidates the affected framed stills. Re-lay out and re-audit those views and review `review/chN-contact.png` before sharing the storyboard. Chapter 1 retains its approved renderer. The chapter 2 diagrams in this export path are compound artwork with calibrated local bounds so their internal ink and arrows stay together on reflow.

Compose one illustration, then place overlapping 16:9 camera windows around its ideas. Centre each focal drawing and keep text and marks inside a 5% inset. Connect two lesson drawings that already carry meaning, using a short straight or gently curved arrow. Use the same visible lesson parts again in overlapping views when useful. Keep its ends and shaft fully visible in every resting view that contains it, and at least 12 px from other strokes and text. Use the [drawing parts](parts.md) for recurring marks and the [visual references](references.md) for pacing ideas.

## Compose the relation

Name the one relation in the resting caption before placing any part. Draw word-to-slot lines for correspondence, branches for growth, a mirrored pair for comparison or separation, and a left-to-right or top-down sequence for flow or cause. Use another row when a row would have more than four items or a group's aspect would exceed 4:1.

Draw the main subjects large, using the licensed parts where useful. The three-line-height cap is for supporting icons. Put entity names in label boxes below their drawings and put relation names beside the midpoint of their arrows. Bind both ends of each relation arrow, keep its path in open space, and give it at least 120 px of length. Reject a parallel run longer than 150 px in the outer 120 px of the ink bounds. Give a signpost a banner and use containers where they carry meaning. Mark one subject in red and use at most three text levels.

Keep labels at least one text height apart and boxes at least a box height apart. Leave 24 px from text to unrelated lines. Within the 5% safe area above the caption, aim for 60–80% width and 50–75% height and keep the ink center within 5%. Symmetric comparison frames may fill up to the safe area. Use equal y and sizes on shared alignment lines and center every unwrapped label under its drawing.

Put each entity's label box directly below its drawing with at most 32 px of vertical gap and 8 px of horizontal center offset. Main subjects measure at least 220 px for people and 140 px for objects in a 1920 × 1080 still. Place words inside a box, banner, bubble or paper sheet, or at the midpoint of their relation arrow. Preserve the chapter title, quoted or underlined source sentences, and the printed parts of a pattern.

Inspect every captioned still, including the opening and the overview, and show the page to the owner before rendering video. The overview shows the grown drawing. Add loose enclosures at that point where needed and show the eraser when wiping obsolete ink.

Use `npm run check:stills -- <still.png>` for safe area, fill and centering on a framed still from this export path. Pass the measured labels, parts and relation arrows to `scripts/still-layout.cjs` when available. Apply checks such as label clearance and arrow geometry to the artwork before framing it.

### Chapter review and resting artwork

A review opens to one chapter. Switch chapters with the keyboard-accessible header disclosure and change the interface language with segmented buttons. The sidebar shows only the open chapter title, as `1. Chapter title`, and its unnumbered scene links. A dot highlights the current scene as playback advances or seeks. Scene links seek the active voice and open the scene. Hidden chapter players pause. Use notice files for narration attribution. Keep the review page clear of voice credits.

Use the shared directed connector. Its nominal wings are 30 px long at a 60-degree opening at 1920 × 1080. The end tangent controls both wings, with the tip stopping 5 px before the target port. Keep both wings outside boxes and check that both appear in the finished image. Close signpost outlines, including the bottom edge. Compare the first, checkpoint and last resting frames against the still, using small regions so a missing edge or illustration cannot hide in the overall ink count. When leaving a narration cue, wait for it to finish before wiping its final view.

### Entity colors

Use the shared palette in `entityPalette.tsx` in every chapter. People use ochre, places teal, things blue-gray, and awards and years violet. An entity box and its name share the same ink. A relation arrow and its label take the destination type. Use the same typed outlines for the person and flask in wrong-pair glyphs. Draw source words in dark ink over the shared 20% wash. Thing words use the chapter one teal wash, while their entity boxes and relation arrows use blue-gray. Keep headings violet. Reserve red for judgments or one focus per view. Verify text contrast of at least 4.5:1 in the proof and compare the video’s rendered color to the storyboard.

### Chapter title, scene headings, and drawing

Begin every chapter with the chapter number and title written on an empty board, followed by a hand-drawn highlighter underline. Draw the purple scene heading and its underline in the top band and keep them visible in that scene. Measure body fill and centering inside the remaining area from the bottom of the heading band to the top of the caption. Start each view with empty body artwork and show the marker at the active stroke tip. The storyboard video check compares the title and headings to the approved stills, verifies the opening report, checks empty view starts, and samples the marker during writing.

Use one line and one shared text scale for every chapter. At 1920 × 1080, allow 1664 px of text width inside the safe area and the band’s 32 px side padding. Measure the longest timed caption in the shared typeface and weight, then use the largest whole-pixel glyph size that fits. The example uses 33 px, measured on the glyph body. Shorten an overlong cue or split it in the script at a phrase boundary. Preserve the spoken text of each timed cue.

Center the rounded gray band on the text, with about 13 px of vertical padding, a 40 px bottom margin and a white-text contrast ratio of at least 4.5:1. Reserve one line in the frame regions, so the artwork has a fixed area. The caption audit measures rendered padding, width, line count, glyph height, contrast and bottom margin. Inspect the title card and captioned stills before authorizing video.

### Accumulating board

Start with what the viewer needs to understand. A unit may be part of a scene, one scene or several scenes. State one point per 16:9 reading page and cite the caption that justifies each visual element. A history, list or caveat that the narration explains separately gets its own page even if both points fit geometrically. After separating the points, measure text, margins and clearance and split a point further only when its sketch cannot fit. Preserve caption order and return to a point's page when the script returns to it. Use fresh board space for a new point and keep page boundaries invisible. Compute each teaching page’s reading camera from its final drawing and reuse it for every cue and return to that page. Only move between pages or into planned pull-backs. Leave a gutter between adjoining pages and sample decoded footage at 6 fps to catch shifts and stray ink in settled views.

Every page element links to its main drawing by a line, pointer or visible grouping. Check for independent strokes, disconnected elements and labels that overlap another part’s drawing. Use the same centered hand-underlined heading on continuation pages. Measure heading and composition centering independently at reading zoom within 3% of the usable area.

Align corresponding labels and pictures directly. Use a leader when alignment alone leaves the target ambiguous. Measure its entire path at reading zoom and keep it within 120 px. It must clear other strokes and text, except for contact with its own endpoint outlines. Give relation labels 24 px of clearance from each neighboring part’s painted stroke bounds. A card row uses the same card shape and dimensions, equal column spacing, and one shared caption baseline with at least 24 px below each card. For a single compact row, measure the gap from the heading underline to the cards and center the entire group. Keep the row compact when it uses less vertical space than other illustrations.

For comparisons of archived unit layouts, the fit report records page density. It uses at most 12% dark ink in the usable body area and 4.5% in each 320 × 190 px corner, with 48 px around the principal group at 1920 × 1080. The report measures each split page individually.

Pull back after the final cue of a multi-page unit and frame exactly those pages. Continue directly after a one-page unit. A chapter-end pull-back is optional. State what the joint view teaches and omit it when it adds nothing.

At rest, centre the visible board ink within 3% of the usable area and keep the top and bottom clearances within 5% of its height. Reserve one full line of space above the caption. Measure the comparison lettering in the released frame at 1920 × 1080 and keep it at least 14 px high. Adjust the lens around the current group, and move the world-space areas closer when the comparison needs more room.

To compare visual grouping, run `npm run grouping:proof -- --chapter <chapter-id>`. An open outline hugs its drawing without fill. A divider marks only the space between neighbours. The short connector can cross either stroke and still ends at the drawings. The comparison uses these marks only in its optional previews.

## Use words and pictures where they teach the method

Keep full example sentences in reading views and preserve pattern wording, graph names, and kind tags. Add icons where they tell the viewer what a mark represents.

At a method introduction, name the researcher, year and paper in the narration. Draw a large symbolic researcher in the method scene, holding or gesturing at a folded sheet with a short title and the year. A short speech bubble can clarify the gesture. `researcherCharacter` draws a simple head, hair and shoulders with a neutral outline and an accent color. Give each character a name label. Do not model a real face or use features that imply a real person's appearance. Revisit the person and paper when returning to the method. Draw a software tool when it is named. Take factual details from the survey and the approved story sources. Keep complete titles in the linked review references.

## Use the sheet

Write a short, natural heading that identifies what the drawing shows. When the drawing answers an opening question, make that question the sole headline. The heading check catches repeated words presented as two headlines or a question below a separate heading. Review paraphrases and phrasing by eye.

Everything enters by being drawn. Write the group's heading and underline first. Declare each visibly ordered series and use `draw` in number, row, column or timeline order. Finish each peer before starting the next. When the narration visits the items in a different order, draw the entire series first and mark each item at the relevant spoken phrase. The schedule check names every series whose drawn order differs from its reading order.

Give each supplementary annotation a complete subject and a matching phrase from the narration. Finish the subject before writing the note, and begin writing within 0.15 seconds of the verified onset of that phrase. Audit the note against both the subject strokes and the recorded cue. A name that identifies an item belongs to the item itself.

Finish each box with its icon, text, and tag before starting the next. Add a kind tag later when the narration introduces it then. Finish each outline, underline, joining line, and arrow in one continuous movement. Draw each arrow from the source box edge through the head at the target edge, then write its label before the next arrow. Draw icons and highlights too. Use `camera` to show other parts of the sheet and use a targeted eraser sweep when the drawing changes. You can move a word that is already on the board into a node as you draw its box. A `replace` step or an opacity change cannot add new ink.

Hold the camera on the current page while explaining it and revisiting any earlier ink. Pan to fresh space when the next teaching unit starts. For a correction, sweep away the affected ink and draw its replacement in place. Erase each affected arrow in full with its head, label, and any highlight. Draw the whole arrow again and then its label.

Draw the chapter number and title from the scene list. Underline the title with at most 8% of its width extending past either edge. Put the chapter point in the opening caption and speak it with the number and title. Start the opening narration as the title pen starts. Erase the opening within 0.5 seconds. Keep numbered scene headings in the review body and continue directly between the teaching drawings.

Pull back at the end to fit the illustration to the frame using its ink bounds. Hold long enough to follow the path through the chapter.

## Lay out the marks

For the storyboard, place `continuousProof.art` and its attached `links`, then define `screens` with an overlapping camera, focal drawing and approved caption IDs. Declare introduction cues in `chapter.methodPreview`. Run `npm run picture-proof -- --chapter <chapter-id>` before audio or video. The board check verifies the screen aspect ratio, the resting view, the 5% safe area, and the illustrations in the naming line, repeated heading positions, clipped strokes, lines too close to other ink, detached links and the overall fill.

In an animated continuous drawing, use each storyboard screen's camera and artwork when it is complete. Declare intermediate teaching windows with their own camera. After rendering, `check:video` compares the board in decoded samples from every hold with the matching storyboard still. It checks ink bounds, scale, visible parts, lettering, fill, and the 5% inset. Sampled frames must use at least 40% of the height above the caption or 75% of the width. Read the detailed lettering in the individual screens. Use the final wide view to show where the ideas fit on the canvas.

Scale both camera axes and each drawing part uniformly. Keep all ink at least 14 px above the reserved caption region in a 1920 × 1080 frame. Keep labels inside their sentence or box, physically adjacent to a drawing, or connected to it. Use `npm run picture-proof -- --chapter <chapter-id> --captioned` with verified narration timing to review the opening and every settled view with its video caption. Playback controls occupy their own row below the video.

For the animated reading views, use `teachingView` to select complete regions on a sheet and `frameTeachingSlides` to zoom and center their ink above the caption band. The ink must fill at least 75% of the usable height or 85% of the width. Keep each blank band above and below the ink within 15% and each vertical gap within the ink within 16% of the usable height. Stack wide drawings vertically or give them separate reading views. The board and video checks also flag ink clipped at a settled camera position. When showing a deliberately wrong pair, draw generic person and object marks with a cross.

Keep the camera fixed from the heading's first stroke until the last item in its `writingGroup` is complete. Move the camera before starting the next group. Keep a picture's longer side within three body-text line heights, except when the picture is the subject of the view. Group the strokes of a picture with a shared `picture` ID. Use `mainPicture` to mark a subject picture. The camera stops zooming at one screen pixel per board pixel. When this cap prevents the ink from filling the frame, center the ink with extra space around it.

Every resting reading view still needs ink across 40% of the usable height or 50% of the width, including at the zoom cap. The chapter opening is exempt. Give a sparse drawing context with relevant source words or a worked example. Keep the camera fixed while a finished drawing is on screen. Within a narration line, a pan may only lead directly into drawing on a new page. Reframe an existing drawing with a cut at the start of a caption.

For a worked example that places a picture above a source sentence, keep the sentence on one line in a document box at body size. Put short brackets directly below the phrases they label. Center the rows and aim for 60–75% of the usable height. Set `minInkHeight: .6` to check this layout on the board and in the rendered MP4. The rendered check samples the hold every half second and measures the ink coverage, centering, and movement.

Attach an icon to the drawing it identifies or give it a `depicts` phrase that occurs in the current narration. Give the endpoints of every teaching arrow a drawn source and target. The checks verify that both ends are near their assigned marks.

Center the drawing, including the heading, in the area above the caption. Keep its midpoint within 4% of the area's width and 3% of its height from the center. Leave empty space around the drawing and between groups. Keep strokes clear of labels.

On a persistent source-document sheet, measure text at each resting 1920 × 1080 view. In focused reading views, keep body and box text at least 48 px, headings at least 60 px, and tags and arrow labels at least 34 px. Keep text at 24 px or more in the dedicated whole-sheet overview. Use `boardHeading` to draw an underline that spans the text and extends up to 8% beyond each edge. Leave at least 1.5 times the gap between boxes between the underline and the first box.

Show relationships with arrows, shapes, and movement. Keep an arrow's shaft at least 120 px long and at most 1.15 times the wider box it connects. Measure the full shaft, including curves. For a labeled arrow between columns, keep the horizontal gap within the label width plus 64 board pixels. Draw straight arrows between aligned ports. Between offset rows, draw a smooth curve that enters the target horizontally. Give arrows from the same box separate ports and keep their paths apart. Check that the shaft starts on the visible source edge and a full arrowhead touches and points into the target edge. Place each label above its own arrow, clear of the ink. Follow the same continuous path when highlighting an arrow. Leave at least 48 px between unrelated marks and at least 24 px between a label and its enclosing frame.

Fit boxes and panels to their contents. Keep a panel within 1.5 times the content width plus 64 board pixels. Enlarge the picture inside a panel before widening its frame. Boxes of the same role in a column or row share a width sized to the group's widest text. Use `boxSeries` to size and align them on a common center line. Use `stackRow` when a column mixes cards, headings, or rows of several nodes. Use `sideLabel` to hang labels beside a card. The column and camera stay centered on the main drawing, with room for labels outside it. Use `iconBoxLayout` to center card text between the icon's right edge and the right edge of the box.

The checker flags width differences greater than 3% of the widest sibling in a series. A text-bearing box can use up to 1.5 times its group's widest text row plus 64 px of horizontal padding. A side icon beside the text adds its own width and 32 px to that allowance.

The checker flags a horizontal difference greater than 1% of frame width between stacked rows at the current zoom. It uses the midpoint of each row's bounds and excludes side labels and status icons defined as side attachments.

- Good still. Three evenly spaced document cards have an icon on the left and one centered sentence each.
- Bad still. The cards step in and out at both edges, and their labels sit at different distances from the cards.

Use captions for sentences. Draw headings, names, arrow labels, and short tags of at most 12 full-width units. Keep labels of six or more characters out of the caption except for declared item names and phrases shared deliberately with the narration. Use the full names declared in `story.example.terms` where the example needs a longer name or the narration says that name. Put document lines that viewers need to inspect in `story.example.material` and set `mark.material` to `true` on the corresponding strokes. An isolated view can show six text-bearing boxes and 96 full-width text units. A persistent sheet preserves its spatial relationships in the wider view. The checker counts a printable ASCII character as 0.57 units. Draw label-and-value relationships and alternatives with marks instead of spacing or slashes.

Use `kindTag` to place an icon and word on the top-right border of a graph box. Center the name inside the box on both axes. Leave at least 48 board pixels between graph boxes.

Keep all marked source document lines verbatim. Assign them to `sourceDocuments` in the order declared in `story.example.material`. Use `sourceDocumentPage` to reserve space for the left icon and center the sentence. The check measures this space from the drawn outline and icon. Wrap a sentence only when it exceeds that width at the normal size. A lifted word travels from its highlighted source to its box while the original stays legible.

## Review the drawings

Open each scene with a picture from the running example. Tie the paper or tool introduction to the action just shown. Keep the figure and paper near the method. List supplementary references as links below the stills.

Check the storyboard for missing steps. Use a still from the end of each hold to check legibility and continuity. Fix the board and rebuild the stills and scene list before rendering any requested scene.

Use `at` on a draw step to start the ink at the phoneme onset of its phrase. The pen works at 24 characters/s for writing and 2,100 board px/s for strokes, with one frame between successive marks in a group. The checks allow 19–29 characters/s and 1,680–2,520 board px/s with frame rounding. They also check for a speed jump of more than 35% between nearby marks of the same kind. Hold finished ink through the rest of the line. If the line runs out of drawing time, carry ink forward, begin earlier where the narration permits, or simplify optional marks. Start earlier to finish every source sentence and close every box outline. Run `npm run check:boards` and `npm run check:video` to check text, timing, and progressive drawing. Pass `-- --chapter <chapter-id>` to check a single chapter. Inspect frames during each entrance to confirm that custom strokes visibly follow the pen progress.
Keep the `.opening.json` file beside a rendered chapter video so the check can verify the opening against the scene list and the rendered file.

Trace relation arrows with the board pen at the drawing's usual stroke width. Keep the fixed symmetric wings and leave 16 board pixels from the source and 13 from the target. Put each relation name alongside the middle of its path. Use a shallow curve for a relation in a row, a rounded elbow for table or process links, a shared trunk and fan for one-to-many branches, a return curve for repetition, and converging curves for inputs that merge. A sweeping continuation can be drawn during a pan when the caption links two areas. Use one outlined eraser throughout. Sweep the declared discard marks together while leaving unrelated ink intact.

## Arrow part proposed for review

The box outline is a 7 px pen in the 1920 px composition. Draw the shaft and both wings separately with the same sample spacing, wobble and pressure as that outline. Start the wings at different points in the shared brush rhythm so their edges vary slightly. Measure at full size. Each wing is 3.5–4 stroke widths and at least 22 px. The opening spans 40–50 degrees, symmetric around the actual end tangent. Leave 10–14 px before the target outline. Allow at least 120 px of shaft. Move the parts apart when a route is too short. Keep labels outside the curve with at least half a text height of clearance.

For board arrows, project the sampled shaft used for drawing through each final resting camera in its reading area. Measure the visible part of that path without the wings. Check the 120 px minimum at reading zoom and give each direction of a rounded elbow at least 90 px. The final chapter pull-back shows the same shared ink at overview scale. Keep labels connected to the parts they name, related text one text height apart, and neighboring boxes in one family at least the taller box's height apart.

Leave at least one label text height from a label box outline to an unrelated illustration. Render from the approved resting cameras. Reuse local verified recordings at their measured speech boundaries, then check each decoded cue against its WAV and each rendered rest against the approved still.

Highlight the lower half of the exact words being spoken with a stronger translucent chisel stroke. Start no more than 0.15 s from the verified word onset and finish within the phrase. Audit both ends within 8 px and keep contrast at 4.5:1 or higher. Preserve text and ruling lines through the sweep. Wait at least 0.6 s after speech and drawing are complete before moving.

Erase only to replace named ink, including anything attached to it. Compare the first fully wiped frame with an independent rendering of the surviving marks.

Use a straight path for aligned parts, a shallow arc for a relation on the same row, and an elbow with a rounded corner for a change of axis. A fan splits at a junction and drops perpendicular into each target. A merge brings separate inputs together at one junction and continues with a single head. A return path carries a feedback loop. Use a wide arc during a pan when the narration links two board areas. Preserve the curve's direction within each bend. Keep routes clear of boxes and other arrows except at declared junctions.

The gallery audit measures shaft length, width, wings, end tangent, endpoint clearances, crossings, curvature reversals and label clearance. It compares high-frequency centreline deviation per 100 px and stroke-width variance with equal-length runs of the box outline. Approve the 100% size gallery before applying the part to chapter ink or adding its checks to the approval ledger.

For a chapter plan, show each teaching unit with its caption range, one-page sketch, measured fit, page count, redraw plan and pull-back choice. Later proof phases check the rendered rest views, camera, pen, audio and chapter playback.

Draw a mark at the caption that introduces it. Keep labels one text height apart and attached to the parts they describe.
