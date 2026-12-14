---
name: whiteboard-review
description: Review a whiteboard explainer storyboard and its offline scene list with one still per caption.
---

# Whiteboard Review

Talk to the user in the language they write in.

1. Read the project storyboard and compare it with the agreed outcome. Check whether the order and examples let the viewer reach that outcome. Flag claims that need evidence.
2. Run `npm run check:boards` in the project. Read each diagnostic with its scene and mark.
3. Open `out/review/index.html` and choose each chapter in the dropdown. Check every still against its caption, including changes inside a scene. Look for clipped marks, crowded labels, arrows that cross other content, flat stretches, and camera moves that hide a step.
4. Check the transitions between chapters. Point to the chapter, scene, and caption when reporting a change. Follow the [board rules](../../docs/board-rules.md).
5. Run the check again and regenerate the stills and scene list after edits. Review the regenerated page before any video render the user requests.
