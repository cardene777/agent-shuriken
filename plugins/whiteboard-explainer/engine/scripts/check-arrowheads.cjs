function arrowheadMetrics(head, darkAt, boxes = []) {
  const {tip, left, right} = head;
  const arms = [left, right].map(point => ({x: point.x - tip.x, y: point.y - tip.y}));
  const lengths = arms.map(arm => Math.hypot(arm.x, arm.y));
  const opening = Math.acos(Math.min(1, Math.max(-1,
    (arms[0].x * arms[1].x + arms[0].y * arms[1].y) / (lengths[0] * lengths[1])))) * 180 / Math.PI;
  const symmetry = Math.max(...lengths) - Math.min(...lengths);
  const points = arms.flatMap(arm => [.25, .45, .65, .85, 1].map(p => ({x: tip.x + arm.x * p, y: tip.y + arm.y * p})));
  const visible = points.filter(({x, y}) => {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) if (darkAt(Math.round(x) + dx, Math.round(y) + dy)) return true;
    }
    return false;
  }).length;
  const occluded = [tip, ...points].some(({x, y}) => boxes.some(box =>
    x > box.left + 2 && x < box.right - 2 && y > box.top + 2 && y < box.bottom - 2));
  return {lengths, opening, symmetry, visible, occluded,
    pass: Math.min(...lengths) >= 23 && opening >= 45 && opening <= 80 && symmetry <= 2 && visible === points.length && !occluded};
}

const rgbInk = (pixels, width) => (x, y) => {
  if (x < 0 || x >= width || y < 0) return false;
  const i = (y * width + x) * 3;
  return pixels[i] * .21 + pixels[i + 1] * .72 + pixels[i + 2] * .07 < 175;
};

// Check locally as well as globally so losing one small detail fails the hold.
function missingRestInk(actual, expected, width, top, bottom) {
  const tile = 16;
  const losses = [];
  for (let y = top; y < bottom; y += tile) for (let x = 0; x < width; x += tile) {
    let count = 0, missing = 0;
    for (let row = y; row < Math.min(y + tile, bottom); row++) for (let col = x; col < Math.min(x + tile, width); col++) {
      if (!expected[row * width + col]) continue;
      count++;
      let found = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (col + dx >= 0 && col + dx < width && actual[(row + dy) * width + col + dx]) found = true;
      }
      if (!found) missing++;
    }
    if (count >= 8 && missing >= 5 && missing / count > .35) losses.push({x, y, missing, count});
  }
  return losses;
}

module.exports = {arrowheadMetrics, rgbInk, missingRestInk};
