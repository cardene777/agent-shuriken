const viewport = {width: 1920, height: 1080, usableHeight: 966};
const lookAhead = 14;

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

function growingBoardCamera({before, strokes, entry, finished, start, end, markers}) {
  if (!strokes.length) return () => finished;
  const cutoff = Math.max(.58 * finished.width, Math.min(entry.width, finished.width));
  const boxesAt = frame => before.concat(strokes.filter(stroke => stroke.start <= frame).map(stroke => stroke.bounds));
  const settleStart = Math.max(start, end - lookAhead);
  const targets = Array.from({length: end - start + lookAhead + 1}, (_, i) => {
    const boxes = boxesAt(start + i);
    return boxes.length ? frameBoardInk(inkEdges(boxes), cutoff) : entry;
  });
  const smooth = frame => {
    if (frame >= end) return finished;
    let camera = targets[frame - start];
    for (let i = 1; i <= lookAhead; i++) {
      camera = blendCamera(camera, targets[frame - start + i], 1 / (i + 1));
    }
    // Blend into and out of the moving shot without crossing already painted ink.
    const opening = Math.min(1, (frame - start) / lookAhead);
    const openingEase = opening * opening * (3 - 2 * opening);
    const initial = blendCamera(entry, camera, openingEase);
    const boxes = boxesAt(frame);
    if (!boxes.length || containsBoardInk(initial, inkEdges(boxes))) camera = initial;
    if (frame >= settleStart) {
      const p = (frame - settleStart) / (end - settleStart);
      camera = blendCamera(camera, finished, p * p * (3 - 2 * p));
    }
    return camera;
  };
  const locks = [];
  for (const marker of markers.toSorted((a, b) => a.start - b.start)) {
    const previous = locks.at(-1);
    if (previous && marker.start - 1 <= previous.end) previous.end = Math.max(previous.end, marker.end);
    else locks.push({start: marker.start - 1, end: marker.end, camera: smooth(Math.max(start, marker.start - 1))});
  }
  return frame => {
    const lock = locks.find(lock => frame >= lock.start && frame <= lock.end);
    const camera = lock?.camera ?? smooth(frame);
    const ink = boxesAt(frame);
    if (ink.length && !containsBoardInk(camera, inkEdges(ink))) {
      throw new Error('Growing view clips painted ink at ' + (frame - start) + ', locked=' + !!lock +
        ' ' + JSON.stringify({camera, bounds: inkEdges(ink)}));
    }
    return camera;
  };
}

module.exports = {viewport, inkEdges, frameBoardInk, blendCamera, containsBoardInk, growingBoardCamera};
