import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {renderStill, selectComposition} from '@remotion/renderer';
import storyModel from './story.cjs';
import boardModel from './board-model.cjs';
import narrator from './narration.cjs';
import {withRenderer} from './render-project.mjs';

const {readStory, selectStory} = storyModel;
const {videoBoards, timeNarration, FPS} = boardModel;
const story = readStory();
const {chapters} = selectStory(story, process.argv.slice(2), 'look');
if (chapters.length !== 1) throw new Error('Use look --chapter <chapter-id>');
const [chapter] = chapters;
const board = videoBoards.find(item => item.id === chapter.id);
if (!board.reviewPages) throw new Error(chapter.id + ' has no review pages');
// Load TypeScript after the board model installs the same loader used by the other checks.
const require = createRequire(import.meta.url);
const {checkPageLayout} = require('../src/videos/whiteboard/board/pageLayout');
const {planPageRelations} = require('../src/videos/whiteboard/board/pageRelations');
const number = story.chapters.indexOf(chapter) + 1;
const base = `ch${number}-look`;
const report = resolve('out', 'video', narrator.videoName(story, chapter, undefined, 'female') + '.narration.json');
const narration = existsSync(report)
  ? narrator.narrationTiming(narrator.narrationLines(story, chapter), JSON.parse(readFileSync(report, 'utf8')).clips)
  : {};
const {timeline} = timeNarration(board.timeline, narration, FPS);
const frame = timeline.duration - 1;
const state = boardModel.boardInkFrame(timeline, board.ink, frame);
const relations = chapter.pageRelations ?? [];
checkPageLayout(board.reviewPages, new Map(state.drawings.filter(item => item.strokes.length).map(item => [item.id, item.strokes])),
  relations.length > 0);
const spoken = new Map(narrator.narrationLines(story, chapter).map(line => [line.id, line.text]));
const transitions = planPageRelations(board.reviewPages, relations, spoken);

const folder = resolve('out', 'review');
const images = join(folder, base);
await mkdir(images, {recursive: true});
const ja = story.lang === 'ja';
const alternatives = relations.length ? (ja ? [
  ['framed', '現行A', 'ページを四辺の枠で囲み、右下に出典を置く。'],
  ['connected', '新しいA', 'ページを矢印でつなぎ、出典と「組から型を探す」の配置を整える。'],
] : [
  ['framed', 'Current A', 'Closed frames with credits in the lower right.'],
  ['connected', 'Revised A', 'Connects the pages and reorganizes credits and the pattern example.'],
]) : ja ? [
  ['current', '現行', '今のページ配置と出典カード。'],
  ['framed', '提案A', '四辺を囲み、出典を右下の欄にそろえる。'],
  ['rail', '提案B', '上辺と左辺で区切り、出典を右上の見出し欄にそろえる。'],
] : [
  ['current', 'Current', 'Existing page placement and credits.'],
  ['framed', 'Proposal A', 'Enclose each page and align credits along its lower right.'],
  ['rail', 'Proposal B', 'Mark the top and left edges and align credits at the upper right.'],
];
const views = [{id: 'whole', title: ja ? '章末の全体図' : 'Final overview'},
  ...board.reviewPages.map(({id, title}) => ({id, title}))];
await withRenderer(async renderer => {
  for (const [style] of alternatives) {
    for (const {id} of views) {
      const inputProps = {narration, style, relations, page: id === 'whole' ? '' : id};
      const composition = await selectComposition({...renderer, id: chapter.id + '-look', inputProps});
      await renderStill({...renderer, composition, frame, inputProps,
        imageFormat: 'png', output: join(images, `${style}-${id}.png`)});
    }
  }
});

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const rows = views.map(({id, title}) => `<tr><th scope="row">${escape(title)}</th>${alternatives.map(([style, name]) => {
  const image = `${base}/${style}-${id}.png`;
  const preview = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', join(folder, image), '-vf',
    'scale=768:432', '-frames:v', '1', '-c:v', 'mjpeg', '-f', 'image2pipe', '-']).toString('base64');
  return `<td><a href="${image}"><img src="data:image/jpeg;base64,${preview}" width="768" height="432" alt="${escape(title + ' ' + name)}"></a></td>`;
}).join('')}</tr>`).join('\n');
const heading = ja ? `第${number}章の見た目を比べる` : `Chapter ${number} layout comparison`;
const cueNames = new Map(chapter.scenes.flatMap((scene, i) =>
  scene.captions.map((_, j) => [storyModel.captionId(scene, j), `${number}-${i + 1} / ${j + 1}`])));
const timing = transitions.length ? `<details><summary>${ja ? '矢印を描き始める語り' : 'Narration cues for drawing the arrows'}</summary>
<ul>${transitions.map(({line, label, phrase}) =>
  `<li>${cueNames.get(line)}　${escape(label)}「${escape(phrase)}」</li>`).join('')}</ul></details>` : '';
const html = `<!doctype html>
<html lang="${ja ? 'ja' : 'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${heading}</title>
<style>
body {margin: 0; color: var(--foreground, #24343a); font: 16px/1.5 system-ui, sans-serif;}
main {max-width: 1920px; margin: auto;}
h1 {margin: 0 0 12px; font-size: clamp(24px, 3vw, 38px);}
.scroll {overflow: auto;}
table {width: 100%; min-width: 620px; table-layout: fixed; border-collapse: separate; border-spacing: 8px;}
col.label {width: 96px;}
th {font-weight: 650; text-align: left; vertical-align: top;}
th[scope=row] {padding: 10px 4px;}
thead th {padding: 12px; background: var(--secondary, #e1ece7); border-radius: 8px;}
thead span {display: block; font-size: .85em; font-weight: 400;}
img {display: block; width: 100%; height: auto; background: white;}
a {display: block; border-radius: 7px; overflow: hidden;}
a:focus-visible {outline: 3px solid #356d71; outline-offset: 2px;}
</style>
<main><h1>${heading}</h1><div class="scroll"><table>
<colgroup><col class="label"><col span="${alternatives.length}"></colgroup>
<thead><tr><th scope="col">${ja ? '画面' : 'View'}</th>${alternatives.map(([, name, line]) =>
  `<th scope="col">${name}<span>${line}</span></th>`).join('')}</tr></thead>
<tbody>${rows}</tbody></table></div>${timing}</main></html>`;
await writeFile(join(folder, base + '.html'), html);
console.log(`Wrote out/review/${base}.html (${views.length * alternatives.length} stills)`);
