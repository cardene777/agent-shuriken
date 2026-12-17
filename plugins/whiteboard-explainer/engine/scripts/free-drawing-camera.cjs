const viewport = {width: 1920, height: 1080, usableHeight: 966};
const minimumBoardText = 32;

function inkEdges(boxes) {
  if (!boxes.length) throw new Error('Cannot frame empty ink');
  return {left: Math.min(...boxes.map(box => box.x)), top: Math.min(...boxes.map(box => box.y)),
    right: Math.max(...boxes.map(box => box.x + box.width)), bottom: Math.max(...boxes.map(box => box.y + box.height))};
}

function frameBoardInk({left, top, right, bottom}, minimumWidth = 0, fill = .81) {
  const {width, height, usableHeight} = viewport;
  const span = Math.max(minimumWidth, (right - left) / fill, (bottom - top) * width / (usableHeight * fill));
  return {x: (left + right - span) / 2, y: (top + bottom) / 2 - usableHeight / 2 * span / width,
    width: span, height: span * height / width};
}

function blendCamera(a, b, progress) {
  return Object.fromEntries(Object.keys(a).map(key => [key, a[key] + (b[key] - a[key]) * progress]));
}

function containsBoardInk(camera, bounds) {
  return bounds.left >= camera.x && bounds.right <= camera.x + camera.width &&
    bounds.top >= camera.y && bounds.bottom <= camera.y + camera.width / viewport.width * viewport.usableHeight;
}

function planDrawingCamera(strokes, headings, path, title = false) {
  const {width, height} = viewport;
  const complete = inkEdges(strokes.map(stroke => stroke.bounds));
  const heading = headings.length ? inkEdges(headings.map(stroke => stroke.bounds)) : null;
  const readableWidth = Math.min(...strokes.flatMap(stroke => stroke.text ? [stroke.text.size] : [])) *
    width / minimumBoardText;
  const preferred = frameBoardInk(complete);
  const tight = frameBoardInk(complete, 0, .93);
  const fixed = title ? {x: 0, y: 0, width, height} :
    preferred.width <= readableWidth ? preferred : tight.width <= readableWidth ? tight : null;
  if (fixed) return {fixed, heading, complete, view: () => fixed};
  if (!path) throw new Error('Drawing cannot fit at reading size and has no declared path');
  return {fixed: null, heading, complete, view: (strokes, previous) => {
    if (!strokes.length && previous) return previous;
    const region = inkEdges([...strokes, ...headings].map(stroke => stroke.bounds));
    if (previous && containsBoardInk(previous, region)) return previous;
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
    if (fixed && Object.keys(fixed).some(key => Math.abs(camera[key] - fixed[key]) > 1e-6)) {
      throw new Error('Fixed camera differs from the finished drawing at frame ' + time);
    }
    if (previous?.part === part &&
        (Math.abs(camera.x - previous.camera.x) > 1e-6 || Math.abs(camera.y - previous.camera.y) > 1e-6) &&
        (fixed || !moves.some(move => move.part === part && time >= move.start && time < move.end))) {
      throw new Error('Unplanned camera movement in drawing ' + part + ' at frame ' + time);
    }
    previous = frame;
  }
  const fixedDrawings = plans.filter(plan => plan.fixed).length;
  return {checkedFrames, fixedDrawings, panningDrawings: plans.length - fixedDrawings};
}

module.exports = {viewport, minimumBoardText, inkEdges, blendCamera, containsBoardInk, planDrawingCamera, auditDrawingCameras};
