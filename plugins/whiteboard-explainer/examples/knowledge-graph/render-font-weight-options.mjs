import {copyFile, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import typography from '../../engine/src/videos/styles-v2/board-typography.cjs';
import drawingTools from '../../engine/src/videos/whiteboard/board/drawingTools.cjs';

if (process.argv.length !== 5) {
  throw new Error('Usage: render-font-weight-options.mjs <project> <camera-plan.json> <review-directory>');
}
const [project, planFile, review] = process.argv.slice(2).map(path => resolve(path));
const example = dirname(fileURLToPath(import.meta.url));
const engine = resolve(example, '../../engine');
const require = createRequire(join(project, 'package.json'));
const {build} = createRequire(require.resolve('@remotion/bundler'))('esbuild');
const {openBrowser} = require('@remotion/renderer');
const outline = await readFile(join(example, 'free-drawing.ja.md'), 'utf8');
const words = JSON.parse(outline.split('\n```json\n')[1].split('\n```')[0]);
const headings = [...outline.matchAll(/^## (.+)$/gmu)].map(([, text]) => text);
const heading = '\u5206\u304b\u3063\u3066\u3044\u308b\u4e8b\u5b9f\u3067\u6559\u3048\u308b';
const part = headings.indexOf(heading) + 1;
const plan = JSON.parse(await readFile(planFile, 'utf8'));
const camera = plan.rests.find(rest => rest.id === 'part-' + part + '-whole')?.camera;
if (!part || !camera) throw new Error('Missing fact-table drawing or its settled camera');
const scale = 1920 / camera.width;
const scratch = await mkdtemp(join(project, '.font-weight-'));
let drawing;
try {
  const module = join(scratch, 'proof.cjs');
  await build({
    stdin: {resolveDir: example, loader: 'tsx', contents: `
      import {renderToStaticMarkup} from 'react-dom/server';
      import {BoardBrushScale, PresentationMarker} from '../../engine/src/videos/whiteboard/kit';
      import {videoDrawings} from './freeDrawingVideo';

      export function render(data, part, camera, scale) {
        const art = videoDrawings(...data)[part];
        return renderToStaticMarkup(
          <g transform={\`scale(\${scale}) translate(\${-camera.x} \${-camera.y})\`}>
            <PresentationMarker.Provider value>
              <BoardBrushScale.Provider value={Math.min(1, 1.25 / scale)}>
                {art.flatMap(group => group.ink.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>))}
              </BoardBrushScale.Provider>
            </PresentationMarker.Provider>
          </g>
        );
      }
    `}, outfile: module, bundle: true, platform: 'node', packages: 'external', jsx: 'automatic',
  });
  const chapter = JSON.parse(await readFile(join(example, 'chapter-three.json'), 'utf8'));
  drawing = require(module).render([words, chapter.title, '\u7b2c3\u7ae0', headings], part, camera, scale);
} finally {
  await rm(scratch, {recursive: true});
}

const {boardFont, boardContrast} = typography;
const {highlighter, markerContrast} = drawingTools;
const textTags = [...drawing.matchAll(/<text\b[^>]+>/gu)].map(([tag]) => tag);
const attr = (tag, name) => tag.match(new RegExp('\\b' + name + '="([^"]+)"', 'u'))?.[1];
const ink = textTags.map(tag => attr(tag, 'fill'));
const smallest = Math.min(...textTags.map(tag => Number(attr(tag, 'font-size')))) * scale;
const [radium, exampleRadium] = [...drawing.matchAll(/(<text\b[^>]+>)\u30e9\u30b8\u30a6\u30e0<\/text>/gu)]
  .map(([, tag]) => tag);
const markedInk = attr(radium, 'fill');
const paper = '#fffef8';
const channels = hex => hex.slice(1).match(/../gu).map(byte => parseInt(byte, 16));
const tint = channels(highlighter.color);
const markedPaper = '#' + channels(paper).map((value, i) =>
  Math.round(value * (1 - highlighter.opacity + highlighter.opacity * tint[i] / 255))
    .toString(16).padStart(2, '0')).join('');
const minContrast = Math.min(...ink.map(color => boardContrast(color, paper)),
  markerContrast(markedInk, paper), boardContrast(markedInk, markedPaper));
if (!Number.isFinite(smallest) || minContrast < 4.5 || !drawing.includes('data-drawing-stroke="highlighter"')) {
  throw new Error('Missing readable labels or lower-half marker in the board artwork');
}
const markerCenter = ['x', 'y'].map(axis => (Number(attr(radium, axis)) - camera[axis]) * scale);
const crop = [Math.round(markerCenter[0] - 126), Math.round(markerCenter[1] - 35), 252, 70].join(' ');
const sentenceRow = textTags.filter(tag => attr(tag, 'y') === attr(exampleRadium, 'y'));
const textEdge = (tag, direction) => (Number(attr(tag, 'x')) +
  direction * Number(attr(tag, 'textLength')) / 2 - camera.x) * scale;
const sentenceX = Math.floor(Math.min(...sentenceRow.map(tag => textEdge(tag, -1)))) - 14;
const sentenceWidth = Math.ceil(Math.max(...sentenceRow.map(tag => textEdge(tag, 1)))) - sentenceX + 14;
const sentenceY = Math.round((Number(attr(exampleRadium, 'y')) - camera.y) * scale) - 30;
const sentence = [sentenceX, sentenceY, sentenceWidth, 60];
const assets = join(review, 'font-weight-assets');
await mkdir(assets, {recursive: true});
await copyFile(join(engine, 'public', boardFont.asset), join(assets, 'Yomogi-Regular.ttf'));
await copyFile(join(engine, 'public/fonts/Yomogi-OFL.txt'), join(assets, 'Yomogi-OFL.txt'));

const levels = [['\u73fe\u884c', 0], ['\u7d30\u3081', 1.5], ['\u4e2d\u9593', 2.5], ['\u592a\u3081', 3.5]];
// Set each stroke explicitly inside the referenced artwork, before the fill.
const samples = levels.map(([, weight], i) => '<g id="drawing-' + i + '">' +
  drawing.replace(/<text\b[^>]+>/gu, tag => tag.slice(0, -1) + ' stroke="' + attr(tag, 'fill') +
    '" stroke-width="' + Number(attr(tag, 'font-size')) * weight / 40 + '">') + '</g>').join('');
const panels = levels.map(([name, weight], i) => `<section>
<h2>${name} <span>${weight.toFixed(1)} px</span></h2>
<p class="coverage" data-level="${i}"></p>
<div class="detail">
<div class="sentence"><p>\u4f8b\u6587\u3092\u62e1\u5927\u3057\u3066\u6bd4\u8f03</p>
<div class="scroll"><svg width="${Math.round(sentenceWidth * 1.5)}" height="90" viewBox="${sentence.join(' ')}"
  role="img" aria-label="\u4f8b\u6587"><use href="#drawing-${i}"/></svg></div></div>
<div>
<p>\u6587\u5b57\u306b\u91cd\u306d\u305f\u30de\u30fc\u30ab\u30fc</p>
<svg width="252" height="70" viewBox="${crop}" role="img" aria-label="\u30e9\u30b8\u30a6\u30e0"><use href="#drawing-${i}"/></svg>
</div><div>
<p>\u6700\u5c0f\u30e9\u30d9\u30eb\u3068\u540c\u3058\u5927\u304d\u3055</p>
<svg width="252" height="57" viewBox="0 0 252 57" aria-label="\u96c6、\u78ba、\u8a8d">
<text x="126" y="30" text-anchor="middle" dominant-baseline="central" letter-spacing="12"
  fill="${markedInk}" stroke="${markedInk}" stroke-width="${weight * smallest / 40}" font-size="${smallest}">\u96c6\u78ba\u8a8d</text></svg>
<p class="result" data-weight="${weight}"></p><p>\u6700\u4f4e\u30b3\u30f3\u30c8\u30e9\u30b9\u30c8 ${minContrast.toFixed(2)}\u5bfe1</p>
</div></div>
<figure class="scroll"><svg class="board" width="1920" height="966" viewBox="0 0 1920 966"
  role="img" aria-label="${heading}"><use href="#drawing-${i}"/></svg></figure></section>`).join('\n');
const html = `<!doctype html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>\u7b2c3\u7ae0\u306e\u677f\u66f8\u306e\u592a\u3055</title><style>
@font-face{font-family:Yomogi;src:url("font-weight-assets/Yomogi-Regular.ttf");font-weight:400}
*{box-sizing:border-box}body{margin:0;background:#f7f7f9;color:#181925;font:15px/1.6 system-ui,sans-serif}
main{max-width:2000px;margin:auto;padding:24px}h1{font-size:28px;margin:0}p{margin:4px 0;color:#555663}
.scroll{overflow-x:auto}section{margin:20px 0;background:white;border:1px solid #e8e8e8;border-radius:14px;overflow:hidden}
h2{font-size:20px;margin:0;padding:13px 15px 0}h2 span{font-size:14px;font-weight:500;color:#555663;margin-left:8px}
.coverage{margin-left:15px}.detail{display:flex;flex-wrap:wrap;gap:10px 24px;padding:10px 15px 16px}
.sentence{width:100%}figure{margin:0}svg{display:block;background:#fffef8}
.board{width:clamp(1200px,100%,1920px);height:auto}
.detail p{font-size:13px}
.detail svg{border-radius:6px}.result{font-weight:650}.result[data-clog] {color:#a63f23}
svg text{font-family:Yomogi,sans-serif;font-weight:400;font-synthesis:none;
stroke-linejoin:round;paint-order:stroke fill}
</style><body><main>
<h1>\u7b2c3\u7ae0\u306e\u677f\u66f8\u306e\u592a\u3055</h1><p>${heading}。\u7dda\u5e45\u306f1080 px\u306e\u6620\u50cf\u3067\u6587\u5b57\u30b5\u30a4\u30ba40 px\u3092\u57fa\u6e96\u306b\u8868\u793a\u3057、\u6587\u5b57\u306e\u5927\u304d\u3055\u306b\u6bd4\u4f8b\u3055\u305b\u3066\u3044\u307e\u3059。</p>
<svg width="0" height="0" aria-hidden="true"><defs>${samples}</defs></svg>
${panels}
<p><a href="font-weight-assets/Yomogi-OFL.txt">Yomogi\u306e\u30e9\u30a4\u30bb\u30f3\u30b9</a></p>
<script>
const glyphs = '\u96c6\u78ba\u8a8d', fontSize = ${smallest};
function counters(glyph, width) {
  // Supersample the ink and flood-fill the white pockets at the smallest board text size.
  const factor = 4, side = 64 * factor, canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d');
  ctx.scale(factor, factor);
  ctx.font = fontSize + 'px Yomogi';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = width * fontSize / 40;
  if (width) ctx.strokeText(glyph, 32, 32);
  ctx.fillText(glyph, 32, 32);
  const pixels = ctx.getImageData(0, 0, side, side).data, seen = new Uint8Array(side * side);
  const pockets = [];
  for (let p = 0; p < seen.length; p++) {
    if (seen[p] || pixels[p * 4 + 3] >= 128) continue;
    const queue = [p];
    seen[p] = 1;
    let outside = false;
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i], x = k % side, y = Math.floor(k / side);
      if (!x || x === side - 1 || !y || y === side - 1) outside = true;
      for (const n of [x ? k - 1 : -1, x + 1 < side ? k + 1 : -1, k - side, k + side]) {
        if (n < 0 || n >= seen.length || seen[n] || pixels[n * 4 + 3] >= 128) continue;
        seen[n] = 1;
        queue.push(n);
      }
    }
    if (!outside && queue.length >= factor * factor) pockets.push(queue);
  }
  return {pixels, pockets, area: factor * factor};
}
document.fonts.load(fontSize + 'px Yomogi', glyphs).then(() => {
  const baseline = [...glyphs].map(glyph => counters(glyph, 0).pockets);
  for (const result of document.querySelectorAll('.result')) {
    const width = Number(result.dataset.weight);
    const remaining = [...glyphs].map((glyph, i) => {
      const {pixels, area} = counters(glyph, width);
      return baseline[i].map(pocket => pocket.filter(pixel => pixels[pixel * 4 + 3] < 128).length / area);
    });
    const clogged = [...glyphs].filter((glyph, i) => remaining[i].some(area => area < 1));
    const smallestGap = Math.min(...remaining.flat()).toFixed(1);
    result.textContent = clogged.length ? '\u3064\u3076\u308c\u3042\u308a (' + clogged.join('、') + ')' : '\u5c0f\u3055\u3044\u5b57\u306e\u5185\u5074\u306b\u7a7a\u304d\u3042\u308a';
    result.title = '\u5b57\u306e\u5185\u5074\u306e\u6700\u5c0f\u306e\u7a7a\u304d ' + smallestGap + ' px²';
    if (clogged.length) result.dataset.clog = '';
  }
});
</script></main></body></html>`;

const auditDir = await mkdtemp(join(review, '.font-audit-'));
let browser;
try {
  const auditHtml = join(auditDir, 'index.html');
  const base = pathToFileURL(review + '/').href;
  await writeFile(auditHtml, html.replace('<meta charset="utf-8">', '<meta charset="utf-8"><base href="' + base + '">'));
  browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
  const page = (await browser.pages())[0] ?? await browser.newPage({
    context: {}, logLevel: 'error', indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => {},
  });
  await page.setViewport({width: 2000, height: 1100, deviceScaleFactor: 1});
  await page.goto({url: pathToFileURL(auditHtml).href, timeout: 15000});
  const boards = await page.evaluate(async () => {
    const loaded = await document.fonts.load('40px Yomogi');
    if (loaded.length === 0 || loaded.some(face => face.status !== 'loaded')) throw new Error('Yomogi did not load');
    return [...document.querySelectorAll('.board')].map(element => {
      const {x, y, width, height} = element.getBoundingClientRect();
      return {x: x + scrollX, y: y + scrollY, width, height, scale: 1};
    });
  });
  const images = [];
  for (const clip of boards) {
    const {value: {data}} = await page._client().send('Page.captureScreenshot', {
      format: 'png', clip, captureBeyondViewport: true,
    });
    images.push(data);
  }
  const metrics = await page.evaluate(async ({images, sentence, marker, part}) => {
    const width = 1920, height = 966, canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    const baseline = new Uint8Array(width * height);
    const measurements = [];
    for (const [i, data] of images.entries()) {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      if (img.width !== width || img.height !== height) throw new Error('Board screenshot is not at reading scale');
      ctx.drawImage(img, 0, 0);
      const pixels = ctx.getImageData(0, 0, width, height).data;
      let ink = 0, added = 0, sentenceInk = 0, markerAbove = 0, markerBelow = 0;
      const [sx, sy, sw, sh] = sentence;
      const [mx, my] = marker;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const p = y * width + x, r = pixels[p * 4], g = pixels[p * 4 + 1], b = pixels[p * 4 + 2];
        if (r + g + b < 525) {
          ink++;
          if (i === 0) baseline[p] = 1;
          else if (!baseline[p]) added++;
          if (x >= sx && x < sx + sw && y >= sy && y < sy + sh) sentenceInk++;
        }
        if (Math.abs(x - mx) <= 126 && Math.abs(y - my) <= 35 && r > 238 && g > 220 && b < 190) {
          if (y < my - 3) markerAbove++;
          else markerBelow++;
        }
      }
      const previous = measurements.at(-1);
      if (previous && (ink <= previous.ink || sentenceInk <= previous.sentenceInk || added <= previous.added)) {
        throw new Error('Stroke lacks a visible pixel increase in drawing ' + part + ', option ' + i);
      }
      if (markerAbove > 10 || markerBelow < 2000) throw new Error('The lower-half marker is obscured or displaced');
      measurements.push({ink, added, sentenceInk, markerBelow,
        coverage: 100 * ink / (width * height), sentenceCoverage: 100 * sentenceInk / (sw * sh)});
    }
    return measurements;
  }, {images, sentence, marker: markerCenter, part});
  const labels = await page.evaluate(() => [...document.querySelectorAll('.result')].map(
    item => ({label: item.textContent, detail: item.title})));
  const measured = html.replace(/(<p class="coverage" data-level="(\d+)">)<\/p>/gu, (_, tag, i) => {
    const {coverage, sentenceCoverage, added} = metrics[i];
    return tag + '\u63cf\u753b\u5168\u4f53\u306e\u30a4\u30f3\u30af ' + coverage.toFixed(2) +
      '%\u3000\u4f8b\u6587\u5185 ' + sentenceCoverage.toFixed(2) +
      '%\u3000\u73fe\u884c\u304b\u3089\u5897\u3048\u305f\u753b\u7d20 ' + added.toLocaleString('ja-JP') + '</p>';
  });
  await writeFile(join(review, 'font-weight-options.html'), measured);
  console.log(JSON.stringify(metrics.map((metric, i) => ({weight: levels[i][1], ...metric, ...labels[i]})), null, 2));
} finally {
  await browser?.close({silent: true});
  await rm(auditDir, {recursive: true});
}
