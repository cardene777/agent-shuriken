import {mkdir, mkdtemp, rename, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {renderMedia, selectComposition} from '@remotion/renderer';
import storyModel from './story.cjs';
import boardModel from './board-model.cjs';
import videoCheck from './check-video.cjs';
import {withRenderer} from './render-project.mjs';

const [option, id, ...rest] = process.argv.slice(2);
if (!['--scene', '--chapter'].includes(option) || !id || rest.length) {
  console.error('Usage: npm run render -- --scene <scene-id> | --chapter <chapter-id>');
  process.exit(2);
}
const story = storyModel.readStory();
const [chapter] = storyModel.selectStory(story, [option, id], 'render').chapters;
const isChapter = option === '--chapter';
const name = isChapter
  ? storyModel.chapterVideoName(story, story.chapters.findIndex(chapter => chapter.id === id))
  : id + '.mp4';
const selection = isChapter ? {compositionId: chapter.id} : boardModel.sceneRange(id);
videoCheck.checkVideo(selection.compositionId, selection.frameRange);
const dir = fileURLToPath(new URL('../out/video/', import.meta.url));
await mkdir(dir, {recursive: true});
const staging = await mkdtemp(join(dir, '.render-'));
try {
  const outputLocation = join(staging, name);
  await withRenderer(async (renderer) => {
    const composition = await selectComposition({...renderer, id: selection.compositionId});
    await renderMedia({...renderer, composition, concurrency: 2, codec: 'h264', scale: isChapter ? 1 : 0.5,
      muted: isChapter, frameRange: selection.frameRange, outputLocation});
  });
  await rename(outputLocation, join(dir, name));
} finally {
  await rm(staging, {recursive: true, force: true});
}
console.log('Wrote out/video/' + name);
