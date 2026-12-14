import {renameSync} from 'node:fs';
import {mkdir, mkdtemp, rm} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {renderStill, selectComposition} from '@remotion/renderer';
import storyModel from './story.cjs';
import boardModel from './board-model.cjs';
import fingerprints from './scene-hashes.cjs';
import review from './make-pages.cjs';
import {withRenderer} from './render-project.mjs';

const story = storyModel.readStory();
const selected = storyModel.selectStory(story, process.argv.slice(2), 'stills');
const scenes = selected.chapters.flatMap(chapter => chapter.scenes);
const hashes = fingerprints.sceneHashes(story.chapters);
const {stillsDir, manifest, readManifest, withReviewLock, writeReviewFile, writeSceneList} = review;
await mkdir(stillsDir, {recursive: true});
const staging = await mkdtemp(resolve(stillsDir, '..', '..', '.stills-'));
const rendered = [];
try {
  await withRenderer(async (renderer) => {
    const compositions = new Map();
    for (const scene of scenes) {
      const {id} = boardModel.sceneBoard(scene.id);
      if (!compositions.has(id)) compositions.set(id, await selectComposition({...renderer, id}));
      const composition = compositions.get(id);
      for (const {id, frame} of boardModel.reviewFrames(scene)) {
        const file = id + '.png';
        await renderStill({...renderer, composition, frame, imageFormat: 'png', output: join(staging, file)});
        rendered.push(file);
      }
    }
  });
  withReviewLock(() => {
    const previous = readManifest();
    for (const {id} of scenes) previous[id] = hashes[id];
    const updated = Object.fromEntries(Object.entries(previous).filter(([id]) => Object.hasOwn(hashes, id)));
    for (const file of rendered) renameSync(join(staging, file), join(stillsDir, file));
    writeReviewFile(manifest, JSON.stringify(updated));
    console.log('Wrote caption stills to out/review/stills');
    writeSceneList(story);
  });
} finally {
  await rm(staging, {recursive: true, force: true});
}
