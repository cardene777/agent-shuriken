---
name: whiteboard-explainer
description: Build a hand-drawn whiteboard explainer with a storyboard, a caption-by-caption scene list, and optional per-scene video.
---

# Whiteboard Explainer

Talk to the user in the language they write in.

1. Agree on what the viewer should understand or be able to do. Group the steps under chapter titles and give each scene a short name.
2. From this skill, go up two directories to find `scaffold.mjs`. Run `node /path/to/scaffold.mjs "/path/to/new-explainer"`. To compare knowledge graph methods on public sample documents, add `--example knowledge-graph`.
3. In the new project, edit `story.json`. Give each caption one spoken line, a short label to draw, and an icon from `src/videos/whiteboard/board/icons.ts`. Run `npm run storyboard`. Show `out/storyboard.html` and settle the scene order before drawing.
4. Run `pnpm install --ignore-scripts` from the project folder. The default board puts up to four scene diagrams on each sheet. Edit `src/boards.ts` for a custom board that needs a different composition. Follow the [board rules](../../docs/board-rules.md).
5. Run `npm run check:boards`, then `npm run stills` and `npm run scene-list`. Open `out/review/index.html` for review. Copy the whole review folder when sharing it.
6. Use the [review skill](../whiteboard-review/SKILL.md) to check the storyboard and drawings. After a fix, run the check and exports again.
7. Write a video only when the user asks for one. Run `npm run render -- --scene <scene-id>` from the project. It produces one MP4 under `out/video/`.
