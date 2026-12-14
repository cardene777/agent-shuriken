---
name: whiteboard-explainer
description: Build a hand-drawn whiteboard explainer with a storyboard, a caption-by-caption scene list, and optional per-scene video.
---

# Whiteboard Explainer

Talk to the user in the language they write in.

1. Agree on what the viewer should understand or be able to do. Group the steps under chapter titles and give each scene a short name.
2. From this skill, go up two directories to find `scaffold.mjs`. Run `node /path/to/scaffold.mjs ".context/<explainer>"`. Add `--example knowledge-graph` for a scene that turns three public teaching sentences into a graph. Use that same project folder for every scene and chapter.
3. In the new project, edit `story.json`. Give each caption one spoken line, a short label to draw, and an icon from `src/videos/whiteboard/board/icons.ts`. Run `npm run storyboard`. Show `out/storyboard.html` and settle the scene order before drawing.
4. Run `pnpm install --ignore-scripts` from the project folder. Build one scene. Use shapes, nodes, arrows, highlights, and movement to show the mechanism on one connected sheet. Put explanations and first-use definitions in the captions. Draw only the example's source words, names, or short values. Follow the [board rules](../../docs/board-rules.md).
5. Run `npm run check:boards`, then `npm run stills -- --scene <scene-id>`. Apply the [review skill](../whiteboard-review/SKILL.md) and show `.context/<explainer>/out/review/index.html` to the owner. Wait for approval of that scene before drawing the rest of its chapter.
6. After scene approval, draw the rest of that chapter and run `npm run stills -- --chapter <chapter-id>`. Each partial run keeps the other stills and refreshes the same page. Use the dropdown to switch among chapters with rendered scenes or show all of them. Wait for approval of the chapter before drawing other chapters. Run the same commands after changes and copy the whole `out/review/` folder to share the page with its stills.
7. Write a video only when the user asks for one. Run `npm run render -- --scene <scene-id>` from the project. It produces one MP4 under `out/video/`.

Give each box at most two lines. Keep each line within 14 full-width units and each heading within 16. Use at most six text-bearing boxes and 96 full-width text units in a frame. Replace label-and-value rows and slash-separated strips with marks that show the relationship. Center the content in the area above the caption bar within 4% of its width and 3% of its height.

Fill at least 60% of either board dimension by zooming in on the group or enlarging the type. Keep the gaps short as you scale. Use `boxSeries` for boxes of the same role in a row or column. They share the width of the widest text plus padding and line up along a common center line. Align outside labels with their boxes and center text in the space beside a side icon. Keep arrows between boxes at or below 1.15 times the wider box.

- Good still. Three evenly aligned document cards hug the longest line in the stack, and the camera makes the stack fill most of the board height.
- Bad still. Three document cards step in and out at the edges, and their labels sit at different distances from the cards.
