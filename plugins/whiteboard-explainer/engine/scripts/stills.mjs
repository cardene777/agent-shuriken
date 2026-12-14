import {mkdir, readFile, writeFile, rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {renderStill, selectComposition} from '@remotion/renderer';
import storyModel from './story.cjs';
import boardModel from './board-model.cjs';
import fingerprints from './scene-hashes.cjs';
import {withRenderer} from './render-project.mjs';

const story = storyModel.readStory();
const selected = storyModel.selectStory(story, process.argv.slice(2), 'stills');
const scenes = selected.chapters.flatMap(chapter => chapter.scenes);
const hashes = fingerprints.sceneHashes(story.chapters);
const dir = fileURLToPath(new URL('../out/review/stills/', import.meta.url));
await mkdir(dir, {recursive: true});
await withRenderer(async (renderer) => {
  const compositions = new Map();
  for (const scene of scenes) {
    const {id} = boardModel.sceneBoard(scene.id);
    if (!compositions.has(id)) compositions.set(id, await selectComposition({...renderer, id}));
    const composition = compositions.get(id);
    for (const {id, frame} of boardModel.reviewFrames(scene)) {
      await renderStill({...renderer, composition, frame, imageFormat: 'png',
        output: join(dir, id + '.png')});
    }
  }
});
const manifest = join(dir, 'scene-hashes.json');
const previous = await readFile(manifest, 'utf8').then(JSON.parse, error => {
  if (error.code !== 'ENOENT') throw error;
  return {};
});
for (const scene of scenes) previous[scene.id] = hashes[scene.id];
const updated = Object.fromEntries(Object.entries(previous).filter(([id, hash]) => hashes[id] === hash));
const pending = join(dir, 'scene-hashes-' + process.pid + '.json');
await writeFile(pending, JSON.stringify(updated));
await rename(pending, manifest);
console.log('Wrote caption stills to out/review/stills');
