# Whiteboard Explainer

Build a storyboard, draw an animated whiteboard, and review it as an offline scene list. Run a separate command when you want an MP4 for a scene.

## Quick start

Start from a public topic or a local implementation with [the two production routes](docs/intake.md). Review the stills before building motion or video.

For an authored series, `render-explainer-stills.mjs` writes the drawings and a single offline chapter review page with narration and sources. After still approval, `render-explainer.mjs` verifies speech, produces a motion proof, renders the approved chapter, and checks the result. The review can switch between the local voice tracks supplied for a chapter. The scaffold below also provides the starter and legacy scene commands.

From the installed plugin directory, run:

```bash
node scaffold.mjs "/path/to/new-explainer" --example knowledge-graph
node setup-runtime.mjs "/path/to/new-explainer"
cd "/path/to/new-explainer"
npm run storyboard
npm run check:boards
npm run stills
```

Open `out/review/index.html`. Copy the whole `out/review` folder to share the page with its stills. Omit `--example knowledge-graph` to start with a blank-topic outline. The Japanese example uses three short documents about the Curies to build a graph, answer a question across documents, and show the four stages and their methods. See the [source notes](examples/knowledge-graph/notes.md).

Pass `-- --scene <scene-id>` or `-- --chapter <chapter-id>` to `npm run stills` to render part of the project. The same review page keeps the scenes already rendered, and its dropdown switches among their chapters. Run `npm run scene-list` to rebuild the page from the existing stills.

Chapter 3 of the example has a stills-only storyboard. From the plugin directory, run `node examples/knowledge-graph/chapter-three-stills.mjs <project> <scratch-output> <chapter-1-heading-reference.png>` against the scaffolded example. The command writes the stills, contact sheet, and check report to the scratch directory. Review the contact sheet before moving the storyboard page and its images into the chapter review folder.

For an approved chapter 3 delivery, install `chapter-three-delivery.json` as `authored-chapter.json` in the project. Run `render-authored-chapter.mjs` with the project directory and the verified narration as `female=<report.json>`. Regenerate the scene list with `--require-narration`, then run `check:video`.

For Japanese narration, install uv and FFmpeg (including ffprobe), start AivisSpeech locally, and run `npm run voice:setup` in the project. Render with `npm run render -- --chapter what-is-a-graph` and regenerate the scene list to play the narrated video.

## Skills

- [Whiteboard Explainer](skills/whiteboard-explainer/SKILL.md) plans the story, builds the boards, and writes the review page.
- [Whiteboard Review](skills/whiteboard-review/SKILL.md) checks the outline and each caption still.
- [Whiteboard Illustration Creation](skills/whiteboard-illustration-creation/SKILL.md) draws, traces and reviews new illustration parts before registration.

## Requirements and data

The engine uses Node.js 20 or later, pnpm, React, TypeScript, and Remotion. The local dependency install contacts the npm registry. Remotion may download a compatible Chromium browser and render binaries on first use. Set `WHITEBOARD_CHROME` to a compatible local browser executable if one is already available.

`setup-runtime.mjs` reuses one installation in `~/.local/share/whiteboard-explainer/node`. Override it with `WHITEBOARD_NODE_HOME`. The workspace link supports its npm scripts without copying dependencies. Voice setup uses the shared `WHITEBOARD_VOICE_HOME` (default `~/.local/share/whiteboard-explainer/voices`) for the inference environment, models and reference clips. Keep any local transcription model there under `transcription/`.

Use `node engine/scripts/scratch.mjs size <workspace>` to see temporary bytes and `node engine/scripts/scratch.mjs clean <workspace>` to clear abandoned jobs. The production renderer clears its own frames, temporary video and bundle on exit. Cleanup is limited to inactive jobs in `.context/whiteboard-tmp/`. It preserves approved frames, final videos, chosen clips, cue times and review records.

The scaffold copies only plugin files into a new directory. Project commands read `story.json` and the local drawing code. They write the storyboard, review page, stills, and any explicitly requested video under `out/`. The commands do not upload the project or send it to a service. The browser and review pages can use local system fonts.

Voice setup downloads Python packages and model weights from GitHub, PyPI, Hugging Face, and AivisHub. It sends fixed reference sentences to AivisSpeech on loopback. Voice and recognition weights, references, and clips stay in `~/.local/share/whiteboard-explainer/voices` (override with `WHITEBOARD_VOICE_HOME`). Irodori-TTS v5 Small synthesis and HuBERT phoneme recognition run locally. See [narration and reading rules](docs/how-it-works.md#narration).

See [how it works](docs/how-it-works.md) and the [board rules](docs/board-rules.md).
