const {execFileSync} = require('node:child_process');
const {stillProblems} = require('./still-layout.cjs');
const {frame: {width, height}, frameRegions} = require('../src/videos/whiteboard/board/compositionLayout.cjs');

// A legacy still carries only geometry evidence. Semantic checks require its
// drawing parts and relations, so this path cannot pass or fail those checks.
function checkStillBitmap(file) {
  const {art: {x: left, y: top, width: safeWidth, height: safeHeight}, caption: {y: band}} = frameRegions({headed: false});
  const rgb = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-frames:v', '1',
    '-vf', `scale=${width}:${height}`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
  {maxBuffer: width * height * 3 + 1024});
  const bounds = {left: width, top: band, right: 0, bottom: 0};
  for (let y = 0; y < band; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 3;
    if (rgb[i] + rgb[i + 1] + rgb[i + 2] > 540) continue;
    bounds.left = Math.min(bounds.left, x);
    bounds.right = Math.max(bounds.right, x + 1);
    bounds.top = Math.min(bounds.top, y);
    bounds.bottom = Math.max(bounds.bottom, y + 1);
  }
  const fill = [(bounds.right - bounds.left) / safeWidth * 100, (bounds.bottom - bounds.top) / safeHeight * 100];
  const centre = [(bounds.right + bounds.left - width) / (2 * safeWidth),
    (bounds.bottom + bounds.top - band - top) / (2 * safeHeight)];
  const clipped = bounds.left < left || bounds.right > width - left || bounds.top < top || bounds.bottom >= band;
  const failures = stillProblems({fill, centre, clipped});
  return {file, bounds, fill, centre, failures};
}

if (require.main === module) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error('Usage: npm run check:stills -- <still.png> [still.png ...]');
    process.exitCode = 2;
  }
  for (const file of files) {
    const result = checkStillBitmap(file);
    console.log(JSON.stringify(result));
    if (result.failures.length) process.exitCode = 1;
  }
}

module.exports = {checkStillBitmap};
