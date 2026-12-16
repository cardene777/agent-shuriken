import {execFileSync} from 'node:child_process';
import {mkdir, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve, join} from 'node:path';
import {renderStill, selectComposition} from '@remotion/renderer';
import storyModel from './story.cjs';
import boardModel from './board-model.cjs';
import {withRenderer} from './render-project.mjs';

const require = createRequire(import.meta.url);
const {checkPictureStoryboard} = require('./check-picture-storyboard.cjs');
const {writingWidth} = require('../src/videos/whiteboard/kit');
const story = storyModel.readStory();
const {chapters} = storyModel.selectStory(story, process.argv.slice(2), 'picture-proof');
const chapter = chapters[0];
const board = boardModel.videoBoards.find(item => item.id === chapter?.id);
if (chapters.length !== 1 || !chapter.pictureFirst || !board?.picturePlan) {
  throw new Error('Use picture-proof --chapter <chapter-id> with a picture-first board');
}
const plan = board.picturePlan;
const captions = checkPictureStoryboard(chapter, plan, writingWidth);
const number = story.chapters.indexOf(chapter) + 1;
const base = `ch${number}-storyboard`;
const folder = resolve('out', 'review');
const images = join(folder, base);
await mkdir(images, {recursive: true});
const last = plan.beats.at(-1).lines.at(-1);
const views = [...plan.beats, {id: 'whole', lines: [last]}];
await withRenderer(async renderer => {
  const composition = await selectComposition({...renderer, id: chapter.id + '-picture-proof'});
  for (const [frame, view] of views.entries()) {
    await renderStill({...renderer, composition, frame, imageFormat: 'png',
      output: join(images, view.id + '.png')});
  }
});

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const ja = story.lang === 'ja';
const sceneNames = new Map(chapter.scenes.flatMap(scene => scene.captions.map((_, n) =>
  [scene.id + '-caption-' + (n + 1), scene.title])));
const main = views.map(({id, lines}, index) => {
  const file = `${base}/${id}.png`;
  const preview = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', join(folder, file), '-vf',
    'scale=960:540', '-frames:v', '1', '-c:v', 'mjpeg', '-f', 'image2pipe', '-']).toString('base64');
  const scene = id === 'whole' ? (ja ? '章末の全体図' : 'Final overview') : sceneNames.get(lines[0]);
  const introduced = chapter.pictureFirst.introductions.filter(item => lines.includes(item.line));
  const links = introduced.map(({source}) => {
    const fact = chapter.sources.find(item => item.id === source);
    return `<li><a href="${escape(fact.url)}">${escape(fact.name)}</a></li>`;
  });
  return `<figure><a href="${file}"><img src="data:image/jpeg;base64,${preview}" width="960" height="540" alt="${escape(scene)}"></a>
  <figcaption><h2>${index + 1}. ${escape(scene)}</h2>${lines.map(line => `<p>${escape(captions.get(line))}</p>`).join('')}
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
