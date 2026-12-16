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
const {pathSamples} = require('./src/videos/whiteboard/kit');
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

function longestParallelEdgeRun(strokes, bbox) {
  let longest = 0;
  for (const stroke of strokes.filter(stroke => stroke.connector)) {
    const points = pathSamples(stroke.path.d);
    for (const [edge, axis] of [[bbox.left, 'x'], [bbox.right, 'x'], [bbox.top, 'y'], [bbox.bottom, 'y']]) {
      const along = axis === 'x' ? 'y' : 'x';
      let run = 0;
      for (let i = 1; i < points.length; i++) {
        const first = points[i - 1], last = points[i];
        const advance = Math.abs(last[along] - first[along]);
        const near = Math.max(Math.abs(first[axis] - edge), Math.abs(last[axis] - edge)) <= 120;
        run = near && Math.abs(last[axis] - first[axis]) <= .21 * advance ? run + advance : 0;
        longest = Math.max(longest, run);
      }
    }
  }
  return longest;
}

function minimumClearance(data, bounds, region = {left: 0, top: 0, right: frame.width, bottom: captionBandTop}, skip) {
  let nearest = {id: '', distance: Infinity};
  for (let y = region.top; y < region.bottom; y++) {
    for (let x = region.left; x < region.right; x++) {
      const index = (y * frame.width + x) * 3;
      if (data[index] + data[index + 1] + data[index + 2] > 540) continue;
      for (const box of bounds) {
        if (skip?.(box, x, y)) continue;
        const dx = Math.max(0, box.left - x - 1, x - box.right);
        const dy = Math.max(0, box.top - y - 1, y - box.bottom);
        const distance = Math.hypot(dx, dy);
        if (distance < nearest.distance) nearest = {id: box.id, distance, point: [x, y]};
      }
    }
  }
  return nearest;
}

function checkSameGraph(first, second) {
  const a = pixels(first), b = pixels(second);
  const additions = Buffer.alloc(b.length, 255);
  for (let y = 0; y < captionBandTop; y++) for (let x = 0; x < frame.width; x++) {
    const at = (y * frame.width + x) * 3;
    if (a[at] === b[at] && a[at + 1] === b[at + 1] && a[at + 2] === b[at + 2]) continue;
    if (x < 763 || x > 1160 || y < 530 || y > 906) {
      throw new Error(`The shared graph moved or changed at (${x}, ${y})`);
    }
    const wasBlank = a[at] + a[at + 1] + a[at + 2] > 540;
    if (wasBlank && b[at] - b[at + 1] < 35) b.copy(additions, at, at, at + 3);
  }
  const names = samples.at(-2).groups.flatMap(sampleStrokes).filter(stroke => /^(left|right)-name$/.test(stroke.id))
    .map(stroke => ({id: stroke.id, ...ink(a, collect([stroke]))}));
  const clearances = Object.fromEntries(names.map(name => [name.id, minimumClearance(additions, [name]).distance]));
  if (Object.values(clearances).some(clearance => clearance < 40)) throw new Error('The signpost needs 40 px from both names');
  console.log('Shared graph unchanged; signpost clearance: ' + JSON.stringify(clearances));
  return clearances;
}

function pairs(items) {
  return items.flatMap((first, i) => items.slice(i + 1).map(second => [first, second]));
}

function minimumPairGap(items) {
  const distances = pairs(items).map(([a, b]) => ({distance: gap(a, b), required: Math.max(a.height, b.height), ids: [a.id, b.id]}));
  return {
    min: distances.length ? Math.min(...distances.map(pair => pair.distance)) : null,
    failed: distances.filter(pair => pair.distance < pair.required),
  };
}

function spacing(sample, strokes, marks, outlines) {
  const text = marks.filter(mark => mark.text);
  const quoteIds = new Set((sample.textUnits ?? []).flat());
  const textUnits = (sample.textUnits ?? []).map(ids => {
    const words = text.filter(mark => ids.includes(mark.id));
    const left = Math.min(...words.map(word => word.left)), right = Math.max(...words.map(word => word.right));
    const top = Math.min(...words.map(word => word.top)), bottom = Math.max(...words.map(word => word.bottom));
    return {id: ids[0] + '-quote', left, right, top, bottom, height: bottom - top};
  });
  const boxes = strokes.filter(stroke => stroke.mark?.kind === 'enclosure').map(stroke => {
    const {left, top, right, bottom} = collect([stroke]);
    return {id: stroke.id, ...ink(outlines, {left: left - 12, top: top - 12, right: right + 12, bottom: bottom + 12})};
  });
  const paddingOf = (box, mark, required) => {
    const card = boxes.find(item => item.id === box);
    const distance = minimumClearance(outlines, [mark], card).distance;
    const contained = mark.left >= card.left && mark.right <= card.right && mark.top >= card.top && mark.bottom <= card.bottom;
    return {mark: mark.id, distance, required, contained};
  };
  const padding = (sample.entities ?? []).map(({box, name}) => {
    const label = text.find(item => item.id === name);
    return paddingOf(box, label, label.height / 2);
  });
  const unitGaps = (sample.entities ?? []).map(({box, illustration}) =>
    paddingOf(box, marks.find(mark => mark.id === illustration), 0));
  const pairMarks = marks.filter(mark => /^turn-.*-(person|flask|cross)$/.test(mark.id));
  const pairIcons = pairMarks.filter(mark => !mark.id.endsWith('-cross'));
  const glyphPadding = pairMarks.map(mark => paddingOf(mark.id.slice(0, mark.id.lastIndexOf('-')), mark, sample.pairBoxPadding));
  const boxSpacing = minimumPairGap(boxes);
  const textSpacing = minimumPairGap([...text.filter(mark => !quoteIds.has(mark.id)), ...textUnits]);
  return {
    boxGap: boxSpacing.min, textGap: textSpacing.min,
    padding: padding.length ? Math.min(...padding.map(item => item.distance)) : null,
    unitGap: unitGaps.length ? Math.min(...unitGaps.map(item => item.distance)) : null,
    pairIconHeight: pairIcons.length ? Math.min(...pairIcons.map(icon => icon.height)) : null,
    pairPadding: glyphPadding.length ? Math.min(...glyphPadding.map(item => item.distance)) : null,
    problems: {boxes: boxSpacing.failed, text: textSpacing.failed,
      padding: [...padding, ...glyphPadding].filter(item => !item.contained || item.distance < item.required),
      unitGaps: unitGaps.filter(item => item.distance < 3),
      pairIcons: pairMarks.filter(mark => mark.height < (mark.id.endsWith('-cross') ? 50 : 65))
        .map(({id, height}) => ({id, height}))},
  };
}

function measure(sample, image, isolatedMarks, isolatedLines, isolatedBoxes, nonPairLines) {
  const picture = pixels(image);
  const bbox = ink(picture, {left: 0, top: 0, right: frame.width, bottom: captionBandTop});
  const isolated = pixels(isolatedMarks);
  const strokes = [...sample.groups.flatMap(sampleStrokes), ...sample.links ?? []];
  const marks = strokes.filter(stroke =>
    stroke.mark?.kind === 'text' || stroke.mark?.kind === 'icon').map(stroke => ({
    id: stroke.id, text: stroke.mark.kind === 'text', ...ink(isolated, collect([stroke])),
  }));
  const linePixels = pixels(isolatedLines);
  const minText = Math.min(...marks.filter(mark => mark.text).map(mark => mark.height));
  const illustrations = marks.filter(mark => !mark.text);
  const main = illustrations.filter(mark => sample.mainIllustrations.includes(mark.id));
  const supporting = illustrations.filter(mark => !sample.mainIllustrations.includes(mark.id));
  const illustrationWidth = Math.max(...illustrations.map(mark => mark.right)) - Math.min(...illustrations.map(mark => mark.left));
  const illustrationHeight = Math.max(...illustrations.map(mark => mark.bottom)) - Math.min(...illustrations.map(mark => mark.top));
  const illustrationShare = 100 * illustrationWidth * illustrationHeight / (bbox.width * bbox.height);
  const mainHeights = Object.fromEntries(main.map(mark => [mark.id, mark.height]));
  const tallestSupporting = Math.max(0, ...supporting.map(mark => mark.height));
  const regularMarks = nonPairLines ? marks.filter(mark => !mark.id.startsWith('turn-')) : marks;
  const connectorPixels = nonPairLines ? pixels(nonPairLines) : null;
  const pairClearance = nonPairLines ? marks.filter(mark => mark.id.startsWith('turn-')).map(mark => {
    const box = strokes.find(stroke => stroke.id === mark.id.slice(0, mark.id.lastIndexOf('-'))).mark;
    const l = box.x - box.w / 2, r = box.x + box.w / 2;
    const t = box.y - box.h / 2, b = box.y + box.h / 2;
    // The connectors terminate on these borders. Their ink caps share the reduced box inset.
    const boundTip = (_, x, y) => x >= l - 8 && x <= r + 8 && y >= t - 8 && y <= b + 8 &&
      Math.min(x - l, r - x, y - t, b - y) <= 5;
    return minimumClearance(connectorPixels, [mark], undefined, boundTip);
  }) : [];
  const attachedPorts = new Map(strokes.filter(stroke => stroke.arrowTargets).map(stroke =>
    [stroke.arrowTargets[0], [stroke.connector.from, stroke.connector.to]]));
  const unitBoxes = new Map((sample.entities ?? []).map(({box, illustration}) => {
    const bounds = collect([strokes.find(stroke => stroke.id === box)]);
    return [illustration, bounds];
  }));
  const atAttachment = (mark, x, y) => {
    const ports = attachedPorts.get(mark.id);
    const ownLabel = unitBoxes.get(mark.id);
    const onShaft = ports?.some((from, i) => {
      if (i) return Math.hypot(x - from.x, y - from.y) <= 28; // Arrowhead and brush bleed.
      const to = ports[1], dx = to.x - from.x, dy = to.y - from.y;
      const progress = Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(x - from.x - progress * dx, y - from.y - progress * dy) <= 8;
    });
    return onShaft ||
      (ownLabel && x >= ownLabel.left - 6 && x <= ownLabel.right + 6 &&
        y >= ownLabel.top - 6 && y <= ownLabel.bottom + 6);
  };
  const distances = [minimumClearance(linePixels, regularMarks, undefined, atAttachment), ...pairClearance, ...illustrations.map(icon =>
    minimumClearance(isolated, marks.filter(mark => mark !== icon), icon))];
  const nearest = distances.reduce((a, b) => a.distance <= b.distance ? a : b);
  const clearance = nearest.distance;
  const boxes = sample.groups.map(group => ink(picture, collect(sampleStrokes(group))));
  const between = Math.min(...pairs(boxes).map(([a, b]) => gap(a, b)));
  const measuredSpacing = spacing(sample, strokes, marks, pixels(isolatedBoxes));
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
    minText, mainHeights, illustrationShare, tallestSupporting, clearance,
    edgeRun: longestParallelEdgeRun(strokes, bbox),
    ...measuredSpacing, nearest: nearest.id, nearestPoint: nearest.point,
    inside, between, ratios: boxes.map(box => Math.max(box.width / box.height, box.height / box.width)),
  };
  console.log(sample.title, JSON.stringify(metrics));
  const [w, h] = metrics.fill;
  const invalid = bbox.left < safe.left || bbox.right > safe.right || bbox.top < safe.top || bbox.bottom >= safe.bottom ||
      w < 60 || w > 80 || h < 50 || h > 75 || Math.abs(metrics.offset[0]) > safeWidth * .05 ||
      Math.abs(metrics.offset[1]) > safeHeight * .05 || minText < 43 || tallestSupporting > 144 ||
      illustrationShare < (sample.minimumIllustrationShare ?? 0) ||
      metrics.edgeRun > 150 || clearance < 24 || inside * 2 > between || metrics.ratios.some(r => r > 4) ||
      Object.values(measuredSpacing.problems).some(items => items.length);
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
    const boxes = join(scratch, sample.id + '-boxes.png');
    const savedBefore = join(review, base, sample.id + '-before.png');
    await copyFile(await access(savedBefore).then(() => savedBefore, () =>
      join(review, 'ch2-storyboard', sample.id + '.png')), before);
    const nonPairLines = sample.pairBoxPadding ? join(scratch, sample.id + '-non-pair-lines.png') : null;
    const layers = [[after, 'all'], [marks, 'marks'], [lines, 'lines'], [boxes, 'boxes']];
    if (nonPairLines) layers.push([nonPairLines, 'non-pair-lines']);
    for (const [output, layer] of layers) {
      const inputProps = {caption, layer};
      const composition = await selectComposition({...renderer, id: 'chapter-two-composition-sample', inputProps});
      await renderStill({...renderer, composition, inputProps, frame: index, output, imageFormat: 'png'});
    }
    const m = measure(sample, after, marks, lines, boxes, nonPairLines);
    if (index >= 2) graphFrames.push(after);
    const signpost = index === 3 ? checkSameGraph(...graphFrames) : undefined;
    if (m.invalid) invalid.push(sample.title);
    const heights = sample.pairBoxPadding
      ? ['person', 'flask', 'cross'].map(part => {
        const heights = Object.entries(m.mainHeights).filter(([id]) => id.endsWith('-' + part)).map(([, height]) => height);
        const min = Math.min(...heights), max = Math.max(...heights);
        return `${part} ${min === max ? min : min + '–' + max} px`;
      })
      : Object.entries(m.mainHeights).map(([id, height]) => `${id} ${height} px`);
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
        <dt>Main subject heights</dt><dd>${heights.join(' / ')}</dd>
        <dt>Illustration area</dt><dd>${fmt(m.illustrationShare)}% of content bounds</dd>
        <dt>Min. line clearance</dt><dd>${fmt(m.clearance)} px</dd>
        <dt>Edge-parallel run</dt><dd>${fmt(m.edgeRun)} px (150 px limit)</dd>
        <dt>Min. box gap</dt><dd>${fmt(m.boxGap)} px</dd>
        <dt>Min. text gap</dt><dd>${m.textGap === null ? 'One label' : fmt(m.textGap) + ' px'}</dd>
        ${m.padding === null ? '' : `<dt>Min. entity padding</dt><dd>${fmt(m.padding)} px</dd>`}
        ${m.unitGap === null ? '' : `<dt>Min. art-to-own-label gap</dt><dd>${fmt(m.unitGap)} px</dd>`}
        ${m.pairIconHeight === null ? '' : `<dt>Smallest pair icon</dt><dd>${m.pairIconHeight} px</dd>
        <dt>Min. pair glyph padding</dt><dd>${fmt(m.pairPadding)} px</dd>`}
        ${signpost ? `<dt>Signpost to names</dt><dd>${Object.values(signpost).map(distance => fmt(distance) + ' px').join(' / ')}</dd>` : ''}
        <dt>Inside / between groups</dt><dd>${fmt(m.inside)} / ${fmt(m.between)} px</dd>
        <dt>Group proportions</dt><dd>${m.ratios.map(r => fmt(r, 2) + ':1').join(' / ')}</dd>
      </dl>`)}
    </div></section>`);
  }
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
<p>Ink measurements exclude the caption. Illustration share divides the drawings’ bounding rectangle by all ink bounds. Line clearance excludes an illustration’s own label border and its attached arrow. The art-to-label gap is measured separately. The edge check measures parallel arrow runs within 120 px of the content bounds. Fill and center use the 1728 × 922 px area above the band.</p>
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
