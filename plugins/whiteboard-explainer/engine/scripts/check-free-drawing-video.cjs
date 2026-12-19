const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {execFileSync} = require('node:child_process');
const {join} = require('node:path');
const {authoredLines} = require('./authored-chapter.cjs');
const {captionMetrics, captionProblems, rgbFrame} = require('./check-presentation.cjs');
const {auditSpokenTimeline, auditReadingWindows, checkRenderedNarration, readingTargetsFor, spokenEndFrame,
  spokenInkProblems} = require('./spoken-drawing.cjs');
const {checkDeliveryEncode} = require('./check-delivery-encode.cjs');
const {checkClosingOverview, restMatch} = require('./check-retained-video.cjs');
const {voiceVideoName} = require('./narration.cjs');
const {narrationQuality} = require('./narration-quality.cjs');
const {captionId} = require('./story.cjs');
const {boardFont, minimumBoardContrast} = require('../src/videos/styles-v2/board-typography.cjs');
const {auditDrawingCameras, captionClearance, centerTolerance, minimumBoardText} = require('./free-drawing-camera.cjs');
const {finalDrawingRests, verifyFinalDrawings} = require('./check-final-drawings.cjs');
const {captionRegion} = require('../src/videos/whiteboard/board/captionLayout.cjs');
const {checkProjectTerms} = require('./script-terms.cjs');
const {readingArtworkProblems} = require('./reading-illustrations.cjs');

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const width = 1920, height = 1080;
const at = (file, index, fps) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', (index / fps).toFixed(6),
  '-i', file, '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
{maxBuffer: width * height * 3 + 4096});

function emphasisPixels(painted, clean, bounds, camera) {
  const scale = width / camera.width;
  let changed = 0;
  for (const {x, y, width: w, height: h} of bounds) {
    const left = Math.max(0, Math.floor((x - camera.x) * scale));
    const top = Math.max(0, Math.floor((y - camera.y) * scale));
    const right = Math.min(width, Math.ceil((x + w - camera.x) * scale));
    const bottom = Math.min(captionRegion.y, Math.ceil((y + h - camera.y) * scale));
    for (let row = top; row < bottom; row++) {
      for (let col = left; col < right; col++) {
        const p = (row * width + col) * 3;
        if (clean[p] + clean[p + 1] + clean[p + 2] -
            painted[p] - painted[p + 1] - painted[p + 2] > 36) changed++;
      }
    }
  }
  return changed;
}

function checkFreeDrawingVideo(file, review, chapter, voice, project = join(__dirname, '..'), expectedReadingGroups,
  {allowUnverified = false} = {}) {
  const scriptTerms = checkProjectTerms(project, true);
  const report = json(file + '.narration.json');
  const {fps, cues, clips, freeDrawing} = report;
  const audioQuality = narrationQuality(clips, {allowUnverified});
  if ((report.audioQuality || audioQuality.transcription.length || audioQuality.unverified.length) &&
      JSON.stringify(report.audioQuality) !== JSON.stringify(audioQuality)) {
    throw new Error('Archived narration quality does not match the audio evidence');
  }
  const proofName = voiceVideoName(`ch${chapter.number}-free-motion.mp4`, voice).slice(0, -4);
  if (report.voice !== voice || freeDrawing.chapter !== chapter.id || freeDrawing.proof !== proofName || fps !== 30) {
    throw new Error('Wrong chapter, spoken track or free-drawing review');
  }
  const folder = join(review, freeDrawing.proof), plan = json(join(folder, 'plan.json'));
  const rests = plan.rests;
  if (plan.key !== freeDrawing.key || JSON.stringify(rests) !== JSON.stringify(freeDrawing.rests)) {
    throw new Error('The rendered video does not use the inspected camera plan');
  }
  for (const key of ['moves', 'wipes', 'markers', 'cameraAudit', 'typography', 'listBullets', 'readingArt']) {
    if (JSON.stringify(plan[key]) !== JSON.stringify(freeDrawing[key])) throw new Error('Unreviewed ' + key);
  }
  if (JSON.stringify(plan.emphasis ?? []) !== JSON.stringify(freeDrawing.emphasis ?? [])) {
    throw new Error('Unreviewed temporary emphasis');
  }
  if (JSON.stringify(plan.teaser) !== JSON.stringify(freeDrawing.teaser)) {
    throw new Error('Unreviewed chapter teaser');
  }
  if (plan.teaser) {
    const index = rests.findIndex(rest => rest.id === plan.teaser.cue);
    const rest = rests[index], before = rests[index - 1];
    if (!before || rest.part !== plan.teaser.part || before.part !== rest.part ||
        JSON.stringify(rest.camera) !== JSON.stringify(before.camera)) {
      throw new Error('A chapter teaser must keep the finished drawing and camera');
    }
  }
  if (plan.readingOrder || freeDrawing.readingOrder) {
    const groups = plan.readingOrder?.groups;
    const correctGroups = expectedReadingGroups === undefined ? groups > 0 : groups === expectedReadingGroups;
    if (!correctGroups || plan.readingOrder.problems.length || !Array.isArray(plan.headingsAudit) ||
        plan.headingsAudit.length || JSON.stringify(plan.readingOrder) !== JSON.stringify(freeDrawing.readingOrder) ||
        JSON.stringify(plan.headingsAudit) !== JSON.stringify(freeDrawing.headingsAudit)) {
      throw new Error('Missing or failing reading-order and heading review');
    }
  }
  if (!plan.connectorEnds?.connectors || plan.connectorEnds.problems.length ||
      plan.connectorEnds.shapeProblems?.length ||
      JSON.stringify(plan.connectorEnds) !== JSON.stringify(freeDrawing.connectorEnds)) {
    throw new Error('Missing or failing replay of authored connector endpoints');
  }
  if (Array.isArray(plan.connectorEnds.shapeProblems)) {
    const teachingParts = new Set(rests.map(rest => rest.part).filter(Boolean));
    if (readingArtworkProblems(plan.artworkReview, teachingParts).length ||
        JSON.stringify(plan.artworkReview) !== JSON.stringify(freeDrawing.artworkReview)) {
      throw new Error('Missing or failing review of fixed headings and main illustrations');
    }
  }
  if (!Array.isArray(plan.clarity?.problems) || plan.clarity.problems.length ||
      JSON.stringify(plan.clarity) !== JSON.stringify(freeDrawing.clarity)) {
    throw new Error('Missing or failing board text and label audit');
  }
  if (!Array.isArray(plan.nodeAudit?.problems) || plan.nodeAudit.problems.length ||
      JSON.stringify(plan.nodeAudit) !== JSON.stringify(freeDrawing.nodeAudit)) {
    throw new Error('Missing or failing visible box grouping audit');
  }
  if (!Array.isArray(plan.listBullets) ||
      (project === join(__dirname, '..') && chapter.number === 3 && !plan.listBullets.length) ||
      plan.listBullets.some(count => !Number.isInteger(count) || count < 2)) {
    throw new Error('Missing proof of the stacked board lists');
  }
  const {typography} = plan;
  if (typography?.family !== boardFont ||
      !(typography.minimumContrast >= minimumBoardContrast && typography.minimumSize >= minimumBoardText)) {
    throw new Error('Board lettering does not match the readable system Gothic proof');
  }
  const cameraProof = plan.cameraProof;
  if (!cameraProof || createHash('sha256').update(JSON.stringify(cameraProof)).digest('hex') !== freeDrawing.cameraProofHash) {
    throw new Error('Missing camera transforms for default fixed-frame replay');
  }
  const cameras = auditDrawingCameras(cameraProof.spans, cameraProof.plans, plan.moves, cameraProof.actions);
  if (JSON.stringify(cameras) !== JSON.stringify(plan.cameraAudit) || plan.moves.some(move =>
    !rests.some(rest => rest.id === move.id && rest.part === move.part) ||
    cues.some(cue => cue.start < move.end && cue.end > move.start))) {
    throw new Error('Unverified camera transform or pull-back during narration');
  }
  const finalRests = finalDrawingRests(rests);
  const expectedFinals = json(join(project, 'approved-final-frames.json'))[chapter.number];
  const unchangedFinals = verifyFinalDrawings(folder, rests, expectedFinals);
  if (unchangedFinals !== plan.unchangedFinals || unchangedFinals !== cameraProof.plans.length) {
    throw new Error('Incomplete comparison with approved final frames');
  }
  const lines = chapter.openingCaptions ? authoredLines(chapter) : recordedLines(chapter, cues, clips);
  if (!chapter.openingCaptions && JSON.stringify(lines.map(line => line.text)) !== JSON.stringify(freeDrawing.cueTexts)) {
    throw new Error('The rendered cue text differs from the approved script');
  }
  if (cues.length !== lines.length) throw new Error('Wrong number of narration cues');
  const opening = json(file + '.opening.json');
  if (opening.sha256 !== digest(file) || opening.caption !== lines[0].text ||
      JSON.stringify(opening.opening) !== JSON.stringify(['\u7b2c' + chapter.number + '\u7ae0', chapter.title])) {
    throw new Error('Wrong opening title or video digest');
  }
  checkDeliveryEncode(file);
  const hasBoardInk = pixels => {
    let count = 0;
    for (let offset = 0; offset < width * 966 * 3; offset += 3) {
      if (pixels[offset] + pixels[offset + 1] + pixels[offset + 2] < 525 && ++count > 12) return true;
    }
    return false;
  };
  for (const wipe of plan.wipes) {
    if (hasBoardInk(at(file, wipe.blank, fps))) throw new Error('The eraser leaves old ink on the board');
    const next = cues.find(cue => cue.start >= wipe.start);
    if (!next || next.start < wipe.end) throw new Error('Narration starts before erasing finishes');
  }
  if (plan.wipes[0]?.part !== 0 || plan.wipes[0].start < cues[0].end || plan.wipes[0].end > cues[1]?.start) {
    throw new Error('Content must start on a clean board after the chapter title');
  }
  for (const [i, line] of lines.entries()) {
    const cue = cues[i], clip = clips[line.id], rest = rests.find(view => view.id === line.id);
    if (cue.id !== line.id || clip.text !== line.text ||
        digest(clip.file) !== clip.sha256 || cue.end - cue.start !== Math.ceil(clip.seconds * fps) ||
        (i > 0 && cue.start < cues[i - 1].end) || !rest ||
        rest.end <= Math.max(cue.end, rest.finished)) {
      throw new Error('Invalid speech or camera hold: ' + line.id);
    }
    const spoken = at(file, Math.floor((cue.start + cue.end) / 2), fps);
    const errors = captionProblems(captionMetrics(spoken, line.text));
    if (errors.length) throw new Error(line.id + ': ' + errors.join(', '));
  }
  const restResults = [], crossRatios = [];
  const readingWindows = auditReadingWindows(readingTargetsFor(chapter), rests, cameraProof.actions,
    plan.wipes, Math.round(report.duration * fps), fps);
  if (JSON.stringify(readingWindows) !== JSON.stringify(plan.readingWindows ?? [])) {
    throw new Error('Unreviewed completed reading windows');
  }
  for (const rest of rests) {
    const reference = rgbFrame(join(folder, rest.id + '.png'));
    // Compare the beginning, middle and end of each stationary interval to the clean camera proof.
    const reading = readingWindows.find(window => window.id === rest.id);
    const indexes = [rest.decoded, Math.floor((rest.decoded + rest.end) / 2), rest.end - 1,
      ...(reading ? [reading.artFrom, reading.completeFrom, reading.until - 1] : [])];
    for (const index of new Set(indexes)) {
      const actual = at(file, index, fps);
      if (rest.cross && index === rest.decoded) {
        const scale = width / rest.camera.width;
        const {left, right, top, bottom} = rest.cross;
        const crop = [(left - rest.camera.x) * scale, (top - rest.camera.y) * scale,
          (right - rest.camera.x) * scale, (bottom - rest.camera.y) * scale];
        let x0 = width, x1 = -1, y0 = height, y1 = -1;
        for (let y = Math.max(0, Math.floor(crop[1])); y <= Math.min(height - 1, Math.ceil(crop[3])); y++) {
          for (let x = Math.max(0, Math.floor(crop[0])); x <= Math.min(width - 1, Math.ceil(crop[2])); x++) {
            const p = (y * width + x) * 3;
            if (actual[p] > 120 && actual[p] - actual[p + 1] > 55 && actual[p + 1] < 115) {
              x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
            }
          }
        }
        const ratio = (x1 - x0 + 1) / (y1 - y0 + 1);
        if (x1 < x0 || ratio < .85 || ratio > 1.15) throw new Error('Flattened red cross in ' + rest.id);
        crossRatios.push(ratio);
      }
      const match = restMatch(reference, actual);
      if (match.edgeDelta > 5 || match.inkMatch < .94) {
        throw new Error(rest.id + ': decoded still differs from the clear camera at frame ' + index + ' ' + JSON.stringify(match));
      }
      restResults.push(match);
    }
  }
  const drawingSamples = plan.samples.filter(sample => /^(draw|emphasis)-/u.test(sample.id));
  for (const {cue, start, end, bounds} of plan.emphasis ?? []) {
    const painted = drawingSamples.find(sample =>
      sample.id === 'emphasis-' + cue && sample.decoded >= start && sample.decoded < end);
    let clearedCue = cue;
    for (const next of plan.emphasis) if (next.carryFrom === clearedCue) clearedCue = next.cue;
    const clean = rests.find(rest => rest.id === clearedCue);
    if (!painted || !clean || clean.decoded < end) {
      throw new Error('Missing visible proof of temporary emphasis: ' + cue);
    }
    const paintedFrame = at(file, painted.decoded, fps);
    const cleanFrame = at(file, clean.decoded, fps);
    if (emphasisPixels(paintedFrame, cleanFrame, bounds, clean.camera) < 20) {
      throw new Error('The specified ink does not visibly change during temporary emphasis: ' + cue);
    }
  }
  for (const note of plan.readingOrder?.annotations ?? []) {
    const sampleExists = frame => drawingSamples.some(sample =>
      sample.id === 'draw-annotation-' + note.id + '-' + frame && sample.decoded === frame);
    if (note.start < note.subjectEnd || Math.abs(note.start - note.onset) > .15 * fps ||
        !sampleExists(note.start - 1) || !sampleExists(note.end)) {
      throw new Error('Missing annotation timing proof: ' + note.id);
    }
  }
  if (plan.cameraAudit?.checkedFrames !== Math.round(report.duration * fps) || !drawingSamples.length) {
    throw new Error('Missing frame-by-frame camera and heading audit');
  }
  for (const sample of drawingSamples) {
    const reference = rgbFrame(join(folder, sample.id + '.png'));
    const actual = at(file, sample.decoded, fps);
    if (!hasBoardInk(reference) && !hasBoardInk(actual)) continue;
    const match = restMatch(reference, actual);
    if (match.edgeDelta > 5 || match.inkMatch < .94) {
      throw new Error(sample.id + ': drawing frame differs from its fixed-camera proof: ' + JSON.stringify(match));
    }
  }
  for (const marker of freeDrawing.markers) {
    const {bounds: b, camera, start, end, onset, latest} = marker;
    if (Math.abs(start - onset) > .15 * fps || end > latest) throw new Error('Marker timing: ' + marker.id);
    const before = at(file, start - 1, fps), after = at(file, end, fps);
    const during = at(file, start + 1, fps);
    const scale = width / camera.width;
    const x = (b.x - camera.x) * scale, y = (b.y - camera.y) * scale;
    const paint = (pixels, endX) => {
      let count = 0;
      for (let row = Math.max(0, Math.floor(y) - 2); row < Math.min(height, y + b.height * scale + 2); row++) {
        for (let col = Math.max(0, Math.floor(x)); col < Math.min(width, endX); col++) {
          const offset = (row * width + col) * 3;
          if (marker.tint
            ? before[offset] + before[offset + 1] + before[offset + 2] -
                pixels[offset] - pixels[offset + 1] - pixels[offset + 2] > 30
            : pixels[offset] > 225 && pixels[offset + 2] < before[offset + 2] - 26) count++;
        }
      }
      return count;
    };
    if (paint(during, x + 22) < 8 || paint(after, x + b.width * scale) < 40) {
      throw new Error('Marker does not appear at its written target: ' + marker.id);
    }
  }
  const last = rests.at(-1);
  const closing = cues.at(-1);
  const lastSecond = checkClosingOverview(file, folder, {...last, rest: last.finished},
    spokenEndFrame(closing, clips[closing.id], fps), fps, last.id + '.png');
  auditSpokenTimeline(cues, cameraProof.actions, plan.wipes, clips, fps);
  const idleLines = spokenInkProblems(cues, cameraProof.actions, clips, fps, plan.emphasis ?? [],
    freeDrawing.phraseRanges, plan.teaser);
  if (idleLines.length) throw new Error('No explanatory ink in the first second: ' + JSON.stringify(idleLines));
  const silence = checkRenderedNarration(file, {duration: report.duration, fps,
    opening: cues[0].id === 'title' ? cues[0] : null, actions: cameraProof.actions, wipes: plan.wipes});
  const speechSync = JSON.parse(execFileSync('python3', [join(__dirname, 'check-retained-audio.py'), file],
    {input: JSON.stringify({cues, clips, fps}), encoding: 'utf8'}));
  const centering = JSON.parse(execFileSync('python3', [join(__dirname, 'check-settled-camera.py'), file],
    {input: JSON.stringify({rests, completed: finalRests.map(rest => rest.id), contract: {width, height, captionTop: captionRegion.y,
      captionClearance, centerTolerance, readingArt: plan.readingArt}}), encoding: 'utf8'}));
  return {duration: report.duration, cues: cues.length, stillViews: rests.length, decodedSamples: restResults.length, scriptTerms,
    maxDriftPixels: Math.max(...restResults.map(sample => sample.edgeDelta)),
    minInkMatch: Math.min(...restResults.map(sample => sample.inkMatch)),
    timedMarkers: freeDrawing.markers.length, wipes: plan.wipes.length, motivatedMoves: plan.moves.length,
    cameraAudit: plan.cameraAudit, drawingSamples: drawingSamples.length, typography,
    centering, unchangedFinals, crossRatios, readingWindows, speechSync, silence, lastSecond, deliveryFormat: true,
    audioQuality};
}

function recordedLines(chapter, cues, clips) {
  const boundary = chapter.openingNarration.indexOf('\u3002') + 1;
  const narration = [
    ['title', chapter.openingNarration.slice(0, boundary)],
    ['title-part-2', chapter.openingNarration.slice(boundary)],
    ...chapter.scenes.flatMap(scene => scene.captions.map((caption, i) => [captionId(scene, i), caption.narration])),
  ];
  const lines = [];
  for (const [id, speech] of narration) {
    const segments = [id];
    for (let n = 2; id !== 'title' && cues[lines.length + segments.length]?.id === `${id}-part-${n}`; n++) {
      segments.push(`${id}-part-${n}`);
    }
    if (segments.map(key => clips[key]?.text).join('') !== speech) {
      throw new Error('Recorded captions do not reconstruct narration for ' + id);
    }
    for (const key of segments) lines.push({id: key, text: clips[key].text});
  }
  return lines;
}

module.exports = {checkFreeDrawingVideo, recordedLines};
