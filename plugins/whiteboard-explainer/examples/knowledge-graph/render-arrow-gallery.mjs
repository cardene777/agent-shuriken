import {copyFile, mkdir, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [projectArg, reviewArg, previousArg] = process.argv.slice(2);
if (!projectArg || !reviewArg || !previousArg) throw new Error('Pass an engine project, review directory and the current chapter 3 stills directory');
const source = dirname(fileURLToPath(import.meta.url));
const project = resolve(projectArg), review = resolve(reviewArg), previous = resolve(previousArg);
const assets = join(review, 'arrows'), board = 'src/videos/whiteboard/board';
const engine = resolve(source, '../../engine');
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderStill, selectComposition} = require('@remotion/renderer');
await mkdir(assets, {recursive: true});
for (const path of [board + '/ArrowPart.tsx', board + '/arrowDesign.cjs', board + '/arrowDesign.d.cts', board + '/brushProfile.cjs', board + '/brushProfile.d.cts', 'src/videos/whiteboard/kit.tsx']) {
  await copyFile(join(engine, path), join(project, path));
}
await copyFile(join(source, 'src/arrowGallery.tsx'), join(project, 'src/arrowGallery.tsx'));
const entryPoint = join(project, 'src/arrowGalleryEntry.ts');
await writeFile(entryPoint, "import {registerRoot} from 'remotion';\nimport {ArrowGalleryRoot} from './arrowGallery';\nregisterRoot(ArrowGalleryRoot);\n");
process.chdir(project);
const serveUrl = await bundle({entryPoint});
const browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME ?? null});
let items;
try {
  const opts = {serveUrl, puppeteerInstance: browser};
  items = (await selectComposition({...opts, id: 'arrow-audit'})).defaultProps.data;
  const composition = await selectComposition({...opts, id: 'arrows'});
  for (const [frame, item] of items.entries()) {
    await renderStill({...opts, composition, frame, output: join(assets, item.id + '.png')});
  }
} finally {
  await browser.close({silent: true});
}
await writeFile(join(assets, 'checks.json'), JSON.stringify(items, null, 2) + '\n');
const problems = items.flatMap(item => item.problems);
if (problems.length) throw new Error(problems.join('\n'));
await copyFile(join(previous, 'verb-triples-7.png'), join(assets, 'before-paper-flow.png'));
await copyFile(join(previous, 'split-relations-1.png'), join(assets, 'before-fan.png'));
const image = (id, title) => `<a href="arrows/${id}.png"><img src="arrows/${id}.png" alt="${title}" width="1920" height="1080"></a>`;
const compare = (id, title) => `<section><h2>${title}</h2><div class="pair"><figure>${image('before-' + id, '現在の白板')}<figcaption>現在の白板</figcaption></figure><figure>${image(id, '新しい矢印')}<figcaption>新しい矢印</figcaption></figure></div></section>`;
await writeFile(join(review, 'arrows.html'), `<!doctype html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>白板の矢印</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#181925;background:#f7f7f9;font:17px system-ui,sans-serif}
main{max-width:1700px;margin:auto;padding:36px clamp(16px,4vw,64px)}h1{margin:0 0 24px}h2{font-size:20px}
section{margin:0 0 36px}figure{margin:0}figcaption{padding:9px 0;color:#555663}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.pair img{display:block;width:100%;height:auto}
.original{overflow:auto;border-radius:12px;border:1px solid #e8e8e8;background:#fffef8}
.original img{display:block;max-width:none}a{color:#5b52e0}a:focus-visible{outline:3px solid #5b52e0}
.pair img{border:1px solid #e8e8e8;border-radius:12px}
</style><main><h1>白板の矢印</h1>
${compare('paper-flow', '論文からツールへ')}${compare('fan', '同じ意味から三つの言い回しへ')}
${items.filter(item => item.id !== 'paper-flow').map(item => `<section><h2>${item.title}</h2><div class="original">${image(item.id, item.title)}</div></section>`).join('')}
<a href="arrows/checks.json">形状検査</a></main></html>\n`);
