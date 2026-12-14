import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {renderMedia, selectComposition} from '@remotion/renderer';
import storyModel from './story.cjs';
import boardModel from './board-model.cjs';
import {withRenderer} from './render-project.mjs';

const [option, id, ...rest] = process.argv.slice(2);
const scenes = storyModel.readStory().chapters.flatMap(chapter => chapter.scenes);
if (option !== '--scene' || rest.length || !scenes.some(scene => scene.id === id)) {
  console.error('Usage: npm run render -- --scene <scene-id>');
  process.exit(2);
}
const dir = fileURLToPath(new URL('../out/video/', import.meta.url));
await mkdir(dir, {recursive: true});
await withRenderer(async (renderer) => {
  const {compositionId, frameRange} = boardModel.sceneRange(id);
  const composition = await selectComposition({...renderer, id: compositionId});
  await renderMedia({...renderer, composition, concurrency: 2, codec: 'h264', scale: 0.5,
    frameRange,
    outputLocation: join(dir, id + '.mp4')});
});
console.log('Wrote out/video/' + id + '.mp4');
