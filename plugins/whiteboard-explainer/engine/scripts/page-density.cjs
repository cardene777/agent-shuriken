const {frameRegions} = require('../src/videos/whiteboard/board/compositionLayout.cjs');

const densityLimits = {coverage: .12, haloPx: 48, corner: .045};
const frameWidth = 1920;
const {art} = frameRegions();

function pageDensity(rgb, main, support) {
  const right = art.x + art.width, bottom = art.y + art.height;
  function coverage({x, y, width, height}) {
    let ink = 0;
    for (let row = y; row < y + height; row++) {
      for (let col = x; col < x + width; col++) {
        const i = (row * frameWidth + col) * 3;
        if (rgb[i] + rgb[i + 1] + rgb[i + 2] <= 540) ink++;
      }
    }
    return ink / (width * height);
  }
  // Inspect the top corners too, beside the heading, and exclude the caption.
  const cw = 320, ch = 190;
  const corner = Math.max(...[art.x, right - cw].flatMap(x =>
    [70, bottom - 43 - ch].map(y => coverage({x, y, width: cw, height: ch}))));
  const mainBox = {
    left: Math.min(...main.map(b => b.x)), top: Math.min(...main.map(b => b.y)),
    right: Math.max(...main.map(b => b.x + b.width)), bottom: Math.max(...main.map(b => b.y + b.height)),
  };
  const {left, top, right: r, bottom: b} = mainBox;
  const distances = support.map(item => Math.hypot(
    Math.max(0, left - item.x - item.width, item.x - r),
    Math.max(0, top - item.y - item.height, item.y - b)));
  const haloPx = Math.max(0, Math.min(left - art.x, right - r, top - art.y, bottom - 43 - b, ...distances));
  return {coverage: coverage({...art, height: art.height - 43}), haloPx, corner, items: main.length + support.length};
}

function densityProblems({coverage, haloPx, corner}) {
  const issues = [];
  if (!Number.isFinite(coverage) || coverage > densityLimits.coverage) issues.push('coverage');
  if (!Number.isFinite(haloPx) || haloPx < densityLimits.haloPx) issues.push('halo');
  if (!Number.isFinite(corner) || corner > densityLimits.corner) issues.push('corner');
  return issues;
}

module.exports = {pageDensity, densityProblems, densityLimits};
