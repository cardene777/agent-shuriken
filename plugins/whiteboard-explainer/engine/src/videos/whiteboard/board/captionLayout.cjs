const {caption: style, width, height, safeInset} = require('./presentation-layout.json');

const safeWidth = width * (1 - 2 * safeInset);
const maxLineWidth = safeWidth - 2 * style.padX;
const bandHeight = style.glyphHeight + 2 * style.padY;
const captionRegion = {x: width * safeInset, y: height - style.bottom - bandHeight,
  width: safeWidth, height: bandHeight};
const scale = style.glyphHeight / style.referenceInkHeight;

function captionLayout(text, measure) {
  const ink = measure(text);
  const lineWidth = (ink.left + ink.right) * scale;
  if (/[\r\n]/u.test(text) || lineWidth > maxLineWidth) {
    throw new Error('Split or shorten the script cue: one-line caption exceeds the safe text width: ' + text);
  }
  const bandWidth = lineWidth + 2 * style.padX;
  return {x: (width - bandWidth) / 2, y: captionRegion.y, width: bandWidth, height: bandHeight,
    lines: [{...ink, text, scale, width: lineWidth}]};
}

module.exports = {captionLayout, captionRegion, maxLineWidth};
