const arrowWidth = 7;
const targetGap = 13;
const wingRatio = 3.8;
const opening = 46;
const radians = angle => angle * Math.PI / 180;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function arrowWings(tip, tangent, width = arrowWidth) {
  const backwards = Math.atan2(-tangent.y, -tangent.x), size = width * wingRatio;
  return [-opening / 2, opening / 2].map((offset, i) => {
    const length = size + (i === 0 ? -.2 : .2);
    return {x: tip.x + Math.cos(backwards + radians(offset)) * length,
      y: tip.y + Math.sin(backwards + radians(offset)) * length};
  });
}

function boxGap(p, b) {
  return Math.hypot(Math.max(0, Math.abs(p.x - b.x) - b.w / 2),
    Math.max(0, Math.abs(p.y - b.y) - b.h / 2));
}

function turnSigns(samples) {
  const signs = [];
  for (let i = 1; i < samples.length - 1; i++) {
    const [a, b, c] = samples.slice(i - 1, i + 2);
    const angle = Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x),
      (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y));
    if (Math.abs(angle) > .017 && signs.at(-1) !== Math.sign(angle)) signs.push(Math.sign(angle));
  }
  return signs;
}

const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const between = (p, a, b) => p.x >= Math.min(a.x, b.x) - 1e-6 && p.x <= Math.max(a.x, b.x) + 1e-6 &&
  p.y >= Math.min(a.y, b.y) - 1e-6 && p.y <= Math.max(a.y, b.y) + 1e-6;
function intersects(a, b, c, d) {
  const abc = cross(a, b, c), abd = cross(a, b, d), cda = cross(c, d, a), cdb = cross(c, d, b);
  return abc * abd < 0 && cda * cdb < 0 ||
    [[abc, c, a, b], [abd, d, a, b], [cda, a, c, d], [cdb, b, c, d]]
      .some(([crossing, point, start, end]) => Math.abs(crossing) < 1e-6 && between(point, start, end));
}
const segments = samples => samples.slice(1).map((p, i) => [samples[i], p]);

// Clip each sampled centerline segment before converting board units to output pixels.
function visibleSegment(a, b, viewport) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const edges = [[-dx, a.x - viewport.x], [dx, viewport.x + viewport.width - a.x],
    [-dy, a.y - viewport.y], [dy, viewport.y + viewport.height - a.y]];
  let start = 0, end = 1;
  for (const [direction, gap] of edges) {
    if (direction === 0) {
      if (gap < 0) return 0;
    } else if (direction < 0) start = Math.max(start, gap / direction);
    else end = Math.min(end, gap / direction);
  }
  return Math.max(0, end - start);
}

function measureDrawnArrow(points, origin, camera, window = camera, outputWidth = 1920) {
  const viewport = {
    x: Math.max(camera.x, window.x), y: Math.max(camera.y, window.y),
    width: Math.min(camera.x + camera.width, window.x + window.width) - Math.max(camera.x, window.x),
    height: Math.min(camera.y + camera.height, window.y + window.height) - Math.max(camera.y, window.y),
  };
  const paint = points.map(p => ({x: p.x + origin.x, y: p.y + origin.y}));
  const scale = outputWidth / camera.width;
  const legs = {horizontal: 0, vertical: 0};
  let length = 0, lastAxis, run = 0, boardLength = 0;
  for (const [a, b] of segments(paint)) {
    const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
    const segmentLength = gap(a, b);
    if (!segmentLength) continue;
    boardLength += segmentLength;
    const visible = segmentLength * (viewport.width > 0 && viewport.height > 0 ? visibleSegment(a, b, viewport) : 0) * scale;
    const axis = dy <= dx * .0875 ? 'horizontal' : dx <= dy * .0875 ? 'vertical' : undefined;
    length += visible;
    run = axis === lastAxis ? run + visible : visible;
    if (axis) legs[axis] = Math.max(legs[axis], run);
    lastAxis = axis;
  }
  return {length, boardLength, legs};
}

function drawnArrowProblems(kind, measurement) {
  const {length, legs} = measurement;
  const problems = [];
  if (length < 120) problems.push('drawn shaft under 120 px at reading zoom');
  if (kind === 'elbow' && Math.min(legs.horizontal, legs.vertical) > 0 &&
    Math.min(legs.horizontal, legs.vertical) < 90) problems.push('rounded elbow has a short leg at reading zoom');
  return problems;
}

function arrowDesignProblems(routes, boxes, labels, junctions = []) {
  const epsilon = .2;
  const strokes = route => [...segments(route.samples), ...route.wings.map(wing => [route.samples.at(-1), wing])];
  return routes.flatMap((route, i) => {
    const {samples, length, width, wings, kind, target, source} = route;
    const problems = [];
    const tip = samples.at(-1);
    const box = target && boxes.find(b => b.id === target);
    if (length < 120) problems.push('shaft under 120 px');
    if (width !== arrowWidth) problems.push('stroke width differs from box ink');
    if (box) {
      const clearance = boxGap(tip, box);
      if (clearance < 10 || clearance > 14) problems.push('tip outside the 10–14 px clearance');
      if (wings.length !== 2) problems.push('expected two wings');
    }
    if (wings.length === 2) {
      const [a, b] = wings.map(wing => gap(tip, wing));
      const angle = Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - gap(...wings) ** 2) / (2 * a * b)))) * 180 / Math.PI;
      if (Math.min(a, b) < Math.max(22, width * 3.5) || Math.max(a, b) > width * 4 ||
          Math.abs(a - b) > .5 || !(angle >= 40 && angle <= 50)) problems.push('wing length, symmetry or opening');
      const last = samples.at(-2), left = wings[0], right = wings[1];
      const back = {x: (left.x + right.x) / 2 - tip.x, y: (left.y + right.y) / 2 - tip.y};
      const tangent = {x: last.x - tip.x, y: last.y - tip.y};
      const cosine = (back.x * tangent.x + back.y * tangent.y) / (Math.hypot(back.x, back.y) * Math.hypot(tangent.x, tangent.y));
      if (!(cosine >= Math.cos(radians(5)))) problems.push('head is not tangent to the shaft');
    }
    const turns = turnSigns(samples);
    if (turns.length > (kind === 'elbow' || kind === 'fan' || kind === 'merge' ? 2 : 1) ||
      kind === 'straight' && turns.length) problems.push('unwanted curvature reversal');
    const shaftSegments = segments(samples);
    if (shaftSegments.some(([a, b], i) => shaftSegments.slice(i + 2).some(([c, d]) => intersects(a, b, c, d)))) {
      problems.push('shaft crosses itself');
    }
    const routeStrokes = strokes(route);
    const points = [...samples, ...wings];
    if ((source && !boxes.some(b => b.id === source && boxGap(samples[0], b) <= 20 && boxGap(samples[0], b) >= 10)) ||
      points.some(p => boxes.some(b => boxGap(p, b) < 8))) problems.push('ink enters a box or leaves its source unbound');
    if (points.some(p => labels.some(label => boxGap(p, label) < label.h / 2 + width / 2))) problems.push('label clearance');
    if (routes.slice(0, i).some(other => strokes(other).some(([a, b]) => routeStrokes.some(([c, d]) =>
      intersects(a, b, c, d) && !junctions.some(j => [a, b].some(p => gap(p, j) < epsilon) &&
        [c, d].some(p => gap(p, j) < epsilon)))))) problems.push('crossing outside a declared junction');
    return problems.map(problem => route.id + ': ' + problem);
  });
}

module.exports = {arrowWidth, targetGap, arrowWings, arrowDesignProblems, measureDrawnArrow, drawnArrowProblems};
