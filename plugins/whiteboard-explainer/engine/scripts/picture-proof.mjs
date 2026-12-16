import {execFileSync} from 'node:child_process';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve, join} from 'node:path';
import {renderStill, selectComposition} from '@remotion/renderer';
import storyModel from './story.cjs';
import boardModel from './board-model.cjs';
import {withRenderer} from './render-project.mjs';

const require = createRequire(import.meta.url);
const {methodCues, planMethodCues} = require('./check-method-introductions.cjs');
const {checkContinuousProof} = require('./check-continuous-proof.cjs');
const tools = require('../src/videos/whiteboard/board/pictureStoryboard');
const story = storyModel.readStory();
const args = process.argv.slice(2);
const framed = args.includes('--framed');
const captioned = args.includes('--captioned');
const {chapters} = storyModel.selectStory(story, args.filter(arg => !['--framed', '--captioned'].includes(arg)), 'picture-proof');
const chapter = chapters[0];
const board = boardModel.videoBoards.find(item => item.id === chapter?.id);
const proof = !framed && board?.continuousProof;
if (chapters.length !== 1 || (!proof && (!framed || !chapter.methodPreview || !board?.reviewPages))) {
  throw new Error('Use picture-proof --chapter <chapter-id> with a continuous drawing');
}
if (proof) {
  const problems = checkContinuousProof(board, chapter);
  if (problems.length) throw new Error(problems.join('\n'));
}
const peopleLook = !proof && planMethodCues(chapter, board.timeline, board.reviewPages, tools);
const methods = peopleLook ? peopleLook.cues : chapter.methodPreview ? methodCues(chapter, board.timeline, proof.screens) : [];
const captions = new Map(board.timeline.slides.map(slide => [slide.id, slide.caption]));
for (const [line, caption] of Object.entries(chapter.methodPreview?.captions ?? {})) {
  if (!captions.has(line)) throw new Error('Unknown draft narration line ' + line);
  captions.set(line, caption);
}
const number = story.chapters.indexOf(chapter) + 1;
const base = `ch${number}-storyboard`;
const folder = resolve('out', 'review');
const images = join(folder, base);
await mkdir(images, {recursive: true});
const last = board.timeline.slides.at(-1).id;
const methodsOnSheet = peopleLook ? tools.peoplePageIds(peopleLook) : [];
const names = new Map((board.reviewPages ?? []).map(page => [page.id, page.title]));
const methodViews = methodsOnSheet.map(id => {
  const lines = [...new Set(methods.filter(cue => cue.page === id).map(cue => cue.line))];
  const name = names.get(id);
  return {id, lines, title: name + 'と' + peopleLook.heading,
    solo: {id: tools.peopleId(id), lines, title: peopleLook.heading + '（' + name + '）'}};
});
let views = [...(proof ? proof.screens : [...methodViews, ...methodViews.map(view => view.solo)]),
  {id: 'whole', lines: [last], title: story.lang === 'ja' ? '章末の全体図' : 'Final overview'}];
let captionedProps;
if (captioned) {
  if (!proof?.animation) throw new Error('Captioned proof needs an animated chapter');
  const {narrationLines, narrationTiming, sidecar, videoName} = require('./narration.cjs');
  const {animatedPlan} = require('./check-animated-chapter.cjs');
  const lines = narrationLines(story, chapter);
  const report = JSON.parse(await readFile(sidecar(resolve('out', 'video', videoName(story, chapter, undefined, 'female'))), 'utf8'));
  const narration = narrationTiming(lines, report.clips);
  const {FPS, timeNarration} = boardModel;
  const timed = timeNarration(board.timeline, narration, FPS);
  const beats = animatedPlan(board, timed, FPS);
  const opening = timed.timeline.steps.find(step => step.slideId === lines[0].id && step.type === 'hold');
  captions.set(lines[0].id, lines[0].text);
  const titles = new Map(chapter.scenes.flatMap(scene => scene.captions.map((caption, i) =>
    [storyModel.captionId(scene, i), caption.label ?? scene.title])));
  captionedProps = {narration, showCaption: true};
  views = [{id: 'opening', opening: true, frame: opening.start + 1, lines: [lines[0].id],
    title: story.lang === 'ja' ? '章の冒頭' : 'Chapter opening'},
  ...beats.map((beat, frame) => ({id: beat.whole ? 'whole-captioned' : beat.line, frame, lines: [beat.line],
    title: beat.whole ? (story.lang === 'ja' ? '章末の全体図' : 'Final overview') : titles.get(beat.line)}))];
}
await withRenderer(async renderer => {
  const captionedComposition = captioned && await selectComposition({...renderer, id: chapter.id + '-resting', inputProps: captionedProps});
  for (const view of views) {
    const page = view.id === 'whole' ? '' : view.id;
    const inputProps = captioned ? captionedProps : proof ? {screenId: page} : {narration: {}, style: 'connected', page,
      relations: chapter.pageRelations ?? [], peopleLook};
    const composition = (captioned && !view.opening && captionedComposition) ||
      await selectComposition({...renderer, id: chapter.id + (view.opening ? '' : proof ? '-proof' : '-look'), inputProps});
    await renderStill({...renderer, composition, frame: view.frame ?? (proof ? 0 : board.timeline.duration - 1), inputProps, imageFormat: 'png',
      scale: view.id === 'whole' ? 2 : 1,
      output: join(images, view.id + '.png')});
  }
});

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const ja = story.lang === 'ja';
const main = views.map(({id, lines, title: scene}) => {
  const file = `${base}/${id}.png`;
  const preview = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', join(folder, file), '-vf',
    'scale=960:540', '-frames:v', '1', '-c:v', 'mjpeg', '-f', 'image2pipe', '-']).toString('base64');
  const introduced = methods.filter(item => lines.includes(item.line));
  const links = introduced.map(({source}) => {
    const fact = chapter.sources.find(item => item.id === source);
    return `<li><a href="${escape(fact.url)}">${escape(fact.name)}</a></li>`;
  });
  return `<figure><a href="${file}"><img src="data:image/jpeg;base64,${preview}" width="960" height="540" alt="${escape(scene)}"></a>
  <figcaption><h2>${escape(scene)}</h2>${lines.map(line => `<p>${escape(captions.get(line))}</p>`).join('')}
  ${links.length ? `<ul>${links.join('')}</ul>` : ''}</figcaption></figure>`;
}).join('\n');
await writeFile(join(folder, base + '.html'), `<!doctype html><html lang="${ja ? 'ja' : 'en'}"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(chapter.title)}</title>
<style>body{margin:0;color:var(--foreground,#25363b);font:16px/1.55 system-ui}
main{max-width:1320px;margin:auto}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:24px}
figure{margin:0}img{display:block;width:100%;height:auto}h2{font-size:1.03em;margin:.4em 0}p{margin:.2em 0}
ul{margin:.45em 0;padding-left:1.25em}a{color:inherit}section figure:last-child{grid-column:1/-1}</style>
<main><h1>${escape(chapter.title)} ${ja ? '絵コンテ' : 'Storyboard'}</h1><section>${main}</section></main></html>`);
console.log(`Wrote out/review/${base}.html (${views.length} stills)`);
