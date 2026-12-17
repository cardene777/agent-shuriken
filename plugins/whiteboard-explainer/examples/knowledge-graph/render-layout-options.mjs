import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [project, review] = process.argv.slice(2).map(path => resolve(path));
const source = dirname(fileURLToPath(import.meta.url));
const dep = createRequire(join(project, 'package.json'));
const {bundle} = dep('@remotion/bundler');
const {openBrowser, renderStill, selectComposition} = dep('@remotion/renderer');
const {pageDensity, densityLimits, densityProblems} = dep(resolve(source, '../../engine/scripts/page-density.cjs'));
const {captionMetrics, captionProblems} = dep(resolve(source, '../../engine/scripts/check-presentation.cjs'));
const out = join(review, 'ch3-layout-options');
const existing = join(review, 'ch3-unit-board');
const proof = JSON.parse(await readFile(join(existing, 'checks.json'), 'utf8'));
if (!proof.approved) throw new Error('The current pages must come from the approved stills');
await mkdir(out, {recursive: true});
for (const name of ['accumulatingChapter.tsx', 'chapterThreeStoryboard.tsx', 'chapterThreeLayoutOptions.tsx']) {
  await copyFile(join(source, 'src', name), join(project, 'src', name));
}
await copyFile(join(source, 'chapter-three.json'), join(project, 'chapter-three.json'));
const entryPoint = join(project, 'src/chapterThreeOptionsEntry.ts');
await writeFile(entryPoint, "import {registerRoot} from 'remotion';\nimport {LayoutOptionsRoot} from './chapterThreeLayoutOptions';\nregisterRoot(LayoutOptionsRoot);\n");
const serveUrl = await bundle({entryPoint});
const browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME ?? null});
const args = {serveUrl, puppeteerInstance: browser};
let specimens;
try {
  const selection = id => selectComposition({...args, id});
  specimens = (await selection('ch3-layout-option-data')).defaultProps.data;
  const composition = await selection('ch3-layout-options');
  for (const [frame, {id}] of specimens.entries()) {
    await renderStill({...args, composition, frame, output: join(out, id + '.png')});
  }
} finally {
  await browser.close({silent: true});
}
const pixel = file => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-frames:v', '1',
  '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {maxBuffer: 1920 * 1080 * 3 + 1024});
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const focused = [
  {unit: 2, title: '動詞でつなぐ組', cue: 'verb-triples-7',
    main: ['quotation', 'previous-method', 'type-mismatch-note', 'pierre', 'radium', 'discovery-edge'],
    summary: '動詞で結ぶ組を中央に置き、手法の変遷を一段にまとめる。'},
  {unit: 4, title: '分かっている事実で教える', cue: 'learn-from-facts-7',
    main: ['fact-table', 'examples', 'example-docs', 'gather-examples', 'recognize'],
    summary: '表から学ぶ例を集める流れを残し、例外と論文を下にまとめる。'},
  {unit: 5, title: '信頼度を付ける', cue: 'score-triples-6',
    main: ['score', 'rated-pierre', 'rated-radium', 'rated-discovery', 'rated-lecture'],
    summary: '二つの判定を中央で比べ、信頼度を使う三つの例を下に置く。'},
];
const records = {};
const labels = {coverage: '描線の密度', halo: '主図の余白', corner: '四隅の密度'};
const percent = n => (n * 100).toFixed(1) + '%';
function figure(src, title, density, combined = false) {
  const {coverage, haloPx, corner, items} = density;
  const problems = densityProblems(density);
  const stats = combined ? `描線 ${percent(coverage)} ／ 四隅 最大${percent(corner)}`
    : `描線 ${percent(coverage)} ／ 主図の余白 ${Math.floor(haloPx)} px ／ 四隅 最大${percent(corner)} ／ 部品 ${items}点`;
  const verdict = combined ? '密度の合否は各ページで判定' : problems.length ? problems.map(key => labels[key]).join('、') + 'が基準外' : '密度基準内';
  return `<figure><a href="${src}"><img width="1920" height="1080" src="${src}" alt="${escape(title)}"></a>
    <figcaption><span>${escape(title)}</span><small>${stats}</small><small>${verdict}</small></figcaption></figure>`;
}

const table = focused.map(({unit, title, cue, main, summary}) => {
  const stop = proof.plan.stops.find(stop => stop.id === cue);
  const scale = 1920 / stop.camera.width;
  const project = b => ({x: (b.x - stop.camera.x) * scale, y: (b.y - stop.camera.y) * scale,
    width: b.width * scale, height: b.height * scale});
  const points = stop.active.map(id => ({id, ...proof.plan.ink[id]})).filter(ink =>
    ink.area === stop.area && ink.bounds && ink.kind !== 'reference');
  const current = pageDensity(pixel(join(existing, cue + '.png')), points.filter(ink => main.includes(ink.id)).map(ink => project(ink.bounds)),
    points.filter(ink => !main.includes(ink.id)).map(ink => project(ink.bounds)));
  records[cue] = current;
  const option = (id, label) => {
    const specimen = specimens.find(item => item.id === id);
    if (specimen.pages.some(page => page.arrowLengths.some(length => length < 120))) {
      throw new Error(id + ': an arrow shaft is shorter than 120 px at reading zoom');
    }
    const rgb = pixel(join(out, id + '.png'));
    const issues = captionProblems(captionMetrics(rgb, stop.text));
    if (issues.length) throw new Error(id + ': ' + issues.join(', '));
    const bounds = specimen.pages.map(({main, support}, i) => {
      const transform = b => specimen.pages.length === 1 ? b : ({x: b.x * .46 + (i ? 980 : 54), y: b.y * .46 + 247,
        width: b.width * .46, height: b.height * .46});
      return {main: main.map(transform), support: support.map(transform)};
    });
    const density = pageDensity(rgb, bounds.flatMap(p => p.main), bounds.flatMap(p => p.support));
    records[id] = density;
    return figure('ch3-layout-options/' + id + '.png', label, density, bounds.length === 2);
  };
  return `<section><h2>${escape(title)}</h2><div class="comparison">
    <article><h3>現在</h3>${figure('ch3-unit-board/' + cue + '.png', '1ページ', current)}</article>
    <article><h3>A　主図と補足を1ページに</h3>${option('u' + unit + 'a', '1ページ')}<p>${escape(summary)}</p></article>
    <article><h3>B　読む順に2ページ</h3>
      ${option('u' + unit + 'b1', '1ページ目　主図')}${option('u' + unit + 'b2', '2ページ目　補足')}
      ${option('u' + unit + 'b-pullback', '最後に2ページを引いて見る')}</article>
    </div></section>`;
});
await writeFile(join(out, 'measurements.json'), JSON.stringify({limits: densityLimits, pages: records}, null, 2) + '\n');
await writeFile(join(review, 'ch3-layout-options.html'), `<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>第3章 配置比較</title>
<style>*{box-sizing:border-box}body{margin:auto;max-width:1510px;padding:28px 20px;background:#f7f7f9;color:#181925;font:16px/1.5 system-ui,sans-serif}
h1,h2,h3,p{margin:0}header,section{margin-bottom:24px}h2{margin-bottom:10px}h3{font-size:1.03rem}
.comparison{display:grid;grid-template-columns:repeat(3,minmax(295px,1fr));overflow:auto;gap:14px;padding-bottom:6px}
article{display:flex;flex-direction:column;gap:9px;padding:12px;background:white;border:1px solid #e8e8e8;border-radius:10px}
article p{color:#555663;font-size:.9rem}figure{margin:0}img{width:100%;height:auto;display:block;border:1px solid #e8e8e8;border-radius:5px}
figcaption{padding:5px 0 7px}small{display:block;color:#555663}a:focus-visible{outline:2px solid #5b52e0}</style>
<header><h1>第3章　白板の配置比較</h1><p>各画像は1920 × 1080 pxで、同じ説明の最後の字幕を表示。画像を選ぶと原寸で開きます。</p>
<p>密度の基準は濃い描線12%以内、主図から補足や描画領域の端まで48 px以上、四隅それぞれ4.5%以内です。</p></header>
<main>${table.join('')}</main></html>\n`);
