const {execFileSync} = require('node:child_process');
const {headingBottom, headingUnderlineTop} = require('../src/videos/whiteboard/board/presentation-layout.json');

const width = 1920, height = 1080;
const captionTop = 976;
const rgbFrame = file => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-frames:v', '1',
  '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {maxBuffer: width * height * 3 + 4096});

function inkStats(data, region, test) {
  let x0 = width, y0 = height, x1 = 0, y1 = 0, count = 0;
  for (let y = region.top; y < region.bottom; y++) for (let x = region.left; x < region.right; x++) {
    const i = 3 * (y * width + x);
    if (!test(data[i], data[i + 1], data[i + 2])) continue;
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + 1);
    y1 = Math.max(y1, y + 1);
    count++;
  }
  return count ? {x: x0, y: y0, width: x1 - x0, height: y1 - y0, count} : null;
}
const dark = (r, g, b) => r + g + b < 530;

function captionMetrics(data) {
  const vertical = inkStats(data, {left: 85, right: 86, top: 966, bottom: 1050}, dark);
  const horizontal = inkStats(data, {left: 48, right: 1872, top: 1008, bottom: 1009}, dark);
  if (!vertical || !horizontal) return null;
  const text = inkStats(data, {left: 85, right: 1835, top: vertical.y + 2,
    bottom: vertical.y + vertical.height - 2}, (r, g, b) => Math.min(r, g, b) >= 208);
  if (!text) return null;
  return {x: horizontal.x, y: vertical.y, width: horizontal.width, height: vertical.height,
    textY: text.y, textHeight: text.height};
}

function presentationPixels(data) {
  const purple = (r, g, b) => b - g > 42 && b - r > 38 && g < 123;
  const marker = (r, g, b) => r >= 25 && r <= 83 && g >= 115 && g <= 165 && b >= 106 && b <= 155 &&
    g - r > 53 && g - b >= 2 && g - b <= 26;
  const region = {left: 16, right: width - 16, top: 0, bottom: captionTop};
  const heading = inkStats(data, {...region, bottom: headingUnderlineTop}, purple);
  return {heading, underline: inkStats(data, {...region, top: headingUnderlineTop, bottom: headingBottom + 16}, purple),
    marker: inkStats(data, region, marker), body: inkStats(data, {...region, top: headingBottom}, dark)};
}

const headingMetrics = bounds => bounds && ({centerX: bounds.x + bounds.width / 2,
  top: bounds.y, glyphHeight: bounds.height});

function presentationProblems({opening, expectedOpening, expectedHeading, headingReference, still, start, drawing, caption, reference}) {
  const p = [];
  if (expectedOpening && (!opening || JSON.stringify(opening) !== JSON.stringify(expectedOpening))) {
    p.push('Missing opening title card or title differs from opening metadata');
  }
  if (expectedHeading && (!still?.heading || !still?.underline)) p.push('Missing purple scene heading or underline');
  if (expectedHeading && still?.heading &&
      (still.heading.x < 96 || still.heading.y < 54 || still.heading.x + still.heading.width > 1824 ||
        !still.underline || still.underline.y + still.underline.height > headingBottom)) p.push('Scene heading is outside its safe band');
  if (expectedHeading && headingReference) {
    const actual = headingMetrics(still?.heading);
    if (!actual || Object.keys(headingReference).some(key => Math.abs(actual[key] - headingReference[key]) > 2)) {
      p.push('Scene heading center, top, or glyph height differs from chapter 1 by more than 2 px');
    }
  }
  if (start && start.body) p.push('View starts with visible body ink');
  if (drawing && !drawing.marker) p.push('No visible pen while the view is drawn');
  if (reference && (!caption || Object.keys(reference).some(key => Math.abs(caption[key] - reference[key]) > 1))) {
    p.push('Caption position or size differs from chapter 1 by more than 1 px');
  }
  return p;
}

module.exports = {rgbFrame, captionMetrics, headingMetrics, presentationPixels, presentationProblems, headingBottom};
