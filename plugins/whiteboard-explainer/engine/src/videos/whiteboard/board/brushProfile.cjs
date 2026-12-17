function brushSides(points, width, phase = 0) {
  return [1, -1].map(side => points.map((point, i) => {
    const first = points[Math.max(i - 1, 0)];
    const last = points[Math.min(i + 1, points.length - 1)];
    const length = Math.hypot(last.x - first.x, last.y - first.y) || 1;
    const j = i + phase;
    const pressure = width * (.34 + .20 * Math.sin(j * .095 + .5) ** 2 + .06 * Math.sin(j * .88));
    const wobble = Math.sin(j * .21) * .75 + Math.sin(j * .078) * 1.25;
    const offset = pressure * side + wobble;
    return {
      x: Number((point.x - (last.y - first.y) * offset / length).toFixed(1)),
      y: Number((point.y + (last.x - first.x) * offset / length).toFixed(1)),
    };
  }));
}

// Recover the disturbance and pressure from the rounded edges that Trace paints.
function brushSeries(points, [left, right]) {
  return points.map((point, i) => {
    const first = points[Math.max(i - 1, 0)], last = points[Math.min(i + 1, points.length - 1)];
    const dx = last.x - first.x, dy = last.y - first.y, length = Math.hypot(dx, dy) || 1;
    const a = left[i], b = right[i];
    const normal = ((a.y + b.y - 2 * point.y) * dx - (a.x + b.x - 2 * point.x) * dy) / (2 * length);
    const width = Math.hypot(a.x - b.x, a.y - b.y);
    const distance = i ? Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y) : 0;
    return {normal, width, distance};
  });
}

function brushStatistics(series, start = 0, count = series.length) {
  const end = start + count;
  let detail = 0, distance = 0, total = 0, squares = 0;
  for (let i = start; i < end; i++) {
    const sample = series[i];
    total += sample.width;
    squares += sample.width ** 2;
    if (i > start) distance += sample.distance;
    if (i >= start + 3 && i < end - 3) {
      detail += Math.abs(sample.normal - (series[i - 3].normal + series[i + 3].normal) / 2);
    }
  }
  return {deviationPer100: detail * 100 / Math.max(1, distance),
    widthVariance: Math.max(0, squares / count - (total / count) ** 2)};
}

function brushRange(boxes, count) {
  const range = {deviationPer100: [Infinity, -Infinity], widthVariance: [Infinity, -Infinity]};
  for (const series of boxes) for (let start = 0; start + count <= series.length; start++) {
    const stats = brushStatistics(series, start, count);
    for (const key of Object.keys(range)) {
      range[key][0] = Math.min(range[key][0], stats[key]);
      range[key][1] = Math.max(range[key][1], stats[key]);
    }
  }
  return range;
}

function compareBrush(series, boxes) {
  const measurement = brushStatistics(series);
  const range = brushRange(boxes, series.length);
  const tolerance = {deviationPer100: .15, widthVariance: .04};
  const problems = Object.entries(measurement).flatMap(([key, value]) => {
    const [min, max] = range[key];
    return value < min - tolerance[key] || value > max + tolerance[key] ? [key + ' differs from the box outline'] : [];
  });
  return {measurement, range, problems};
}

module.exports = {brushSides, brushSeries, brushStatistics, compareBrush};
