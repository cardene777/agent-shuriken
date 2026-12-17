function maximumEmptyQuadrant(frame, groups) {
  const maxWidth = frame.width / 2, maxHeight = frame.height / 2;
  let empty = 0;
  for (const fromRight of [false, true]) for (const fromBottom of [false, true]) {
    const rectangles = groups.map(group => ({
      left: fromRight ? frame.x + frame.width - (group.x + group.width) : group.x - frame.x,
      top: fromBottom ? frame.y + frame.height - (group.y + group.height) : group.y - frame.y,
    }));
    const widths = [maxWidth, ...rectangles.map(rect => rect.left).filter(x => x > 0 && x < maxWidth)];
    for (const width of widths) {
      const height = Math.min(maxHeight, ...rectangles.filter(rect => rect.left < width).map(rect => Math.max(0, rect.top)));
      empty = Math.max(empty, width * height / (frame.width * frame.height));
    }
  }
  return empty;
}

module.exports = {maximumEmptyQuadrant};
