---
name: whiteboard-review
description: Review a whiteboard explainer storyboard and its offline scene list with one still per caption.
---

# Whiteboard Review

Talk to the user in the language they write in.

## Independent and first-viewer review

Give a first viewer the spoken lines alone at the narration stage. Ask what connects each idea to the next and why the result follows. Record this separately from the blind stills review. Check whether the chapter recap uses drawings the viewer has already seen and brings the explanation together. Use the same review points for a researched topic and a local implementation.

Follow the [production review points](../../docs/review-points.md) and [owner feedback index](../../docs/owner-feedback.md). Drawings and rendered videos each need both reviewer roles, with zero open findings in the current round. The first viewer starts without the generation context and receives the rendered stills or both voiced videos with two-second grids and key frames. Give that reviewer the feedback index and withhold the script, plan and review log. For each image, ask what a first-time viewer understands in three seconds, where the eye starts, and what is confusing. Record a specific reason even when there is no finding. Trace marks and labels to what they mean on the painted board, read the headlines for the actual point, and check uninterrupted quotations and complete Japanese phrases. Record time for video findings and bind the still findings to the files in `review-log/chN-first-viewer.json`. In a revision, give the first viewer the previous and new rendering of every edited drawing at the same scale. Keep the previous design when the new one makes the main point harder to read. Record the comparison and bind it to the previous image hash. Require every framed box to belong to a bound line or a drawn bracket or enclosure. Proximity by itself can only identify a short unboxed label.

Share drawings only after the visual reviews pass. Record the owner's approval for the reviewed page and its digest in `approved.json` before generating speech, motion proofs or video. Share videos only after both visual reviews and the delivery gate pass.

Share stills for the whole project in one HTML review, with a chapter switch and each drawing beside its spoken lines. Compare revisions at the same display scale. During first-viewer review, ask which document or line each note points to, which words need emphasis, what the main illustration explains, and whether any connector looks forced.

For each substantive first-viewer finding, require a fix that the reviewer checks again or an open question for the owner. Prior approval of stills does not close a later comprehension or timing finding. Ask how long the finished drawing and each essential label can be read before the wipe. Check whether a reverse traversal has a visible direction and whether the sources for identity and for individual relationships can each be traced.

Use one teaching heading, centered at a fixed screen height in the approved 64 px type. Keep ordinary body text at or below that size. Center the drawing in both axes of the area below the heading and above the caption clearance. Only a declared pull-back may move the heading. Point narration markers at board content, never at a heading. Draw an illustration only when its subject and purpose are immediately apparent. Use the established depiction for a named person and verify its identity and gender against the explanation. Keep the chapter opening as the title alone.

Before showing a previous version, show the current still by itself for the three-second first glance. Record whether the heading is readable, whether the drawing reads as a centered group, and what the illustration represents and contributes. Record why no illustration is needed when the diagram stands on its own. A better comparison cannot turn an unsuccessful standalone reading into a pass. Keep Japanese example sentences as continuous text when they have no styled spans. Sample brackets and leaders against text bounds.

Connect facing box sides at their centers. Use a horizontal or vertical line or a single curve with no reversal. Keep arrowhead clearance and attach statements of missing evidence to their own document with a visible leader. Mark the words the narration is explaining at their spoken phrase.
For parallel relations between the same items, inspect the separate arrowheads and their lanes around the center of each facing side at reading size.

## Composition first

Match the arrow to what the narration relates. Use the named arrow parts in the parts reference, with the same pen as the drawings and clear space between arrowheads and bound parts. Lay out the chapter’s areas left to right and restart each row at the left. Give new marks to the caption’s area, center the title over the board, and keep the teaser in the final area. Use a single outlined eraser for each wipe, and check its identity and the arrow geometry in the approval ledger.

Review new arrow designs in the full-size gallery before applying them to any chapter. Measure the 7 px board pen, 120 px minimum shaft, 22 px minimum wing, 40–50 degree opening and 10–14 px target clearance. Keep labels half a text height from the route, and allow shared junctions only where a fan or merge declares one. Compare the shaft and each wing with equal-length box strokes for high-frequency deviation and width variance. See the parts reference for all seven kinds.

Run the project approval ledger before showing proofs. Review the pen-motion sample and the eraser sequence alongside the composed stills. Check each declared erase event again using a frame from the full export.

For an accumulating board, review the full ink and the camera map together. Check that the same ink survives when a caption continues an idea or revisits it. Each heading is written once on the board. Pans reveal neighbouring free space at reading zoom. A comparison frames two existing areas and identifies the caption phrase that calls for both. Only the ending shows the complete board. Check the rendered stops for safe area, captions, composition and arrowheads, and inspect any declared discard against the narration.

Check the pen speed against chapter one within 5%. Verify each early-ending cue leaves enough time to complete the drawing, and sample the exported audio and captions across the added pauses.

Verify that each view declares the caption’s relation shape, places its parts with that layout inside the shared art area, then passes the audit. Never approve placement by hand against the full frame.

Check maximum gaps as well as clearance. For compact correspondence, check that words read as a sentence, that the group was sized uniformly, and that each judgment mark touches its comparison line or is within 24 px of its declared target.

Check that each rendered caption fits one 1664 px line at the shared glyph size. Verify the side padding, 40 px bottom margin and at least 4.5:1 contrast. Fix long cues in the script and keep artwork clear of the reserved one-line region.

After a frame-region or shared-component edit, require a fresh audit of every chapter and inspect each `review/chN-contact.png` before sharing. Compare legacy chapter 1 to its approved output. Require the composition layouts in new chapters.

1. Read the narration alone, from the opening to the last line, before looking at stills. Check that each line follows in meaning, the example answers the opening question, every introduced item returns, and each chapter takes up the previous handoff. Give the transcript and board words to a fresh reader who has never seen the topic. Ask for every word they cannot explain and review the narration with the Japanese speaking checklist when available. Check the term list and the preceding explanation independently of the recorded links. Flag claims that need evidence and lines that describe the pen without explaining the result.
2. Run `npm run check:boards` in the project. Read each diagnostic with its scene and mark.
3. Open `out/review/index.html`. Check every still against its caption. For video, compare the start and end frame of every spoken line with that line. Check that pointed-to ink is complete when its pointing phrase begins, except when a line announces the drawing. Check that each new element starts close to the phrase that mentions it and that the pen maintains its pace. Look for clipped marks and camera moves that hide a step.
4. Check the transitions between chapters. Point to the chapter, scene, and caption when reporting a change. Follow the [board rules](../../docs/board-rules.md).
5. Run the check again and regenerate the stills and scene list after edits. Review the regenerated page before any video render the user requests.

Review every captioned still before showing the owner. Confirm that the drawing expresses the caption’s relation, then check safe area, spacing, arrow endpoints and length, label wrapping, and mirrored alignment. Review the opening and final overview too. Keep approved earlier chapters fixed and report any newly detected issues.

- One big sheet. Follow one connected diagram across the scene. Check for a whole-sheet hold and use surrounding ink to tell whether the camera returns to the same mark. Flag repeated copies, unrelated mini-boards, or an invisible page change. Inspect the full video at two frames per second. After looking away, identify the current place, where the camera went, and the marks that changed.
- Breathing room around arrows. Check the shaft leaves its source edge and the head meets and points into the target edge. Look again after a merge or other board change. Follow each highlight along the underlying arrow and check that labels clear neighboring lines.
- Everything enters by being drawn. In the video, trace each box outline, follow each arrow from its tail, and watch words, icons, and highlights form in caption order. Flag ink that appears fully formed when a step swaps content or changes opacity. A camera pan can bring already drawn ink back into view.
- Transitions. Run `npm run check:video` before reviewing motion. It checks each ink entrance and samples the board every 0.25 seconds for a caption over empty ink or two text marks above 20% opacity that overlap by more than 20% of the smaller area. Look for a single chapter opening followed by teaching drawings without scene title boards. Inspect at least four frames per second during the densest drawing to judge whether each mark follows the pen. Check that a rewrite visibly rubs out only the marks that must change. The 0.5-second limit applies to full wipes. Verify every marked source sentence and full outline, and check that graph names are centered, kind tags sit on the top-right border, and boxes keep their gap.
- Terms at first use. Check that the caption or narration explains each unfamiliar term where it first appears.
- Sources on the board. Check that each scene opens on the idea in the running example. Flag a name, source card, or corner credit that appears before the viewer sees what the idea does. Check that the caption introducing the source refers to the action or result just shown. Check that the corner credit appears on the method drawing only after that introduction.
- Chapter references. Check that citations stay readable beside their method and that the scene list links to the references under the chapter title. Compare paper names, authors, venues, and years on the cards and in the scene list with the source notes.
- Picture over text. Check that the mechanism is visible in the shapes, marks, arrows, and movement. Read the caption for the explanation.
- Centered content. Check the margins to the left and right and above and below the drawing, using the area above the caption bar. Flag a drawing that leaves half the sheet empty.
- Even rows and columns. Check that boxes of the same role share the width of the widest text in the group. Vertically stacked rows share a horizontal center within 1% of the frame width. Side labels hang outside the column and are excluded from its center. Check that card text is centered between the icon and the right edge of the card.
- Stretched sideways. Flag boxes with excess room beyond the widest text in their group and columns joined by long arrows. Check that camera zoom or larger type makes the compact group fill the frame.
