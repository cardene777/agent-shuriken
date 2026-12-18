const portTolerance = 10;

function facingPorts(a, b) {
  const center = box => ({x: box.x + box.width / 2, y: box.y + box.height / 2});
  const p = center(a), q = center(b);
  const dx = q.x - p.x, dy = q.y - p.y;
  return ['x', 'y'].flatMap(axis => {
    const dimension = axis === 'x' ? 'width' : 'height';
    const delta = axis === 'x' ? dx : dy;
    const space = Math.abs(delta) - (a[dimension] + b[dimension]) / 2;
    if (space < 0) return [];
    const sign = Math.sign(delta);
    return [[{...p, [axis]: p[axis] + sign * a[dimension] / 2},
      {...q, [axis]: q[axis] - sign * b[dimension] / 2}, axis]];
  });
}

function routeShape(samples) {
  const first = samples[0], last = samples.at(-1);
  const dx = last.x - first.x, dy = last.y - first.y;
  const span = Math.hypot(dx, dy);
  const signedBend = point => ((point.y - first.y) * dx - (point.x - first.x) * dy) / (span || 1);
  const bend = samples.map(signedBend);
  let lastSign = 0, turns = 0;
  for (let i = 2; i < samples.length; i++) {
    const a = samples[i - 2], b = samples[i - 1], c = samples[i];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < .25) continue;
    const sign = Math.sign(cross);
    if (lastSign && sign !== lastSign) turns++;
    lastSign = sign;
  }
  return {straight: Math.max(...bend.map(Math.abs)) <= 3, turns,
    diagonal: Math.abs(dx) > portTolerance && Math.abs(dy) > portTolerance};
}

function rectangleConnectorProblems(samples, source, target, arrow = false, lane = 0) {
  const geometry = routeShape(samples);
  const problems = [];
  const attached = facingPorts(source, target).some(([a, b, axis]) => {
    const other = axis === 'x' ? 'y' : 'x';
    const edgeSize = axis === 'x' ? 'height' : 'width';
    const first = samples[0], last = samples.at(-1);
    const sign = Math.sign(b[axis] - a[axis]);
    const afterStart = samples[1], beforeEnd = samples.at(-2);
    function pointsAtSide(start, end) {
      const advance = (end[axis] - start[axis]) * sign;
      return advance > 0;
    }
    return Math.abs(lane) <= .27 * Math.min(source[edgeSize], target[edgeSize]) &&
      pointsAtSide(first, afterStart) && pointsAtSide(beforeEnd, last) &&
      Math.abs(first[other] - a[other] - lane) <= (lane ? 2 : portTolerance) &&
      Math.abs(last[other] - b[other] - lane) <= (lane ? 2 : portTolerance) &&
      (first[axis] - a[axis]) * sign >= -portTolerance &&
      (b[axis] - last[axis]) * sign >= -portTolerance &&
      Math.abs(first[axis] - a[axis]) <= (arrow ? 22 : portTolerance) &&
      Math.abs(last[axis] - b[axis]) <= (arrow ? 22 : portTolerance);
  });
  if (!attached) problems.push('use the centers of two facing sides');
  if (geometry.straight && geometry.diagonal) problems.push('replace the straight diagonal with a single arc');
  if (geometry.turns) problems.push('remove the reversal in curvature');
  return problems;
}

module.exports = {facingPorts, rectangleConnectorProblems, routeShape};
