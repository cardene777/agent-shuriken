const {caption: style, width, height} = require('./presentation-layout.json');
const maxHeight = style.glyphHeight + (style.maxLines - 1) * style.linePitch + 2 * style.padY;
const captionRegion = {x: (width - style.maxLineWidth - 2 * style.padX) / 2,
  y: height - style.bottom - maxHeight, width: style.maxLineWidth + 2 * style.padX, height: maxHeight};
const segmenter = new Intl.Segmenter('ja', {granularity: 'word'});

function captionLayout(text, measure) {
  const measured = new Map();
  const line = value => {
    if (!measured.has(value)) {
      const m = measure(value);
      const scale = style.glyphHeight / (m.ascent + m.descent);
      measured.set(value, {...m, text: value, scale, width: (m.left + m.right) * scale});
    }
    return measured.get(value);
  };
  let lines = [line(text)];
  if (lines[0].width > style.maxLineWidth) {
    let best;
    for (const {index} of segmenter.segment(text)) {
      if (!index) continue;
      const left = text.slice(0, index), right = text.slice(index);
      if (!left.trim() || !right.trim() || /[（「『【・]$/u.test(left) ||
          /^[、。）」』】っゃゅょー！？・]/u.test(right)) continue;
      const a = line(left), b = line(right);
      if (Math.max(a.width, b.width) > style.maxLineWidth) continue;
      const penalty = /[、。！？]\s*$/u.test(left) ? 0 : /(?:は|が|を|に|と|で|へ|の|も|から|まで)\s*$/u.test(left) ? 350 : 600;
      const score = penalty + Math.abs(a.width - b.width);
      if (!best || score < best.score) best = {score, lines: [a, b]};
    }
    if (!best) throw new Error('Caption cannot fit in two lines at the approved glyph size: ' + text);
    lines = best.lines;
  }
  const bandWidth = Math.max(...lines.map(item => item.width)) + 2 * style.padX;
  const bandHeight = maxHeight - (style.maxLines - lines.length) * style.linePitch;
  return {x: (width - bandWidth) / 2, y: height - style.bottom - bandHeight, width: bandWidth, height: bandHeight, lines};
}

module.exports = {captionLayout, captionRegion};
