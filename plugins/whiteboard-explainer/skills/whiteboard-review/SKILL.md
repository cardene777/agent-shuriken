---
name: whiteboard-review
description: Review a whiteboard explainer storyboard and its offline scene list with one still per caption.
---

# Whiteboard Review

Talk to the user in the language they write in.

1. Read the narration alone, from the opening to the last line, before looking at stills. Check that each line follows in meaning, the example answers the opening question, every introduced item returns, and each chapter takes up the previous handoff. Judge the wording independently of the recorded links. Flag claims that need evidence and lines that describe the pen without explaining the result.
2. Run `npm run check:boards` in the project. Read each diagnostic with its scene and mark.
3. Open `out/review/index.html`. Check every still against its caption. For video, compare the start and end frame of every spoken line with that line. Check that pointed-to ink is complete at the start unless the line announces its drawing. Look for clipped marks and camera moves that hide a step.
4. Check the transitions between chapters. Point to the chapter, scene, and caption when reporting a change. Follow the [board rules](../../docs/board-rules.md).
5. Run the check again and regenerate the stills and scene list after edits. Review the regenerated page before any video render the user requests.

- One big sheet. Follow one connected diagram across the scene. Flag a view that fits several unrelated mini-boards into one frame.
- Breathing room around arrows. Check that arrows leave room around the marks they connect, and that their labels and arrowheads are easy to follow.
- Everything enters by being drawn. In the video, trace each box outline, follow each arrow from its tail, and watch words, icons, and highlights form in caption order. Flag ink that appears fully formed when a step swaps content or changes opacity. A camera pan can bring already drawn ink back into view.
- Transitions. Run `npm run check:video` before reviewing motion. It checks each ink entrance and samples the board every 0.25 seconds for a caption over empty ink or two text marks above 20% opacity that overlap by more than 20% of the smaller area. In the video, check that erases stay between captions and take at most 0.5 seconds.
- Terms at first use. Check that the caption or narration explains each unfamiliar term where it first appears.
- Sources on the board. Check that each scene opens on the idea in the running example. Flag a name, source card, or corner credit that appears before the viewer sees what the idea does. Check that the caption introducing the source refers to the action or result just shown. Check that the corner credit appears on the method drawing only after that introduction.
- Chapter references. Check that the last scene arranges papers in year order and implementations on a separate row, and that the scene list links to those references under the chapter title. Compare the paper names, authors, venues, and years on scene cards, in the timeline, and in the scene list links with the source notes.
- Picture over text. Check that the mechanism is visible in the shapes, marks, arrows, and movement. Read the caption for the explanation.
- Centered content. Check the margins to the left and right and above and below the drawing, using the area above the caption bar. Flag a drawing that leaves half the sheet empty.
- Even rows and columns. Check that boxes of the same role share the width of the widest text in the group. Vertically stacked rows share a horizontal center within 1% of the frame width. Side labels hang outside the column and are excluded from its center. Check that card text is centered between the icon and the right edge of the card.
- Stretched sideways. Flag boxes with excess room beyond the widest text in their group and columns joined by long arrows. Check that camera zoom or larger type makes the compact group fill the frame.
