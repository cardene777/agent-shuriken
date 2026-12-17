import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {createRequire} from 'node:module';
import {renderStill, selectComposition} from '@remotion/renderer';
import './board-model.cjs';
import {withRenderer} from './render-project.mjs';

const require = createRequire(import.meta.url);
const {galleryEntries} = require('../src/videos/whiteboard/board/partsGallery');
const folder = resolve('out', 'review');
const images = join(folder, 'parts');
await mkdir(images, {recursive: true});

await withRenderer(async renderer => {
  for (const {id} of galleryEntries) {
    const inputProps = {partId: id};
    const composition = await selectComposition({...renderer, id: 'drawing-part', inputProps});
    await renderStill({...renderer, composition, frame: 0, inputProps, imageFormat: 'png', output: join(images, id + '.png')});
  }
});

const figures = await Promise.all(galleryEntries.map(async ({id, ja, en, source}) => {
  const src = (await readFile(join(images, id + '.png'))).toString('base64');
  const attribution = source ? `<div class="source"><a href="${source.url}">${source.name}</a> (${source.license})</div>` : '';
  return `<figure><a href="parts/${id}.png"><img src="data:image/png;base64,${src}" alt="${ja}"></a>
<figcaption>${ja} <small lang="en">${en}</small>${attribution}</figcaption></figure>`;
}));
await writeFile(join(folder, 'parts.html'), `<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>白板の部品</title>
<style>body{margin:0;color:var(--foreground,#283330);font:16px/1.5 system-ui}
main{max-width:1280px;margin:auto}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:20px}
figure{margin:0}img{display:block;width:100%;height:auto}figcaption{font-weight:600}small{font-weight:400;margin-left:.4em}
.source{font-size:.85rem;font-weight:400}</style>
<main><h1>白板の部品</h1><section>${figures.join('')}</section></main></html>`);
console.log(`Wrote out/review/parts.html (${galleryEntries.length} stills)`);
