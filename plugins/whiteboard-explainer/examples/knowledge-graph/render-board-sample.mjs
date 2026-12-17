import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [project, board, delivered, revision] = process.argv.slice(2).map(path => resolve(path));
const source = dirname(fileURLToPath(import.meta.url));
const engine = resolve(source, '../../engine');
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderMedia, renderStill, selectComposition} = require('@remotion/renderer');
const {previewFrames} = require(join(engine, 'src/videos/whiteboard/board/accumulatingBoard.cjs'));
const {speechBoardTiming} = require(join(engine, 'scripts/board-speech-plan.cjs'));
const {checkDeliveryEncode} = require(join(engine, 'scripts/check-delivery-encode.cjs'));
const {video, container} = require(join(engine, 'scripts/browser-encode.json'));
const {verifyApprovals} = require(join(engine, 'scripts/approved-proofs.cjs'));
const {overviewFrameDiff, overviewFrameProblems} = require(join(engine, 'scripts/retained-overview.cjs'));
const {captionRegion} = require(join(engine, 'src/videos/whiteboard/board/captionLayout.cjs'));
const {markerContrast, toolProblems} = require(join(engine, 'src/videos/whiteboard/board/drawingTools.cjs'));
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const ffmpeg = args => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args]);
const proof = await json(join(board, 'checks.json'));
if (!proof.approved || !proof.evidence.selectiveClosingBoard) throw new Error('Approve the sample board layout first');
const ledger = join(source, 'approved.json');
verifyApprovals(ledger, proof.evidence, 'canvas', {boardStillsOnly: true, retainedBoard: true, features: ['focused-board']});
const {stops} = proof.plan;
const work = await mkdtemp(join(board, '.motion-'));
const release = await json(delivered), replacement = await json(revision);
if (release.voice !== 'female') throw new Error('This sample needs the female narration');
const clips = {...release.clips, ...replacement}, phraseRanges = {};
for (const stop of stops) {
  const clip = clips[stop.id];
  if (createHash('sha256').update(await readFile(clip.file)).digest('hex') !== clip.sha256) throw new Error('Narration hash mismatch');
  if (!stop.pointsTo?.length) continue;
  phraseRanges[stop.id] = JSON.parse(execFileSync(process.env.WHITEBOARD_PHONEME_PYTHON ?? 'python3',
    [join(engine, 'scripts/retained-voice-boundary.py'), process.env.WHITEBOARD_VOICE_HOME ?? ''],
    {input: JSON.stringify({...clip, phrases: stop.pointsTo.map(point => point.phrase)}), encoding: 'utf8',
      env: {...process.env, HF_HUB_OFFLINE: '1'}}));
}
const browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
try {
  const serveUrl = await bundle({entryPoint: join(project, 'src/accumulatingChapterEntry.ts')});
  const browserArgs = {serveUrl, puppeteerInstance: browser};
  const design = (await selectComposition({...browserArgs, id: 'continuous-plan'})).defaultProps.data;
  if (JSON.stringify(design.ink) !== JSON.stringify(proof.plan.ink)) throw new Error('Sample must use the audited art');
  const fps = design.deliveryFps;
  const toolSheet = await selectComposition({...browserArgs, id: 'drawing-tool-sheet'});
  await renderStill({...browserArgs, composition: toolSheet, output: join(board, 'pen-kinds.png')});
  const toolAudit = Object.entries(design.ink).flatMap(([id, {kind, tools, bounds, pointedText}]) => [...new Set(tools)]
    .map(tool => ({id, tool, kind, problems: toolProblems({kind, tool, mark: bounds,
      target: pointedText?.bounds, textColor: pointedText?.color})})));
  const invalidTools = toolAudit.filter(entry => entry.problems.length);
  if (invalidTools.length) throw new Error('Incorrect drawing tools: ' + JSON.stringify(invalidTools));
  const pace = stop => design.paceFrames[stops.indexOf(stop)];
  const natural = [{i: 0}, ...previewFrames(stops, pace, stops.length, Object.fromEntries(stops.map(stop => [stop.id, 0])))];
  const plan = speechBoardTiming(stops, natural, clips, phraseRanges, design.paceFrames, fps);
  plan.budgets.overview += 3 * fps;
  const shots = [{i: 0}, ...previewFrames(stops, pace, stops.length, plan.budgets)];
  const inputProps = {view: 'delivery', cameras: stops.map(stop => stop.camera), cueFrames: plan.budgets, pointing: plan.pointing};
  const composition = await selectComposition({...browserArgs, id: 'continuous-delivery', inputProps});
  if (composition.durationInFrames !== shots.length) throw new Error('Preview timeline mismatch');
  const index = id => stops.findIndex(stop => stop.id === id);
  const samples = [
    {name: 'fact-table', ranges: [['verb-triples-4'], ['learn-from-facts-1', 'learn-from-facts-4'], ['score-triples-7']]},
    {name: 'ending', ranges: [['verb-triples-7', 'split-relations-1'], ['score-triples-1', 'overview']]},
  ];
  const exportedWipes = new Map(), spokenChecks = [];
  for (const {name, ranges} of samples) {
    let frames = 0;
    const cues = [], segments = [], wipes = [];
    for (const [first, last = first] of ranges) {
      const from = index(first), until = index(last);
      const start = shots.findIndex(shot => shot.i === from);
      const end = shots.findLastIndex(shot => shot.i === until);
      for (let i = from; i <= until; i++) {
        const speech = shots.findIndex(shot => shot.i === i && shot.readingFrame === 0);
        const actualStart = frames + speech - start;
        cues.push({id: stops[i].id, start: actualStart, file: clips[stops[i].id].file});
        const wipe = shots.findLastIndex(shot => shot.i === i && shot.erase === 1);
        if (wipe !== -1) wipes.push({id: stops[i].id, frame: frames + wipe - start});
      }
      const file = join(work, name + '-' + segments.length + '.mp4');
      await renderMedia({...browserArgs, composition, inputProps, frameRange: [start, end], codec: 'h264',
        crf: 17, pixelFormat: 'yuv420p', muted: true, outputLocation: file, concurrency: 2});
      segments.push(file);
      frames += end + 1 - start;
    }
    const mix = join(work, name + '.json'), wav = join(work, name + '.wav'), concat = join(work, name + '.txt');
    await writeFile(mix, JSON.stringify({fps, frames, cues}));
    await writeFile(concat, segments.map(file => "file '" + file.replaceAll("'", "'\\''") + "'\n").join(''));
    execFileSync('python3', [join(engine, 'scripts/voice_mix.py'), mix, wav]);
    const file = join(board, name + '-preview.mp4');
    ffmpeg(['-f', 'concat', '-safe', '0', '-i', concat, '-i', wav, ...video, '-c:a', 'aac',
      '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000', ...container, file]);
    checkDeliveryEncode(file);
    const sync = JSON.parse(execFileSync('python3', [join(engine, 'scripts/check-retained-audio.py'), file],
      {input: JSON.stringify({fps, cues, clips}), encoding: 'utf8'}));
    const visiblePoints = [];
    for (const [id, mark] of Object.entries(plan.pointing)) {
      const cue = cues.find(item => item.id === mark.cue);
      if (!cue) continue;
      const stop = stops[index(mark.cue)], {camera} = stop, scale = 1920 / camera.width;
      const {bounds: box, pointedText, tools, kind} = design.ink[id];
      const ref = stop.pointsTo.find(point => point.markIds.includes(id));
      if (!design.ink[ref.target].text.some(text => JSON.stringify(text) === JSON.stringify(pointedText))) {
        throw new Error('Marker span is detached from the referenced ink: ' + id);
      }
      const spanProblems = toolProblems({kind, tool: tools[0], mark: box, target: pointedText.bounds,
        textColor: pointedText.color, scale});
      if (spanProblems.length) throw new Error(spanProblems.join(', ') + ': ' + id);
      const left = (box.x - camera.x) * scale, top = (box.y - camera.y) * scale;
      const x = Math.floor(left) - 10, y = Math.floor(top) - 6;
      const width = Math.ceil(box.width * scale) + 21, height = Math.ceil(box.height * scale) + 13;
      function rgbAt(at) {
        return ffmpeg(['-ss', (at / fps).toFixed(6), '-i', file, '-frames:v', '1', '-vf',
          `format=rgb24,crop=${width}:${height}:${x}:${y}`, '-f', 'rawvideo', '-']);
      }
      const before = rgbAt(cue.start + mark.start - 1);
      const completed = cue.start + mark.start + mark.frames - 1;
      const after = rgbAt(completed);
      const columns = Array(width).fill(0);
      for (let i = 0; i < after.length; i += 3) {
        if (after[i] >= 225 && after[i + 2] < before[i + 2] - 25) columns[(i / 3) % width]++;
      }
      const tolerance = Math.max(3, Math.round(box.height * scale * .18));
      const first = columns.findIndex(n => n >= tolerance);
      const last = columns.findLastIndex(n => n >= tolerance);
      const maxEdgeErrorPx = Math.max(Math.abs(first + x - left), Math.abs(last + 1 + x - (left + box.width * scale)));
      if (first < 0 || maxEdgeErrorPx > 8) throw new Error('Marker span differs on video: ' + id + ' ' + maxEdgeErrorPx);
      visiblePoints.push({id, frame: completed, phrase: mark.phrase, maxEdgeErrorPx, contrast: markerContrast(pointedText.color)});
    }
    const expected = Object.values(plan.pointing).filter(mark => cues.some(cue => cue.id === mark.cue)).length;
    const evidence = {spokenBoardActions: visiblePoints.length === expected && plan.settle / fps >= .6 &&
      sync.checkedCues === cues.length};
    for (const wipe of wipes) exportedWipes.set(wipe.id, {file, frame: wipe.frame});
    spokenChecks.push(evidence.spokenBoardActions);
    await writeFile(join(board, name + '-preview.json'),
      JSON.stringify({fps, frames, cues, wipes, sync, phraseRanges, visiblePoints, evidence, ...plan}, null, 2) + '\n');
    console.log(name, frames / fps, sync);
  }
  const auditedWipes = [];
  const art = (source, frame) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error',
    ...(frame === undefined ? [] : ['-ss', (frame / fps).toFixed(6)]), '-i', source,
    '-vf', `crop=1920:${captionRegion.y}:0:0`, '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
    {maxBuffer: 1920 * 1080 * 3 + 4096});
  for (const [i, stop] of stops.entries()) {
    if (!stop.erase?.length) continue;
    const at = shots.findLastIndex(shot => shot.i === i && shot.erase === 1);
    if (at < 0) throw new Error('Erase has no completed frame: ' + stop.id);
    const expected = join(work, 'survivors-' + i + '.png');
    await renderStill({...browserArgs, composition, inputProps: {...inputProps, auditErase: true}, frame: at, output: expected});
    const exported = exportedWipes.get(stop.id);
    const actual = exported?.file ?? join(work, 'wipe-' + i + '.png');
    if (!exported) await renderStill({...browserArgs, composition, inputProps, frame: at, output: actual});
    const diff = overviewFrameDiff(art(expected), art(actual, exported?.frame), 1920, captionRegion.y);
    if (overviewFrameProblems(diff).length) throw new Error('Ink remained after erase: ' + stop.id + ' ' + JSON.stringify(diff));
    auditedWipes.push({id: stop.id, fromPreview: !!exported, ...diff});
  }
  const evidence = {spokenBoardActions: spokenChecks.every(Boolean), completeErasePasses: auditedWipes.length > 0,
    namedDrawingTools: toolAudit.some(mark => mark.kind === 'reference') && toolAudit.some(mark => mark.kind === 'judgment')};
  verifyApprovals(ledger, evidence, 'sample', {features: ['focused-board']});
  await writeFile(join(board, 'erase-checks.json'), JSON.stringify({auditedWipes, toolAudit, evidence}, null, 2) + '\n');
  const page = join(dirname(board), 'ch3-board.html');
  const directory = encodeURIComponent(board.split('/').at(-1));
  const section = `<section id="spoken-sample"><h2>音声付きの見本</h2>
    <h3>表のマーカーと、戻ってから描く人物</h3>
    <video controls playsinline preload="metadata" src="${directory}/fact-table-preview.mp4"></video>
    <h3>黒板消しと章末の全体図</h3>
    <video controls playsinline preload="metadata" src="${directory}/ending-preview.mp4"></video>
    <h3>描く道具</h3><a href="${directory}/pen-kinds.png"><img src="${directory}/pen-kinds.png"
      width="1920" height="1080" alt="細字ペン、マーカー、赤ペンの描線と見た目"></a></section>`;
  const html = (await readFile(page, 'utf8')).replace(/<section id="spoken-sample">[\s\S]*?<\/section>/, '');
  await writeFile(page, html.replace('<main>', '<main>\n' + section));
} finally {
  await browser.close({silent: true});
}
