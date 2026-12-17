const {execFileSync} = require('node:child_process');
const {width, height, caption: style, headingBottom, headingUnderlineTop} =
  require('../src/videos/whiteboard/board/presentation-layout.json');
const {captionRegion, maxLineWidth} = require('../src/videos/whiteboard/board/captionLayout.cjs');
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

function captionMetrics(data, text = '') {
  const isBackground = (r, g, b) => [r, g, b].every((value, i) => Math.abs(value - background[i]) <= 5);
  // Read subsampled chroma at the edge without changing the contrast test on the solid fill.
  const isBandEdge = (r, g, b) => [r, g, b].every((value, i) => Math.abs(value - background[i]) <= 8);
  // Find the rows connected to the fitted band. Ink of a similar shade above
  // it, such as a graph box on the legacy board, isn't part of the caption.
  const search = {left: captionRegion.x - 4, right: captionRegion.x + captionRegion.width + 4};
  const row = (y, span, test = isBackground) => inkStats(data, {...span, top: y, bottom: y + 1}, test);
  const bottomLimit = height - style.bottom + 1;
  let bottom = bottomLimit;
  let base;
  while (bottom > bottomLimit - 4) {
    base = row(bottom - 1, search);
    if (base && base.x <= width / 2 && base.x + base.width >= width / 2 && base.count >= 16) break;
    bottom--;
  }
  if (bottom === bottomLimit - 4) return null;
  const span = {left: base.x, right: base.x + base.width};
  let top = bottom - 1;
  while (top > captionTop - 44 && (row(top - 1, span, isBandEdge)?.count ?? 0) >= 16) top--;
  const solid = inkStats(data, {...search, top, bottom}, isBackground);
  const band = solid && {...solid, y: top, height: bottom - top};
  if (!band) return null;
  // 4:2:0 compression can shift a soft horizontal edge by two luma rows.
  const bandFits = Math.abs(band.height - captionRegion.height) <= 2;
  const region = {
    left: band.x + style.radius, right: band.x + band.width - style.radius,
    top: band.y + 5, bottom: band.y + band.height - 5,
  };
  const white = (r, g, b) => Math.min(r, g, b) >= 208;
  const line = bandFits ? inkStats(data, region, white) : null;
  let count = line ? 1 : 0;
  if (line) {
    let blankRows = 0;
    for (let y = line.y; y < line.y + line.height; y++) {
      if (inkStats(data, {...region, top: y, bottom: y + 1}, white)) {
        if (blankRows >= 2) count++;
        blankRows = 0;
      } else blankRows++;
    }
    line.fullInkHeight = line.height;
    // A Latin descender can extend below the shared Japanese glyph body.
    // Count the whole ink for padding, and measure the body above sparse descender rows.
    if (/[gjpqy]/u.test(text)) {
      while (line.height > style.glyphHeight + 1) {
        const bottom = line.y + line.height;
        const tail = inkStats(data, {...region, top: bottom - 1, bottom}, white);
        if (tail && tail.count > line.width * .03) break;
        line.height--;
      }
    }
  }
  const lines = line ? [line] : [];
  const textWidth = Math.max(0, ...lines.map(line => line?.width ?? 0));
  const sample = (Math.round(width / 2) + (band.y + 4) * width) * 3;
  return {...band, count, lines, padding: (band.width - textWidth) / 2,
    padTop: line ? line.y - band.y : null,
    padBottom: line ? band.y + band.height - line.y - line.fullInkHeight : null,
    contrast: captionContrast(Array.from(data.subarray(sample, sample + 3)))};
}

function captionProblems(metrics) {
  if (!metrics) return ['Caption background is missing'];
  const p = [];
  if (metrics.count !== 1 || metrics.lines.length !== 1 || metrics.lines[0].width > maxLineWidth) {
    p.push(`Caption must fit on one line within ${maxLineWidth} px`);
  }
  if (metrics.lines.some(line => Math.abs(line.height - style.glyphHeight) > 1)) {
    p.push(`Caption glyph height must equal ${style.glyphHeight} px within 1 px`);
  }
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
