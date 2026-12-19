const kinds = {ink: 'fine-ink', reference: 'highlighter', judgment: 'red-pen'};
const highlighter = {color: '#fff05e', opacity: .56, height: .5};

function markerBand(target) {
  const height = target.height * highlighter.height;
  return {x: target.x, y: target.y + target.height - height, width: target.width, height};
}

function markerPlacementProblems(mark, target, otherText, routePoints) {
  if (!target) return ['marker lacks a text span'];
  const problems = [];
  const expected = markerBand(target);
  if (Object.keys(expected).some(key => Math.abs(mark[key] - expected[key]) > 1)) {
    problems.push('marker must stay in the lower half of its spoken text');
  }
  const right = mark.x + mark.width, bottom = mark.y + mark.height;
  if (otherText.some(box => box.x < right - 5 && box.x + box.width > mark.x + 5 &&
      box.y < bottom && box.y + box.height > mark.y)) {
    problems.push('marker crosses another line of text');
  }
  if (routePoints.some(({x, y}) => x > mark.x - 2 && x < right + 2 && y > mark.y - 2 && y < bottom + 2)) {
    problems.push('marker crosses a connector');
  }
  return problems;
}

function markerContrast(ink, paper = '#fffef8') {
  const rgb = hex => hex.slice(1).match(/../g).map(component => parseInt(component, 16) / 255);
  const tint = rgb(highlighter.color);
  const luminance = color => rgb(color).map((value, i) => {
    const multiplied = value * (1 - highlighter.opacity + highlighter.opacity * tint[i]);
    return (multiplied <= .04045 ? multiplied / 12.92 : ((multiplied + .055) / 1.055) ** 2.4) *
      [.2126, .7152, .0722][i];
  }).reduce((sum, value) => sum + value, 0) + .05;
  return luminance(paper) / luminance(ink);
}

function toolProblems({kind, tool, mark, target, textColor, scale = 1}) {
  const problems = [];
  if (kinds[kind] !== tool) problems.push('drawing tool does not match ' + kind);
  if (kind !== 'reference') return problems;
  if (!mark || !target) return [...problems, 'marker lacks a text span'];
  const expected = markerBand(target);
  if (Math.max(Math.abs(mark.x - expected.x), Math.abs(mark.x + mark.width - expected.x - expected.width),
    Math.abs(mark.y - expected.y), Math.abs(mark.y + mark.height - expected.y - expected.height)) * scale > 8) {
    problems.push('marker does not cover the referenced span within 8 px');
  }
  if (!textColor || markerContrast(textColor) < 4.5) problems.push('highlighted text contrast is below 4.5:1');
  return problems;
}

module.exports = {kinds, highlighter, markerBand, markerContrast, markerPlacementProblems, toolProblems};
