const {getLength, getPointAtLength, getSubpaths} = require('@remotion/paths');
const {join, resolve} = require('node:path');
const {boardTimelineState, boards, videoBoards, inFocus, isPan, FPS, titleBoards} = require('./board-model.cjs');
const {readStory, selectStory} = require('./story.cjs');
const {checkBoardContent, checkDrawSpeed} = require('./check-video.cjs');
const {checkWritingOrder} = require('./check-writing-order.cjs');
const {checkSheet, verbatimCaptionProblems} = require('./check-sheet.cjs');
const {checkTitles, openingCaptionProblems} = require('./check-titles.cjs');
const {planMethodCues} = require('./check-method-introductions.cjs');
const {checkContinuousProof} = require('./check-continuous-proof.cjs');
const {gridPage} = require('../src/videos/whiteboard/board/pageLayout');
const {pageFrameProblems, singlePageCamera} = require('../src/videos/whiteboard/board/pageFrame');
const people = require('../src/videos/whiteboard/board/pictureStoryboard');
const {pictureChecks, framingChecks, arrowChecks, arrowEndpointChecks, stackChecks, containerChecks} = require('./readability.cjs');
const story = readStory();
require('./script-terms.cjs').checkProjectTerms(join(__dirname, '..'));
if (process.argv[2] === '--chapter') {
  const {authoredChapter, checkAuthoredBoards} = require('./authored-chapter.cjs');
  const authored = authoredChapter(process.argv[3]);
  if (authored?.chapter.id === process.argv[3] && process.argv.length === 4) {
    const {existsSync, readFileSync} = require('node:fs');
    const review = process.env.WHITEBOARD_REVIEW_DIR ? resolve(process.env.WHITEBOARD_REVIEW_DIR) : join(__dirname, '../out/review');
    const ledger = join(__dirname, '../approved.json');
    if (authored.freeDrawing) {
      const folder = join(review, authored.chapter.approvedStills);
      const plan = JSON.parse(readFileSync(join(folder, 'plan.json'), 'utf8'));
      const {verifyFinalDrawings} = require('./check-final-drawings.cjs');
      const {requireChapterStepReview} = require('./review-gate.cjs');
      requireChapterStepReview(join(__dirname, '..'), authored.reviewLog, authored.chapter.id, 4);
      const hashes = JSON.parse(readFileSync(join(__dirname, '../approved-final-frames.json'), 'utf8'));
      const count = verifyFinalDrawings(folder, plan.rests, hashes[authored.chapter.number]);
      if (!plan.readingOrder.groups || plan.readingOrder.problems.length || plan.connectorEnds.problems.length ||
          plan.connectorEnds.shapeProblems?.length ||
          !Array.isArray(plan.clarity?.problems) || plan.clarity.problems.length ||
          !Array.isArray(plan.nodeAudit?.problems) || plan.nodeAudit.problems.length) {
        throw new Error('Free-drawing proof has open board findings');
      }
      if (Array.isArray(plan.connectorEnds.shapeProblems)) {
        const {readingArtworkProblems} = require('./reading-illustrations.cjs');
        const problems = readingArtworkProblems(plan.artworkReview, new Set(plan.rests.map(rest => rest.part).filter(Boolean)));
        if (problems.length) throw new Error(problems.join('\n'));
      }
      console.log('Board checks passed for ' + count + ' completed free drawings');
      process.exit(0);
    }
    const unitRevision = existsSync(ledger) && JSON.parse(readFileSync(ledger, 'utf8')).boardReview?.unitBoards?.[authored.chapter.id];
    if (unitRevision) {
      const board = JSON.parse(readFileSync(join(review, `ch${authored.chapter.number}-unit-board`, 'checks.json'), 'utf8'));
      const {verifyApprovals} = require('./approved-proofs.cjs');
      if (!board.approved || board.plan.chapter !== authored.chapter.id) throw new Error('Unit board does not match the authored chapter');
      verifyApprovals(ledger, board.evidence, 'canvas', {boardStillsOnly: true, retainedBoard: true, features: ['unit-artwork']});
      console.log('Board checks passed for ' + board.measures.length + ' unit stops and ' + board.pageMeasures.length + ' pages');
      process.exit(0);
    }
    const proof = checkAuthoredBoards(authored, review);
    console.log('Board checks passed for ' + proof.stops.length + ' authored stops and the title board');
    process.exit(0);
  }
}
const {chapters: selected} = selectStory(story, process.argv.slice(2), 'check:boards');
const selectedIds = new Set(selected.map(chapter => chapter.id));
const chapters = boards.filter(board => selectedIds.has(board.id)).map(board => {
  const {id, timeline, ink} = board.openingInk?.length ? videoBoards.find(video => video.id === board.id) : board;
  const declaredMarks = new Map();
  for (const {mark} of Object.values(ink).flat()) {
    if (mark && (!mark.virtual || !declaredMarks.has(mark.id))) declaredMarks.set(mark.id, mark);
  }
  return {number: id, timeline, ink, declaredMarks, persistent: selected.find(chapter => chapter.id === id).persistentSheet};
});
const forbiddenCharacters = ['|'];
const problems = new Set();
const report = (chapter, slide, id, what, value = 0, unit = 'px') => {
  const detail = value ? ` (${Number(value.toFixed(unit === '×' ? 2 : 1))}${unit})` : '';
  const problem = `Chapter ${chapter} ${slide} ${id} ${what}${detail}`;
  problems.add(problem);
};

const left = box => box.x - box.w / 2;
const right = box => box.x + box.w / 2;
const top = box => box.y - box.h / 2;
const bottom = box => box.y + box.h / 2;
const intersects = (a, b) => left(a) < right(b) && right(a) > left(b) && top(a) < bottom(b) && bottom(a) > top(b);
const contains = (outer, inner) => left(inner) >= left(outer) && right(inner) <= right(outer)
  && top(inner) >= top(outer) && bottom(inner) <= bottom(outer);
const boxDistance = (a, b) => Math.hypot(
  Math.max(0, left(a) - right(b), left(b) - right(a)),
  Math.max(0, top(a) - bottom(b), top(b) - bottom(a)),
);
const sameParent = (a, b) => (a.parents ?? []).some(parent => (b.parents ?? []).includes(parent));
const isParentPair = (a, b) => (a.parents ?? []).includes(b.id) || (b.parents ?? []).includes(a.id);
const isIconNamePair = (a, b) => (a.kind === 'icon' && b.kind === 'text' && b.parents?.includes(a.id))
  || (b.kind === 'icon' && a.kind === 'text' && a.parents?.includes(b.id));

function pathPoints(d) {
  const length = getLength(d);
  const count = Math.max(1, Math.ceil(length / 6));
  return Array.from({length: count + 1}, (_, index) => getPointAtLength(d, length * index / count)).filter(Boolean);
}

function pathPointSets(d) {
  return getSubpaths(d).map(pathPoints);
}

function strokeGeometry(stroke) {
  if (stroke.mark?.virtual) return {virtual: true};
  if (stroke.mark && !stroke.mark.virtual) return {box: stroke.mark, mark: stroke.mark};
  const pointSets = stroke.route ? [stroke.route.arrow.centerline]
    : (stroke.path ? pathPointSets(stroke.path.d) : undefined);
  const points = pointSets?.flat();
  if (!points?.length) return undefined;
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  return {
    box: {
      id: stroke.id,
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
      w: Math.max(1, Math.max(...xs) - Math.min(...xs)),
      h: Math.max(1, Math.max(...ys) - Math.min(...ys)),
      kind: stroke.route ? 'arrow' : 'line',
      parents: [],
    },
    points,
    pointSets,
  };
}

const geometryByStroke = new WeakMap();
function cachedGeometry(stroke) {
  if (!geometryByStroke.has(stroke)) geometryByStroke.set(stroke, strokeGeometry(stroke));
  return geometryByStroke.get(stroke);
}

function drawingGeometry(stroke, progress) {
  if (!stroke.markAt) return cachedGeometry(stroke);
  const mark = stroke.markAt(progress);
  return mark ? {box: mark, mark} : {virtual: true};
}

function transformBox(box, camera) {
  const scale = 1920 / camera.width;
  return {
    ...box,
    x: (box.x - camera.x) * scale,
    y: (box.y - camera.y) * scale,
    w: box.w * scale,
    h: box.h * scale,
  };
}

function visibleInFrame(box, camera) {
  if (!inFocus({x: left(box), y: top(box), width: box.w, height: box.h}, camera.focus)) return false;
  const screen = transformBox(box, camera);
  return right(screen) > 0 && left(screen) < 1920 && bottom(screen) > 0 && top(screen) < 1080;
}

function checkEnclosureContents(marks, declaredMarks, report) {
  const visibleEnclosures = new Set(marks.filter(mark => mark.kind === 'enclosure').map(mark => mark.id));
  for (const mark of marks) {
    if (!['text', 'icon'].includes(mark.kind) || !mark.parents?.length) continue;
    const knownParents = mark.parents.map(id => declaredMarks.get(id)).filter(Boolean);
    if (!knownParents.length) {
      report(mark.id, 'Content references an undeclared parent: ' + mark.parents.join(', '));
    }
    for (const parent of knownParents) {
      if (parent.kind === 'enclosure' && !parent.virtual && !visibleEnclosures.has(parent.id)) {
        report(mark.id, 'Content is visible without its enclosure: ' + parent.id);
      }
    }
  }
}

function segmentIntersectsBox(a, b, box) {
  const samples = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
  for (let index = 0; index <= samples; index++) {
    const x = a.x + (b.x - a.x) * index / samples;
    const y = a.y + (b.y - a.y) * index / samples;
    if (x >= left(box) && x <= right(box) && y >= top(box) && y <= bottom(box)) return true;
  }
  return false;
}

function segmentIntersectsBoxBorder(a, b, box) {
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSegment = (p, q, r) => q.x >= Math.min(p.x, r.x) - 0.01
    && q.x <= Math.max(p.x, r.x) + 0.01
    && q.y >= Math.min(p.y, r.y) - 0.01
    && q.y <= Math.max(p.y, r.y) + 0.01;
  const segmentsIntersect = (p1, q1, p2, q2) => {
    const d1 = cross(p1, q1, p2);
    const d2 = cross(p1, q1, q2);
    const d3 = cross(p2, q2, p1);
    const d4 = cross(p2, q2, q1);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0))
      && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
    return (Math.abs(d1) < 0.01 && onSegment(p1, p2, q1))
      || (Math.abs(d2) < 0.01 && onSegment(p1, q2, q1))
      || (Math.abs(d3) < 0.01 && onSegment(p2, p1, q2))
      || (Math.abs(d4) < 0.01 && onSegment(p2, q1, q2));
  };
  const corners = [
    {x: left(box), y: top(box)},
    {x: right(box), y: top(box)},
    {x: right(box), y: bottom(box)},
    {x: left(box), y: bottom(box)},
  ];
  return corners.some((corner, index) => segmentsIntersect(
    a,
    b,
    corner,
    corners[(index + 1) % corners.length],
  ));
}

function relatedEndpointIds(route, marksById) {
  const related = new Set([route.from, route.to]);
  const addParents = id => {
    for (const parent of marksById.get(id)?.parents ?? []) {
      if (related.has(parent)) continue;
      related.add(parent);
      addParents(parent);
    }
  };
  addParents(route.from);
  addParents(route.to);
  return related;
}

function badTerms(text) {
  return [...forbiddenCharacters].filter(term => text.includes(term));
}

function checkSlide({number: chapter, timeline, ink, declaredMarks, persistent}, slide, frame) {
  const state = boardTimelineState(timeline, frame);
  const geometry = state.drawings.flatMap(({id, progress}) => (ink[id] ?? []).map(stroke => ({
    id, stroke, geometry: drawingGeometry(stroke, progress),
  })));
  for (const {stroke, geometry: item} of geometry) {
    if (!item) report(chapter, slide, stroke.id, 'Cannot determine dimensions');
  }
  const visible = geometry.filter(item => item.geometry?.box && visibleInFrame(item.geometry.box, state.camera));
  const marks = visible.map(item => item.geometry.mark).filter(Boolean);
  const texts = marks.filter(mark => mark.kind === 'text');
  const icons = marks.filter(mark => mark.kind === 'icon');
  const enclosures = marks.filter(mark => mark.kind === 'enclosure');
  const reportFrame = (id, what, value, unit) => report(chapter, slide, id, what, value, unit);
  if (!visible.length) reportFrame('content', 'Caption frame has no visible content');
  checkEnclosureContents(marks, declaredMarks, reportFrame);
  pictureChecks(texts, enclosures, reportFrame, icons, {persistent});
  containerChecks(enclosures, [...declaredMarks.values()], reportFrame);
  const lineItems = visible.filter(item => item.geometry.pointSets);

  const visibleGroups = new Set(visible.map(({id}) => id));
  const wholeView = state.camera.width > 2880 && visible.length === geometry
    .filter(item => item.geometry?.box && visibleGroups.has(item.id)).length;
  const pageSpread = persistent && state.camera.width === 3840;
  const sourceCards = enclosures.filter(box => box.sourceTimeline);
  const longestSourceRow = Math.max(...['paper', 'implementation']
    .map(kind => sourceCards.filter(box => box.sourceTimeline === kind).length));
  const sourceCardFor = text => sourceCards.find(box => text.parents?.includes(box.id));
  const teachingLabels = texts.filter(text => !sourceCardFor(text)).length;
  if (teachingLabels > 14 && !wholeView && !persistent) reportFrame('content', 'Frame exceeds 14 labels', teachingLabels, ' labels');
  for (const text of texts) {
    const screenSize = (text.textSize ?? 0) * 1920 / state.camera.width;
    const sourceKind = sourceCardFor(text)?.sourceTimeline ?? text.sourceTimeline;
    const minimumScreenSize = sourceKind ? 24 * Math.min(1, 4 / longestSourceRow) : wholeView || pageSpread ? 24 : 30;
    if (screenSize < minimumScreenSize) report(chapter, slide, text.id, 'Text is too small at this zoom', screenSize);
    const minimumSize = text.textRole === 'annotation' ? 30 : 44;
    if (!sourceKind && !text.frameNote && (text.textSize ?? 0) < minimumSize) {
      report(chapter, slide, text.id,
        text.textRole === 'annotation' ? 'Annotation is too small' : 'Body text is too small', text.textSize ?? 0);
    }
  }

  if (!wholeView && !pageSpread && state.camera.width > 2880) {
    report(chapter, slide, 'camera', 'Camera is too wide for a partial view', state.camera.width);
  }

  for (let index = 0; index < texts.length; index++) {
    for (const other of texts.slice(index + 1)) {
      if (intersects(texts[index], other)) report(chapter, slide, `${texts[index].id}+${other.id}`, 'Labels overlap');
    }
    for (const icon of icons) {
      if (intersects(texts[index], icon)) report(chapter, slide, `${texts[index].id}+${icon.id}`, 'Label overlaps an icon');
    }
    for (const enclosure of enclosures) {
      const text = texts[index];
      if (text.kindTag?.box === enclosure.id) continue;
      if (!contains(enclosure, text)) {
        if (intersects(text, enclosure)) report(chapter, slide, `${text.id}+${enclosure.id}`, 'Label crosses its frame');
        continue;
      }
      const margin = Math.min(left(text) - left(enclosure), right(enclosure) - right(text),
        top(text) - top(enclosure), bottom(enclosure) - bottom(text));
      if (margin < 24 && (text.parents ?? []).includes(enclosure.id)) {
        report(chapter, slide, `${text.id}+${enclosure.id}`, 'Label is too close to its frame', margin);
      }
    }
    for (const {stroke, geometry: item} of lineItems) {
      const crosses = item.pointSets.some(points => points.slice(1).some((point, pointIndex) =>
        segmentIntersectsBox(points[pointIndex], point, texts[index])));
      if (crosses) report(chapter, slide, `${texts[index].id}+${stroke.id}`,
        stroke.route ? 'Arrow crosses a label' : 'Stroke crosses a label');
    }
  }

  for (let index = 0; index < marks.length; index++) {
    for (const b of marks.slice(index + 1)) {
      const a = marks[index];
      if (isParentPair(a, b) || isIconNamePair(a, b) || (a.group && a.group === b.group)) continue;
      if (a.kind === 'enclosure' || b.kind === 'enclosure') continue;
      if (a.kind === 'text' && b.kind === 'text' && sameParent(a, b)) continue;
      if (a.kindTag?.box && b.parents?.includes(a.kindTag.box) ||
          b.kindTag?.box && a.parents?.includes(b.kindTag.box)) continue;
      const distance = boxDistance(a, b);
      if (distance < 48) report(chapter, slide, `${a.id}+${b.id}`, 'Marks are too close', distance);
    }
  }

  const marksById = new Map(marks.map(mark => [mark.id, mark]));
  for (const {stroke, geometry: item} of lineItems.filter(item => item.stroke.route)) {
    const points = item.pointSets[0];
    const length = points.slice(1).reduce((sum, point, index) => sum
      + Math.hypot(point.x - points[index].x, point.y - points[index].y), 0);
    if (length < 120) report(chapter, slide, stroke.id, 'Arrow shaft is too short', length);

    arrowChecks(stroke.route, length, declaredMarks, reportFrame, texts);
    arrowEndpointChecks(stroke.route, marksById, reportFrame);
    const endpointIds = relatedEndpointIds(stroke.route, marksById);
    for (const enclosure of enclosures) {
      if (endpointIds.has(enclosure.id)) continue;
      const crosses = points.slice(1).some((point, index) =>
        segmentIntersectsBoxBorder(points[index], point, enclosure));
      if (crosses) report(chapter, slide, `${stroke.id}+${enclosure.id}`, 'Arrow crosses an unrelated frame');
    }
  }

  const inside = box => left(box) >= 0 && right(box) <= 1920 && top(box) >= 0 && bottom(box) <= 1080;
  const boxes = visible.map(item => ({item, box: transformBox(item.geometry.box, state.camera)}));
  for (const {item, box} of boxes) {
    if (['text', 'icon'].includes(item.geometry.mark?.kind) && !inside(box)) report(chapter, slide, item.stroke.id, 'Mark is cropped');
  }
  const screenBoxes = boxes.filter(({item, box}) => ['text', 'icon'].includes(item.geometry.mark?.kind) || inside(box)).map(({box}) => box);
  framingChecks(boxes.map(({box}) => box), reportFrame, {persistent});
  stackChecks(marks.map(mark => transformBox(mark, state.camera)), reportFrame);
  if (screenBoxes.length) {
    const contentLeft = Math.min(...screenBoxes.map(left));
    const contentRight = Math.max(...screenBoxes.map(right));
    const contentTop = Math.min(...screenBoxes.map(top));
    const linkView = boxes.some(({box}) => !inside(box));
    const detail = state.camera.focus && !state.active.cameraTo.overview;
    const side = linkView || detail ? 30 : pageSpread ? 40 : 80;
    const upper = detail ? 32 : linkView ? 30 : pageSpread ? 24 : 60;
    if (contentLeft < side) report(chapter, slide, 'content', 'Content is too close to the left edge', side - contentLeft);
    if (contentRight > 1920 - side) report(chapter, slide, 'content', 'Content is too close to the right edge', contentRight - 1920 + side);
    if (contentTop < upper) report(chapter, slide, 'content', 'Content is too close to the top edge', upper - contentTop);
  }

  for (const text of texts) {
    for (const term of badTerms(text.text ?? '')) report(chapter, slide, text.id, `Unsupported text delimiter ${term}`);
  }
}

function checkBetweenHolds({number, timeline, ink, declaredMarks, persistent}) {
  const reported = new Set();
  for (const step of timeline.steps) {
    if (!['draw', 'replace', 'camera', 'erase'].includes(step.type) || isPan(step) || (persistent && step.type === 'camera')) continue;
    const moving = step.type === 'replace' && step.animate;
    const erasing = step.type === 'erase';
    const next = timeline.steps.find(later => later.start === step.end);
    if (step.type !== 'camera' && !moving && !erasing && next?.type === 'hold') continue;
    const firstFrame = erasing ? step.end : step.type === 'camera' || moving ? step.start : step.end - 1;
    const lastFrame = erasing ? step.end : step.end - 1;
    for (let frame = firstFrame; frame <= lastFrame; frame++) {
      // Use complete stroke footprints during drawing. A single pen tip does
      // not describe the layout readers will see as each mark is revealed.
      const {camera, drawings} = boardTimelineState(timeline, frame);
      const visible = drawings.flatMap(({id, progress}) => (ink[id] ?? []).map(stroke => drawingGeometry(stroke, progress)))
        .filter(item => item?.box && visibleInFrame(item.box, camera));
      const marks = visible.flatMap(item => item.mark ?? []);
      const reportFrame = (id, what, value, unit) => {
        const key = JSON.stringify([step.slideId, id, what]);
        if (reported.has(key)) return;
        reported.add(key);
        report(number, step.slideId, id, what + ' during ' + step.type, value, unit);
      };
      checkEnclosureContents(marks, declaredMarks, reportFrame);
      if (erasing) continue;
      if (!moving) pictureChecks(marks.filter(mark => mark.kind === 'text'),
        marks.filter(mark => mark.kind === 'enclosure'), reportFrame, marks.filter(mark => mark.kind === 'icon'), {persistent});
      framingChecks(visible.map(({box}) => transformBox(box, camera)), reportFrame,
        {movingInk: moving && frame !== step.end - 1, persistent});
    }
  }
}

for (const chapter of chapters) {
  for (const slide of chapter.timeline.slides) {
    if (slide.id.endsWith(':opening')) continue;
    const holds = chapter.timeline.steps.filter(step => step.slideId === slide.id && step.type === 'hold');
    if (!holds.length) {
      report(chapter.number, slide.id, 'slide', 'No hold frame');
      continue;
    }
    for (const hold of holds.filter(hold => !hold.cameraTo.focus || hold.minimum || hold === holds.at(-1))) {
      checkSlide(chapter, slide.id, hold.end - 1);
    }
    const captionLength = Math.max(...(slide.captionParts ?? [slide.caption]).map(part => Array.from(part).length));
    if (captionLength > 48) report(chapter.number, slide.id, 'caption', 'Caption is too long', captionLength, ' characters');
    for (const term of badTerms(slide.caption)) report(chapter.number, slide.id, 'caption', `Unsupported text delimiter ${term}`);
  }
  checkBetweenHolds(chapter);
}

const strokeBox = stroke => {
  if (stroke.mark && !stroke.mark.virtual) {
    const {x, y, w, h} = stroke.mark;
    return [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
  }
  const points = stroke.route?.arrow.centerline;
  if (!points) return null;
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
for (const chapter of chapters) {
  const {timeline, ink} = chapter;
  const inView = (id, camera) => (ink[id] ?? []).some(stroke => {
    const box = strokeBox(stroke);
    return box && box[2] > camera.x && box[0] < camera.x + camera.width
      && box[3] > camera.y && box[1] < camera.y + camera.height
      && inFocus({x: box[0], y: box[1], width: box[2] - box[0], height: box[3] - box[1]}, camera.focus);
  });
  const holds = timeline.steps.filter(step => step.type === 'hold')
    .map(step => ({start: step.start, state: boardTimelineState(timeline, step.end - 1)}));
  for (const step of timeline.steps.filter(item => item.type === 'erase' && item.ids?.length)) {
    const {camera, drawings} = boardTimelineState(timeline, step.end);
    for (const {id} of drawings) {
      if (chapter.persistent) break;
      const shownLater = holds.some(({start, state}) => start >= step.end
        && state.drawings.some(drawing => drawing.id === id) && inView(id, state.camera));
      if (inView(id, camera) && !shownLater) report(chapter.number, step.slideId, id, 'Obsolete marks remain after erasing');
    }
    if (!step.ids.some(id => inView(id, camera))) report(chapter.number, step.slideId, 'erase', 'Erasure happens outside the camera');
  }
  for (const [index, slide] of timeline.slides.entries()) {
    if (chapter.persistent) break;
    if (index === timeline.slides.length - 1) continue;
    const {camera, drawings} = boardTimelineState(timeline, slide.end);
    const left = drawings.map(drawing => drawing.id).filter(id => inView(id, camera)
      && !holds.some(({start, state}) => start >= slide.end
        && state.drawings.some(drawing => drawing.id === id) && inView(id, state.camera)));
    const next = timeline.steps.find(step => step.start >= slide.end);
    const erasedNext = next?.type === 'turn' || next?.type === 'replace' || (next && isPan(next))
      ? left : next?.type === 'erase' ? next.ids ?? left : [];
    if (left.some(id => !erasedNext.includes(id))) report(chapter.number, slide.id, 'slide', 'Camera leaves obsolete marks behind');
  }
  for (const step of timeline.steps.filter(item => item.type === 'draw')) {
    const {camera, drawings} = boardTimelineState(timeline, step.end - 1);
    for (const {id} of drawings) for (const stroke of ink[id] ?? []) {
      if (!['text', 'icon'].includes(stroke.mark?.kind)) continue;
      const box = strokeBox(stroke);
      if (!box) continue;
      if (!inFocus({x: box[0], y: box[1], width: box[2] - box[0], height: box[3] - box[1]}, camera.focus)) continue;
      const apart = box[2] <= camera.x || box[0] >= camera.x + camera.width
        || box[3] <= camera.y || box[1] >= camera.y + camera.height;
      const whole = box[0] >= camera.x && box[2] <= camera.x + camera.width
        && box[1] >= camera.y && box[3] <= camera.y + camera.height;
      if (!apart && !whole) report(chapter.number, step.slideId, stroke.id, 'A mark is clipped during drawing');
    }
  }
  for (const [index, step] of timeline.steps.entries()) {
    if (step.type === 'erase' && !step.ids?.length) {
      const next = timeline.steps.slice(index + 1).find(item => item.type === 'draw');
      const {x, y, width} = step.cameraTo;
      if (next && (next.cameraTo.x !== x || next.cameraTo.y !== y || next.cameraTo.width !== width)) {
        report(chapter.number, next.slideId, 'camera', 'Camera moves after the sheet is wiped');
      }
    }
    if (step.type === 'turn') {
      const {camera, drawings} = boardTimelineState(timeline, step.start - 1);
      const hidden = drawings.some(({id}) => (ink[id] ?? []).some(stroke => {
        const box = strokeBox(stroke);
        return box && (box[0] < camera.x || box[2] > camera.x + camera.width
          || box[1] < camera.y || box[3] > camera.y + camera.height);
      }));
      if (hidden) report(chapter.number, step.slideId, 'turn', 'Sheet turns before all marks are visible');
    }
  }
  for (const [id, strokes] of Object.entries(ink)) {
    for (const stroke of strokes) {
      const text = stroke.text ?? '';
      if (/heading|title|opening/.test(`${id} ${stroke.id}`) && /[\u3001\u3002]/.test(text)) {
        report(chapter.number, '-', stroke.id, 'Heading contains sentence punctuation');
      }
    }
  }
}

let titleCount = 0;
for (const board of videoBoards.filter(board => selectedIds.has(board.id))) {
  const index = story.chapters.findIndex(chapter => chapter.id === board.id);
  const chapterData = story.chapters[index];
  const {opening} = titleBoards(chapterData, index + 1, story.lang);
  const range = [0, board.timeline.duration - 1];
  for (const [index, {id}] of (board.reviewPages ?? []).entries()) {
    for (const style of ['framed', 'rail', 'connected']) {
      const frame = gridPage(index, style);
      for (const issue of pageFrameProblems(id, frame, singlePageCamera(frame))) {
        problems.add('Chapter ' + board.id + ' ' + style + ' ' + issue);
      }
    }
  }
  if (board.continuousProof || (chapterData.methodPreview && board.reviewPages)) {
    try {
      if (board.continuousProof) {
        for (const issue of checkContinuousProof(board, chapterData)) problems.add('Chapter ' + board.id + ' ' + issue);
      } else {
        planMethodCues(chapterData, board.timeline, board.reviewPages, people);
      }
    } catch (error) {
      for (const issue of error.message.split('\n')) problems.add('Chapter ' + board.id + ' ' + issue);
    }
  }
  for (const problem of [
    ...checkBoardContent(board.timeline, board.ink, range,
      [...story.example?.material ?? [], ...chapterData.teachingMaterial ?? []], Object.values(story.example?.terms ?? {})),
    ...verbatimCaptionProblems(board.timeline, chapterData, opening),
    ...checkSheet(board.timeline, board.ink, chapterData, story.example?.material, FPS, opening),
    ...checkDrawSpeed(board.timeline, board.ink, FPS, range),
    ...checkWritingOrder(board.timeline, board.ink, FPS, range),
  ]) problems.add('Chapter ' + board.id + ' ' + problem);
  for (const problem of [...checkTitles(board), ...openingCaptionProblems(board)]) problems.add(problem);
  const chapter = {number: board.id, timeline: board.timeline, ink: board.ink, declaredMarks: new Map()};
  for (const step of board.timeline.steps) {
    if (step.type === 'hold' && step.slideId.endsWith(':opening')) {
      titleCount++;
      checkSlide(chapter, step.slideId, step.end - 1);
      const captionLength = Math.max(...(opening.captionParts ?? [step.caption]).map(part => Array.from(part).length));
      if (captionLength > 48) report(board.id, step.slideId, 'caption', 'Caption is too long', captionLength, ' characters');
      break;
    }
  }
}

if (problems.size) {
  for (const problem of problems) console.error(problem);
  console.error(problems.size + ' board violations');
  process.exitCode = 1;
} else {
  const slides = chapters.reduce((sum, chapter) => sum + chapter.timeline.slides.length, 0);
  console.log('Board checks passed for ' + slides + ' caption frames and ' + titleCount + ' title boards');
}
