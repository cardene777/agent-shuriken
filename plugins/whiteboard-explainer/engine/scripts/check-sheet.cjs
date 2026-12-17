const {getBoundingBox, getLength, getPointAtLength, getSubpaths} = require('@remotion/paths');
const {captionId} = require('./story.cjs');
const {boardBottom} = require('./readability.cjs');
const {checkPen} = require('./check-pen.cjs');

const minimumBoxGap = 48;

function connectedTeachingArrow(stroke, shown, ink) {
  if (!stroke.arrowShaft || stroke.arrowTargets?.length !== 2) return false;
  const {inkBounds} = require('./board-model.cjs');
  const length = getLength(stroke.arrowShaft);
  return stroke.arrowTargets.every((id, index) => {
    if (!shown(id)) return false;
    const {x, y} = getPointAtLength(stroke.arrowShaft, index * length);
    return (ink[id] ?? []).some(part => {
      const box = inkBounds(part, 1);
      return box && Math.hypot(Math.max(0, box.x - x, x - box.x - box.width),
        Math.max(0, box.y - y, y - box.y - box.height)) <= 64;
    });
  });
}

function restingInkProblems(camera, strokes) {
  if (!camera.focus) return [];
  const {inkBounds, inFocus, teachingViewport} = require('./board-model.cjs');
  const scale = teachingViewport.width / camera.width;
  const boxes = strokes.flatMap(stroke => {
    const box = inkBounds(stroke, 1);
    if (!box || !inFocus(box, camera.focus)) return [];
    return [{id: stroke.id, stroke, left: (box.x - camera.x) * scale, top: (box.y - camera.y) * scale,
      right: (box.x + box.width - camera.x) * scale, bottom: (box.y + box.height - camera.y) * scale}];
  });
  if (!boxes.length) return ['Resting view has no ink'];
  const {width, height} = teachingViewport;
  const margins = [Math.min(...boxes.map(box => box.left)), width - Math.max(...boxes.map(box => box.right)),
    Math.min(...boxes.map(box => box.top)), height - Math.max(...boxes.map(box => box.bottom))];
  const [left, right, top, bottom] = margins;
  const clipped = boxes.filter(box => box.left < 0 || box.right > width || box.top < 0 || box.bottom > height);
  const problems = clipped.map(box => `Resting view clips page ink at ${box.id}`);
  if (Math.abs(left - right) > width * .08) problems.push('Resting ink is off center horizontally');
  if (Math.abs(top - bottom) > height * .06) problems.push('Resting ink is off center vertically above the caption');
  const capped = camera.limitedZoom && camera.width === width;
  const fillHeight = (height - top - bottom) / height;
  if (camera.minInkHeight && fillHeight < camera.minInkHeight) {
    problems.push(`Resting ink fills ${Math.round(fillHeight * 100)}% of the board height; minimum ${camera.minInkHeight * 100}%`);
  } else if (fillHeight < .4 && width - left - right < width * .5) {
    problems.push('Resting ink must fill at least 40% of the board height or 50% of its width');
  }
  if (!capped && Math.max(top, bottom) > height * .15) {
    problems.push(`Resting view has an outer empty band over 15% of the board height (${Math.round(Math.max(top, bottom))}px)`);
  }
  if (!capped && height - top - bottom < height * .75 && width - left - right < width * .85) {
    problems.push('Resting ink must fill 75% of the board height or 85% of its width');
  }
  let inkBottom = Math.min(...boxes.map(box => box.top));
  let gap = 0;
  for (const box of boxes.sort((a, b) => a.top - b.top)) {
    gap = Math.max(gap, box.top - inkBottom);
    inkBottom = Math.max(inkBottom, box.bottom);
  }
  if (gap > height * .16) {
    problems.push(`Resting view has an internal empty band over 16% of the board height (${Math.round(gap)}px)`);
  }
  const body = boxes.flatMap(({stroke: {mark}}) =>
    mark?.kind === 'text' && (mark.textRole ?? 'body') === 'body' ? [mark.textSize * scale] : []).sort((a, b) => a - b);
  const line = (body[Math.floor(body.length / 2)] ?? 56 * scale) * 1.08;
  const pictures = new Map();
  for (const box of boxes) {
    const {stroke} = box;
    if (!stroke.picture && stroke.mark?.kind !== 'icon') continue;
    const id = stroke.picture ?? stroke.id;
    const parts = pictures.get(id) ?? [];
    parts.push(box);
    pictures.set(id, parts);
  }
  for (const [id, parts] of pictures) {
    if (parts.some(({stroke}) => stroke.mainPicture)) continue;
    const pictureWidth = Math.max(...parts.map(part => part.right)) - Math.min(...parts.map(part => part.left));
    const pictureHeight = Math.max(...parts.map(part => part.bottom)) - Math.min(...parts.map(part => part.top));
    if (Math.max(pictureWidth, pictureHeight) > line * 3 + 1) {
      problems.push(`${id} exceeds three body-text line heights`);
    }
  }
  return problems;
}
const left = mark => mark.x - mark.w / 2;
const right = mark => mark.x + mark.w / 2;
const top = mark => mark.y - mark.h / 2;
const bottom = mark => mark.y + mark.h / 2;
const close = (a, b) => Math.abs(a - b) < 1;
const closed = path => {
  if (!path) return false;
  const parts = getSubpaths(path);
  if (parts.length !== 1) return false;
  const a = getPointAtLength(path, 0);
  const b = getPointAtLength(path, getLength(path));
  return close(a.x, b.x) && close(a.y, b.y);
};

function checkTerms(chapter, lineText, titlePrefix) {
  const issues = [];
  const definitions = new Map();
  for (const {word, line, explanation} of chapter.terms ?? []) {
    const text = lineText.get(line);
    const offset = text?.indexOf(explanation) ?? -1;
    if (definitions.has(word) || offset < 0 || offset + explanation.length > text.indexOf(word)) {
      issues.push(`${word} needs its explanation before the term on ${line}`);
    }
    definitions.set(word, line);
  }
  const explained = new Set();
  for (const [line, text] of lineText) {
    const opening = line === chapter.id + ':opening';
    const body = opening && text === chapter.title ? ''
      : opening && text.startsWith(titlePrefix) ? text.slice(titlePrefix.length) : text;
    for (const [word, definition] of definitions) {
      if (definition === line) explained.add(word);
      if (!explained.has(word) && body.includes(word)) issues.push(`${line} uses ${word} before its explanation`);
    }
  }
  return issues;
}

function verbatimCaptionProblems(timeline, chapter, opening) {
  if (!chapter.verbatimCaptions) return [];
  const lines = [[opening.id, opening.narration, opening.caption],
    ...chapter.scenes.flatMap(scene => scene.captions.flatMap((line, index) =>
      line.narration ? [[captionId(scene, index), line.narration, line.text]] : []))];
  const slides = new Map(timeline.slides.map(slide => [slide.id, slide]));
  return lines.flatMap(([id, speech, text]) => {
    if (!speech) return [];
    const slide = slides.get(id);
    if (text !== speech || slide?.caption !== speech || slide?.captionParts?.join('') !== speech) {
      return [id + ': Caption differs from narration'];
    }
    if (slide.captionParts.some(part => !part.trim() || Array.from(part).length > 48)) {
      return [id + ': Caption part must contain 1–48 characters'];
    }
    return [];
  });
}

function checkRestingLayout(camera, marks, strokes, sourceCount, roleSizes, report) {
  const boardRight = camera.x + camera.width;
  const boardEnd = camera.y + camera.height;
  const visible = marks.filter(mark => right(mark) > camera.x && left(mark) < boardRight &&
    bottom(mark) > camera.y && top(mark) < boardEnd);
  const scale = 1920 / camera.width;
  const toScreen = mark => ({...mark, x: (mark.x - camera.x) * scale, y: (mark.y - camera.y) * scale,
    w: mark.w * scale, h: mark.h * scale});
  const documents = visible.filter(mark => mark.sourceCard);
  const whole = camera.focus ? camera.overview : camera.width === 3840;
  const ranges = {body: [44, 54], heading: [60, 68], annotation: [34, 42]};
  for (const mark of visible.filter(mark => mark.kind === 'text')) {
    const role = mark.textRole ?? 'body';
    const size = mark.textSize * scale;
    const [minimum, maximum] = whole ? [24, Infinity] : camera.focus
      ? [role === 'body' ? 48 : ranges[role][0], Infinity] : ranges[role];
    if (size < minimum - .01 || size > maximum + .01) {
      report(`${mark.id} is ${size.toFixed(1)}px on screen; ${role} must be ${minimum}${maximum === Infinity ? 'px or more' : '–' + maximum + 'px'}`);
    }
    const key = whole ? 'whole-' + role : role;
    if (!roleSizes.has(key)) roleSizes.set(key, size);
    if (!camera.focus && Math.abs(size - roleSizes.get(key)) > .01) report(`${mark.id} changes the on-screen size for ${role}`);
  }
  const headings = visible.filter(mark => mark.textRole === 'heading');
  for (const heading of headings) {
    const underline = strokes.find(stroke => stroke.id === heading.id + '-underline')?.path;
    const bounds = underline && getBoundingBox(underline.d);
    const half = (heading.w - 4) / 2;
    const overhangs = bounds && [heading.x - half - bounds.x1, bounds.x2 - heading.x - half]
      .map(value => value + underline.width / 2);
    if (!bounds || overhangs.some(value => value < 0 || value > half * .16) ||
        bounds.y1 - underline.width / 2 <= bottom(heading)) {
      report(`${heading.id} needs an underline below the text with at most 8% overhang on each side`);
      continue;
    }
    if (camera.overview) continue;
    const boxes = visible.filter(mark => mark.kind === 'enclosure' && top(mark) > heading.y &&
      right(mark) > left(heading) && left(mark) < right(heading)).sort((a, b) => top(a) - top(b));
    const first = boxes[0];
    if (!first) continue;
    const siblings = boxes.filter(mark => mark.boxSeries?.id && mark.boxSeries.id === first.boxSeries?.id &&
      mark.boxSeries.axis === 'column');
    const gaps = siblings.slice(1).map((mark, i) => top(mark) - bottom(siblings[i]));
    const space = top(first) - bounds.y2 - underline.width / 2;
    if (space < 1.5 * Math.max(minimumBoxGap, ...gaps)) {
      report(`${heading.id} needs at least 1.5 times the box gap below its underline`);
    }
    if (gaps.some(gap => gap < minimumBoxGap)) report(`${first.id} needs at least ${minimumBoxGap}px between boxes`);
  }
  if (!camera.focus && camera.width < 3840 && documents.length && !visible.some(mark => mark.kindBox)) {
    const cards = documents.map(toScreen);
    const offset = (Math.min(...cards.map(left)) + Math.max(...cards.map(right))) / 2 - 960;
    if (Math.abs(offset) > 1920 * .04) report('Source documents are off center in the camera view');
    const layout = visible.filter(mark => mark.sourceCard || mark.textRole === 'heading' ||
      documents.some(card => mark.parents?.includes(card.id))).map(toScreen);
    const center = (Math.min(...layout.map(top)) + Math.max(...layout.map(bottom))) / 2;
    if (Math.abs(center - boardBottom / 2) > boardBottom * .03) {
      report('Source documents are off center vertically above the caption');
    }
  }
  if (!camera.focus && camera.width === 3840 && documents.length === sourceCount && visible.length === marks.length &&
      visible.some(mark => mark.kindBox) && visible.some(mark => mark.kindTag)) {
    const screenMarks = visible.map(toScreen);
    const center = (Math.min(...screenMarks.map(top)) + Math.max(...screenMarks.map(bottom))) / 2;
    if (Math.abs(center - boardBottom / 2) > boardBottom * .03) {
      report('Whole-sheet content is off center vertically in the camera view');
    }
  }
  const byId = new Map(strokes.flatMap(stroke => stroke.route ? [[stroke.route.id, stroke.route]] : []));
  for (const mark of visible.filter(mark => mark.routeLabel?.abovePath)) {
    const route = byId.get(mark.routeLabel.routeId);
    const points = route?.arrow.centerline ?? [];
    const directlyBelow = points.filter(point => point.x >= left(mark) - 4 && point.x <= right(mark) + 4);
    const gap = Math.min(...directlyBelow.map(point => point.y)) - bottom(mark);
    if (!directlyBelow.length || left(mark) < points[0].x + 4 || right(mark) > points.at(-1).x - 4 ||
        gap < 10 || gap > 32) {
      report(`${mark.id} must sit 10–32px directly above its own arrow`);
    }
  }

  const boxes = visible.filter(mark => mark.kind === 'enclosure');
  for (const [index, box] of boxes.entries()) {
    for (const other of boxes.slice(index + 1)) {
      if (box.parents.includes(other.id) || other.parents.includes(box.id)) continue;
      const gap = Math.hypot(Math.max(0, left(box) - right(other), left(other) - right(box)),
        Math.max(0, top(box) - bottom(other), top(other) - bottom(box)));
      if (gap < minimumBoxGap) report(`Gap from ${box.id} to ${other.id} is below ${minimumBoxGap}px`);
    }
    const tag = visible.filter(mark => mark.kindTag?.box === box.id);
    if (!tag.length) continue;
    const [glyph, word] = tag;
    const backing = strokes.find(stroke => stroke.id === glyph.id)?.tagBacking;
    if (tag.length !== 2 || glyph.kind !== 'icon' || word.kind !== 'text' ||
        !tag.every(part => close(part.y, top(box))) || right(word) > right(box) ||
        right(box) - right(word) > 48 || right(glyph) > left(word) ||
        !backing || left(backing) > left(glyph) || right(backing) < right(word) ||
        top(backing) > top(box) - 4 || bottom(backing) < top(box) + 4) {
      report(`Kind icon and word need to cover the top-right border of ${box.id}`);
    }
  }

  for (const picture of visible.filter(mark => !camera.focus && mark.iconName === 'robot')) {
    // Check scale in the reading view, even when this hold shows two pages.
    if (!(picture.iconInkHeight * 1920 / Math.min(camera.width, 2240) >= 240)) {
      report(`${picture.id} is too small for a main picture (minimum 240px tall in the reading view)`);
    }
  }
}

function checkSheet(timeline, ink, chapter, material = [], fps = 30, opening) {
  const lineText = new Map([[chapter.id + ':opening', chapter.openingNarration ?? opening?.narration ?? chapter.title],
    ...chapter.scenes.flatMap(scene => scene.captions.map((line, index) => [
      captionId(scene, index), line.narration ?? line.text,
    ]))]);
  const issues = checkTerms(chapter, lineText, opening ? `${opening.number}、${chapter.title}。` : '');
  if (!chapter.persistentSheet) return issues;
  issues.push(...checkPen(timeline, ink, fps));
  const ids = [...lineText.keys()];
  const slideEnds = new Map(timeline.slides.map(slide => [slide.id, slide.end]));
  const groupsBySlide = new Map();
  const groupsByMark = new Map(Object.entries(ink).flatMap(([id, strokes]) =>
    strokes.flatMap(stroke => stroke.mark ? [[stroke.mark.id, id]] : [])));
  for (const step of timeline.steps) if (step.type === 'draw') {
    const ids = groupsBySlide.get(step.slideId) ?? new Set();
    for (const id of step.ids) ids.add(id);
    groupsBySlide.set(step.slideId, ids);
  }
  const focused = timeline.steps.some(step => step.cameraTo.focus);
  const groups = new Map();
  const activeInk = () => [...groups.values()].flat();
  const sources = new Set(chapter.sourceDocuments ?? []);
  const sourceCards = new Set([
    ...[...sources].flatMap(id => (ink[id] ?? []).filter(stroke => stroke.mark?.sourceCard)),
    ...Object.values(ink).flat().filter(stroke => stroke.mark?.sourceCard),
  ].map(stroke => stroke.mark.id));
  const roleSizes = new Map();
  const seenSources = new Set();
  let whole = false;
  let started = false;
  const report = (step, message) => issues.push(`${step.slideId}: ${message}`);
  for (const step of timeline.steps) {
    const title = step.slideId === chapter.id + ':opening';
    if (title && (step.type !== 'draw' || step.ids.includes(step.slideId))) continue;
    if (step.type === 'turn' && started) report(step, 'The chapter uses more than one teaching sheet');
    started = true;
    if (step.type === 'replace') report(step, 'Sheet ink must be erased and drawn explicitly');
    if (step.type === 'camera' && !step.cut && step.end - step.start < fps) report(step, 'Camera move is shorter than one second');
    if (step.type === 'erase') {
      if (!step.ids?.length || step.end - step.start < fps * .5) report(step, 'Rewrite needs a visible, targeted erasure');
      for (const id of step.ids ?? []) {
        if (!groups.delete(id)) report(step, `Erases missing ink ${id}`);
        if (sources.has(id)) report(step, `Erases source document ${id}`);
      }
    }
    if (step.type === 'draw') for (const id of step.ids) {
      const strokes = ink[id] ?? [];
      const existing = activeInk();
      const strokeIds = new Set();
      if (groups.has(id)) report(step, `Redraws visible group ${id}`);
      for (const stroke of strokes) {
        const mark = stroke.mark;
        if (focused && !title) {
          const shown = group => groups.has(group) || groupsBySlide.get(step.slideId)?.has(group);
          if ((stroke.arrowTargets || stroke.arrowShaft) && !connectedTeachingArrow(stroke, shown, ink)) {
            report(step, `${stroke.id} needs a drawn source and target at its endpoints`);
          }
          const visual = mark?.kind === 'icon' || stroke.picture || stroke.depicts;
          if (visual && stroke.depicts && !lineText.get(step.slideId)?.includes(stroke.depicts)) {
            report(step, `${stroke.id} needs its subject in the current narration`);
          } else if (visual && !stroke.depicts && !mark?.parents?.some(parent => shown(groupsByMark.get(parent)))) {
            report(step, `${stroke.id} needs a depicted phrase or a drawn parent`);
          }
        }
        if (strokeIds.has(stroke.id) || existing.some(other => other.id === stroke.id ||
            (mark?.text && !mark.virtual && !other.mark?.virtual && other.mark?.text === mark.text &&
              close(mark.x, other.mark.x) && close(mark.y, other.mark.y)))) {
          report(step, `Draws a second copy of ${stroke.id}`);
        }
        strokeIds.add(stroke.id);
        if (mark?.kind === 'enclosure' && !closed(stroke.outlinePath)) report(step, `Outline is incomplete for ${stroke.id}`);
        if (!mark?.text || mark.material || /^\d+$/.test(mark.text)) continue;
        if (![...lineText.values()].some(text => text.includes(mark.spokenAs ?? mark.text))
            && !material.flat().some(text => text.includes(mark.text))) {
          report(step, `Label ${mark.text} needs a matching spoken phrase`);
        }
        for (const {word, line} of chapter.terms ?? []) {
          if (mark.text.includes(word) && ids.indexOf(step.slideId) < ids.indexOf(line)) report(step, `Label uses ${word} before its explanation`);
        }
      }
      if (sources.has(id)) {
        const expected = material[[...sources].indexOf(id)];
        const actual = strokes.filter(stroke => stroke.mark?.material).map(stroke => stroke.mark.text);
        if (seenSources.has(id) || !expected || actual.join('') !== expected.join('')) {
          report(step, `Source document ${id} must be drawn once and in full`);
        }
        seenSources.add(id);
      }
      groups.set(id, strokes);
    }
    if (step.type !== 'hold' || step.end !== slideEnds.get(step.slideId)) continue;
    const strokes = activeInk();
    const marks = strokes.flatMap(stroke => stroke.mark?.virtual ? [] : stroke.mark ?? []);
    const camera = step.cameraTo;
    for (const problem of restingInkProblems(camera, strokes)) report(step, problem);
    if (sourceCards.size) {
      const inView = camera.focus ? marks.filter(mark =>
        require('./board-model.cjs').inFocus({x: left(mark), y: top(mark), width: mark.w, height: mark.h}, camera.focus)) : marks;
      checkRestingLayout(camera, inView, strokes, sourceCards.size, roleSizes,
        message => report(step, message));
    }
    if (step.end - step.start >= fps && camera.width === 3840 && camera.height === 2160 && sources.size === seenSources.size &&
        marks.every(mark => left(mark) >= camera.x && right(mark) <= camera.x + camera.width &&
          top(mark) >= camera.y && bottom(mark) <= camera.y + camera.height)) whole = true;
    const boxes = marks.filter(mark => mark.kindBox);
    const hasKinds = marks.some(mark => mark.kindTag);
    for (const box of boxes) {
      const names = marks.filter(mark => mark.nameOf === box.id);
      if (!names.length || names.some(name => !close(name.x, box.x)) ||
          !close((Math.min(...names.map(top)) + Math.max(...names.map(bottom))) / 2, box.y)) {
        report(step, `Name is not centered in ${box.id}`);
      }
      const tag = marks.filter(mark => mark.kindTag?.box === box.id);
      if (hasKinds && (tag.length !== 2 || tag[0].kindTag.part !== 'icon' || tag[1].kindTag.part !== 'word' ||
          tag.some(part => !close(part.y, top(box))) || right(tag[1]) > right(box) ||
          right(box) - right(tag[1]) > 48 || right(tag[0]) > left(tag[1]))) {
        report(step, `Kind icon and word need to sit on the top-right border of ${box.id}`);
      }
    }
  }
  for (const id of sources) if (!seenSources.has(id)) issues.push(`Missing source document ${id}`);
  if (!whole) issues.push('Chapter needs a hold on the whole 3840x2160 sheet');
  return [...new Set(issues)];
}

module.exports = {checkSheet, restingInkProblems, verbatimCaptionProblems};
