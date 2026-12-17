const {captionRegion} = require('../src/videos/whiteboard/board/captionLayout.cjs');
const captionClearance = 24;
const centerTolerance = .015;
const viewport = {width: 1920, height: 1080, usableHeight: captionRegion.y - captionClearance};
// Allow for painted glyphs and rough strokes outside the layout bounds.
const centeredInkHeight = 2 * (viewport.usableHeight - 12 - viewport.height / 2);
const minimumBoardText = 32;

function inkEdges(boxes) {
  if (!boxes.length) throw new Error('Cannot frame empty ink');
  return {left: Math.min(...boxes.map(box => box.x)), top: Math.min(...boxes.map(box => box.y)),
    right: Math.max(...boxes.map(box => box.x + box.width)), bottom: Math.max(...boxes.map(box => box.y + box.height))};
}

function centerAtWidth({left, top, right, bottom}, span) {
  const {width, height} = viewport;
  const frameHeight = span * height / width;
  return {x: (left + right - span) / 2, y: (top + bottom - frameHeight) / 2,
    width: span, height: frameHeight};
}

function frameBoardInk(bounds, minimumWidth = 0, fill = .81) {
  const {left, top, right, bottom} = bounds;
  const {width, height} = viewport;
  return centerAtWidth(bounds, Math.max(minimumWidth, (right - left) / fill,
    (bottom - top) * width / Math.min(height * fill, centeredInkHeight)));
}

function frameIsCentered(camera, bounds, tolerance = centerTolerance) {
  const center = centerAtWidth(bounds, camera.width);
  return containsBoardInk(camera, bounds) &&
    Math.abs(center.x - camera.x) <= tolerance * camera.width &&
    Math.abs(center.y - camera.y) <= tolerance * camera.height;
}

function blendCamera(a, b, progress) {
  return Object.fromEntries(Object.keys(a).map(key => [key, a[key] + (b[key] - a[key]) * progress]));
}

function containsBoardInk(camera, bounds) {
  return bounds.left >= camera.x && bounds.right <= camera.x + camera.width &&
    bounds.top >= camera.y && bounds.bottom <= camera.y + camera.width / viewport.width * viewport.usableHeight;
}

function visibleInkBounds(camera, boxes) {
  const visible = boxes.flatMap(box => {
    const x = Math.max(box.x, camera.x);
    const y = Math.max(box.y, camera.y);
    const width = Math.min(box.x + box.width, camera.x + camera.width) - x;
    const height = Math.min(box.y + box.height, camera.y + camera.height) - y;
    return width > 0 && height > 0 ? [{x, y, width, height}] : [];
  });
  return inkEdges(visible);
}

function planDrawingCamera(strokes, headings, path, title = false) {
  const {width} = viewport;
  const complete = inkEdges(strokes.map(stroke => stroke.bounds));
  const heading = headings.length ? inkEdges(headings.map(stroke => stroke.bounds)) : null;
  const readableWidth = Math.min(...strokes.flatMap(stroke => stroke.text ? [stroke.text.size] : [])) *
    width / minimumBoardText;
  const preferred = frameBoardInk(complete);
  const tight = frameBoardInk(complete, 0, .93);
  const fixed = title ? frameBoardInk(complete, width) :
    preferred.width <= readableWidth ? preferred : tight.width <= readableWidth ? tight : null;
  if (fixed) return {fixed, heading, complete, view: () => fixed,
    settled: (bounds, previous) => previous && frameIsCentered(previous, bounds, .009)
      ? previous : centerAtWidth(bounds, fixed.width)};
  if (!path) throw new Error('Drawing cannot fit at reading size and has no declared path');
  return {fixed: null, heading, complete, view: (strokes, previous) => {
    if (!strokes.length && previous) return previous;
    const region = inkEdges([...strokes, ...headings].map(stroke => stroke.bounds));
    if (previous && frameIsCentered(previous, region, .009)) return previous;
    const camera = frameBoardInk(region, readableWidth, .93);
    if (camera.width > readableWidth) throw new Error('Drawing step and its heading cannot both fit at reading size');
    return camera;
  }};
}

function auditDrawingCameras(frames, counts, plans, moves, actions = []) {
  const widths = new Map();
  if (moves.some(move => actions.some(action =>
    action.part === move.part && action.start < move.end && action.end > move.start))) {
    throw new Error('Camera pan overlaps a drawing stroke');
  }
  let checkedFrames = 0, previous;
  for (const [i, frame] of frames.entries()) {
    checkedFrames += counts[i];
    const {part, camera, time, wipe} = frame;
    const oldWidth = widths.get(part);
    if (oldWidth !== undefined && Math.abs(camera.width - oldWidth) > 1e-6) {
      throw new Error('Zoom changes in drawing ' + part + ' at frame ' + time);
    }
    widths.set(part, camera.width);
    const {fixed, heading} = plans[part];
    if (!wipe && heading && !containsBoardInk(camera, heading)) {
      throw new Error('Heading is cut in drawing ' + part + ' at frame ' + time);
    }
    if (fixed && !plans[part].reframe && Object.keys(fixed).some(key => Math.abs(camera[key] - fixed[key]) > 1e-6)) {
      throw new Error('Fixed camera differs from the finished drawing at frame ' + time);
    }
    if (previous?.part === part &&
        (Math.abs(camera.x - previous.camera.x) > 1e-6 || Math.abs(camera.y - previous.camera.y) > 1e-6) &&
        (!moves.some(move => move.part === part && time >= move.start && time < move.end &&
          (!fixed || (plans[part].reframe && move.kind === 'settled-composition'))))) {
      throw new Error('Unplanned camera movement in drawing ' + part + ' at frame ' + time);
    }
    previous = frame;
  }
  const fixedDrawings = plans.filter(plan => plan.fixed).length;
  return {checkedFrames, fixedDrawings, panningDrawings: plans.length - fixedDrawings};
}

module.exports = {viewport, captionClearance, centerTolerance, frameIsCentered, minimumBoardText, inkEdges, blendCamera, containsBoardInk, visibleInkBounds, planDrawingCamera, auditDrawingCameras};
