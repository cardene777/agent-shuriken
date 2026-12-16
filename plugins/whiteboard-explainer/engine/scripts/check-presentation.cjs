const {execFileSync} = require('node:child_process');
const {width, height, caption: style, headingBottom, headingUnderlineTop} =
  require('../src/videos/whiteboard/board/presentation-layout.json');
const {captionRegion} = require('../src/videos/whiteboard/board/captionLayout.cjs');
const captionTop = captionRegion.y;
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

const background = style.background.slice(1).match(/../g).map(value => parseInt(value, 16));
function captionContrast(rgb) {
  const linear = rgb.map(channel => {
    const value = channel / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return 1.05 / (.05 + .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2]);
}

function captionMetrics(data) {
  const band = inkStats(data, {left: captionRegion.x - 4, right: captionRegion.x + captionRegion.width + 4,
    top: captionTop, bottom: height - style.bottom + 1},
    (r, g, b) => [r, g, b].every((value, i) => Math.abs(value - background[i]) <= 5));
  if (!band) return null;
  const count = Math.round((band.height - style.glyphHeight - 2 * style.padY) / style.linePitch) + 1;
  const lines = Array.from({length: Math.max(0, count)}, (_, index) => inkStats(data, {
    left: band.x + style.radius, right: band.x + band.width - style.radius,
    top: band.y + style.padY - 2 + index * style.linePitch,
    bottom: band.y + style.padY + style.glyphHeight + 2 + index * style.linePitch,
  }, (r, g, b) => Math.min(r, g, b) >= 208));
  const textWidth = Math.max(0, ...lines.map(line => line?.width ?? 0));
  const sample = (Math.round(width / 2) + (band.y + 4) * width) * 3;
  return {...band, count, lines, padding: (band.width - textWidth) / 2,
    contrast: captionContrast(Array.from(data.subarray(sample, sample + 3)))};
}

function captionProblems(metrics) {
  if (!metrics) return ['Caption background is missing'];
  const p = [];
  if (metrics.count < 1 || metrics.count > style.maxLines || metrics.lines.some(line =>
    !line || line.width > style.maxLineWidth + 1)) p.push('Caption must fit within two 1500 px lines');
  if (metrics.lines.some(line => !line || line.height < 40 || line.height > 42)) p.push('Caption glyph height must be 40–42 px');
  if (Math.abs(metrics.padding - style.padX) > 2) p.push('Caption width differs from text plus padding by more than 4 px');
  if (metrics.contrast < 4.5) p.push('Caption contrast is below 4.5:1');
  if (Math.abs(height - metrics.y - metrics.height - style.bottom) > 1) p.push('Caption bottom margin differs from 40 px');
  return p;
}

function presentationPixels(data, headingShift = 0) {
  const purple = (r, g, b) => b - g > 42 && b - r > 38 && g < 123;
  const marker = (r, g, b) => r >= 25 && r <= 83 && g >= 115 && g <= 165 && b >= 106 && b <= 155 &&
    g - r > 53 && g - b >= 2 && g - b <= 26;
  const region = {left: 16, right: width - 16, top: 0, bottom: captionTop};
  const underlineTop = headingUnderlineTop + headingShift;
  const bandBottom = headingBottom + headingShift;
  const heading = inkStats(data, {...region, bottom: underlineTop}, purple);
  return {heading, underline: inkStats(data, {...region, top: underlineTop, bottom: bandBottom + 16}, purple),
    marker: inkStats(data, region, marker), body: inkStats(data, {...region, top: bandBottom}, dark)};
}

const headingMetrics = bounds => bounds && ({centerX: bounds.x + bounds.width / 2,
  top: bounds.y, glyphHeight: bounds.height});

function presentationProblems({opening, expectedOpening, expectedHeading, headingReference, still, start, drawing, headingShift = 0}) {
  const p = [];
  if (expectedOpening && (!opening || JSON.stringify(opening) !== JSON.stringify(expectedOpening))) {
    p.push('Missing opening title card or title differs from opening metadata');
  }
  if (expectedHeading && (!still?.heading || !still?.underline)) p.push('Missing purple scene heading or underline');
  if (expectedHeading && still?.heading &&
      (still.heading.x < 96 || still.heading.y < 54 || still.heading.x + still.heading.width > 1824 ||
        !still.underline || still.underline.y + still.underline.height > headingBottom + headingShift)) p.push('Scene heading is outside its safe band');
  if (expectedHeading && headingReference) {
    const actual = headingMetrics(still?.heading);
    if (!actual || Object.keys(headingReference).some(key => Math.abs(actual[key] - headingReference[key]) > 2)) {
      p.push('Scene heading center, top, or glyph height differs from chapter 1 by more than 2 px');
    }
  }
  if (start && start.body) p.push('View starts with visible body ink');
  if (drawing && !drawing.marker) p.push('No visible pen while the view is drawn');
  return p;
}

module.exports = {rgbFrame, captionMetrics, captionProblems, captionContrast, headingMetrics, presentationPixels, presentationProblems, headingBottom};
