const boardFont = {
  family: 'Yomogi',
  asset: 'fonts/Yomogi-Regular.ttf',
  weight: 400,
  sizeScale: 1.12,
  minimumContrast: 4.5,
  darkestBoard: '#e9efeb',
};

const channels = hex => hex.slice(1).match(/../gu).map(channel => parseInt(channel, 16));
const luminance = rgb => rgb.map(value => {
  const linear = value / 255;
  return linear <= .04045 ? linear / 12.92 : ((linear + .055) / 1.055) ** 2.4;
}).reduce((sum, value, i) => sum + value * [.2126, .7152, .0722][i], 0);

function boardContrast(ink, paper) {
  return (luminance(channels(paper)) + .05) / (luminance(channels(ink)) + .05);
}

function boardTextInk(color = '#273940') {
  if (!/^#[\da-f]{6}$/iu.test(color)) return color;
  const rgb = channels(color);
  let ink = color;
  for (let factor = 1; boardContrast(ink, boardFont.darkestBoard) < boardFont.minimumContrast;) {
    factor -= .04;
    ink = '#' + rgb.map(value => Math.floor(value * factor).toString(16).padStart(2, '0')).join('');
  }
  return ink;
}

module.exports = {boardFont, boardContrast, boardTextInk};
