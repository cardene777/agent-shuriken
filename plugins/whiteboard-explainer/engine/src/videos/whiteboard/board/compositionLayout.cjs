const frame = require('./presentation-layout.json');

function frameRegions({headed = true, headingShift = 0} = {}) {
  const left = frame.width * frame.safeInset, top = frame.height * frame.safeInset;
  const safe = {x: left, y: top, width: frame.width - 2 * left, height: frame.height - 2 * top};
  const heading = headed ? {x: left, y: top + headingShift, width: safe.width, height: frame.headingBottom - top} : null;
  const artTop = heading ? heading.y + heading.height : safe.y;
  const caption = {x: (frame.width - frame.captionWidth) / 2, y: frame.captionTop,
    width: frame.captionWidth, height: frame.captionHeight};
  if (!Number.isFinite(artTop) || artTop < safe.y || artTop >= caption.y) throw new Error('Invalid whiteboard regions');
  return {safe, heading, art: {x: left, y: artTop, width: safe.width, height: caption.y - artTop}, caption};
}

const row = (items, space) => {
  const width = items.reduce((sum, item) => sum + item.width, space * (items.length - 1));
  let x = -width / 2;
  return items.map(item => {
    const rect = {...item, x, y: -item.height / 2};
    x += item.width + space;
    return rect;
  });
};

function tiers(rows, verticalGap, horizontalGap) {
  let y = 0;
  return rows.flatMap(items => {
    const height = Math.max(...items.map(item => item.height));
    const result = row(items, horizontalGap).map(item => ({...item, y: y + item.y + height / 2}));
    y += height + verticalGap;
    return result;
  });
}

function correspondence(rows, horizontalGap = 40) {
  const slots = Array.from({length: Math.max(...rows.map(items => items.length))}, (_, index) =>
    Math.max(...rows.map(items => items[index]?.width ?? 0)));
  const width = slots.reduce((sum, width) => sum + width, (slots.length - 1) * horizontalGap);
  const centers = slots.map((slot, index) => -width / 2 + slot / 2 +
    slots.slice(0, index).reduce((sum, previous) => sum + previous + horizontalGap, 0));
  let top = 0;
  return rows.flatMap(items => {
    const height = Math.max(...items.map(item => item.height));
    const level = items.map((item, index) => ({...item, x: centers[index] - item.width / 2,
      y: top + (height - item.height) / 2}));
    top += height + 64;
    return level;
  });
}

function cycle(rows) {
  const items = rows.flat();
  if (items.length < 3) return tiers(rows, 90, 112);
  const extent = Math.max(...items.map(item => Math.hypot(item.width, item.height)));
  const radius = (extent + 48) / (2 * Math.sin(Math.PI / items.length));
  return items.map((item, index) => {
    const angle = 2 * Math.PI * index / items.length - Math.PI / 2;
    return {...item, x: radius * Math.cos(angle) - item.width / 2, y: radius * Math.sin(angle) - item.height / 2};
  });
}

const shapes = {
  correspondence,
  tree: rows => tiers(rows, 64, 40),
  comparison: rows => tiers(rows.map(items => {
    if (items.length !== 2) throw new Error('A mirrored row needs two subjects');
    const width = Math.max(...items.map(item => item.width));
    return items.map(item => ({...item, xInset: (width - item.width) / 2, width}));
  }), 48, 100).map(item => ({...item, x: item.x + item.xInset, width: item.width - 2 * item.xInset})),
  flow: rows => tiers(rows, 48, 64),
  cycle,
  focus: rows => tiers(rows, 24, 24),
};

function bounds(items) {
  const x = Math.min(...items.map(item => item.x));
  const y = Math.min(...items.map(item => item.y));
  return {x, y, width: Math.max(...items.map(item => item.x + item.width)) - x,
    height: Math.max(...items.map(item => item.y + item.height)) - y};
}

function layoutView(shape, rows, art, options = {}) {
  if (!Object.hasOwn(shapes, shape) || !rows.length || rows.some(items => !items.length || items.length > 4)) {
    throw new Error('Invalid relation shape or item rows');
  }
  const items = rows.flat();
  if (items.some(({width, height}) => !Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0)) {
    throw new Error('Composition items need positive dimensions');
  }
  // Approved compound artwork already defines its internal arrangement in its own coordinates.
  // It has one viewport anchor, so changing the regions cannot separate its connected strokes.
  const positions = options.compound ? [options.compound] : shapes[shape](rows);
  if (options.compound && items.length !== 1) throw new Error('Compound artwork needs a single viewport anchor');
  const envelope = bounds(positions);
  if (!options.compound && (shape === 'comparison' || shape === 'correspondence')) {
    const halfWidth = Math.max(-envelope.x, envelope.x + envelope.width);
    envelope.x = -halfWidth;
    envelope.width = 2 * halfWidth;
  }
  const [dx, dy] = options.alignment ?? [0, 0];
  const scale = Math.min(1, (art.width - 2 * Math.abs(dx)) / envelope.width,
    (art.height - 2 * Math.abs(dy) - 2 * frame.artCaptionClearance) / envelope.height);
  const spacingFloor = shape === 'tree' ? 40 / 64 : 16 / 24;
  if (!(scale >= Math.max(options.minScale ?? 1, spacingFloor))) {
    throw new Error('The relation does not fit inside the art area at its minimum scale');
  }
  const x = art.x + art.width / 2 + dx - scale * (envelope.x + envelope.width / 2);
  const y = art.y + art.height / 2 + dy - scale * (envelope.y + envelope.height / 2);
  return {x, y, scale, items: positions.map(item => {
    const rect = {id: item.id, x: x + item.x * scale, y: y + item.y * scale,
      width: item.width * scale, height: item.height * scale};
    const middleX = rect.x + rect.width / 2, middleY = rect.y + rect.height / 2;
    return {...rect, ports: {
      top: {x: middleX, y: rect.y}, bottom: {x: middleX, y: rect.y + rect.height},
      left: {x: rect.x, y: middleY}, right: {x: rect.x + rect.width, y: middleY},
    }};
  })};
}

// Compact relation artwork has fixed typographic proportions. The limiting axis
// controls its size, even when a wide row reaches that limit before its height does.
function compactGroupScale(ink, art) {
  return Math.min(art.width * .79 / ink.width, art.height * .8 / ink.height);
}

module.exports = {frame, frameRegions, layoutView, compactGroupScale};
