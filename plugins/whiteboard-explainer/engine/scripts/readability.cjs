const limits = {
  line: 14,
  title: 16,
  linesPerBox: 2,
  boxesPerFrame: 6,
  textPerFrame: 96,
  centerX: .04,
  centerY: .03,
  boxTextRatio: 1.5,
  boxWidthTolerance: .03,
  stackCenterTolerance: .01,
  boxPadding: 64,
  iconGap: 32,
  arrowBoxRatio: 1.15,
};

const width = 1920;
const boardBottom = 976;
const left = box => box.x - box.w / 2;
const right = box => box.x + box.w / 2;
const top = box => box.y - box.h / 2;
const bottom = box => box.y + box.h / 2;
const contains = (outer, inner) => left(outer) <= left(inner) && right(outer) >= right(inner)
  && top(outer) <= top(inner) && bottom(outer) >= bottom(inner);

// Use the drawing engine's advance for printable ASCII. Accents that combine
// with a base character do not add width.
const textWidth = text => Array.from(text.normalize('NFC')).reduce((total, char) =>
  total + (/\p{Mark}/u.test(char) ? 0 : /^[\x20-\x7e]$/.test(char) ? .57 : 1), 0);

function pictureChecks(texts, enclosures, report, icons = [], {persistent = false} = {}) {
  let total = 0;
  const boxTexts = new Map();
  const boxContents = new Map();
  const series = new Map();
  for (const box of enclosures) {
    if (!box.boxSeries) continue;
    const {id, axis} = box.boxSeries;
    const key = JSON.stringify([id, axis]);
    if (!series.has(key)) series.set(key, []);
    series.get(key).push(box);
  }
  for (const siblings of series.values()) {
    const widest = Math.max(...siblings.map(box => box.w));
    for (const box of siblings) {
      const difference = (widest - box.w) / widest;
      if (difference > limits.boxWidthTolerance) {
        report(box.id, `Sibling boxes in a ${box.boxSeries.axis} differ in width by more than 3%`, difference * 100, '%');
      }
      if (box.sourceTimeline && box.y !== siblings[0].y) {
        report(box.id, 'Source timeline cards must share a single row');
      }
    }
  }
  for (const mark of texts) {
    const lines = (mark.text ?? '').split(/\r?\n/u);
    const title = mark.textRole === 'heading' || /(?:^|[-_])(?:heading|title)(?:$|[-_])/u.test(mark.id);
    const sourceCard = enclosures.find(box => box.sourceTimeline && mark.parents?.includes(box.id));
    const limit = sourceCard || mark.material ? Infinity : title ? limits.title : limits.line;
    for (const line of lines) {
      const length = textWidth(line);
      if (!sourceCard) total += length;
      if (length > limit) report(mark.id, title ? 'Title exceeds 16 full-width units' : 'Line exceeds 14 full-width units', length, ' units');
      if (/\S(?:[\t\u3000]| {2,})+\S/u.test(line)) report(mark.id, 'Free-text label/value row');
      if (/\S\s*[／]\s*\S|\S\s+\/\s*\S|\S\s*\/\s+\S|\S+\/\S+\/\S+/u.test(line)) {
        report(mark.id, 'Slash-separated strip');
      }
    }
    if (lines.length > limits.linesPerBox) report(mark.id, 'Text block exceeds 2 lines', lines.length, ' lines');

    // Assign text to the innermost box by geometry, including labels whose
    // author did not declare a parent. Outer boxes still inherit line limits
    // only for text directly inside them.
    const box = enclosures.filter(candidate => contains(candidate, mark))
      .sort((a, b) => a.w * a.h - b.w * b.h)[0];
    if (!box) continue;
    if (!boxTexts.has(box)) boxTexts.set(box, []);
    boxTexts.get(box).push(...lines.map((line, index) => ({
      ...mark, y: mark.y + index * (mark.textSize ?? mark.h), width: textWidth(line), limit,
      linePixels: mark.textSize === undefined ? mark.w : textWidth(line) * mark.textSize,
    })));
  }
  for (const [box, marks] of boxTexts) {
    const {id} = box;
    const rows = [];
    for (const mark of marks.sort((a, b) => a.y - b.y)) {
      const row = rows.find(([first]) => Math.abs(first.y - mark.y) <= Math.min(first.h, mark.h) * .28);
      if (row) row.push(mark);
      else rows.push([mark]);
    }
    const maxLines = box.sourceCard ? Infinity : box.sourceTimeline ? 4 : limits.linesPerBox;
    if (rows.length > maxLines) report(id, `Box exceeds ${maxLines} lines`, rows.length, ' lines');
    if (box.sourceCard) {
      const lines = marks.filter(mark => mark.material);
      const size = lines[0]?.textSize;
      const advance = text => Array.from(text).reduce((sum, char) => sum + (/^[\x20-\x7e]$/u.test(char) ? .57 : 1), 0) * size + 4;
      const paper = icons.find(icon => icon.iconName === 'paper' && contains(box, icon));
      const textStart = paper ? right(paper) + limits.iconGap : left(box) + limits.boxPadding / 2;
      const usableWidth = right(box) - limits.boxPadding / 2 - textStart;
      const fullWidth = advance(lines.map(mark => mark.text).join(''));
      const approvedWidth = 1584 - 62 - limits.iconGap - limits.boxPadding;
      if (lines.length > 1 && fullWidth <= Math.max(usableWidth, approvedWidth)) {
        report(id, 'Source document fits on one line at its normal size');
      }
      if (lines.some(mark => left(mark) < textStart || right(mark) > textStart + usableWidth || mark.textSize !== size)) {
        report(id, 'Source document lines must fit the usable width at one size');
      }
    }
    const longestRow = Math.max(...rows.map(row => row.reduce((sum, mark) => sum + mark.linePixels, 0)));
    const textLeft = Math.min(...marks.map(left));
    const textRight = Math.max(...marks.map(right));
    const textTop = Math.min(...marks.map(top));
    const textBottom = Math.max(...marks.map(bottom));
    const iconWidth = icons.filter(icon => icon.parents?.includes(id) && contains(box, icon)
      && (right(icon) <= textLeft || left(icon) >= textRight)
      && top(icon) < textBottom && bottom(icon) > textTop)
      .reduce((sum, icon) => sum + icon.w + limits.iconGap, 0);
    if (longestRow > 0) boxContents.set(box, {longestRow, iconWidth});
    for (const row of rows.filter(row => row.length > 1)) {
      const length = row.reduce((sum, mark) => sum + mark.width, 0);
      const limit = Math.min(...row.map(mark => mark.limit));
      if (length > limit) report(id, `Combined line exceeds ${limit} full-width units`, length, ' units');
      const ordered = row.sort((a, b) => a.x - b.x);
      if (ordered.some((mark, index) => index > 0 && left(mark) - right(ordered[index - 1]) > mark.h * .65)) {
        report(id, 'Free-text label/value row');
      }
    }
  }
  const checkCompact = (box, content) => {
    const ratio = (box.w - limits.boxPadding - content.iconWidth) / content.longestRow;
    if (ratio > limits.boxTextRatio) {
      report(box.id, 'Box exceeds 1.5 times its text width plus padding', ratio, '×');
    }
  };
  for (const [box, content] of boxContents) {
    if (!box.boxSeries) checkCompact(box, content);
  }
  for (const siblings of series.values()) {
    const widestContent = siblings.map(box => boxContents.get(box)).filter(Boolean)
      .reduce((widest, content) => {
        const allowed = item => item.longestRow * limits.boxTextRatio + item.iconWidth;
        return !widest || allowed(content) > allowed(widest) ? content : widest;
      }, undefined);
    if (widestContent) for (const box of siblings) checkCompact(box, widestContent);
  }
  const teachingBoxes = [...boxTexts.keys()].filter(box => !box.sourceTimeline).length;
  if (!persistent && teachingBoxes > limits.boxesPerFrame) report('content', 'Frame exceeds 6 text-bearing boxes', teachingBoxes, ' boxes');
  if (!persistent && total > limits.textPerFrame) report('content', 'Frame exceeds 96 full-width text units', total, ' units');
}

function frameBounds(boxes) {
  const x1 = Math.min(...boxes.map(left));
  const x2 = Math.max(...boxes.map(right));
  const y1 = Math.min(...boxes.map(top));
  const y2 = Math.max(...boxes.map(bottom));
  return {x1, x2, y1, y2};
}

function stackChecks(marks, report) {
  const stacks = new Map();
  for (const mark of marks) {
    if (mark.sideAttachment) continue;
    const membership = mark.stackRow ?? (mark.boxSeries?.axis === 'column'
      ? {column: mark.boxSeries.id, row: mark.id} : undefined);
    if (!membership) continue;
    const {column, row} = membership;
    if (!stacks.has(column)) stacks.set(column, new Map());
    const rows = stacks.get(column);
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(mark);
  }
  for (const rows of stacks.values()) {
    const centers = [...rows].map(([id, members]) => {
      const {x1, x2} = frameBounds(members);
      return {id, x: (x1 + x2) / 2};
    }).sort((a, b) => a.x - b.x);
    const leftmost = centers[0];
    const rightmost = centers.at(-1);
    const distance = rightmost.x - leftmost.x;
    if (distance > width * limits.stackCenterTolerance) {
      report(`${leftmost.id}+${rightmost.id}`, 'Stacked rows differ in horizontal center by more than 1% of the frame', distance);
    }
  }
}

function framingChecks(boxes, report, {movingInk = false, persistent = false} = {}) {
  boxes = boxes.filter(box => !box.frameNote);
  if (!boxes.length) return;
  const {y1, y2} = frameBounds(boxes);
  const main = boxes.filter(box => !box.sideAttachment);
  const horizontal = frameBounds(main.length ? main : boxes);
  const dx = Math.abs((horizontal.x1 + horizontal.x2 - width) / 2);
  const dy = Math.abs((y1 + y2 - boardBottom) / 2);
  if (!persistent && !movingInk && dx > width * limits.centerX) report('content', 'Content is off center horizontally', dx, 'px');
  if (!persistent && !movingInk && dy > boardBottom * limits.centerY) report('content', 'Content is off center vertically', dy, 'px');
  const clearance = persistent ? 16 : 42;
  if (y2 > boardBottom - clearance) report('content', 'Content is too close to the caption', y2 - boardBottom + clearance, 'px');
}

function containerChecks(enclosures, declaredMarks, report) {
  for (const box of enclosures) {
    const contents = declaredMarks.filter(mark => !mark.virtual && mark.id !== box.id && mark.parents?.includes(box.id));
    if (!contents.length || contents.every(mark => mark.kind === 'text')) continue;
    // The completed contents define the panel width while the picture is still being drawn.
    const rows = contents.filter(mark => (mark.kind !== 'enclosure' || contains(box, mark)) &&
      !(mark.kindTag?.box === box.id && !contains(box, mark)));
    if (!rows.length) continue;
    const contentWidth = Math.max(...rows.map(right)) - Math.min(...rows.map(left));
    if (box.w > contentWidth * limits.boxTextRatio + limits.boxPadding) {
      report(box.id, 'Container exceeds 1.5 times its content width plus padding', box.w / contentWidth, '×');
    }
  }
}

function arrowEndpointChecks(route, marksById, report) {
  const {ports, arrow, id} = route;
  const sides = {left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1]};
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (const end of ['from', 'to']) {
    const box = marksById.get(route[end]);
    const port = ports?.[end];
    if (!port || box?.kind !== 'enclosure' || box.virtual) continue;
    const [nx, ny] = sides[port.side];
    const along = port.position - .5;
    const expected = {x: box.x + (nx ? nx / 2 : along) * box.w,
      y: box.y + (ny ? ny / 2 : along) * box.h};
    const endpoint = end === 'from' ? arrow.shaft[0] : arrow.tip;
    const near = end === 'from' ? arrow.shaft.find(point => distance(point, endpoint) >= 12)
      : {x: (arrow.left.x + arrow.right.x) / 2, y: (arrow.left.y + arrow.right.y) / 2};
    if (distance(endpoint, expected) > 4) {
      report(id, end === 'from' ? 'Arrow shaft misses its source box edge' : 'Arrow tip misses its target box edge');
    }
    if (!near || (nx * (near.x - endpoint.x) + ny * (near.y - endpoint.y)) / distance(near, endpoint) < .7) {
      report(id, end === 'from' ? 'Arrow must leave its source box' : 'Arrowhead must point into its target box');
    }
  }
  const width = distance(arrow.left, arrow.right);
  const base = {x: (arrow.left.x + arrow.right.x) / 2, y: (arrow.left.y + arrow.right.y) / 2};
  if (width < 20 || width > 36 || Math.abs(distance(base, arrow.tip) / width - Math.sqrt(3) / 2) > .1 ||
      distance(arrow.shaft.at(-1), base) > 8) {
    report(id, 'Arrowhead is malformed or detached from its shaft');
  }
}

function arrowChecks(route, length, marksById, report, labels = []) {
  const from = marksById.get(route.from);
  const to = marksById.get(route.to);
  if (from?.kind !== 'enclosure' || to?.kind !== 'enclosure' || from.virtual || to.virtual) return;
  const ratio = length / Math.max(from.w, to.w);
  if (ratio > limits.arrowBoxRatio) {
    report(route.id, 'Arrow exceeds 1.15 times the wider endpoint box', ratio, '×');
  }
  const labelWidth = Math.max(0, ...labels.filter(label => label.routeLabel?.routeId === route.id &&
    label.routeLabel.axis === 'horizontal' && !label.routeLabel.abovePath).map(label => label.w - 4));
  if (labelWidth > 0) {
    const gap = Math.max(left(from) - right(to), left(to) - right(from));
    const maximum = Math.min(labelWidth + limits.boxPadding, Math.max(from.w, to.w) * limits.arrowBoxRatio);
    if (gap > maximum) report(route.id, 'Connected columns exceed the arrow label width plus padding', gap - maximum);
  }
}

module.exports = {pictureChecks, framingChecks, arrowChecks, arrowEndpointChecks, stackChecks, containerChecks, textWidth, boardBottom};
