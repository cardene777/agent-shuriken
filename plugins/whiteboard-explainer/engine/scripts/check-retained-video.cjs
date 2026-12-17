const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {join, dirname} = require('node:path');
const {captionMetrics, captionProblems, presentationPixels, rgbFrame} = require('./check-presentation.cjs');
const {checkDeliveryEncode} = require('./check-delivery-encode.cjs');
const {verifyApprovals} = require('./approved-proofs.cjs');
const {overviewHoldProblems, overviewFrameDiff, overviewFrameProblems} = require('./retained-overview.cjs');
const {captionRegion} = require('../src/videos/whiteboard/board/captionLayout.cjs');

const width = 1920, height = 1080;
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const json = file => JSON.parse(readFileSync(file));
const frame = (file, index, fps) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', (index / fps).toFixed(6),
  '-i', file, '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {maxBuffer: width * height * 3 + 4096});
const ink = (pixels, offset) => pixels[offset] + pixels[offset + 1] + pixels[offset + 2] < 525;

function restMatch(reference, rendered) {
  const edges = () => [width, height, 0, 0];
  const a = edges(), b = edges();
  let intersect = 0, either = 0;
  for (let y = 0; y < 966; y++) for (let x = 0; x < width; x++) {
    const offset = (y * width + x) * 3;
    const first = ink(reference, offset), second = ink(rendered, offset);
    if (first) { a[0] = Math.min(a[0], x); a[1] = Math.min(a[1], y); a[2] = Math.max(a[2], x); a[3] = Math.max(a[3], y); }
    if (second) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
    if (first || second) either++;
    if (first && second) intersect++;
  }
  return {edgeDelta: Math.max(...a.map((x, i) => Math.abs(x - b[i]))), inkMatch: intersect / (either || 1)};
}

function checkClosingOverview(file, board, view, speechEnd, fps) {
  if (view.id !== 'overview') throw new Error('Missing chapter-end whole board');
  const stream = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=nb_frames', '-of', 'json', file], {encoding: 'utf8'})).streams[0];
  const actualFrames = Number(stream?.nb_frames);
  const problems = overviewHoldProblems(view, speechEnd, actualFrames, fps);
  if (problems.length) throw new Error('Closing overview: ' + problems.join(', '));
  const first = actualFrames - fps;
  const artHeight = captionRegion.y, bytes = width * artHeight * 3;
  const approved = rgbFrame(join(board, 'whole-board.png')).subarray(0, bytes);
  const tail = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', (first / fps).toFixed(6), '-i', file,
    '-frames:v', String(fps), '-vf', `crop=${width}:${artHeight}:0:0`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
    {maxBuffer: fps * bytes + 4096});
  if (tail.length !== fps * bytes) throw new Error('Could not decode every closing frame');
  const maximum = {changedInk: 0, largestTile: 0, penPixels: 0};
  let previous;
  for (let i = 0; i < fps; i++) {
    const pixels = tail.subarray(i * bytes, (i + 1) * bytes);
    if (previous?.equals(pixels)) continue;
    previous = pixels;
    const diff = overviewFrameDiff(approved, pixels, width, artHeight);
    const issues = overviewFrameProblems(diff);
    if (issues.length) throw new Error(`Closing overview frame ${first + i}: ${issues.join(', ')}`);
    for (const key of Object.keys(maximum)) maximum[key] = Math.max(maximum[key], diff[key]);
  }
  return {frames: fps, holdSeconds: (actualFrames - view.rest) / fps,
    afterSpeechSeconds: (actualFrames - speechEnd) / fps, ...maximum};
}

function checkRetainedVideo(file, board, ledger, voice, checkAudioSilence) {
  const proofFile = join(board, 'checks.json');
  const proof = json(proofFile), approval = json(ledger).boardReview;
  const report = json(file + '.narration.json');
  const {fps, retainedBoard: timing, clips, cues} = report;
  if (report.voice !== voice || timing.proofSha256 !== sha(proofFile) ||
      timing.views.length !== approval?.chapters[proof.plan.chapter] || timing.views.length !== proof.plan.stops.length) {
    throw new Error('Video must use the reviewed board and voice: ' + file);
  }
  const number = Object.keys(approval.chapters).indexOf(proof.plan.chapter) + 1;
  const opening = json(file + '.opening.json');
  if (JSON.stringify(opening.opening) !== JSON.stringify([`第${number}章`, proof.plan.title]) ||
      opening.caption !== proof.plan.stops[0].text || opening.sha256 !== sha(file)) {
    throw new Error('Opening data does not match the approved title and video');
  }
  const html = readFileSync(join(dirname(board), 'index.html'), 'utf8');
  const panels = [...html.matchAll(/<section data-chapter="([^"]+)"[^>]*>/g)];
  const menu = [...html.matchAll(/<div data-toc-chapter="([^"]+)"[^>]*><h2>(\d+)\. /g)];
  const player = html.match(new RegExp('<section data-chapter="' + proof.plan.chapter + '"[^>]*>([\\s\\S]*?)</section>'))?.[1] ?? '';
  checkDeliveryEncode(file);
  verifyApprovals(ledger, proof.evidence, 'canvas', {boardStillsOnly: true});
  const closingOverview = checkClosingOverview(file, board, timing.views.at(-1), cues.at(-1).end, fps);
  const start = presentationPixels(frame(file, 0, fps));
  if (start.body || start.heading) throw new Error('The chapter must open with a blank board');
  const results = [];
  let penViews = 0;
  for (const [i, view] of timing.views.entries()) {
    const stop = proof.plan.stops[i], cue = cues[i], clip = clips[stop.id];
    if (stop.id !== view.id || cue?.id !== stop.id || clip?.text !== stop.text ||
        clip.trials.at(-1)?.status !== 'match' || sha(clip.file) !== clip.sha256 ||
        cue.end - cue.start !== Math.ceil(clip.seconds * fps) || cue.start < view.start ||
        view.rest >= view.end || cue.end > view.end || (i && view.start !== timing.views[i - 1].end)) {
      throw new Error('Wrong cue, waveform, or completed drawing interval: ' + stop.id);
    }
    if (clip.source && sha(clip.source.file) !== clip.source.sha256) throw new Error('The verified source clip changed: ' + stop.id);
    if (clip.source && !clip.source.text.includes(stop.text)) throw new Error('The caption is not a verbatim slice: ' + stop.id);
    const rendered = frame(file, view.rest, fps);
    const metrics = captionMetrics(rendered, stop.text);
    const defects = captionProblems(metrics);
    if (defects.length) throw new Error(stop.id + ': ' + defects.join(', '));
    const expected = rgbFrame(join(board, stop.id + '.png'));
    const match = restMatch(expected, rendered);
    if (match.edgeDelta > 5 || match.inkMatch < .94) {
      throw new Error(stop.id + ': rendered rest differs from the approved board ' + JSON.stringify(match));
    }
    if (cue.start > view.start) {
      const before = captionMetrics(frame(file, cue.start - 1, fps));
      if (before) throw new Error(stop.id + ': caption appears before speech');
    }
    if (view.drawingFrames >= 12) {
      const probes = [.24, .49, .73].map(fraction => cue.start + Math.round(view.drawingFrames * fraction));
      if (!probes.some(index => presentationPixels(frame(file, index, fps)).marker)) {
        throw new Error(stop.id + ': pen absent in sampled drawing frames');
      }
      penViews++;
    }
    results.push({id: stop.id, frame: view.rest, ...match});
  }
  const expectedWipes = proof.plan.stops.filter(stop => stop.erase?.length).map(stop => stop.id);
  if (timing.wipes.map(wipe => wipe.id).join() !== expectedWipes.join()) throw new Error('Missing discard wipe');
  for (const wipe of timing.wipes) {
    const moving = frame(file, Math.floor((wipe.start + wipe.end) / 2), fps);
    const after = frame(file, wipe.end, fps);
    if (restMatch(moving, after).inkMatch > .999) throw new Error('Missing visible wipe: ' + wipe.id);
  }
  checkAudioSilence(file, proof.plan.stops.map(stop => ({id: stop.id, scene: stop.area})), cues, fps, timing.pauses);
  const speechSync = JSON.parse(execFileSync('python3', [join(__dirname, 'check-retained-audio.py'), file],
    {input: JSON.stringify({cues, fps, clips}), encoding: 'utf8'}));
  const boardMatch = results.length === proof.measures.length;
  const evidence = {
    titleCard: results[0].id === 'title', headings: boardMatch && proof.evidence.retainedOrder,
    pen: penViews > 0, fixedPenCadence: timing.cadence?.fps === fps && timing.cadence.frames.length === timing.views.length &&
      timing.views.every((view, i) => view.drawingFrames === timing.cadence.frames[i] && view.rest < view.end),
    browserDelivery: true, emptyStart: true, eraserProof: proof.evidence.retainedEraser,
    eraserEvents: timing.wipes.length === expectedWipes.length, overviewEnclosures: results.at(-1).id === 'overview',
    captionStyle: boardMatch, captionSpeech: boardMatch, relationShape: boardMatch && proof.evidence.retainedCanvas,
    centering: boardMatch, mirrored: boardMatch, entities: boardMatch && proof.evidence.captionAreaOwnership,
    arrows: proof.evidence.handDrawnArrows, spacing: proof.evidence.captionAreaOwnership, assetOrigins: boardMatch,
    entityColors: boardMatch, arrowheads: boardMatch && proof.evidence.handDrawnArrows, smallCount: boardMatch,
    reviewChapterPages: panels.length === Object.keys(approval.chapters).length &&
      panels.filter(panel => !/\shidden>/.test(panel[0])).length === 1 &&
      ['female', 'male'].every(track => player.includes('data-track="' + track + '"')),
    reviewMenuFormat: menu.length === panels.length && menu.every((row, index) =>
      row[1] === panels[index][1] && Number(row[2]) === index + 1) && html.includes('class="scene-marker"'),
    reviewPresentation: html.includes('id="chapter-options"') && html.includes('class="language-switch"') &&
      player.indexOf('class="playback"') > player.indexOf('class="video-stage"'),
    completeRest: boardMatch && closingOverview.frames === fps,
    closingOverview: closingOverview.frames === fps,
    approvedBoardPages: boardMatch,
  };
  verifyApprovals(ledger, evidence, 'video', {retainedBoard: true});
  return {video: file, results, penViews, wipes: timing.wipes.length, captionSamples: results.length,
    speechSync, closingOverview, evidence};
}

if (require.main === module) {
  const [, , file, board, ledger, voice] = process.argv;
  const {checkAudioSilence} = require('./check-video.cjs');
  console.log(JSON.stringify(checkRetainedVideo(file, board ?? join(dirname(file), '../review'), ledger, voice, checkAudioSilence)));
}

module.exports = {checkRetainedVideo, checkClosingOverview, restMatch};
