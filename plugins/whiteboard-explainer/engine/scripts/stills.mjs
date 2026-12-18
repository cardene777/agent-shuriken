import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {renderStill, selectComposition} from '@remotion/renderer';
import storyModel from './story.cjs';
import boardModel from './board-model.cjs';
import fingerprints from './scene-hashes.cjs';
import narration from './narration.cjs';
import review from './make-pages.cjs';
import compositionReview from './composition-review.cjs';
import legacyAudit from './check-still-bitmap.cjs';
import {withRenderer} from './render-project.mjs';
import {finishScratch, startScratch} from './scratch.mjs';

const story = storyModel.readStory();
const selected = storyModel.selectStory(story, process.argv.slice(2), 'stills');
const {stillsDir, manifest, readManifest, withReviewLock, writeReviewFile, writeSceneList} = review;
const revision = fingerprints.compositionRevision();
const prior = readManifest();
const previousRevision = Object.keys(prior).length ? prior['@composition'] ?? 'legacy' : undefined;
const sharedChanged = !!previousRevision && previousRevision !== revision;
const chapters = compositionReview.compositionScope(story.chapters, selected.chapters, previousRevision, revision);
const scenes = chapters.flatMap(chapter => chapter.scenes);
const hashes = fingerprints.sceneHashes(story.chapters, revision);
await mkdir(stillsDir, {recursive: true});
const staging = await startScratch(resolve(stillsDir, '../../..'));
const rendered = [];
const proofFiles = [];
try {
  const renderScenes = [];
  for (const scene of scenes) {
    const board = boardModel.sceneBoard(scene.id);
    const chapter = selected.chapters.find(chapter => chapter.id === board.id);
    const video = resolve(stillsDir, '../../video', narration.videoName(story, chapter, undefined, 'female'));
    if (sharedChanged || !board.continuousProof?.animation || !existsSync(video) || !existsSync(narration.sidecar(video))) {
      renderScenes.push(scene);
      continue;
    }
    const report = JSON.parse(readFileSync(narration.sidecar(video), 'utf8'));
    for (const [index, line] of scene.captions.entries()) {
      const id = storyModel.captionId(scene, index);
      const cue = report.cues.find(cue => cue.id === id);
      if (!cue || report.clips[id]?.text !== line.narration) throw new Error('Render the current narration before extracting ' + id);
      const file = id + '.png';
      execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String((cue.end - 2) / report.fps),
        '-i', video, '-frames:v', '1', join(staging, file)]);
      rendered.push(file);
    }
  }
  if (renderScenes.length)  await withRenderer(async (renderer) => {
    const compositions = new Map();
    for (const scene of renderScenes) {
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
  for (const chapter of chapters) {
    const number = story.chapters.findIndex(candidate => candidate.id === chapter.id) + 1;
    const files = chapter.scenes.flatMap(scene => scene.captions.map((_, index) =>
      join(staging, storyModel.captionId(scene, index) + '.png')));
    const contact = `ch${number}-contact.png`;
    const audit = `ch${number}-legacy-still-checks.json`;
    await compositionReview.makeContactSheet(files, join(staging, `chapter-${number}`), join(staging, contact));
    writeFileSync(join(staging, audit), JSON.stringify(files.map(file => ({
      ...legacyAudit.checkStillBitmap(file), file: file.slice(staging.length + 1),
    })), null, 2) + '\n');
    proofFiles.push(contact, audit);
  }
  withReviewLock(() => {
    const previous = readManifest();
    for (const {id} of scenes) previous[id] = hashes[id];
    const updated = Object.fromEntries(Object.entries(previous).filter(([id]) => Object.hasOwn(hashes, id)));
    updated['@composition'] = revision;
    for (const file of rendered) renameSync(join(staging, file), join(stillsDir, file));
    for (const file of proofFiles) renameSync(join(staging, file), resolve(stillsDir, '..', file));
    writeReviewFile(manifest, JSON.stringify(updated));
    console.log('Wrote caption stills to out/review/stills');
    writeSceneList(story);
  });
} finally {
  await finishScratch(staging);
}
