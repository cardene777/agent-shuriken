const {captionRegion} = require('../src/videos/whiteboard/board/captionLayout.cjs');
const captionClearance = 24;
const centerTolerance = .015;
const viewport = {width: 1920, height: 1080, usableHeight: captionRegion.y - captionClearance};
// Allow for painted glyphs and rough strokes outside the layout bounds.
const centeredInkHeight = 2 * (viewport.usableHeight - 12 - viewport.height / 2);
const minimumBoardText = 32;
const readingHeadingY = 154;
const readingHeadingSize = 64;
const readingArt = {top: 237, bottom: viewport.usableHeight - 7};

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

function ordinaryBoardText(text) {
  return text && (!text.content || /[\p{Letter}\p{Number}]/u.test(text.content)) ? text.size : 0;
}

function frameReadingArt({left, top, right, bottom}, largestBodyText = 0) {
  const unit = Math.max((right - left) / 1740, (bottom - top) / (readingArt.bottom - readingArt.top),
    largestBodyText / readingHeadingSize);
  return {x: (left + right - viewport.width * unit) / 2,
    y: (top + bottom - (readingArt.top + readingArt.bottom) * unit) / 2,
    width: viewport.width * unit, height: viewport.height * unit};
}

function readingArtIsCentered(camera, bounds, tolerance = centerTolerance) {
  const unit = camera.width / viewport.width;
  const artHeight = (readingArt.bottom - readingArt.top) * unit;
  const centerY = camera.y + (readingArt.top + readingArt.bottom) * unit / 2;
  return containsBoardInk(camera, bounds) && bounds.top >= camera.y + readingArt.top * unit - .01 &&
    bounds.bottom <= camera.y + readingArt.bottom * unit + .01 &&
    Math.abs((bounds.left + bounds.right) / 2 - camera.x - camera.width / 2) <= tolerance * camera.width &&
    Math.abs((bounds.top + bounds.bottom) / 2 - centerY) <= tolerance * artHeight;
}

function readingHeadingOffset(camera, center) {
  return Math.abs((center - camera.y) * viewport.width / camera.width - readingHeadingY);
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

function planDrawingCamera(strokes, headings, pullBack, title = false) {
  const {width} = viewport;
  const complete = inkEdges(strokes.map(stroke => stroke.bounds));
  const heading = headings.length ? inkEdges(headings.map(stroke => stroke.bounds)) : null;
  const readableWidth = Math.min(...strokes.flatMap(stroke => stroke.text ? [stroke.text.size] : [])) *
    width / minimumBoardText;
  const preferred = frameBoardInk(complete);
  const tight = frameBoardInk(complete, 0, .93);
  const fixedHeading = headings.find(stroke => stroke.pageHeading);
  const bodyStrokes = strokes.filter(stroke => !stroke.headingInk);
  const body = fixedHeading && inkEdges(bodyStrokes.map(stroke => stroke.bounds));
  const readingFrame = body && frameReadingArt(body, Math.max(0, ...bodyStrokes.map(stroke => ordinaryBoardText(stroke.text))));
  const fixed = readingFrame || (title ? frameBoardInk(complete, width) :
    preferred.width <= readableWidth ? preferred : tight.width <= readableWidth ? tight : null);
  if (!fixed) throw new Error('Finished drawing cannot fit at reading size. Split it into parts.');
  if (fixedHeading && (fixed.width > readableWidth || !containsBoardInk(fixed, complete))) {
    throw new Error('Finished drawing cannot fit below the fixed heading at reading size (smallest text ' +
      (minimumBoardText * readableWidth / fixed.width).toFixed(1) + ' px).');
  }
  if (fixedHeading && readingHeadingOffset(fixed, fixedHeading.pageHeading) > 2) {
    throw new Error('The settled drawing heading moved vertically.');
  }
  if (fixedHeading && (headings.filter(stroke => stroke.text).length !== 1 ||
      Math.abs(fixedHeading.text?.size * width / fixed.width - readingHeadingSize) > 1 ||
      !readingArtIsCentered(fixed, body))) {
    throw new Error('Reading layout needs one approved-size heading and centered artwork below it.');
  }
  if (!pullBack) return {fixed, heading, complete, body};
  if (!pullBack.reason?.trim() || !pullBack.strokes?.length) throw new Error('Pull-back needs initial ink and a reason');
  const first = inkEdges([...pullBack.strokes, ...headings].map(stroke => stroke.bounds));
  const initial = frameBoardInk(first);
  if (initial.width >= fixed.width || containsBoardInk(initial, complete)) {
    throw new Error('Pull-back does not make room for new ink');
  }
  return {fixed, heading, complete, body, initial, reason: pullBack.reason};
}

const sameCamera = (a, b) => ['x', 'y', 'width', 'height'].every(key => Math.abs(a[key] - b[key]) <= 1e-6);

function cameraSpans(frames, counts) {
  const spans = [];
  for (const [i, {part, camera, time, wipe}] of frames.entries()) {
    const last = spans.at(-1);
    if (last?.part === part && last.wipe === Boolean(wipe) && sameCamera(last.camera, camera)) last.count += counts[i];
    else spans.push({part, camera, time, wipe: Boolean(wipe), count: counts[i]});
  }
  return spans;
}

function auditDrawingCameras(spans, plans, moves, actions = []) {
  const pullBacks = new Map();
  for (const move of moves) {
    const plan = plans[move.part];
    if (move.kind !== 'pull-back' || !move.reason?.trim() || move.reason !== plan?.reason ||
        !plan.initial || plan.fixed.width <= plan.initial.width || containsBoardInk(plan.initial, plan.complete) ||
        pullBacks.has(move.part) || !Number.isInteger(move.start) || !Number.isInteger(move.end) || move.end <= move.start) {
      throw new Error('Camera move needs one declared pull-back reason per drawing');
    }
    if (actions.some(action => action.part === move.part && action.start < move.end && action.end > move.start)) {
      throw new Error('Camera pull-back overlaps a drawing stroke');
    }
    pullBacks.set(move.part, move);
  }
  let checkedFrames = 0;
  const visited = new Set();
  for (const {part, camera, time, wipe, count} of spans) {
    if (time !== checkedFrames || !Number.isInteger(count) || count < 1) throw new Error('Missing camera frames');
    checkedFrames += count;
    const {fixed, initial, heading} = plans[part];
    const move = pullBacks.get(part);
    if (initial && !move) throw new Error('Initial camera has no recorded pull-back');
    if (!wipe && heading && !containsBoardInk(camera, heading)) {
      throw new Error('Heading is cut in drawing ' + part + ' at frame ' + time);
    }
    if (move && time >= move.start && time < move.end) {
      const x = (time - move.start + 1) / (move.end - move.start);
      const expected = blendCamera(initial, fixed, x * x * (3 - 2 * x));
      if ((x < 1 && count !== 1) || !sameCamera(expected, camera)) throw new Error('Unexpected transform during pull-back at frame ' + time);
      visited.add(part);
    } else if (!sameCamera(camera, move && time < move.start ? initial : fixed) ||
        (move && time < move.start && checkedFrames > move.start)) {
      throw new Error('Camera moved within drawing ' + part + ' at frame ' + time);
    }
  }
  if (visited.size !== pullBacks.size) throw new Error('Recorded pull-back has no camera frames');
  return {checkedFrames, fixedDrawings: plans.length - pullBacks.size, pullBacks: pullBacks.size};
}

module.exports = {viewport, captionClearance, centerTolerance, frameIsCentered, minimumBoardText, inkEdges, blendCamera,
  containsBoardInk, planDrawingCamera, cameraSpans, auditDrawingCameras, frameReadingArt, readingHeadingY,
  readingHeadingSize, readingHeadingOffset, readingArt, readingArtIsCentered, ordinaryBoardText};
