import {execFileSync} from 'node:child_process';
import {access, mkdir, copyFile, readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const args = process.argv.slice(2);
const [projectArg, outputArg, baselineArg, narrationArg] = args.filter(arg => !arg.startsWith('--'));
const number = Number(args.find(arg => arg.startsWith('--chapter='))?.split('=')[1] ?? 3);
const moduleName = ['', 'chapterOneBoard', 'chapterTwoBoard', 'chapterThreeContinuous'][number];
if (!moduleName) throw new Error('Choose chapter 1, 2 or 3');
if (!projectArg || !outputArg || !baselineArg) throw new Error('Pass a scaffolded project, output directory and still approval JSON');
const project = resolve(projectArg), out = resolve(outputArg);
const baselinePath = resolve(baselineArg);
const source = dirname(fileURLToPath(import.meta.url));
const engine = resolve(source, '../../engine');
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderStill, renderMedia, selectComposition} = require('@remotion/renderer');
const {captionMetrics, captionProblems} = require(join(engine, 'scripts/check-presentation.cjs'));
const {stillProblems, artBalance} = require(join(engine, 'scripts/still-layout.cjs'));
const {frameRegions} = require(join(engine, 'src/videos/whiteboard/board/compositionLayout.cjs'));
const {eraserForFrame, fitRest, narratedPreview, readingHeadingY, previewFrames, relationArrows} = require(join(engine, 'src/videos/whiteboard/board/accumulatingBoard.cjs'));
const {arrowDesignProblems, measureDrawnArrow, drawnArrowProblems} = require(join(engine, 'src/videos/whiteboard/board/arrowDesign.cjs'));
const {verifyApprovals} = require(join(engine, 'scripts/approved-proofs.cjs'));
const {maximumEmptyQuadrant} = require(join(engine, 'scripts/board-overview-layout.cjs'));
const {toolProblems, markerContrast} = require(join(engine, 'src/videos/whiteboard/board/drawingTools.cjs'));
const {pageArtworkProblems, pageTitleMetrics} = require(join(engine, 'scripts/page-artwork.cjs'));
const {pageCameraProblems} = require(join(engine, 'scripts/page-camera.cjs'));
const {pageThreadProblems} = require(join(engine, 'scripts/unit-plan.cjs'));
const baseline = JSON.parse(await readFile(baselinePath, 'utf8'));
if (number === 3 && !baseline.approved) throw new Error('Approved chapter 3 parts are required');
await mkdir(out, {recursive: true});
if (number === 3) await copyFile(join(source, 'chapter-three.json'), join(project, 'chapter-three.json'));
for (const name of ['chapterThreeStoryboard.tsx', 'accumulatingChapter.tsx', moduleName + '.tsx']) {
  await copyFile(join(source, 'src', name), join(project, 'src', name));
}
for (const name of ['accumulatingBoard.cjs', 'accumulatingBoard.d.cts', 'teachingDrawingParts.ts', 'BoardWipe.tsx', 'PresentationChrome.tsx', 'ArrowPart.tsx', 'arrowDesign.cjs', 'arrowDesign.d.cts', 'brushProfile.cjs', 'brushProfile.d.cts', 'DrawingTools.tsx', 'drawingTools.cjs', 'drawingTools.d.cts']) {
  const path = join('src/videos/whiteboard/board', name);
  await copyFile(join(engine, path), join(project, path));
}
await copyFile(join(engine, 'src/videos/whiteboard/kit.tsx'), join(project, 'src/videos/whiteboard/kit.tsx'));
await copyFile(join(engine, 'src/videos/whiteboard/part1/chapterCore.tsx'), join(project, 'src/videos/whiteboard/part1/chapterCore.tsx'));
const entryPoint = join(project, 'src/accumulatingChapterEntry.ts');
await writeFile(entryPoint, `import {registerRoot} from 'remotion';\nimport {ContinuousRoot} from './${moduleName}';\nregisterRoot(ContinuousRoot);\n`);
const stillsOnly = process.argv.includes('--stills-only');
const narrationPath = narrationArg && !narrationArg.startsWith('--') ? resolve(narrationArg) :
  resolve(dirname(baselineArg), `../video/ch${number}.mp4.narration.json`);
const narration = stillsOnly ? undefined : JSON.parse(await readFile(narrationPath, 'utf8'));
if (narration && narration.voice !== 'female') throw new Error('The motion preview needs the approved female narration timings');
process.chdir(project);
const serveUrl = await bundle({entryPoint});
const browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME ?? null});
const browserArgs = {serveUrl, puppeteerInstance: browser};
const pick = id => selectComposition({...browserArgs, id});
const plan = (await pick('continuous-plan')).defaultProps.data;
if (plan.wholeCamera && !stillsOnly) throw new Error('The unit artwork requires still approval before motion is rendered.');
const units = plan.wholeCamera ? plan.order.map(area => plan.stops.filter(stop => stop.area === area)) : [];
const reviews = [];
if (units.length) {
  const unitPlanArg = args.find(arg => arg.startsWith('--unit-plan='))?.slice('--unit-plan='.length);
  if (!unitPlanArg) throw new Error('Pass the chapter point plan');
  const confirmed = JSON.parse(await readFile(resolve(dirname(baselinePath), unitPlanArg), 'utf8'));
  for (const [index, unit] of confirmed.units.entries()) {
    const ids = unit.points.flatMap(point => point.cues);
    const stops = plan.stops.filter(stop => ids.includes(stop.id));
    const pageThreads = unit.points.map(point => ({
      point: point.id,
      elements: stops.filter(stop => stop.area === point.id).flatMap(stop =>
        stop.add.map(id => ({id, cue: stop.id}))),
    }));
    const problems = pageThreadProblems({...unit, cues: stops.map(stop => stop.id)}, pageThreads);
    const singlePageProblems = pageThreadProblems({...unit, cues: stops.map(stop => stop.id)}, [{
      point: unit.points[0].id, elements: pageThreads.flatMap(page => page.elements),
    }]);
    if (problems.length) throw new Error(unit.title + ': ' + problems.join(', '));
    reviews.push({index: index + 1, title: unit.title, pageThreads, points: unit.points,
      stops: stops.map(stop => stop.id), singlePageProblems,
      pages: unit.points.map(point => point.id)});
  }
}
const stops = await pick('continuous-stops');
const whole = await pick('continuous-whole');
let motion;
const moviePath = join(out, 'scenes-1-2.mp4');
const measures = [];
const pageMeasures = [];
const {art: unheadedArt} = frameRegions({headed: false});
const readingArt = {...unheadedArt, height: unheadedArt.height - 43};
const pageFinals = new Map(plan.stops.map((stop, i) => [stop.area, i]));
const pageFrame = stop => plan.stops[pageFinals.get(stop.area)];
const cameras = plan.stops.map(cue => {
  const stop = units.length ? pageFrame(cue) : cue;
  if (!plan.wholeCamera) return stop.camera;
  const camera = {...stop.camera, x: stop.camera.x - 110, y: stop.camera.y - 20, width: 2140, height: 1203.75};
  const elements = stop.active.map(id => plan.ink[id]).filter(item => item.area === stop.area);
  const heading = elements.find(item => item.heading);
  if (!heading) return camera;
  const content = elements.filter(item => !item.heading && item.bounds).map(item => item.bounds);
  const left = Math.min(...content.map(part => part.x)), right = Math.max(...content.map(part => part.x + part.width));
  const bottom = Math.max(...content.map(part => part.y + part.height));
  const contentWidth = Math.max(right - left, 1.07 * heading.heading.width);
  const focusedWidth = 1920 * contentWidth / (.61 * readingArt.width);
  const fitWidth = 1920 * contentWidth / (.79 * readingArt.width);
  const width = Math.max(900, fitWidth, Math.min(camera.width, focusedWidth));
  const focus = {...camera, width, height: width * 9 / 16};
  const headerContent = elements.filter(item => !item.heading && !item.headingNote && item.bounds).map(item => item.bounds);
  const top = Math.min(readingHeadingY(heading.anchor.y, headerContent, focus, heading.heading.titleGap) - 29, ...content.map(part => part.y));
  return {...focus, x: (left + right - width) / 2,
    y: (top + bottom) / 2 - (readingArt.y + readingArt.height / 2) * width / 1920};
});
try {
  const decode = file => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-frames:v', '1',
    '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {maxBuffer: 1920 * 1080 * 3 + 1024});
  function measure(stop, camera, file, page = false) {
    const pixels = decode(file);
    const caption = captionMetrics(pixels, stop.text);
    const captionIssues = page ? [] : captionProblems(caption);
    const scale = 1920 / camera.width;
    // The title and headings are board ink, so they share the same safe area as the diagrams.
    const {safe} = frameRegions({headed: false});
    const art = readingArt;
    const box = {left: 1920, top: 980, right: 0, bottom: 0};
    let clipped = false;
    for (let y = 0; y < 980; y++) for (let x = 0; x < 1920; x++) {
      const n = (y * 1920 + x) * 3;
      if (pixels[n] + pixels[n + 1] + pixels[n + 2] > 540) continue;
      if (x < safe.x - 1 || x >= safe.x + safe.width + 1 || y < safe.y - 1) clipped = true;
      if (y < art.y) continue;
      box.left = Math.min(box.left, x); box.right = Math.max(box.right, x + 1);
      box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y + 1);
    }
    if (box.right <= box.left || box.bottom <= box.top) throw new Error('Empty frame: ' + stop.id);
    const fill = [(box.right - box.left) / art.width * 100, (box.bottom - box.top) / art.height * 100];
    const balance = artBalance(art, {x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top});
    const centre = [balance.horizontal, balance.vertical];
    const comparing = ['compare', 'overview'].includes(stop.mode);
    const heading = stop.active.map(id => plan.ink[id]).find(item => item.area === stop.area && item.heading);
    const compactRow = heading?.heading.titleGap !== undefined;
    const composing = units.length && stop.id !== pageFrame(stop).id;
    const issues = composing ? (clipped ? ['ink outside the safe area'] : []) : stillProblems({fill, centre, clipped}, {comparison: comparing, centreLimit: .03,
      minHeight: compactRow ? 33 : 50});
    if (!composing && Math.abs(balance.topGap - balance.bottomGap) > .05 * art.height) issues.push('top and bottom gaps differ by over 5%');
    const captionGap = 980 - box.bottom;
    if (captionGap < 43) issues.push('less than one text line above caption');
    let comparisonText;
    if (stop.mode === 'compare') {
      comparisonText = [];
      for (const id of stop.active) for (const mark of plan.ink[id].text) {
        const b = mark.bounds;
        if (!stop.extent || b.x < stop.extent.x || b.y < stop.extent.y ||
          b.x + b.width > stop.extent.x + stop.extent.width || b.y + b.height > stop.extent.y + stop.extent.height) continue;
        const x1 = Math.max(0, Math.ceil((b.x - camera.x) * scale));
        const x2 = Math.min(1920, Math.floor((b.x + b.width - camera.x) * scale));
        const y1 = Math.max(0, Math.ceil((b.y - camera.y) * scale));
        const y2 = Math.min(980, Math.floor((b.y + b.height - camera.y) * scale));
        let top = y2, bottom = y1;
        for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) {
          const n = (y * 1920 + x) * 3;
          if (pixels[n] + pixels[n + 1] + pixels[n + 2] < 490) {
            top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
          }
        }
        comparisonText.push({text: mark.text, px: Math.max(0, bottom - top)});
      }
      if (!comparisonText.length || comparisonText.some(mark => mark.px < 14)) issues.push('comparison text below 14 px');
    }
    const onPage = stop.active.filter(id => plan.ink[id].area === stop.area);
    const elements = onPage.map(id => plan.ink[id]);
    const finalElements = units.length ? pageFrame(stop).active.map(id => plan.ink[id]).filter(item => item.area === stop.area) : elements;
    const content = finalElements.filter(item => !item.heading && !item.headingNote && item.bounds).map(item => item.bounds);
    const headingMetrics = units.length && heading ? pageTitleMetrics(pixels, 1920, 1080,
      (readingHeadingY(heading.anchor.y, content, camera, heading.heading.titleGap) - camera.y) * scale, scale, heading.heading.width, safe.width,
      heading.heading.color) : undefined;
    if (compactRow && headingMetrics && !composing) {
      const gap = (Math.min(...content.map(item => item.y)) - camera.y) * scale - headingMetrics.underlineBottom;
      headingMetrics.contentGap = gap;
      if (Math.abs(gap - heading.heading.titleGap) > 10) headingMetrics.problems.push('heading-to-card gap differs from the compact row target');
    }
    return {id: stop.id, box, art, fill, centre, captionGap, comparisonText, issues, captionIssues, headingMetrics};
  }
  const completed = new Map();
  async function renderStop(frame, fit) {
    const stop = plan.stops[frame];
    const file = join(out, stop.id + '.png');
    const trial = join(out, '.trial.png');
    const render = output => {
      const props = {view: 'stops', cameras};
      return renderStill({...browserArgs, composition: {...stops, props}, frame, output, inputProps: props});
    };
    await render(file);
    let result = measure(stop, cameras[frame], file);
    for (let attempt = 0; fit && attempt < (units.length ? 6 : 3) && result.issues.length; attempt++) {
      const old = cameras[frame];
      const candidate = fitRest(old, result.art, result.box, ['compare', 'overview'].includes(stop.mode));
      if (candidate.width < (units.length ? 900 : 1000) || candidate.width > (stop.mode === 'overview' ? 6800 : stop.mode === 'compare' ? 3820 : 2450)) break;
      cameras[frame] = candidate;
      await render(trial);
      const next = measure(stop, candidate, trial);
      const score = m => m.issues.length * 100 + Math.abs(m.centre[0] * 100) + Math.abs(m.centre[1] * 100);
      if (score(next) >= score(result)) {
        cameras[frame] = old;
        break;
      }
      result = next;
      await copyFile(trial, file);
    }
    return result;
  }
  if (units.length) {
    for (const [area, frame] of pageFinals) {
      completed.set(frame, await renderStop(frame, true));
      plan.stops.forEach((stop, i) => { if (stop.area === area) cameras[i] = cameras[frame]; });
    }
  }
  for (const [frame, stop] of plan.stops.entries()) {
    const result = completed.get(frame) ?? await renderStop(frame, !units.length);
    stop.camera = cameras[frame];
    measures.push(result);
    console.log(stop.id + ': ' + [...result.issues, ...result.captionIssues].join(', '));
  }
  const wholeProps = {view: 'whole', cameras};
  await renderStill({...browserArgs, composition: {...whole, props: wholeProps}, frame: 0,
    output: join(out, 'whole-board.png'), inputProps: wholeProps});
  for (const [i, unit] of units.entries()) {
    const frame = plan.stops.indexOf(unit.at(-1));
    const props = {view: 'page', cameras};
    const pageFile = join(out, `unit-${i + 1}.png`);
    await renderStill({...browserArgs, composition: {...stops, props}, frame, inputProps: props, output: pageFile});
    pageMeasures.push(measure(plan.stops[frame], cameras[frame], pageFile, true));
  }
  for (const unit of reviews.filter(unit => unit.pages.length > 1)) {
    const first = plan.areas[unit.pages[0]], last = plan.areas[unit.pages.at(-1)];
    if (first.y !== last.y) throw new Error('Split-unit pages must be adjacent for a pull-back');
    const width = last.x - first.x + 1920 + 156;
    const height = width * 9 / 16;
    const camera = {x: first.x - 54, y: first.y + 490 - height / 2, width, height};
    unit.recap = {camera, areas: unit.pages, file: `recap-${unit.index}.png`};
    const inputProps = {view: 'recap', recap: {camera, areas: unit.pages}, cameras};
    const frame = plan.stops.findIndex(stop => stop.id === unit.stops.at(-1));
    const file = join(out, `recap-${unit.index}.png`);
    await renderStill({...browserArgs, composition: {...stops, props: inputProps}, inputProps, frame, output: file});
    const problems = captionProblems(captionMetrics(decode(file), plan.stops[frame].text));
    if (problems.length) throw new Error('Pull-back caption: ' + problems.join(', '));
  }
  const cueFrames = narration && narratedPreview(narration.cues, narration.fps, plan.previewCues, stops.fps);
  const inputProps = {view: 'motion', cameras, cueFrames};
  motion = await selectComposition({...browserArgs, id: 'continuous-motion', inputProps});
  if (!stillsOnly) {
    await renderMedia({...browserArgs, composition: motion, inputProps, codec: 'h264', pixelFormat: 'yuv420p',
      outputLocation: moviePath, concurrency: 3, crf: 19, muted: true,
      onProgress: ({renderedFrames}) => { if (renderedFrames % 120 === 0) console.log('Motion frames ' + renderedFrames); }});
  }
} finally {
  await browser.close({silent: true});
}

const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const board = await readFile(join(out, 'whole-board.png'), {encoding: 'base64'});
const overview = plan.wholeCamera ?? plan.stops.at(-1).camera;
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
const sweepOnly = new Set(plan.stops.filter(stop => stop.mode === 'compare').flatMap(stop => stop.duringPan ?? []));
const arrows = Object.entries(plan.ink).flatMap(([id, item]) => {
  if (!item.arrow) return [];
  const reading = plan.stops.filter(stop => stop.active.includes(id) &&
    (sweepOnly.has(id) ? stop.mode === 'compare' && stop.duringPan?.includes(id) :
      !['overview', 'compare'].includes(stop.mode) && stop.area === item.arrowArea));
  const drawn = reading.map(stop => {
    const window = stop.mode === 'compare' ? stop.extent : {...plan.areas[stop.area], width: 1810, height: 1100};
    const measurement = measureDrawnArrow(item.shaft, item.routeOrigin, stop.camera, window);
    const obstacles = (item.obstacles ?? []).filter(key => stop.active.includes(key)).map(key => {
      const {x, y, width: w, height: h} = plan.ink[key].bounds;
      return {id: key, x: x + w / 2 - item.routeOrigin.x, y: y + h / 2 - item.routeOrigin.y, w, h};
    });
    return {cue: stop.id, ...measurement, problems: [...drawnArrowProblems(item.arrow.kind, measurement),
      ...(obstacles.length ? arrowDesignProblems([item.arrow], [...item.ports, ...obstacles], []) : [])]};
  });
  return [{id, length: item.arrow.length, kind: item.arrow.kind, drawn,
    problems: [...arrowDesignProblems([item.arrow], item.ports ?? [], item.arrowLabels),
      ...(!drawn.length ? ['shaft has no readable resting view'] : []),
      ...drawn.flatMap(view => view.problems.map(problem => view.cue + ': ' + problem)),
      ...(item.relation && item.arrow.kind !== (relationArrows[item.relation] ?? item.relation) ? ['arrow kind does not match the relation'] : []),
      ...(item.brush ?? []).flatMap(trace => trace.problems)],
  }];
});
const routeSets = new Map();
for (const stop of plan.stops) {
  const groups = new Map();
  for (const id of stop.active.filter(id => plan.ink[id].arrow)) {
    const area = plan.ink[id].arrowArea;
    if (!groups.has(area)) groups.set(area, []);
    groups.get(area).push(id);
  }
  for (const ids of groups.values()) routeSets.set(ids.join(','), ids);
}
const routeProblems = [...routeSets.values()].flatMap(ids => {
  const routes = ids.map(id => plan.ink[id].arrow);
  const candidates = routes.filter(route => ['fan', 'converge', 'merge'].includes(route.kind))
    .flatMap(route => [route.samples[0], route.samples.at(-1)]);
  const junctions = candidates.filter((p, i) => candidates.some((q, j) => i !== j && Math.hypot(p.x - q.x, p.y - q.y) < .01));
  return arrowDesignProblems(routes, [], ids.flatMap(id => plan.ink[id].arrowLabels), junctions)
    .filter(problem => problem.includes('crossing outside') || problem.includes('label clearance'));
});
const distinctRouteProblems = [...new Set(routeProblems)];
const wipeFrames = previewFrames(plan.stops, () => 1, plan.stops.length);
const erasers = wipeFrames.flatMap(frame => {
  const wipe = eraserForFrame(plan.stops[frame.i], frame, plan.ink);
  return wipe ? [{cue: plan.stops[frame.i].id, asset: wipe.asset}] : [];
});
const eraseEvents = plan.stops.filter(stop => stop.erase?.length);
const evidence = {...(!stillsOnly ? baseline.approvals : {}),
  retainedArrows: arrows.length > 0 && arrows.every(arrow => !arrow.problems.length),
  retainedEraser: erasers.every(eraser => eraser.asset === plan.eraserAsset) &&
    eraseEvents.every(event => erasers.filter(eraser => eraser.cue === event.id).length === 13),
  retainedOrder: !plan.layoutProblems.length && plan.order.every(area => {
    const {x, y} = plan.areas[area];
    return plan.stops.some(stop => stop.add.some(id => id.startsWith('heading-') &&
      plan.ink[id].area === area && plan.ink[id].anchor.x >= x && Math.abs(plan.ink[id].anchor.y - y) < 295));
  }),
  retainedCanvas: failures.length === 0 &&
    (stillsOnly || motionAudit?.frames === motion.durationInFrames && motionAudit.longestNearBlankSeconds <= .5),
  handDrawnArrows: arrows.length > 0 && !distinctRouteProblems.length && arrows.every(arrow => !arrow.problems.length),
  captionAreaOwnership: !plan.layoutProblems.length && !plan.spacingProblems.length,
  continuousReview: (plan.wholeCamera ? plan.stops.every(stop =>
    ['read', 'pan', 'return'].includes(stop.mode) && !stop.erase?.length) : plan.stops.at(-1).mode === 'overview') &&
    plan.expectedCaptions.every(line => plan.stops.filter(stop => stop.id === line.id && stop.text === line.text).length === 1),
};
const markers = units.flat().flatMap(stop => (stop.pointsTo ?? []).flatMap(point => point.markIds.map(id => {
  const mark = plan.ink[id];
  const target = plan.ink[point.target].text.find(text => JSON.stringify(text) === JSON.stringify(mark.pointedText));
  const problems = toolProblems({kind: mark.kind, tool: mark.tools[0], mark: mark.bounds, target: target?.bounds,
    textColor: target?.color, scale: 1920 / stop.camera.width});
  return {cue: stop.id, phrase: point.phrase, id, contrast: target ? markerContrast(target.color) : null, problems};
})));
const pageArtwork = units.flat().map(stop => ({
  id: stop.id,
  problems: pageArtworkProblems(plan.ink, stop.active.filter(id => plan.ink[id].area === stop.area),
    plan.pageGroups[stop.area] ?? [], {scale: 1920 / stop.camera.width, cardRows: plan.cardRows}),
}));
if (units.length) {
  evidence.fixedReadingCameras = !pageCameraProblems(plan.stops, plan.ink).length;
  evidence.pageArtworkConnected = pageArtwork.every(stop => !stop.problems.length);
  evidence.centeredPageTitles = [...measures, ...pageMeasures].every(view =>
    !view.issues.length && (plan.stops.find(stop => stop.id === view.id)?.area === plan.order[0] ||
    view.headingMetrics && !view.headingMetrics.problems.length));
  evidence.finishedUnitPages = JSON.stringify(reviews.flatMap(unit => unit.pages)) === JSON.stringify(plan.order) &&
    JSON.stringify(reviews.flatMap(unit => unit.stops)) === JSON.stringify(plan.expectedCaptions.map(cue => cue.id)) &&
    markers.length > 0 && markers.every(marker => !marker.problems.length);
}
let emptyQuadrant;
if (plan.stops.at(-1).eraseBeforePan) {
  const ending = plan.stops.at(-1);
  const keptInk = ending.active.map(id => plan.ink[id]).filter(mark => !['title', 'enclosure'].includes(mark.role));
  const keptAreas = new Set(keptInk.map(mark => mark.area));
  const contentAreas = new Set(ending.active.filter(id => !id.startsWith('heading-') &&
    !['title', 'enclosure', 'teaser'].includes(plan.ink[id].role)).map(id => plan.ink[id].area));
  const enclosures = ending.add.map(id => plan.ink[id]).filter(mark => mark.role === 'enclosure');
  const enclosedAreas = new Set(enclosures.map(mark => mark.area));
  const art = measures.at(-1).art, scale = 1920 / ending.camera.width;
  const outlines = enclosures.map(mark => mark.bounds).filter(Boolean);
  const groups = outlines.length ? outlines : keptInk.map(mark => mark.bounds).filter(Boolean);
  const overlaps = outlines.some((a, i) => outlines.slice(i + 1).some(b =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height));
  emptyQuadrant = maximumEmptyQuadrant(art, groups.map(bounds => ({
    x: (bounds.x - ending.camera.x) * scale, y: (bounds.y - ending.camera.y) * scale,
    width: bounds.width * scale, height: bounds.height * scale,
  })));
  evidence.selectiveClosingBoard = (!enclosedAreas.size ||
    enclosedAreas.size === keptAreas.size && [...keptAreas].every(area => enclosedAreas.has(area))) &&
    outlines.length === enclosures.length && enclosures.length === enclosedAreas.size &&
    [...keptAreas].every(area => contentAreas.has(area)) && !overlaps && emptyQuadrant <= .15 &&
    ending.active.every(id => !plan.ink[id].discardable) &&
    plan.stops.every(stop => (stop.erase ?? []).every(id => !stop.active.includes(id)) &&
      stop.active.every(id => (plan.ink[id].requires ?? []).every(anchor => stop.active.includes(anchor))));
}
let approvalError;
try {
  verifyApprovals(join(source, 'approved.json'), evidence, 'canvas', {boardStillsOnly: stillsOnly, retainedBoard: true,
    features: units.length ? ['unit-artwork'] : plan.stops.at(-1).eraseBeforePan ? ['focused-board'] : []});
} catch (error) {
  approvalError = error.message;
}
await writeFile(join(out, 'checks.json'), JSON.stringify({approved: !approvalError, approvalError, measures, pageMeasures, cameraProblems: units.length ? pageCameraProblems(plan.stops, plan.ink) : [], pageArtwork, plan, emptyQuadrant, markers, reviews,
  motionAudit, narratedTiming: !!narration, arrows, distinctRouteProblems, erasers, evidence}, null, 2) + '\n');
const style = (await readFile(join(project, 'templates/scene-list.html'), 'utf8')).match(/<style>[\s\S]*?<\/style>/u)[0];
const dir = encodeURIComponent(out.split('/').at(-1));
const still = (file, label) => `<figure><a href="${dir}/${file}"><img src="${dir}/${file}" width="1920" height="1080"
  loading="lazy" alt="${escape(label)}"></a><figcaption>${escape(label)}</figcaption></figure>`;
const stills = plan.stops.map((stop, i) => still(stop.id + '.png', (i + 1) + '. ' + stop.text)).join('');
const unitStills = reviews.map(unit => `<section><h3>${escape(unit.title)}</h3><div class="caption-stills">
${unit.points.map(point => still(`unit-${plan.order.indexOf(point.id) + 1}.png`, point.statement)).join('')}
${unit.pages.length > 1 ? still(`recap-${unit.index}.png`, '説明の最後に2ページを引いて見る') : ''}</div></section>`).join('');
await writeFile(join(dirname(out), `ch${number}-board.html`), `<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>第${number}章　一枚の白板</title>${style}
<style>video{width:100%;display:block;border-radius:12px}figure{margin:0}section{margin:22px 0 38px}
main{min-width:0}.caption-stills{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px}
</style><header><h1>第${number}章　一枚の白板</h1><a href="index.html#chapter-${plan.chapter}">本編レビュー</a></header>
<div class="layout"><aside class="rail"><nav class="toc" aria-label="見本の目次"><h2>${number}. ${escape(plan.title)}</h2><ol>
${stillsOnly ? '' : '<li><a href="#motion">描き足しと移動</a></li>'}${units.length ? '<li><a href="#unit-pages">説明ごとの完成ページ</a></li>' : ''}<li><a href="#whole">${units.length ? '白板の全体配置' : '章末の白板'}</a></li>
<li><a href="#map">カメラの経路</a></li><li><a href="#stops">字幕ごとの静止画</a></li></ol></nav></aside><main>
${stillsOnly ? '' : `<section id="motion"><h2>描き足しと移動</h2><video controls playsinline preload="metadata" src="${dir}/scenes-1-2.mp4"></video></section>`}
${unitStills ? `<section id="unit-pages"><h2>要点ごとの完成ページ</h2>${unitStills}</section>` : ''}
<section id="whole"><h2>${units.length ? '白板の全体配置' : '章末の白板'}</h2>${still('whole-board.png', units.length ? '確認用の全体配置' : '全体の絵')}</section>
<section id="map"><h2>カメラの経路</h2>${still('camera-plan.svg', '番号は下の静止画に対応。青は移動、桃色は戻り、紫は比較。')}</section>
<section id="stops"><h2>字幕ごとの静止画</h2><div class="caption-stills">${stills}</div></section>
<p><a href="${dir}/checks.json">検査結果</a></p></main></div></html>\n`);
if (approvalError) {
  console.error(approvalError);
  process.exitCode = 1;
}
