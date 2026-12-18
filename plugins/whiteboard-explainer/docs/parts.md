# Whiteboard drawing parts

Body text defaults to 48 px. When scaling a drawing, measure its outline and lettering together in the resting view. Use neutral outlines and gestures to distinguish researchers without modelling real faces.

## Illustration and icon gallery

Run `npm run parts-gallery` from a scaffolded project to assemble the current illustrations, icons and parts into `out/review/parts.html`. Rebuild the gallery whenever a definition changes. Add its Japanese name and meaning to `scripts/parts-gallery-labels.json` when adding a definition.

Follow [whiteboard illustration creation](../skills/whiteboard-illustration-creation/SKILL.md) when a subject is missing. Preview traced paths in the actual renderer with `--candidates <file>` and use the registration check before sharing the updated gallery.

For the knowledge graph example, run `node examples/knowledge-graph/render-chapter-drawings.mjs <project> --asset-usage` from the plugin folder and save its JSON output. Pass it as `--usage <file>` to the gallery command so every definition lists its chapter and page headings. The usage pass reads the drawings without rewriting stills or video.

Run the gallery command with `--blind <folder>` to produce numbered sheets. Give a first viewer only the sheets and ask them to identify every image without seeing its name or context. After collecting the answers, use `key.json` to match the numbers and keep the literal replies. Pass `--review <file>` with the sheet signature and an `answers` array containing each `number`, `answer` and `correct`. The page marks misidentified pictures and definitions that no page uses. Use `--project <folder>` for an existing scaffold's dependencies when running the plugin script directly, and `--output <file>` to select another output file.

## Reference illustrations

Pass the drawing, centre and outline height to `referenceIllustration`. The board brush draws the selected contours in order with the same ink and stroke width. Measure the rendered ink when fitting a drawing in a box. Keep supporting illustrations within three body text lines.

| Part | Artwork and license |
| --- | --- |
| Peep with a bun, bust and head | [Open Peeps 16 by Pablo Stanley](https://cdn.prod.website-files.com/5e51c674258ffe10d286d30a/5e535216550b76cb4af21e3d_peep-16.svg), CC0 1.0. Traced hair, face and shoulders. |
| Peep with curls, bust | [Open Peeps 23 by Pablo Stanley](https://cdn.prod.website-files.com/5e51c674258ffe10d286d30a/5e535367f5fa1a2eedf59e1d_peep-23.svg), CC0 1.0. Traced hair, face and shirt contours. |
| Flask | [Tabler Icons flask](https://github.com/tabler/tabler-icons/blob/v3.46.0/icons/outline/flask.svg), MIT. |
| Medal | [Tabler Icons medal](https://github.com/tabler/tabler-icons/blob/v3.46.0/icons/outline/medal-2.svg), MIT. |

The peeps are generic characters. Use hair silhouettes to tell them apart. See the [third-party notices](../NOTICE.md) for the source files and the Tabler license.

## Relation drawings

Use slot lines for correspondence, a tree for growth, a mirrored pair for comparison or separation, and ordered arrows for flow or cause. Keep entity labels under the art and relation labels at the arrow midpoint. Use a banner for a signpost and an open enclosure for an overview cluster. Supporting icons are limited to three body lines. For Quick, Draw! fallback art, use records marked `recognized: true`, keep the original stroke order, and list Google and CC BY 4.0 in the [asset notice](../NOTICE.md).

## Researcher

Name, position, pose, neutral hair and scale. Draw head, hair, shoulders, face, name and gesture. The figure is about 3.3 body lines tall. Leave space below the shoulder line for the name. The available poses are pointing, holding paper, thinking and waving.

![Researcher](assets/parts/researcher.webp)

## Speech bubble

Pass a few words and the position. Draw the contour and tail first, then letter at 0.75× body size. The width comes from the text plus 26 px of padding per side.

![Speech bubble](assets/parts/bubble.webp)

## Paper sheet

Pass a short title, verified year and position. Draw the sheet and fold before lettering the two lines at 0.8× body size. Keep the title at least 10 px below the fold.

![Paper sheet](assets/parts/paper.webp)

## Document stack

Pass position, optional count, scale and sheet count. Draw the top outline, exposed edges and writing, then label the count. The top is about six body lines wide.

![Document stack](assets/parts/stack.webp)

## Computer

Pass a position, expression and scale. Draw screen, stand and face. The question variant ends with a question mark about 1.4× body size above the screen.

![Computer](assets/parts/computer.webp)

## Highlighted sentence

Use the fine pen for lettering, outlines, arrows and illustrations. The red pen shares the ink brush profile and uses red ink and a red barrel for judgments. Sweep the yellow chisel highlighter over the lower half of the letters using a stronger translucent tint. Show the wide sprite at the active tip. Match each end within 8 px and preserve text contrast of at least 4.5:1. Start the swipe within 0.15 seconds of the verified phrase onset and finish before the phrase ends.

Pass exact text as ordered spans, the centre, and which spans to emphasize. Write from left to right at body size and keep the sentence on one line.

![Highlighted sentence](assets/parts/sentence.webp)

## Pattern slots

Choose the person, place, thing, or year kind and pass the centre and optional width. Draw the outline first, then the kind at 0.76× body size. Spread out labels and particles beside the slots.

![Pattern slots](assets/parts/slots.webp)

## Graph node

Pass name, kind, centre and optional width. Draw outline, name at body size and kind at about 0.6×. Automatic width leaves about 26 px of padding per side.

![Graph node](assets/parts/node.webp)

## Labelled edge

Give source and target points plus a label position. Draw the shaft and head, then the label at 0.75× body size. Preserve 12 px of clearance along the arrow.

![Labelled edge](assets/parts/edge.webp)

## Pair mark

Pass centre and scale. Draw a person, linking line and tag in that order. Icons are about 1.6 body lines high with clear space on both ends of the line.

![Pair mark](assets/parts/pair.webp)

## Result marks

Choose ×, ✓ or ＝？ and pass the position. Write the mark at 1.5× body size. Leave room around it so it identifies one result.

![Result marks](assets/parts/marks.webp)

## Tool

Pass the tool name and centre. Draw a wrench about 1.9 body lines high, then its name at body size with space after the icon.

![Tool](assets/parts/tool.webp)

## Short connector

Pass endpoints, optionally one control point, and whether to draw a head. Draw the shaft first, then the head. For a transition, attach the two endpoints to visible parts of the actual lesson, such as a highlighted span, pattern slot, graph node or known pair. Keep both parts and the whole line in the same resting view. Leave 12 px of clearance from ink, including at both ends.

![Short connector](assets/parts/connector.webp)

## Board label

Pass the words, centre and optional size and ink. Write the short label from left to right at body size by default. Keep it next to the mark it names. The engine uses its current Japanese font.

![Board label](assets/parts/label.webp)

## Open enclosure

Draw a loose, unfilled outline with deliberate openings around a cluster that needs grouping. Pull back to the whole board first, then draw the outline in reading order with the closing narration. Keep clearance from other outlines, labels, and boxes.

![Open enclosure](assets/parts/enclosure.webp)

## Blackboard eraser

Sweep the small block across the affected marks. The ink disappears along its path, with adjacent ink preserved. Use an on-screen eraser for changes and remove temporary ink before the final pullback.

![Blackboard eraser](assets/parts/eraser.webp)

Trace relation arrows with the board pen at the drawing's usual stroke width. Keep the fixed symmetric wings and leave 16 board pixels from the source and 13 from the target. Put each relation name alongside the middle of its path. Use a shallow curve for a relation in a row, a rounded elbow for table or process links, a shared trunk and fan for one-to-many branches, a return curve for repetition, and converging curves for inputs that merge. A sweeping continuation can be drawn during a pan when the caption links two areas. Use one outlined eraser throughout. Sweep the declared discard marks together while leaving unrelated ink intact.

## Hand-drawn arrow part

The box outline is a 7 px pen in the 1920 px composition. Draw the shaft and both wings separately with the same sample spacing, wobble and pressure as that outline. Start the wings at different points in the shared brush rhythm so their edges vary slightly. Measure at full size. Each wing is 3.5–4 stroke widths and at least 22 px. The opening spans 40–50 degrees, symmetric around the actual end tangent. Leave 10–14 px before the target outline. Allow at least 120 px of shaft. Move the parts apart when a route is too short. Keep labels outside the curve with at least half a text height of clearance.

Use a straight path for aligned parts, a shallow arc for a relation on the same row, and an elbow with a rounded corner for a change of axis. A fan splits at a junction and drops perpendicular into each target. A merge brings separate inputs together at one junction and continues with a single head. A return path carries a feedback loop. Use a wide arc during a pan when the narration links two board areas. Preserve the curve's direction within each bend. Keep routes clear of boxes and other arrows except at declared junctions.

The gallery audit measures shaft length, width, wings, end tangent, endpoint clearances, crossings, curvature reversals and label clearance. It compares high-frequency centreline deviation per 100 px and stroke-width variance with equal-length runs of the box outline. The approval ledger runs the same geometry and brush checks on chapter boards.
