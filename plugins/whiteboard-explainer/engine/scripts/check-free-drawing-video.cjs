const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {execFileSync} = require('node:child_process');
const {join} = require('node:path');
const {authoredLines} = require('./authored-chapter.cjs');
const {captionMetrics, captionProblems, rgbFrame} = require('./check-presentation.cjs');
const {checkDeliveryEncode} = require('./check-delivery-encode.cjs');
const {checkClosingOverview, restMatch} = require('./check-retained-video.cjs');

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const width = 1920, height = 1080;
const at = (file, index, fps) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', (index / fps).toFixed(6),
  '-i', file, '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
{maxBuffer: width * height * 3 + 4096});

function checkFreeDrawingVideo(file, review, chapter, voice) {
  const report = json(file + '.narration.json');
  const {fps, cues, clips, freeDrawing} = report;
  if (report.voice !== voice || freeDrawing.chapter !== chapter.id || freeDrawing.proof !== 'ch3-free-motion' || fps !== 30) {
    throw new Error('Wrong chapter, spoken track or free-drawing review');
  }
  const folder = join(review, freeDrawing.proof), plan = json(join(folder, 'plan.json'));
  const rests = plan.rests;
  if (plan.key !== freeDrawing.key || JSON.stringify(rests) !== JSON.stringify(freeDrawing.rests)) {
    throw new Error('The rendered video does not use the inspected camera plan');
  }
  const lines = authoredLines(chapter);
  if (cues.length !== lines.length) throw new Error('Wrong number of narration cues');
  const opening = json(file + '.opening.json');
  if (opening.sha256 !== digest(file) || opening.caption !== lines[0].text ||
      JSON.stringify(opening.opening) !== JSON.stringify(['\u7b2c' + chapter.number + '\u7ae0', chapter.title])) {
    throw new Error('Wrong opening title or video digest');
  }
  checkDeliveryEncode(file);
  for (const [i, line] of lines.entries()) {
    const cue = cues[i], clip = clips[line.id], rest = rests.find(view => view.id === line.id);
    if (cue.id !== line.id || clip.text !== line.text || clip.trials.at(-1)?.status !== 'match' ||
        digest(clip.file) !== clip.sha256 || cue.end - cue.start !== Math.ceil(clip.seconds * fps) ||
        (i > 0 && cue.start < cues[i - 1].end) || !rest ||
        rest.end - Math.max(cue.end, rest.finished) < Math.ceil(.6 * fps)) {
      throw new Error('Invalid speech or camera hold: ' + line.id);
    }
    const spoken = at(file, Math.floor((cue.start + cue.end) / 2), fps);
    const errors = captionProblems(captionMetrics(spoken, line.text));
    if (errors.length) throw new Error(line.id + ': ' + errors.join(', '));
  }
  const restResults = [];
  for (const rest of rests) {
    const reference = rgbFrame(join(folder, rest.id + '.png'));
    // Compare the beginning, middle and end of each stationary interval to the clean camera proof.
    const indexes = [rest.decoded, Math.floor((rest.decoded + rest.end) / 2), rest.end - 1];
    for (const index of new Set(indexes)) {
      const actual = at(file, index, fps);
      const match = restMatch(reference, actual);
      if (match.edgeDelta > 5 || match.inkMatch < .94) {
        throw new Error(rest.id + ': decoded still differs from the clear camera at frame ' + index + ' ' + JSON.stringify(match));
      }
      restResults.push(match);
    }
  }
  for (const marker of freeDrawing.markers) {
    const {bounds: b, camera, start, end, onset, latest} = marker;
    if (start < onset || start - onset > .15 * fps || end > latest) throw new Error('Marker timing: ' + marker.id);
    const before = at(file, start - 1, fps), after = at(file, end, fps);
    const during = at(file, start + 1, fps);
    const scale = width / camera.width;
    const x = (b.x - camera.x) * scale, y = (b.y - camera.y) * scale;
    const paint = (pixels, endX) => {
      let count = 0;
      for (let row = Math.max(0, Math.floor(y) - 2); row < Math.min(height, y + b.height * scale + 2); row++) {
        for (let col = Math.max(0, Math.floor(x)); col < Math.min(width, endX); col++) {
          const offset = (row * width + col) * 3;
          if (pixels[offset] > 225 && pixels[offset + 2] < before[offset + 2] - 26) count++;
        }
      }
      return count;
    };
    if (paint(during, x + 22) < 8 || paint(after, x + b.width * scale) < 40) {
      throw new Error('Marker does not appear at its written target: ' + marker.id);
    }
  }
  const last = rests.at(-1);
  const lastSecond = checkClosingOverview(file, folder, {...last, rest: last.decoded},
    cues.at(-1).end, fps, last.id + '.png');
  const speechSync = JSON.parse(execFileSync('python3', [join(__dirname, 'check-retained-audio.py'), file],
    {input: JSON.stringify({cues, clips, fps}), encoding: 'utf8'}));
  return {duration: report.duration, cues: cues.length, stillViews: rests.length, decodedSamples: restResults.length,
    maxDriftPixels: Math.max(...restResults.map(sample => sample.edgeDelta)),
    minInkMatch: Math.min(...restResults.map(sample => sample.inkMatch)),
    timedMarkers: freeDrawing.markers.length, speechSync, lastSecond, deliveryFormat: true};
}

module.exports = {checkFreeDrawingVideo};
