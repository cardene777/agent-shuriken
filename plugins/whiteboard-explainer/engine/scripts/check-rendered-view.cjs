const {execFileSync} = require('node:child_process');

// Quarter-size luma pixels keep the measurement independent of the board model.
const width = 480;
const height = 270;
const usableHeight = 244;
const border = 8;

function measureInk(pixels) {
  const mask = Buffer.alloc(width * usableHeight);
  let left = width;
  let top = usableHeight;
  let right = 0;
  let bottom = 0;
  for (let y = border; y < usableHeight - 4; y++) {
    for (let x = border; x < width - border; x++) {
      const i = y * width + x;
      if (pixels[i] >= 160) continue;
      mask[i] = 1;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
    }
  }
  return {mask, left, top, right, bottom};
}

function renderedViewProblems(frames, minHeight) {
  if (!frames.length || frames.some(({pixels}) => pixels.length !== width * height)) return ['Missing rendered frames'];
  const reference = measureInk(frames[0].pixels);
  const problems = new Set();
  for (const {seconds, pixels} of frames) {
    const {mask, left, top, right, bottom} = measureInk(pixels);
    const where = `${seconds.toFixed(2)}s`;
    if (right <= left || bottom <= top) {
      problems.add(`${where}: rendered view has no ink`);
      continue;
    }
    const fill = (bottom - top) / usableHeight;
    if (fill < minHeight) {
      problems.add(`${where}: rendered ink fills ${Math.round(fill * 100)}% of the usable height; minimum ${minHeight * 100}%`);
    }
    if (Math.abs(left + right - width) > width * .08 || Math.abs(top + bottom - usableHeight) > usableHeight * .06) {
      problems.add(`${where}: rendered ink is off center`);
    }
    let union = 0;
    let difference = 0;
    for (let i = 0; i < mask.length; i++) {
      union += mask[i] | reference.mask[i];
      difference += mask[i] ^ reference.mask[i];
    }
    if (difference > union * .06) problems.add(`${where}: rendered ink moved during a hold`);
  }
  return [...problems];
}

function readFrame(file, seconds) {
  return execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(seconds), '-i', file,
    '-frames:v', '1', '-vf', `scale=${width}:${height},format=gray`, '-f', 'rawvideo', '-']);
}

function checkRenderedViews(file, timeline, fps) {
  const holds = [];
  for (const step of timeline.steps) {
    const minHeight = step.cameraTo.minInkHeight;
    if (!minHeight || step.type !== 'hold') continue;
    const last = holds.at(-1);
    if (last?.camera === step.cameraTo && last.end === step.start) last.end = step.end;
    else holds.push({camera: step.cameraTo, start: step.start, end: step.end, id: step.slideId});
  }
  for (const {camera, start, end, id} of holds) {
    if (end - start < fps / 2) continue;
    const samples = new Set([end - 1]);
    for (let frame = start; frame < end; frame += Math.round(fps / 2)) samples.add(frame);
    const frames = [...samples].sort((a, b) => a - b).map(frame => {
      const seconds = frame / fps;
      // FFmpeg takes the first frame at or after the requested time.
      return {seconds, pixels: readFrame(file, Math.max(0, (frame - .25) / fps))};
    });
    const problems = renderedViewProblems(frames, camera.minInkHeight);
    if (problems.length) throw new Error(`${id}: ${problems.join('\n' + id + ': ')}`);
    console.log(`Rendered view check passed for ${id} (${frames.length} sampled frames)`);
  }
}

module.exports = {checkRenderedViews, readFrame, renderedViewProblems};
