import {mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {renderStill, selectComposition} from '@remotion/renderer';
import storyModel from './story.cjs';
import boardModel from './board-model.cjs';
import fingerprints from './scene-hashes.cjs';
import {withRenderer} from './render-project.mjs';

const story = storyModel.readStory();
const scenes = story.chapters.flatMap(chapter => chapter.scenes);
const hashes = fingerprints.sceneHashes(scenes);
const dir = fileURLToPath(new URL('../out/review/stills/', import.meta.url));
await mkdir(dir, {recursive: true});
await withRenderer(async (renderer) => {
  for (const scene of scenes) {
    const composition = await selectComposition({...renderer, id: scene.id});
    for (const {id, frame} of boardModel.reviewFrames(scene)) {
      await renderStill({...renderer, composition, frame, imageFormat: 'png', scale: 0.5,
        output: join(dir, id + '.png')});
    }
  }
});
await writeFile(join(dir, 'scene-hashes.json'), JSON.stringify(hashes));
console.log('Wrote caption stills to out/review/stills');
