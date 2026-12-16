const {execFileSync} = require('node:child_process');
const {readFileSync, mkdirSync, renameSync} = require('node:fs');
const {join, dirname} = require('node:path');

const width = 480, height = 270, band = 244;
const boardSize = width * band;
const frameSize = width * height;
const inkMask = pixels => Uint8Array.from(pixels.subarray(0, boardSize), value => value < 175 ? 1 : 0);

function bounds(mask) {
  let left = width, right = 0, top = band, bottom = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const x = i % width, y = Math.floor(i / width);
    left = Math.min(left, x);
    right = Math.max(right, x + 1);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y + 1);
  }
  return {left, right, top, bottom};
}

function maskDelta(actual, reference) {
  let extra = 0, missing = 0, union = 0;
  for (let i = 0; i < boardSize; i++) {
    extra += actual[i] && !reference[i];
    missing += reference[i] && !actual[i];
    union += actual[i] || reference[i];
  }
  return {extra, missing, union};
}

function glyphHeight(mask, box) {
  let top = height, bottom = 0;
  for (let y = Math.max(0, Math.floor(box.top / 4) - 1); y < Math.min(band, Math.ceil(box.bottom / 4) + 1); y++) {
    for (let x = Math.max(0, Math.floor(box.left / 4) - 1); x < Math.min(width, Math.ceil(box.right / 4) + 1); x++) {
      if (!mask[y * width + x]) continue;
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  }
  return Math.max(0, bottom - top) * 4;
}

function selectExpression(frames) {
  if (frames.length === 1) return `eq(n\\,${frames[0]})`;
  const middle = Math.floor(frames.length / 2);
  return `(${selectExpression(frames.slice(0, middle))}+${selectExpression(frames.slice(middle))})`;
}
const filterFor = frames => 'select=' + selectExpression(frames);
const ff = args => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', ...args],
  {maxBuffer: 32 * 1024 * 1024});
function decode(file, frames) {
  const filter = [...frames ? [filterFor(frames)] : [], `scale=${width}:${height},format=gray`].join(',');
  return ff(['-i', file, '-an', '-vf', filter, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-']);
}

function checkApprovedStoryboard(file, review, report, extract) {
  const {views, captions} = report.storyboard;
  const story = JSON.parse(readFileSync(join(review, 'ch2-storyboard-checks.json'), 'utf8'));
  if (!views.length || story.map(view => view.id).join() !== views.map(view => view.id).join() ||
      story.some(view => view.invalid) || !captions.length) throw new Error('Missing approved and passing storyboard evidence');
  const size = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height,sample_aspect_ratio', '-of', 'csv=p=0', file], {encoding: 'utf8'}).trim();
  if (!['1920,1080,1:1', '1920,1080,N/A'].includes(size)) {
    throw new Error('Approved storyboard requires 1920 × 1080 square pixels: ' + size);
  }
  const drawingFrames = ({start, rest}, i) => i ? [.25, .5, .75].map(fraction =>
    Math.floor(start + (rest - start) * fraction)) : [];
  const frames = [...new Set([...views.flatMap((view, i) => [view.rest, view.checkpoint, ...drawingFrames(view, i)]),
    ...captions.map(({frame}) => frame)])].sort((a, b) => a - b);
  const decoded = decode(file, frames);
  if (decoded.length !== frames.length * frameSize) throw new Error('Incomplete storyboard samples');
  const frameAt = frame => decoded.subarray(frames.indexOf(frame) * frameSize, (frames.indexOf(frame) + 1) * frameSize);
  const failures = [];
  const results = views.map((view, i) => {
    const reference = inkMask(decode(join(review, 'ch2-storyboard', view.id + '.png')));
    const expected = bounds(reference);
    const checkpoints = [...new Set([view.rest, view.checkpoint])];
    if (!story[i].textBounds?.length) throw new Error(view.id + ': missing approved text bounds');
    let maxDelta = 0, maxScale = 0, maxInkDifference = 0, minText = Infinity;
    for (const checkpoint of checkpoints) {
      const actual = inkMask(frameAt(checkpoint));
      const box = bounds(actual);
      maxDelta = Math.max(maxDelta, ...Object.keys(box).map(key => Math.abs(box[key] - expected[key]) * 4));
      for (const [low, high] of [['left', 'right'], ['top', 'bottom']]) {
        maxScale = Math.max(maxScale, Math.abs((box[high] - box[low]) / (expected[high] - expected[low]) - 1));
      }
      const {extra, missing, union} = maskDelta(actual, reference);
      maxInkDifference = Math.max(maxInkDifference, (extra + missing) / union);
      if (box.left < 24 || box.right > 456 || box.top < 13 || box.bottom > band) failures.push(view.id + ': unsafe resting ink');
      const fill = [(box.right - box.left) / 432, (box.bottom - box.top) / 230.5];
      // Quarter-resolution sampling can move an ink edge by one pixel.
      if (fill[0] < .59 || fill[1] < .49 || !story[i].comparison && fill.some(value => value > .81)) {
        failures.push(view.id + ': resting ink fill is outside the storyboard range');
      }
      for (const mark of story[i].textBounds) {
        const actualHeight = glyphHeight(actual, mark);
        minText = Math.min(minText, actualHeight);
        if (actualHeight < 40 || Math.abs(actualHeight - glyphHeight(reference, mark)) > 4) {
          failures.push(view.id + ': rendered text differs in size or is missing: ' + mark.id);
        }
      }
    }
    if (maxDelta > 12 || maxScale > .025 || maxInkDifference > .09) {
      failures.push(`${view.id}: approved geometry differs (${maxDelta}px, ${maxScale}, ${maxInkDifference})`);
    }
    let previous = null;
    for (const frame of drawingFrames(view, i)) {
      const ink = inkMask(frameAt(frame));
      const delta = maskDelta(ink, reference);
      if (delta.extra / delta.union > .045 ||
          previous && maskDelta(ink, previous).missing / delta.union > .035) {
        failures.push(`${view.id}: drawing moves or leaves the approved window at frame ${frame}`);
      }
      previous = ink;
    }
    return {id: view.id, frame: view.checkpoint, maxDelta, maxScale, maxInkDifference, minText};
  });
  for (const {frame} of captions) {
    const pixels = frameAt(frame);
    let white = 0, overflow = 0;
    for (let y = 246; y < 258; y++) for (let x = 22; x < 458; x++) {
      if (pixels[y * width + x] < 175) continue;
      white++;
      if (x < 24 || x > 455 || y === 246 || y === 257) overflow++;
    }
    if (!white || overflow > 3) failures.push(`Missing or overflowing caption at frame ${frame}`);
  }
  if (failures.length) throw new Error(failures.join('\n'));
  if (extract) {
    mkdirSync(extract, {recursive: true});
    ff(['-y', '-i', file, '-an', '-vf', filterFor(results.map(view => view.frame)), '-fps_mode', 'passthrough',
      join(extract, 'frame-%03d.png')]);
    results.forEach(({id}, i) => renameSync(join(extract, `frame-${String(i + 1).padStart(3, '0')}.png`), join(extract, id + '.png')));
  }
  console.log(JSON.stringify({file, results, captionSamples: captions.length}));
  return results;
}

if (require.main === module) {
  const [file, review, extract] = process.argv.slice(2);
  try {
    checkApprovedStoryboard(file, review ?? join(dirname(file), '../review'),
      JSON.parse(readFileSync(file + '.narration.json', 'utf8')), extract);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = {checkApprovedStoryboard};
