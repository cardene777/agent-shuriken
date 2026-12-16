import {execFileSync} from 'node:child_process';
import {access, copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';

const [projectPath, reviewPath] = process.argv.slice(2);
if (!projectPath || !reviewPath) throw new Error('Pass the scaffolded example and review directory');
const project = resolve(projectPath);
const review = resolve(reviewPath);
process.chdir(project);
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderStill, selectComposition} = require('@remotion/renderer');
const {FPS, inkBounds, timeNarration, videoBoards} = require('./scripts/board-model.cjs');
const {readStory} = require('./scripts/story.cjs');
const {animatedPlan} = require('./scripts/check-animated-chapter.cjs');
const {narrationLines, narrationTiming, sidecar, videoName} = require('./scripts/narration.cjs');
const {continuousCaption} = require('./src/videos/whiteboard/board/ContinuousChapter');
const {captionBandTop} = require('./src/videos/whiteboard/board/BoardStage');
await copyFile(new URL('./src/chapterTwoCompositionSample.tsx', import.meta.url), join(project, 'src/chapterTwoCompositionSample.tsx'));
const {samples, sampleStrokes} = require('./src/chapterTwoCompositionSample');
const frame = {width: 1920, height: 1080};
const safe = {left: 96, top: 54, right: 1824, bottom: captionBandTop};
const safeWidth = safe.right - safe.left, safeHeight = safe.bottom - safe.top;
const base = 'ch2-compose-sample';
const story = readStory();
const chapter = story.chapters.find(chapter => chapter.id === 'extract-with-rules');
const board = videoBoards.find(board => board.id === chapter.id);
const report = JSON.parse(await readFile(sidecar(join(project, 'out/video', videoName(story, chapter, undefined, 'female'))), 'utf8'));
const timing = narrationTiming(narrationLines(story, chapter), report.clips);
const timed = timeNarration(board.timeline, timing, FPS);
const beats = animatedPlan(board, timed, FPS);

function collect(strokes) {
  const boxes = strokes.map(stroke => inkBounds(stroke, 1)).filter(Boolean);
  return {left: Math.min(...boxes.map(box => box.x)), top: Math.min(...boxes.map(box => box.y)),
    right: Math.max(...boxes.map(box => box.x + box.width)), bottom: Math.max(...boxes.map(box => box.y + box.height))};
}

function pixels(file) {
  return execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-frames:v', '1',
    '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {maxBuffer: frame.width * frame.height * 3 + 1024});
}

function ink(data, bounds) {
  const {left, top, right, bottom} = bounds;
  const box = {left: frame.width, top: frame.height, right: 0, bottom: 0};
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(frame.height, Math.ceil(bottom)); y++) {
    for (let x = Math.max(0, Math.floor(left)); x < Math.min(frame.width, Math.ceil(right)); x++) {
      const at = (y * frame.width + x) * 3;
      if (data[at] + data[at + 1] + data[at + 2] > 540) continue;
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x + 1);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y + 1);
    }
  }
  if (box.left >= box.right) throw new Error('Expected visible ink inside ' + JSON.stringify(bounds));
  return {...box, width: box.right - box.left, height: box.bottom - box.top};
}

function gap(a, b) {
  return Math.hypot(Math.max(0, a.left - b.right, b.left - a.right), Math.max(0, a.top - b.bottom, b.top - a.bottom));
}

function minimumClearance(data, bounds, region = {left: 0, top: 0, right: frame.width, bottom: captionBandTop}) {
  let nearest = {id: '', distance: Infinity};
  for (let y = region.top; y < region.bottom; y++) {
    for (let x = region.left; x < region.right; x++) {
      const index = (y * frame.width + x) * 3;
      if (data[index] + data[index + 1] + data[index + 2] > 540) continue;
      for (const box of bounds) {
        const dx = Math.max(0, box.left - x - 1, x - box.right);
        const dy = Math.max(0, box.top - y - 1, y - box.bottom);
        const distance = Math.hypot(dx, dy);
        if (distance < nearest.distance) nearest = {id: box.id, distance};
      }
    }
  }
  return nearest;
}

function separatedInk(a, b) {
  const rows = pixels => Array.from({length: captionBandTop}, (_, y) => {
    const row = [];
    for (let x = 0; x < frame.width; x++) {
      const at = (y * frame.width + x) * 3;
      if (pixels[at] + pixels[at + 1] + pixels[at + 2] <= 540) row.push(x);
    }
    return row;
  });
  const left = rows(a), right = rows(b);
  let best = Infinity;
  for (const [y, ax] of left.entries()) {
    if (!ax.length) continue;
    for (let z = Math.max(0, y - Math.ceil(best) - 1); z < Math.min(right.length, y + Math.ceil(best) + 2); z++) {
      const bx = right[z];
      const dy = Math.max(0, Math.abs(z - y) - 1);
      for (let i = 0, j = 0; i < ax.length && j < bx.length;) {
        best = Math.min(best, Math.hypot(Math.max(0, Math.abs(ax[i] - bx[j]) - 1), dy));
        if (ax[i] < bx[j]) i++;
        else j++;
      }
    }
  }
  return best;
}

function checkSameGraph(first, second) {
  const a = pixels(first), b = pixels(second);
  for (let y = 0; y < captionBandTop; y++) for (let x = 0; x < frame.width; x++) {
    // Only the question, its dashed link and the signpost may change.
    if (x >= 803 && x <= 1117 && y >= 490 && y <= 890) continue;
    const at = (y * frame.width + x) * 3;
    if (a[at] !== b[at] || a[at + 1] !== b[at + 1] || a[at + 2] !== b[at + 2]) {
      throw new Error(`The shared graph moved or changed at (${x}, ${y})`);
    }
  }
  console.log('Shared graph ink is identical outside the identity and signpost region');
}

function measure(sample, image, isolatedMarks, isolatedLines, groupLayers) {
  const picture = pixels(image);
  const bbox = ink(picture, {left: 0, top: 0, right: frame.width, bottom: captionBandTop});
  const isolated = pixels(isolatedMarks);
  const marks = [...sample.groups.flatMap(sampleStrokes), ...sample.links ?? []].filter(stroke =>
    stroke.mark?.kind === 'text' || stroke.mark?.kind === 'icon').map(stroke => ({
    id: stroke.id, text: stroke.mark.kind === 'text', ...ink(isolated, collect([stroke])),
  }));
  const linePixels = pixels(isolatedLines);
  const minText = Math.min(...marks.filter(mark => mark.text).map(mark => mark.height));
  const distances = [minimumClearance(linePixels, marks), ...marks.filter(mark => !mark.text).map(icon =>
    minimumClearance(isolated, marks.filter(mark => mark !== icon), icon))];
  const nearest = distances.reduce((a, b) => a.distance <= b.distance ? a : b);
  const clearance = nearest.distance;
  const boxes = sample.groups.map((group, i) =>
    ink(groupLayers[i] ?? picture, collect(sampleStrokes(group))));
  const between = sample.split === 'interleaved' ? separatedInk(groupLayers[0], groupLayers[1])
    : Math.min(...boxes.slice(1).map((box, i) => sample.split === 'x' ? box.left - boxes[i].right : box.top - boxes[i].bottom));
  const inside = Math.max(...sample.groups.flatMap(group => {
    const items = group.items.map(collect);
    return items.length === 1 ? [0] : items.map((item, i) =>
      Math.min(...items.filter((_, j) => j !== i).map(other => gap(item, other))));
  }));
  const metrics = {
    bbox: [bbox.left, bbox.top, bbox.width, bbox.height],
    margins: [bbox.left, bbox.top, frame.width - bbox.right, frame.height - bbox.bottom],
    captionGap: captionBandTop - bbox.bottom,
    fill: [100 * bbox.width / safeWidth, 100 * bbox.height / safeHeight],
    offset: [(bbox.left + bbox.right - safe.left - safe.right) / 2, (bbox.top + bbox.bottom - safe.top - safe.bottom) / 2],
    minText, clearance, nearest: nearest.id, inside, between, ratios: boxes.map(box => Math.max(box.width / box.height, box.height / box.width)),
  };
  console.log(sample.title, JSON.stringify(metrics));
  const [w, h] = metrics.fill;
  const invalid = bbox.left < safe.left || bbox.right > safe.right || bbox.top < safe.top || bbox.bottom >= safe.bottom ||
      w < 60 || w > 80 || h < 50 || h > 75 || Math.abs(metrics.offset[0]) > safeWidth * .05 ||
      Math.abs(metrics.offset[1]) > safeHeight * .05 || minText < 43 || clearance < 24 || inside * 2 > between || metrics.ratios.some(r => r > 4);
  return {...metrics, invalid};
}

const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const fmt = (n, digits = 1) => n.toFixed(digits);
const jpeg = file => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=960:540',
  '-c:v', 'mjpeg', '-f', 'image2pipe', '-']).toString('base64');

const entryFolder = await mkdtemp(join(project, 'src/.compose-sample-'));
await mkdir(review, {recursive: true});
const scratch = await mkdtemp(join(review, '.compose-sample-'));
let serveUrl;
let browser;
try {
  const entryPoint = join(entryFolder, 'index.ts');
  await writeFile(entryPoint, "import {registerRoot} from 'remotion';\nimport {SampleRoot} from '../chapterTwoCompositionSample';\nregisterRoot(SampleRoot);\n");
  serveUrl = await bundle({entryPoint});
  browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
  const renderer = {serveUrl, puppeteerInstance: browser};
  const panels = [];
  const invalid = [];
  const graphFrames = [];
  for (const [index, sample] of samples.entries()) {
    const beat = beats.find(beat => beat.line === sample.id);
    const caption = continuousCaption(beat.end - 1, timed.cues, timing, FPS);
    const before = join(scratch, sample.id + '-before.png');
    const after = join(scratch, sample.id + '-after.png');
    const marks = join(scratch, sample.id + '-marks.png');
    const lines = join(scratch, sample.id + '-lines.png');
    const savedBefore = join(review, base, sample.id + '-before.png');
    await copyFile(await access(savedBefore).then(() => savedBefore, () =>
      join(review, 'ch2-storyboard', sample.id + '.png')), before);
    const groupFiles = sample.split === 'interleaved' ? [0, 1].map(group => join(scratch, sample.id + '-group-' + group + '.png')) : [];
    const renderLayers = [[after, 'all', -1], [marks, 'marks', -1], [lines, 'lines', -1],
      ...groupFiles.map((file, group) => [file, 'group', group])];
    for (const [output, layer, group] of renderLayers) {
      const inputProps = {caption, layer, group};
      const composition = await selectComposition({...renderer, id: 'chapter-two-composition-sample', inputProps});
      await renderStill({...renderer, composition, inputProps, frame: index, output, imageFormat: 'png'});
    }
    if (sample.id.endsWith('caption-2') || sample.id.endsWith('caption-3')) graphFrames.push(after);
    const m = measure(sample, after, marks, lines, groupFiles.map(pixels));
    if (m.invalid) invalid.push(sample.title);
    const panel = (view, file, detail) => `<figure><a href="${base}/${sample.id}-${view}.png"><img
      src="data:image/jpeg;base64,${jpeg(file)}" alt="${escape(sample.title)} ${view}" width="960" height="540"></a>
      <figcaption><strong>${view === 'before' ? 'Before' : 'After'}</strong>${detail}</figcaption></figure>`;
    panels.push(`<section><h2 lang="ja">${escape(sample.title)}</h2><div class="pair">
      ${panel('before', before, '')}
      ${panel('after', after, `<p>${sample.template}</p><dl>
        <dt>Ink bounds</dt><dd>${m.bbox[2]} × ${m.bbox[3]} px at (${m.bbox[0]}, ${m.bbox[1]})</dd>
        <dt>Fill</dt><dd>${fmt(m.fill[0])}% wide × ${fmt(m.fill[1])}% high</dd>
        <dt>Center offset</dt><dd>${m.offset[0]} px horizontal, ${m.offset[1]} px vertical</dd>
        <dt>Margins</dt><dd>${m.margins.join(' / ')} px (left, top, right, bottom)</dd>
        <dt>Space above caption</dt><dd>${m.captionGap} px</dd>
        <dt>Smallest text ink</dt><dd>${m.minText} px</dd>
        <dt>Min. line clearance</dt><dd>${fmt(m.clearance)} px</dd>
        <dt>Inside / between groups</dt><dd>${fmt(m.inside)} / ${fmt(m.between)} px</dd>
        <dt>Group proportions</dt><dd>${m.ratios.map(r => fmt(r, 2) + ':1').join(' / ')}</dd>
      </dl>`)}
    </div></section>`);
  }
  checkSameGraph(...graphFrames);
  if (invalid.length) throw new Error('Outside the requested layout limits: ' + invalid.join(', '));
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Chapter 2 composition sample</title><style>
body{font:16px/1.5 system-ui;color:var(--foreground,#243431);margin:0}main{max-width:1250px;margin:auto}
h1{font-size:1.35rem}h2{font-size:1.05rem}section{padding-bottom:1.25rem}
.pair{display:grid;grid-template-columns:repeat(2,minmax(235px,1fr));gap:16px;overflow-x:auto}
figure{margin:0}img{display:block;width:100%;height:auto}figcaption{padding-top:.4rem}p{margin:.2rem 0}
dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:.05rem .65rem;margin:.35rem 0;font-size:.82rem}
dt{font-weight:600}dd{margin:0}a{color:inherit}</style>
<main><h1>Chapter 2 composition sample</h1>
<p>Ink measurements exclude the caption. Line clearance is measured from rendered label and symbol bounds to the nearest line ink. Fill and center use the 1728 × 922 px area above the band. Group spacing uses the largest nearest-neighbor gap within either group and the closest gap between groups. Shared text and arrows may cross these gaps.</p>
${panels.join('\n')}</main></html>`;
  const images = join(review, base);
  await mkdir(images, {recursive: true});
  for (const sample of samples) for (const side of ['before', 'after']) {
    const name = sample.id + '-' + side + '.png';
    await rename(join(scratch, name), join(images, name));
  }
  await writeFile(join(scratch, base + '.html'), html);
  await rename(join(scratch, base + '.html'), join(review, base + '.html'));
} finally {
  await browser?.close({silent: true});
  await Promise.all([serveUrl, scratch, entryFolder].filter(Boolean).map(folder => rm(folder, {force: true, recursive: true})));
}
