import {execFileSync} from 'node:child_process';
import {access, mkdir, copyFile, readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [projectArg, outputArg, baselineArg] = process.argv.slice(2);
if (!projectArg || !outputArg || !baselineArg) throw new Error('Pass a scaffolded project, output directory and still approval JSON');
const project = resolve(projectArg), out = resolve(outputArg);
const source = dirname(fileURLToPath(import.meta.url));
const engine = resolve(source, '../../engine');
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderStill, renderMedia, selectComposition} = require('@remotion/renderer');
const {captionMetrics, captionProblems} = require(join(engine, 'scripts/check-presentation.cjs'));
const {stillProblems} = require(join(engine, 'scripts/still-layout.cjs'));
const {frameRegions} = require(join(engine, 'src/videos/whiteboard/board/compositionLayout.cjs'));
const {verifyApprovals} = require(join(engine, 'scripts/approved-proofs.cjs'));
const baseline = JSON.parse(await readFile(resolve(baselineArg), 'utf8'));
if (!baseline.approved) throw new Error('Approved chapter 3 parts are required');
await mkdir(out, {recursive: true});
for (const name of ['chapterThreeStoryboard.tsx', 'chapterThreeContinuous.tsx']) {
  await copyFile(join(source, 'src', name), join(project, 'src', name));
}
for (const name of ['accumulatingBoard.cjs', 'accumulatingBoard.d.cts']) {
  const path = join('src/videos/whiteboard/board', name);
  await copyFile(join(engine, path), join(project, path));
}
const entryPoint = join(project, 'src/chapterThreeContinuousEntry.ts');
await writeFile(entryPoint, "import {registerRoot} from 'remotion';\nimport {ContinuousRoot} from './chapterThreeContinuous';\nregisterRoot(ContinuousRoot);\n");
process.chdir(project);
const serveUrl = await bundle({entryPoint});
const browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME ?? null});
const browserArgs = {serveUrl, puppeteerInstance: browser};
const pick = id => selectComposition({...browserArgs, id});
const plan = (await pick('continuous-plan')).defaultProps.data;
const stops = await pick('continuous-stops');
const whole = await pick('continuous-whole');
const motion = await pick('continuous-motion');
const moviePath = join(out, 'scenes-1-2.mp4');
const measures = [];
try {
  const decode = file => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-frames:v', '1',
    '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {maxBuffer: 1920 * 1080 * 3 + 1024});
  for (const [frame, stop] of plan.stops.entries()) {
    const file = join(out, stop.id + '.png');
    await renderStill({...browserArgs, composition: stops, frame, output: file});
    const pixels = decode(file);
    const caption = captionMetrics(pixels, stop.text);
    const captionIssues = captionProblems(caption);
    const sceneHeadings = {source: 'heading-0', wording: 'heading-1', learning: 'heading-2', scoring: 'heading-3'};
    const headed = !['compare', 'overview'].includes(stop.mode) && stop.active.includes(sceneHeadings[stop.area]);
    const {art, safe} = frameRegions({headed});
    const box = {left: 1920, top: 980, right: 0, bottom: 0};
    let clipped = false;
    for (let y = 0; y < art.y + art.height; y++) for (let x = 0; x < 1920; x++) {
      const n = (y * 1920 + x) * 3;
      if (pixels[n] + pixels[n + 1] + pixels[n + 2] > 540) continue;
      if (x < safe.x - 1 || x >= safe.x + safe.width + 1 || y < safe.y - 1) clipped = true;
      if (y < art.y) continue;
      box.left = Math.min(box.left, x); box.right = Math.max(box.right, x + 1);
      box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y + 1);
    }
    if (box.right <= box.left || box.bottom <= box.top) throw new Error('Empty frame: ' + stop.id);
    const fill = [(box.right - box.left) / art.width * 100, (box.bottom - box.top) / art.height * 100];
    const centre = [(box.right + box.left - 2 * art.x - art.width) / (2 * art.width),
      (box.top + box.bottom - 2 * art.y - art.height) / (2 * art.height)];
    const issues = stillProblems({fill, centre, clipped}, {comparison: ['compare', 'overview'].includes(stop.mode)});
    measures.push({id: stop.id, box, fill, centre, issues, captionIssues});
    console.log(stop.id + ': ' + [...issues, ...captionIssues].join(', '));
  }
  await renderStill({...browserArgs, composition: whole, frame: 0, output: join(out, 'whole-board.png')});
  if (!process.argv.includes('--stills-only')) {
    await renderMedia({...browserArgs, composition: motion, codec: 'h264', pixelFormat: 'yuv420p',
      outputLocation: moviePath, concurrency: 3, crf: 19, muted: true,
      onProgress: ({renderedFrames}) => { if (renderedFrames % 120 === 0) console.log('Motion frames ' + renderedFrames); }});
  }
} finally {
  await browser.close({silent: true});
}

const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const board = await readFile(join(out, 'whole-board.png'), {encoding: 'base64'});
const overview = plan.stops.at(-1).camera;
const scale = 1920 / overview.width;
const px = x => Math.round((x - overview.x) * scale);
const py = y => Math.round((y - overview.y) * scale);
const modes = {read: '#426569', pan: '#326ab8', return: '#ac507d', compare: '#7c4fc0', overview: '#253348'};
const groups = new Map();
for (const [i, stop] of plan.stops.entries()) {
  const key = JSON.stringify(stop.camera);
  if (!groups.has(key)) groups.set(key, {stop, numbers: []});
  groups.get(key).numbers.push(i + 1);
}
const boxes = [...groups.values()].map(({stop, numbers}, i) => {
  const {x, y, width, height} = stop.camera;
  const color = modes[stop.mode];
  return `<rect x="${px(x)}" y="${py(y)}" width="${width * scale}" height="${height * scale}" fill="none"
    stroke="${color}" stroke-width="3" stroke-dasharray="9 8"/>
    <text x="${Math.max(14, px(x) + 8)}" y="${Math.max(stop.id === 'title' ? 59 : 30,
      py(y) + (stop.mode === 'overview' ? 34 : 24) + (i % 2) * 4)}"
    fill="${color}" stroke="#fffef8" stroke-width="5" paint-order="stroke" font-size="23" font-weight="700">${numbers.join(' · ')}</text>`;
}).join('');
const routes = plan.stops.flatMap((stop, i) => {
  if (!i || stop.mode === 'overview') return [];
  const old = plan.stops[i - 1].camera, now = stop.camera;
  if (JSON.stringify(old) === JSON.stringify(now)) return [];
  const a = {x: px(old.x + old.width / 2), y: py(old.y + old.height / 2)};
  const b = {x: px(now.x + now.width / 2), y: py(now.y + now.height / 2)};
  const color = modes[stop.mode];
  return [`<path d="M${a.x} ${a.y} Q${(a.x + b.x) / 2 + 14} ${(a.y + b.y) / 2 - 32} ${b.x} ${b.y}"
    fill="none" stroke="${color}" stroke-width="4" stroke-opacity=".7" marker-end="url(#tip)"/>`];
}).join('');
await writeFile(join(out, 'camera-plan.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <defs><marker id="tip" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M0 0L4 2L0 4z" fill="#496784"/></marker></defs>
  <image width="1920" height="1080" href="data:image/png;base64,${board}"/><g font-family="system-ui">${boxes}${routes}</g></svg>`);
const failures = measures.filter(stop => stop.issues.length || stop.captionIssues.length);
const motionAudit = await access(moviePath).then(() => {
  const raw = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', moviePath, '-vf',
    'crop=1920:950:0:0,scale=240:119', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], {maxBuffer: 64 * 1024 * 1024});
  let longest = 0, blank = 0;
  const size = 240 * 119;
  for (let i = 0; i < raw.length; i += size) {
    let dark = 0;
    for (let j = i; j < i + size && dark < 14; j++) if (raw[j] < 155) dark++;
    blank = dark < 14 ? blank + 1 : 0;
    longest = Math.max(longest, blank);
  }
  return {frames: raw.length / size, longestNearBlankSeconds: longest / motion.fps};
}, () => null);
const evidence = {...baseline.approvals, retainedCanvas: failures.length === 0 &&
  motionAudit?.frames === motion.durationInFrames && motionAudit.longestNearBlankSeconds <= .5};
let approvalError;
try {
  verifyApprovals(join(source, 'approved.json'), evidence, 'canvas');
} catch (error) {
  approvalError = error.message;
}
await writeFile(join(out, 'checks.json'), JSON.stringify({approved: !approvalError, approvalError, measures, plan,
  motionAudit}, null, 2) + '\n');
const style = (await readFile(join(project, 'templates/scene-list.html'), 'utf8')).match(/<style>[\s\S]*?<\/style>/u)[0];
const dir = encodeURIComponent(out.split('/').at(-1));
const still = (file, label) => `<figure><a href="${dir}/${file}"><img src="${dir}/${file}" width="1920" height="1080"
  loading="lazy" alt="${escape(label)}"></a><figcaption>${escape(label)}</figcaption></figure>`;
const stills = plan.stops.map((stop, i) => still(stop.id + '.png', (i + 1) + '. ' + stop.text)).join('');
await writeFile(join(dirname(out), 'ch3-board.html'), `<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>第3章　一枚の白板</title>${style}
<style>video{width:100%;display:block;border-radius:12px}figure{margin:0}section{margin:22px 0 38px}
main{min-width:0}.caption-stills{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px}
</style><header><h1>第3章　一枚の白板</h1><a href="index.html#chapter-extract-without-patterns">本編レビュー</a></header>
<div class="layout"><aside class="rail"><nav class="toc" aria-label="見本の目次"><h2>3. 型を決めずに拾う</h2><ol>
<li><a href="#motion">描き足しと移動</a></li><li><a href="#whole">章末の白板</a></li>
<li><a href="#map">カメラの経路</a></li><li><a href="#stops">字幕ごとの静止画</a></li></ol></nav></aside><main>
<section id="motion"><h2>描き足しと移動</h2>${approvalError ? `<p>構図検査で${failures.length}件に調整が残っています。</p>` : ''}
<video controls playsinline preload="metadata" src="${dir}/scenes-1-2.mp4"></video></section>
<section id="whole"><h2>章末の白板</h2>${still('whole-board.png', '全体の絵')}</section>
<section id="map"><h2>カメラの経路</h2>${still('camera-plan.svg', '番号は下の静止画に対応。青は移動、桃色は戻り、紫は比較。')}</section>
<section id="stops"><h2>字幕ごとの静止画</h2><div class="caption-stills">${stills}</div></section>
<p><a href="${dir}/checks.json">検査結果</a></p></main></div></html>\n`);
if (approvalError) {
  console.error(approvalError);
  process.exitCode = 1;
}
