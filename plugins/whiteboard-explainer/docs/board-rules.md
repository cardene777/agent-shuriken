# Board rules

## Use the sheet

Everything enters by being drawn. Write the group's heading and underline first. Use `draw` for its content from top to bottom and left to right, or in the order the narration introduces it. Finish each box with its icon, text, and tag before starting the next. Add a kind tag later when the narration introduces it then. Finish each outline, underline, joining line, and arrow in one continuous movement. Draw each arrow from the source box edge through the head at the target edge, then write its label before the next arrow. Draw icons and highlights too. Use `camera` to show other parts of the sheet and use a targeted eraser sweep when the drawing changes. You can move a word that is already on the board into a node as you draw its box. A `replace` step or an opacity change cannot add new ink.

Wipe a small sheet after the reader has seen the whole scene. On a large sheet, move the camera to the current drawing, and hold the whole sheet at least once in the chapter. Revisit an earlier document or diagram with the camera. Turn the page visibly when the subject changes. For a correction, sweep away the affected ink and draw its replacement in place. Erase each affected arrow in full with its head, label, and any highlight. Draw the whole arrow again and then its label.

Draw the chapter number and title from the scene list. Underline the title with at most 8% of its width extending past either edge. Put the chapter point in the opening caption and speak it with the number and title. Start the opening narration as the title pen starts. Erase the opening within 0.5 seconds. Keep numbered scene headings in the scene list and continue directly between the teaching drawings.

Plan a large sheet as one 3840 × 2160 drawing. After drawing a part, pull back to add its connection. Keep text and icons inside the frame. Leave the whole-sheet view on screen long enough to see how the parts relate.

## Lay out the marks

Use the page grid to reserve an aligned title, shared content columns and rows, and a fixed credit area. Compare closed frames with credits at the lower right and top and left page rules with credits in the upper-right title area. Use a subject icon with the heading and reuse the icon vocabulary for things the viewer needs to recognize. Use the same source credit card throughout a chapter. A book identifies a paper and a wrench identifies a software tool. Show the name, kind, and verified year when available. The layout check verifies that fixed-width credits fit, their area clears the title, and the finished body text is readable in the overview.

Set `reviewPages` to select the finished ink for each page and run `npm run look -- --chapter <chapter-id>` to compare whole-sheet and page close-ups in Remotion stills before approving a video layout.

Use `chapter.pageRelations` in the story to connect pages into one sheet. For each arrow give `from`, `to`, `label`, the caption ID in `line`, and the exact spoken `phrase` that explains it. Start drawing the arrow on that phrase when moving the chosen layout into the video. Keep the shafts in the gutters and place each label above the horizontal part of its shaft. The look check verifies the caption phrase, frame endpoints, clearance, and lack of crossings.

On framed pages align source cards on one lower-right baseline. Size the width to the longer text line plus the icon and padding. Center the icon vertically. Keep the name to a single line near 42 px in the close view, with the year and kind on a lighter line near 30 px. Keep both lines at least 24 px in the overview.

Add `--credits <page-id>` to the look command to compare ink cards, footnote lines, and pale tilted notes on both the selected page and the whole sheet. Ink cards and notes reuse the graph's outline and top-right kind tag. In a footnote, draw a thin rule and write the icon, name, verified year if available, and kind on one line per source. Keep the same board-unit sizes in the close and whole-sheet views so the camera scales the entire credit together.

Use `teachingView` to select complete pages on a sheet and `frameTeachingSlides` to zoom and center their ink above the caption band. The ink must fill at least 75% of the usable height or 85% of the width. Keep each blank band above and below the ink within 15% and each vertical gap within the ink within 16% of the usable height. Stack wide drawings vertically or give them separate reading views. The board and video checks also flag ink clipped at a settled camera position. When showing a deliberately wrong pair, draw generic person and object marks with a cross.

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

Open each scene with the idea in the running example. After the viewer sees what it does, introduce its paper or implementation with a caption that refers to the action or result just shown. Pin its card beside the method and keep it readable. Use the source notes for paper names, authors, venues, and years on the cards and in the scene list links. Supplementary references can appear as links in the scene list.

Check the storyboard for missing steps. Use a still from the end of each hold to check legibility and continuity. Fix the board and rebuild the stills and scene list before rendering any requested scene.

Use `at` on a draw step to start the ink at the phoneme onset of its phrase. The pen works at 24 characters/s for writing and 2,100 board px/s for strokes, with one frame between successive marks in a group. The checks allow 19–29 characters/s and 1,680–2,520 board px/s with frame rounding. They also check for a speed jump of more than 35% between nearby marks of the same kind. Hold finished ink through the rest of the line. If the line runs out of drawing time, carry ink forward, begin earlier where the narration permits, or simplify optional marks. Start earlier to finish every source sentence and close every box outline. Run `npm run check:boards` and `npm run check:video` to check text, timing, and progressive drawing. Pass `-- --chapter <chapter-id>` to check a single chapter. Inspect frames during each entrance to confirm that custom strokes visibly follow the pen progress.
Keep the `.opening.json` file beside a rendered chapter video so the check can verify the opening against the scene list and the rendered file.
