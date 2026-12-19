const boardFont = 'system-ui, sans-serif';
const minimumBoardContrast = 4.5;

const channels = hex => hex.slice(1).match(/../gu).map(channel => parseInt(channel, 16));
const luminance = rgb => rgb.map(value => {
  const linear = value / 255;
  return linear <= .04045 ? linear / 12.92 : ((linear + .055) / 1.055) ** 2.4;
}).reduce((sum, value, i) => sum + value * [.2126, .7152, .0722][i], 0);

function boardContrast(ink, paper) {
  return (luminance(channels(paper)) + .05) / (luminance(channels(ink)) + .05);
}

function detachedPunctuation(fragments) {
  return fragments.some(text => /^[\u3001\u3002]+$/u.test(text));
}

module.exports = {boardFont, boardContrast, minimumBoardContrast, detachedPunctuation};
