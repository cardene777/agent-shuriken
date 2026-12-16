import {execFileSync} from 'node:child_process';
import {mkdir, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {renderStill, selectComposition} from '@remotion/renderer';
import story from './story.cjs';
import boardModel from './board-model.cjs';
import {withRenderer} from './render-project.mjs';

const {chapters} = story.selectStory(story.readStory(), process.argv.slice(2), 'grouping:proof');
const board = boardModel.videoBoards.find(board => board.id === chapters[0]?.id);
if (chapters.length !== 1 || !board?.continuousProof?.overview) throw new Error('Choose a chapter with an authored overview');
const proof = board.continuousProof;
const exampleLink = proof.links.filter(link => link.from.art !== link.to.art && link.showIn === link.to.art)
  .sort((a, b) => Math.abs(b.stroke.connector.to.x - b.stroke.connector.from.x) -
    Math.abs(a.stroke.connector.to.x - a.stroke.connector.from.x))[0];
const sample = proof.screens.find(screen => screen.id === exampleLink?.showIn);
if (!sample) throw new Error('The comparison needs a resting view with two adjacent drawings');

const output = resolve('out', 'review');
const number = story.readStory().chapters.findIndex(chapter => chapter.id === board.id) + 1;
const base = `ch${number}-grouping`;
const folder = join(output, base);
await mkdir(folder, {recursive: true});
const variants = [
  {id: 'current', title: '現行', detail: '余白でまとまりを示す。'},
  {id: 'a', title: 'A　囲み線', detail: '細い線でゆるく囲み、まとまり同士を近づける。', grouping: 'open-enclosures'},
  {id: 'b', title: 'B　仕切り線', detail: '短い線を間に置き、まとまり同士を近づける。', grouping: 'dividers'},
];
await withRenderer(async renderer => {
  for (const {id, grouping} of variants) {
    for (const [view, screenId] of [['whole', ''], ['rest', sample.id]]) {
      const inputProps = grouping ? {screenId, grouping} : {screenId};
      const composition = await selectComposition({...renderer, id: board.id + '-proof', inputProps});
      await renderStill({...renderer, composition, frame: 0, inputProps, imageFormat: 'png',
        scale: view === 'whole' ? 2 : 1, output: join(folder, id + '-' + view + '.png')});
    }
  }
});

function figure(id, view, title, size) {
  const file = id + '-' + view + '.png';
  const jpg = execFileSync('ffmpeg', ['-nostdin','-v','error','-i',join(folder, file),'-vf', `scale=${size}:-2`,
    '-frames:v','1','-c:v','mjpeg','-f','image2pipe','-']).toString('base64');
  return `<figure class="${view}"><a href="${base}/${file}"><img src="data:image/jpeg;base64,${jpg}" alt="${title}"></a><figcaption>${title}</figcaption></figure>`;
}

const content = variants.map(({id, title, detail}) => `<article><h2>${title}</h2><p>${detail}</p>
  ${figure(id, 'whole', '全体図', 1440)}${figure(id, 'rest', sample.title, 800)}</article>`).join('\n');
await writeFile(join(output, base + '.html'), `<!doctype html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>第2章のまとまりの見せ方</title>
<style>body{margin:0;color:var(--foreground,#27322f);font:16px/1.5 system-ui}
main{max-width:1640px;margin:auto}section{display:grid;grid-template-columns:repeat(3,minmax(220px,1fr));gap:16px;overflow:auto;padding-bottom:8px}
h1{font-size:1.3em;margin:.4em 0 .65em}h2{font-size:1em;margin:0}p{color:var(--foreground,#354642);font-size:.9em;margin:.3em 0 .7em}
img{display:block;width:100%;height:auto}figure{margin:0 0 .9em}figure.rest{width:73%;margin-inline:auto}
figcaption{font-size:.8em;margin-top:.25em}a{color:inherit}</style>
<main><h1>第2章のまとまりの見せ方</h1><section aria-label="3案の比較">${content}</section></main></html>`);
console.log(`Wrote out/review/${base}.html (6 stills)`);
