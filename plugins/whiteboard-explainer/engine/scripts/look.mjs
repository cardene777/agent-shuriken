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
const args = process.argv.slice(2);
const creditsAt = args.indexOf('--credits');
const creditPage = creditsAt < 0 ? undefined : args.splice(creditsAt, 2)[1];
if (creditsAt >= 0 && !creditPage) throw new Error('Use --credits <page-id>');
const surveyAt = args.indexOf('--survey');
const survey = surveyAt < 0 ? undefined : args.splice(surveyAt, 2)[1];
if (surveyAt >= 0 && !survey) throw new Error('Use --survey <local-html-file>');
const {chapters} = selectStory(story, args, 'look');
if (chapters.length !== 1) throw new Error('Use look --chapter <chapter-id>');
const [chapter] = chapters;
const board = videoBoards.find(item => item.id === chapter.id);
if (board.continuousProof && !survey && !creditPage) {
  await import('./picture-proof.mjs');
  process.exit(0);
}
if (!board.reviewPages) throw new Error(chapter.id + ' has no review pages');
// Load TypeScript after the board model installs the same loader used by the other checks.
const require = createRequire(import.meta.url);
const {checkPageLayout, checkInkCredits} = require('../src/videos/whiteboard/board/pageLayout');
const {planPageRelations} = require('../src/videos/whiteboard/board/pageRelations');
const {sourceFrames, planSourceCamera, sourceRelations} = require('../src/videos/whiteboard/board/sourcePages');
const {pageFrameProblems, singlePageCamera} = require('../src/videos/whiteboard/board/pageFrame');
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
const sourceLook = survey && {pages: chapter.sourcePages, rows: chapter.sourcePageRows,
  label: story.lang === 'ja' ? '出典' : 'Sources'};
if (sourceLook) {
  if (!sourceLook.pages?.length || !sourceLook.rows) throw new Error('This chapter has no source page layout');
  require('./survey-facts.cjs').checkSurveyFacts(sourceLook.pages, survey);
  const frames = sourceFrames(board.reviewPages, sourceLook.pages, sourceLook.rows);
  const frameIssues = [...frames].flatMap(([id, frame]) => pageFrameProblems(id, frame, singlePageCamera(frame)));
  if (frameIssues.length) throw new Error(frameIssues.join('\n'));
  planPageRelations(board.reviewPages, [...relations, ...sourceRelations(sourceLook.pages, sourceLook.label)], spoken, frames);
  for (const source of sourceLook.pages) {
    const {page, id} = source;
    const {from, to: camera} = planSourceCamera(frames, source);
    const pair = [frames.get(page), frames.get(id)];
    const left = Math.min(...pair.map(rect => rect.x));
    const right = Math.max(...pair.map(rect => rect.x + rect.width));
    if (from.width >= camera.width || (right - left) / camera.width < .85 || pair.some(rect => rect.y < camera.y ||
        rect.y + rect.height > camera.y + camera.width * 976 / 1920)) {
      throw new Error(id + ': both pages must fill a centered reading view');
    }
  }
}
const sample = creditPage && board.reviewPages.find(page => page.id === creditPage);
if (creditPage) {
  if (!sample || !sample.credits?.length || !relations.length) {
    throw new Error('--credits needs a page with sources on the connected sheet');
  }
  checkInkCredits(board.reviewPages);
}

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
const creditChoices = ja ? [
  ['connected', '現行', '現在の出典欄。'],
  ['credit-ink', 'V1 筆描きの枠', '右上に種別タグ。名前と年は中央。'],
  ['credit-footnote', 'V2 脚注', '細い罫線の下に、出典ごとに一行。'],
  ['credit-sticky', 'V3 付箋', '淡い色の紙を少し傾けて右下に。'],
] : [
  ['connected', 'Current', 'Current source credits.'],
  ['credit-ink', 'V1 Ink card', 'Kind tag at the upper right, centered name and year.'],
  ['credit-footnote', 'V2 Footnote', 'One line per source below an ink rule.'],
  ['credit-sticky', 'V3 Sticky note', 'Pale, tilted notes at the lower right.'],
];
const creditViews = sample ? [sample, views[0]] : [];
await withRenderer(async renderer => {
  async function still(key, id, style, creditLook, sources) {
    const inputProps = {narration, style, relations, creditLook, sourceLook: sources, page: id === 'whole' ? '' : id};
    const composition = await selectComposition({...renderer, id: chapter.id + '-look', inputProps});
    await renderStill({...renderer, composition, frame, inputProps,
      imageFormat: 'png', output: join(images, `${key}-${id}.png`)});
  }
  for (const [style] of alternatives) {
    for (const {id} of views) await still(style, id, style);
  }
  for (const [key] of creditChoices.slice(1)) {
    for (const {id} of creditViews) await still(key, id, 'connected', key.slice('credit-'.length));
  }
  if (sourceLook) {
    for (const id of [...sourceLook.pages.map(source => source.page), 'whole']) {
      await still('source-pages', id, 'connected', undefined, sourceLook);
    }
  }
});

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const shot = (key, id, label) => {
  const image = `${base}/${key}-${id}.png`;
  const preview = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', join(folder, image), '-vf',
    'scale=768:432', '-frames:v', '1', '-c:v', 'mjpeg', '-f', 'image2pipe', '-']).toString('base64');
  return `<a href="${image}"><img src="data:image/jpeg;base64,${preview}" width="768" height="432" alt="${escape(label)}"></a>`;
};
const rows = (views, choices) => views.map(({id, title}) =>
  `<tr><th scope="row">${escape(title)}</th>${choices.map(([style, name]) =>
    `<td>${shot(style, id, title + ' ' + name)}</td>`).join('')}</tr>`).join('\n');
const table = (views, choices, className = '') => `<div class="scroll"><table class="${className}">
<colgroup><col class="label"><col span="${choices.length}"></colgroup>
<thead><tr><th scope="col">${ja ? '画面' : 'View'}</th>${choices.map(([, name, line]) =>
  `<th scope="col">${name}<span>${line}</span></th>`).join('')}</tr></thead>
<tbody>${rows(views, choices)}</tbody></table></div>`;
const heading = ja ? `第${number}章の見た目を比べる` : `Chapter ${number} layout comparison`;
const cueNames = new Map(chapter.scenes.flatMap((scene, i) =>
  scene.captions.map((_, j) => [storyModel.captionId(scene, j), `${number}-${i + 1} / ${j + 1}`])));
const sourceShots = sourceLook ? `<section><h2>${sourceLook.label}</h2>
<p>${ja ? '調査資料に正式な論文名がないものは、資料にある項目名を記載しています。' :
  'Where the survey omits a paper title, the board uses its entry name.'}</p>
<div class="source-shots">${sourceLook.pages.map(source => {
  const title = board.reviewPages.find(page => page.id === source.page).title;
  return `<figure>${shot('source-pages', source.page, title + ' / ' + source.title)}
  <figcaption>${escape(title)}${ja ? 'と出典' : ' and sources'}<br>${ja ?
    `${cueNames.get(source.line)}「${escape(source.phrase)}」の後で両ページを映す` :
    `Pull back after “${escape(source.phrase)}” (${cueNames.get(source.line)}).`}</figcaption></figure>`;
}).join('')}<figure class="source-whole">${shot('source-pages', 'whole', views[0].title)}<figcaption>${views[0].title}</figcaption></figure>
</div></section>` : '';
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
table.credits {min-width: 690px;}
col.label {width: 96px;}
th {font-weight: 650; text-align: left; vertical-align: top;}
th[scope=row] {padding: 10px 4px;}
thead th {padding: 12px; background: var(--secondary, #e1ece7); border-radius: 8px;}
thead span {display: block; font-size: .85em; font-weight: 400;}
img {display: block; width: 100%; height: auto; background: white;}
.source-shots {display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 285px), 1fr)); gap: 12px;}
.source-shots figure {margin: 0;}
.source-shots figcaption {padding: 4px 0 8px;}
.source-whole {grid-column: 1 / -1;}
a {display: block; border-radius: 7px; overflow: hidden;}
a:focus-visible {outline: 3px solid #356d71; outline-offset: 2px;}
</style>
<main><h1>${heading}</h1>
${sourceShots}
${sample ? `<section><h2>${ja ? '出典欄の三案' : 'Three ways to draw source credits'}</h2>
${table(creditViews, creditChoices, 'credits')}</section><h2>${ja ? 'ページ構成' : 'Page layout'}</h2>` : ''}
${table(views, alternatives)}${timing}</main></html>`;
await writeFile(join(folder, base + '.html'), html);
console.log(`Wrote out/review/${base}.html (${views.length * alternatives.length + creditViews.length * 3 +
  (sourceLook ? sourceLook.pages.length + 1 : 0)} stills)`);
