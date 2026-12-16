import {execFileSync} from 'node:child_process';
import {access, copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';

const [projectPath, reviewPath] = process.argv.slice(2);
if (!projectPath || !reviewPath) throw new Error('Pass the scaffolded example and review directory');
const project = resolve(projectPath);
const review = resolve(reviewPath);
process.chdir(project);
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {openBrowser, renderStill, selectComposition} = require('@remotion/renderer');
const {getLength} = require('@remotion/paths');
const {FPS, inkBounds, timeNarration, videoBoards} = require('./scripts/board-model.cjs');
const {readStory} = require('./scripts/story.cjs');
const {animatedPlan} = require('./scripts/check-animated-chapter.cjs');
const {narrationLines, narrationTiming, sidecar, videoName} = require('./scripts/narration.cjs');
const {continuousCaption} = require('./src/videos/whiteboard/board/ContinuousChapter');
const {captionBandTop} = require('./src/videos/whiteboard/board/BoardStage');
const {pathSamples} = require('./src/videos/whiteboard/kit');
for (const file of ['chapterTwoCompositionSample.tsx', 'chapterTwoCaptionDesigns.ts', 'chapterTwoApprovedInk.json']) {
  await copyFile(new URL('./src/' + file, import.meta.url), join(project, 'src', file));
}
const {samples, chapterSamples, chapterColorSamples, sampleStrokes, titleCard, compositionFor} = require('./src/chapterTwoCompositionSample');
const {captionMetrics, captionProblems, headingMetrics, presentationPixels, presentationProblems, headingBottom} = require('./scripts/check-presentation.cjs');
const {frame, frameRegions} = require('./src/videos/whiteboard/board/compositionLayout.cjs');
const {makeContactSheet, requireCompositionReview} = require('./scripts/composition-review.cjs');
const {eraserPixels, penPathProblems} = require('./src/videos/whiteboard/board/presentationMotion.cjs');
const {verifyApprovals} = require('./scripts/approved-proofs.cjs');
const {arrowheadMetrics, rgbInk} = require('./scripts/check-arrowheads.cjs');
const {reviewChapterPages} = require('./scripts/make-pages.cjs');
const colorSample = process.argv.includes('--color-sample');
const chapterLayout = colorSample || process.argv.includes('--chapter-stills');
const auditOnly = process.argv.includes('--audit-only');
const headingShift = Number(process.argv.find(arg => arg.startsWith('--heading-shift='))?.slice(16) ?? 0);
const auditIds = process.argv.find(arg => arg.startsWith('--audit-ids='))?.slice(12).split(',');
const base = colorSample ? 'color-sample' : chapterLayout ? 'ch2-storyboard' : 'ch2-compose-sample';
const story = readStory();
const chapter = story.chapters.find(chapter => chapter.id === 'extract-with-rules');
const board = videoBoards.find(board => board.id === chapter.id);
const report = JSON.parse(await readFile(sidecar(join(project, 'out/video', videoName(story, chapter, undefined, 'female'))), 'utf8'));
const timing = narrationTiming(narrationLines(story, chapter), report.clips);
const timed = timeNarration(board.timeline, timing, FPS);
const beats = animatedPlan(board, timed, FPS);

function collect(strokes) {
  const boxes = strokes.map(stroke => inkBounds(stroke, 1)).filter(Boolean);
  return {left: Math.min(...boxes.map(box => box.x)), top: Math.min(...boxes.map(box => box.y)),
    right: Math.max(...boxes.map(box => box.x + box.width)), bottom: Math.max(...boxes.map(box => box.y + box.height))};
}

function pixels(file) {
  return execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-frames:v', '1',
    '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {maxBuffer: frame.width * frame.height * 3 + 1024});
}

function ink(data, bounds) {
  const {left, top, right, bottom} = bounds;
  const box = {left: frame.width, top: frame.height, right: 0, bottom: 0};
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(frame.height, Math.ceil(bottom)); y++) {
    for (let x = Math.max(0, Math.floor(left)); x < Math.min(frame.width, Math.ceil(right)); x++) {
      const at = (y * frame.width + x) * 3;
      if (data[at] + data[at + 1] + data[at + 2] > 540) continue;
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x + 1);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y + 1);
    }
  }
  if (box.left >= box.right) throw new Error('Expected visible ink inside ' + JSON.stringify(bounds));
  return {...box, width: box.right - box.left, height: box.bottom - box.top};
}

const {boxGap: gap, compactGroupChecks, pairGaps: minimumPairGap, edgeParallelRun, stillGeometry, stillProblems, stillSemantics} = require('./scripts/still-layout.cjs');

function drawingFootprint(data, bounds) {
  const rows = [];
  for (let y = bounds.top; y < bounds.bottom; y++) {
    let left = bounds.right, right = bounds.left;
    for (let x = bounds.left; x < bounds.right; x++) {
      const at = (y * frame.width + x) * 3;
      if (data[at] + data[at + 1] + data[at + 2] <= 540) {
        left = Math.min(left, x);
        right = x;
      }
    }
    rows[y] = [left, right];
  }
  return ({x, y}) => {
    for (let row = Math.ceil(y - 3); row <= Math.floor(y + 3); row++) {
      const span = rows[row];
      if (span && span[0] <= x + 3 && span[1] >= x - 3) return true;
    }
    return false;
  };
}

function minimumClearance(data, bounds, region = {left: 0, top: 0, right: frame.width, bottom: captionBandTop}, skip, artPixels) {
  let nearest = {id: '', distance: Infinity};
  for (let y = region.top; y < region.bottom; y++) {
    for (let x = region.left; x < region.right; x++) {
      const index = (y * frame.width + x) * 3;
      if (data[index] + data[index + 1] + data[index + 2] > 540) continue;
      for (const box of bounds) {
        if (skip?.(box, x, y)) continue;
        const dx = Math.max(0, box.left - x - 1, x - box.right);
        const dy = Math.max(0, box.top - y - 1, y - box.bottom);
        const distance = Math.hypot(dx, dy);
        if (distance >= nearest.distance) continue;
        if (artPixels && !box.text && distance < 24) {
          let local = 24;
          for (let yy = Math.max(box.top, y - 23); yy < Math.min(box.bottom, y + 24); yy++) {
            for (let xx = Math.max(box.left, x - 23); xx < Math.min(box.right, x + 24); xx++) {
              const offset = (yy * frame.width + xx) * 3;
              if (artPixels[offset] + artPixels[offset + 1] + artPixels[offset + 2] <= 540) {
                local = Math.min(local, Math.hypot(x - xx, y - yy));
              }
            }
          }
          if (local < nearest.distance) nearest = {id: box.id, distance: local, point: [x, y]};
        } else nearest = {id: box.id, distance, point: [x, y]};
      }
    }
  }
  return nearest;
}

function checkSameGraph(first, second) {
  const a = pixels(first), b = pixels(second);
  const additions = Buffer.alloc(b.length, 255);
  const {left, right, top, bottom} = collect(samples.at(-1).links);
  for (let y = 0; y < captionBandTop; y++) for (let x = 0; x < frame.width; x++) {
    const at = (y * frame.width + x) * 3;
    if (a[at] === b[at] && a[at + 1] === b[at + 1] && a[at + 2] === b[at + 2]) continue;
    if (x < left - 4 || x > right + 4 || y < top - 4 || y > bottom + 4) {
      throw new Error(`The shared graph moved or changed at (${x}, ${y})`);
    }
    const wasBlank = a[at] + a[at + 1] + a[at + 2] > 540;
    if (wasBlank && b[at] - b[at + 1] < 35) b.copy(additions, at, at, at + 3);
  }
  const names = samples.at(-2).groups.flatMap(sampleStrokes).filter(stroke => /^(left|right)-name$/.test(stroke.id))
    .map(stroke => ({id: stroke.id, ...ink(a, collect([stroke]))}));
  const clearances = Object.fromEntries(names.map(name => [name.id, minimumClearance(additions, [name]).distance]));
  if (Object.values(clearances).some(clearance => clearance < 40)) throw new Error('The signpost needs 40 px from both names');
  console.log('Shared graph geometry before viewport centring; signpost clearance: ' + JSON.stringify(clearances));
  return clearances;
}

function pairs(items) {
  return items.flatMap((first, i) => items.slice(i + 1).map(second => [first, second]));
}

function measureComparison(strokes, marks, boxes, entities) {
  const strokeById = new Map(strokes.map(stroke => [stroke.id, stroke]));
  const markById = new Map([...marks, ...boxes].map(mark => [mark.id, mark]));
  const centerX = bounds => (bounds.left + bounds.right) / 2;
  const sizeDiff = (a, b) => 100 * Math.abs(a - b) / Math.max(a, b);
  const pairs = ['person', 'person-box', 'object', 'object-box', 'edge'].map(part => {
    const bounds = side => {
      const id = side + '-' + part;
      const b = markById.get(id) ?? collect([strokeById.get(id)]);
      return {...b, width: b.right - b.left, height: b.bottom - b.top};
    };
    const left = bounds('left'), right = bounds('right');
    return {part, yDiff: Math.abs(left.top - right.top),
      sizeDiff: Math.max(part === 'person-box' ? 0 : sizeDiff(left.width, right.width), sizeDiff(left.height, right.height)),
      mirrorOffset: Math.abs(centerX(left) + centerX(right) - frame.width)};
  });
  const labelBaselineDiff = ['name', 'object-name', 'edge-label'].map(part =>
    Math.abs(strokeById.get('left-' + part).mark.y - strokeById.get('right-' + part).mark.y));
  const offsets = entities.map(({labels, illustration, box}) => {
    const center = centerX(markById.get(illustration));
    return Math.max(Math.abs(centerX(markById.get(box)) - center), ...labels.map(id => Math.abs(centerX(markById.get(id)) - center)));
  });
  const fontSizes = new Set(entities.flatMap(({labels}) => labels.map(id => strokeById.get(id).mark.textSize)));
  const wraps = marks.filter(mark => mark.text).filter(({id, height}) => {
    const spec = strokeById.get(id).mark;
    return /\r|\n/.test(spec.text) || height > spec.textSize;
  }).map(({id}) => id);
  const dashes = strokeById.get('possible-identity').path.d.match(/M/g).length;
  return {
    pairs, maxYDiff: Math.max(...pairs.map(pair => pair.yDiff), ...labelBaselineDiff),
    maxSizeDiff: Math.max(...pairs.map(pair => pair.sizeDiff)), maxMirrorOffset: Math.max(...pairs.map(pair => pair.mirrorOffset)),
    maxLabelOffset: Math.max(...offsets), sameFontSize: fontSizes.size === 1, wraps, dashes,
  };
}

function spacing(sample, strokes, marks, outlines) {
  const text = marks.filter(mark => mark.text);
  const quoteIds = new Set((sample.textUnits ?? []).flat());
  const textUnits = (sample.textUnits ?? []).map(ids => {
    const words = text.filter(mark => ids.includes(mark.id));
    const left = Math.min(...words.map(word => word.left)), right = Math.max(...words.map(word => word.right));
    const top = Math.min(...words.map(word => word.top)), bottom = Math.max(...words.map(word => word.bottom));
    return {id: ids[0], left, right, top, bottom, height: Math.max(...words.map(word => word.height))};
  });
  const boxes = strokes.filter(stroke => stroke.mark?.kind === 'enclosure').map(stroke => {
    const {left, top, right, bottom} = collect([stroke]);
    return {id: stroke.id, ...ink(outlines, {left: left - 12, top: top - 12, right: right + 12, bottom: bottom + 12})};
  });
  const paddingOf = (box, mark, required) => {
    const card = boxes.find(item => item.id === box);
    const distance = minimumClearance(outlines, [mark], card).distance;
    const contained = mark.left >= card.left && mark.right <= card.right && mark.top >= card.top && mark.bottom <= card.bottom;
    return {mark: mark.id, distance, required, contained};
  };
  const padding = (sample.entities ?? []).flatMap(({box, labels}) => labels.map(name => {
    const label = text.find(item => item.id === name);
    return paddingOf(box, label, label.height / 2);
  }));
  const unitGaps = (sample.entities ?? []).map(({box, illustration, gap: required}) =>
    paddingOf(box, marks.find(mark => mark.id === illustration), required));
  const pairMarks = marks.filter(mark => /^turn-.*-(person|flask|cross)$/.test(mark.id));
  const pairIcons = pairMarks.filter(mark => !mark.id.endsWith('-cross'));
  const glyphPadding = pairMarks.map(mark => paddingOf(mark.id.slice(0, mark.id.lastIndexOf('-')), mark, sample.pairBoxPadding));
  const flag = boxes.find(box => box.id === 'identity-flag');
  const personBoxes = boxes.filter(box => box.id.endsWith('-person-box'));
  const personGaps = unitGaps.filter(item => item.mark.endsWith('-person')).map(item => item.distance);
  const middleGap = sample.comparison ? gap(...personBoxes) : null;
  const bannerGap = flag ? Math.min(...personBoxes.map(box => gap(flag, box))) : null;
  const verticalArrow = strokes.find(stroke => stroke.id === 'identity-followup');
  const middleArrowClearance = verticalArrow ? Math.min(...personBoxes.map(box => {
    const x = verticalArrow.connector.from.x;
    return Math.max(x - box.right, box.left - x) - 4;
  })) : null;
  const inlineRows = sample.compact?.rows ?? sample.sentenceRows?.flatMap(group => group.rows) ?? [];
  const boxSpacing = minimumPairGap(boxes, (a, b) => inlineRows.some(row => row.includes(a.id) && row.includes(b.id)) ? 16 :
    (a === flag && personBoxes.includes(b)) || (b === flag && personBoxes.includes(a)) ||
      (sample.comparison && personBoxes.includes(a) && personBoxes.includes(b))
      ? 40 : Math.max(a.height, b.height));
  const attached = new Set(strokes.filter(stroke => stroke.judge?.endsWith('-verb-pair')).map(stroke => stroke.id));
  const textSpacing = minimumPairGap([...text.filter(mark => !quoteIds.has(mark.id) && !attached.has(mark.id)), ...textUnits]);
  return {
    boxes,
    boxGap: boxSpacing.min, textGap: textSpacing.min,
    padding: padding.length ? Math.min(...padding.map(item => item.distance)) : null,
    unitGap: unitGaps.length ? Math.min(...unitGaps.map(item => item.distance)) : null,
    personGap: personGaps.length ? Math.min(...personGaps) : null,
    maxPersonGap: personGaps.length ? Math.max(...personGaps) : null,
    bannerGap,
    middleGap, middleArrowClearance,
    comparison: sample.comparison ? measureComparison(strokes, marks, boxes, sample.entities) : null,
    pairIconHeight: pairIcons.length ? Math.min(...pairIcons.map(icon => icon.height)) : null,
    pairPadding: glyphPadding.length ? Math.min(...glyphPadding.map(item => item.distance)) : null,
    problems: {boxes: boxSpacing.failed, text: textSpacing.failed,
      padding: [...padding, ...glyphPadding].filter(item => !item.contained || item.distance < item.required),
      unitGaps: unitGaps.filter(item => item.distance < item.required),
      pairIcons: pairMarks.filter(mark => mark.height < (mark.id.endsWith('-cross') ? 50 : 56))
        .map(({id, height}) => ({id, height}))},
  };
}

function semantics(sample, strokes, marks, composites, boxes, lines, shaft) {
  const underlines = strokes.filter(stroke => stroke.id.includes('underline')).map(stroke => collect([stroke]));
  const quoteIds = new Set((sample.textUnits ?? []).filter(ids => {
    const words = marks.filter(mark => ids.includes(mark.id));
    const left = Math.min(...words.map(mark => mark.left)), right = Math.max(...words.map(mark => mark.right));
    const bottom = Math.max(...words.map(mark => mark.bottom));
    const first = strokes.find(stroke => stroke.id === ids[0])?.mark?.text ?? '';
    const last = strokes.find(stroke => stroke.id === ids.at(-1))?.mark?.text ?? '';
    return /^[\u300C\u300E"“]/u.test(first) && /[\u300D\u300F"”]$/u.test(last) ||
      underlines.some(line => line.bottom >= bottom && line.top <= bottom + 85 && line.left < right && line.right > left);
  }).flat());
  const links = [
    ['study-person', 'study-who'], ['study-thing', 'study-what'],
    ['known-person', 'known-who'], ['known-thing', 'known-what'],
    ['find-person', 'search-who'], ['find-thing', 'search-what'],
    ['new-person', 'new-who'], ['new-thing', 'new-what'],
    ['hearst', 'hearst-name'], ['tool', 'spacy-label'],
    ...['brin', 'agichtein', 'gravano'].map(name => [name + '-drawing', name + '-label']),
  ];
  const ids = new Set(strokes.map(stroke => stroke.id));
  const declared = strokes.filter(stroke => stroke.attachment).map(stroke => stroke.attachment);
  const attachments = links.filter(([drawing, label]) => ids.has(drawing) && ids.has(label + '-outline') &&
    !declared.some(part => part.drawing === drawing))
    .map(([drawing, label]) => ({drawing, label: label + '-outline'}));
  attachments.push(...(sample.entities ?? []).map(({illustration, box}) => ({drawing: illustration, label: box})));
  attachments.push(...declared);
  const mainKinds = new Map(attachments.filter(part => !part.supporting).map(({drawing}) => [drawing,
    /person|hearst|^(brin|agichtein|gravano)-/.test(drawing) ? 'person' : 'object']));
  if (ids.has('author')) mainKinds.set('author', 'person');
  for (const stroke of strokes) if (stroke.mainSubject) mainKinds.set(stroke.id, stroke.mainSubject);
  const relationText = new Map(strokes.filter(stroke => stroke.relationFor).map(stroke => [stroke.id, stroke.relationFor]));
  for (const [label, edge] of [['study-rel', 'study-edge'], ['known-rel', 'known-edge'],
    ['left-edge-label', 'left-edge'], ['right-edge-label', 'right-edge']]) relationText.set(label, edge);
  const containers = strokes.filter(stroke => stroke.paperFor || stroke.auditContainer).map(stroke =>
    ({id: stroke.id, ...ink(lines, collect([stroke])), container: true}));
  const arrowParts = strokes.filter(stroke => stroke.connector).map(stroke => {
    const points = pathSamples(shaft(stroke));
    return {id: stroke.id, ...stroke.connector, midpoint: points[Math.floor(points.length / 2)]};
  });
  const text = marks.filter(mark => mark.text).map(mark => {
    const word = strokes.find(stroke => stroke.id === mark.id).mark.text;
    const role = mark.id === 'opening-title' ? 'title' : quoteIds.has(mark.id) ? 'source' :
      sample.compact?.text.includes(mark.id) ? 'pattern' :
      /^[\u00D7\u2713\uFF1D\uFF1F=?]+$/u.test(word) ? 'symbol' : /(?:^award-particle-|^known-pattern-(?:particle|verb)$|^rejected-pattern-(?:particle|verb)$)/.test(mark.id) ? 'pattern' : null;
    return {...mark, role, arrow: relationText.get(mark.id)};
  });
  return stillSemantics({parts: [...marks, ...composites, ...boxes.map(box => ({...box, container: true})), ...containers, ...arrowParts],
    text, attachments, subjects: [...mainKinds].map(([id, kind]) => ({id, kind}))});
}

function measure(sample, image, isolatedMarks, isolatedLines, isolatedBoxes, nonPairLines) {
  const picture = pixels(image);
  const plan = chapterLayout ? compositionFor(sample, headingShift) :
    {x: 0, y: 0, scale: 1, regions: frameRegions({headed: false})};
  const {art} = plan.regions;
  const dy = plan.y;
  const dx = plan.x;
  const safe = {left: art.x, right: art.x + art.width, bottom: art.y + art.height};
  const bodyTop = art.y, bodyHeight = art.height, safeWidth = art.width;
  const bbox = ink(picture, {left: 0, top: 0, right: frame.width, bottom: frame.height});
  const isolated = pixels(isolatedMarks);
  const strokes = [...sample.groups.flatMap(sampleStrokes), ...sample.links ?? []];
  const marks = strokes.filter(stroke =>
    stroke.mark?.kind === 'text' || stroke.mark?.kind === 'icon').map(stroke => ({
    id: stroke.id, text: stroke.mark.kind === 'text', ...ink(isolated, collect([stroke])),
  }));
  const linePixels = pixels(isolatedLines);
  const minText = Math.min(...marks.filter(mark => mark.text).map(mark => mark.height));
  const icons = marks.filter(mark => !mark.text);
  const composites = (sample.compositeIllustrations ?? []).map(id => ({
    id, ...ink(picture, collect(strokes.filter(stroke => stroke.path && !stroke.mark && stroke.id.startsWith(id + '-')))),
  }));
  const illustratedContainers = (sample.illustratedContainers ?? []).map(id => ({
    id, ...ink(pixels(isolatedBoxes), collect(strokes.filter(stroke => stroke.id === id))),
  }));
  const illustrations = [...icons, ...composites, ...illustratedContainers];
  const main = [...icons.filter(mark => sample.mainIllustrations.includes(mark.id)), ...composites];
  const supporting = icons.filter(mark => !sample.mainIllustrations.includes(mark.id));
  const illustrationWidth = illustrations.length ?
    Math.max(...illustrations.map(mark => mark.right)) - Math.min(...illustrations.map(mark => mark.left)) : 0;
  const illustrationHeight = illustrations.length ?
    Math.max(...illustrations.map(mark => mark.bottom)) - Math.min(...illustrations.map(mark => mark.top)) : 0;
  const illustrationShare = 100 * illustrationWidth * illustrationHeight / (bbox.width * bbox.height);
  const mainHeights = Object.fromEntries(main.map(mark => [mark.id, mark.height]));
  const tallestSupporting = Math.max(0, ...supporting.map(mark => mark.height));
  const arrowShaft = stroke => stroke.arrowShaft ?? stroke.path.d.match(/^M[^LQ]+[LQ][^L]+/)?.[0];
  const relationArrows = strokes.filter(stroke => stroke.connector);
  const relationLengths = Object.fromEntries(relationArrows.map(stroke => [stroke.id, getLength(arrowShaft(stroke))]));
  const regularMarks = nonPairLines ? marks.filter(mark => !mark.id.startsWith('turn-')) : marks;
  const connectorPixels = nonPairLines ? pixels(nonPairLines) : null;
  const pairClearance = nonPairLines ? marks.filter(mark => mark.id.startsWith('turn-')).map(mark => {
    const box = strokes.find(stroke => stroke.id === mark.id.slice(0, mark.id.lastIndexOf('-'))).mark;
    const l = box.x - box.w / 2, r = box.x + box.w / 2;
    const t = box.y - box.h / 2, b = box.y + box.h / 2;
    // The connectors terminate on these borders. Their ink caps share the reduced box inset.
    const boundTip = (_, x, y) => x >= l - 20 && x <= r + 20 && y >= t - 20 && y <= b + 20 &&
      Math.min(x - l, r - x, y - t, b - y) <= 5;
    return minimumClearance(connectorPixels, [mark], undefined, boundTip);
  }) : [];
  const attachedArrows = new Map(strokes.filter(stroke => stroke.arrowTargets).map(stroke =>
    [stroke.arrowTargets[0], {tip: stroke.connector.to, shaft: pathSamples(stroke.arrowShaft)}]));
  const contactStrokes = strokes.filter(stroke => stroke.boundDrawings).map(stroke => {
    const points = pathSamples(stroke.path.d);
    const ends = stroke.connector ? [stroke.connector.from, stroke.connector.to] : [points[0], points.at(-1)];
    return {ids: stroke.boundDrawings, ends};
  });
  const byId = new Map(strokes.map(stroke => [stroke.id, stroke]));
  const judgments = marks.filter(mark => /^(?:[×✓？?]|[=＝][？?])$/u.test(byId.get(mark.id).mark.text ?? '') ||
    /^turn-.*-cross$/.test(mark.id)).map(({id}) => {
    const target = byId.get(id).judge ?? sample.containment?.find(([, part]) => part === id)?.[0];
    const path = byId.get(target)?.path?.d;
    return {id, target, points: path ? pathSamples(path) : []};
  });
  const judgmentLeaders = new Map(judgments.filter(({points}) => points.length)
    .map(({id, points}) => [id, points]));
  const atAttachment = (mark, x, y) => {
    const arrow = attachedArrows.get(mark.id);
    if (judgmentLeaders.get(mark.id)?.some(p => Math.hypot(p.x - x, p.y - y) <= 6)) return true;
    // An attached arrowhead extends 30 px from its tip, plus port and pen clearance.
    if (contactStrokes.some(stroke => stroke.ids.includes(mark.id) &&
      stroke.ends.some(point => Math.hypot(x - point.x, y - point.y) <= 38))) return true;
    if (sample.comparison && /^(left|right)-person$/.test(mark.id) && Math.abs(y - 510) <= 5 &&
        ((x >= 760 && x <= 798) || (x >= 1122 && x <= 1160))) return true;
    return arrow && (Math.hypot(x - arrow.tip.x, y - arrow.tip.y) <= 28 ||
      arrow.shaft.some(point => Math.hypot(x - point.x, y - point.y) <= 8));
  };
  const distances = [minimumClearance(linePixels, regularMarks, undefined, atAttachment, isolated), ...pairClearance, ...icons.map(icon =>
    minimumClearance(isolated, marks.filter(mark => mark !== icon), icon))];
  const nearest = distances.reduce((a, b) => a.distance <= b.distance ? a : b);
  const clearance = nearest.distance;
  const boxes = sample.groups.map(group => ink(picture, collect(sampleStrokes(group))));
  const between = Math.min(...pairs(boxes).map(([a, b]) => gap(a, b)));
  const {boxes: labelBoxes, ...measuredSpacing} = spacing(sample, strokes, marks, pixels(isolatedBoxes));
  const audit = semantics(sample, strokes, marks, composites, labelBoxes, linePixels, arrowShaft);
  const papers = strokes.filter(stroke => stroke.paperFor)
    .map(stroke => ({id: stroke.id, kind: 'paper', ...ink(linePixels, collect(strokes.filter(part =>
      part === stroke || part.id === stroke.paperFor + '-fold')))}));
  const geometry = stillGeometry({
    parts: [
      ...icons.map(part => ({...part, kind: strokes.find(stroke => stroke.id === part.id)?.mainSubject,
        crosses: drawingFootprint(isolated, part)})),
      ...composites.map(part => ({...part, crosses: drawingFootprint(linePixels, part)})),
      ...labelBoxes, ...papers,
    ],
    arrows: relationArrows.map(stroke => ({id: stroke.id, points: pathSamples(arrowShaft(stroke)),
      paint: pathSamples(stroke.path.d), targets: stroke.arrowTargets, facing: stroke.facing})),
    neighbouringGroups: sample.id === 'bootstrap-patterns-caption-6' ? [
      ['brin-drawing', 'brin-label-outline', 'dipre-paper-sheet'],
      ['agichtein-drawing', 'agichtein-label-outline', 'snowball-paper-sheet', 'gravano-drawing', 'gravano-label-outline'],
    ] : [],
    levels: sample.treeLevels, containment: sample.containment,
  });
  Object.assign(measuredSpacing.problems, audit.problems, geometry.problems);
  const phrases = (sample.textUnits ?? []).filter(text => !sample.sentenceRows || !text.some(id => id.startsWith('award-particle-')))
    .map(text => ({rows: [text], text}));
  const compact = compactGroupChecks({
    groups: sample.compact ? [sample.compact] : [...phrases, ...(sample.sentenceRows ?? [])],
    parts: [...marks, ...labelBoxes, ...composites], judgments,
  });
  Object.assign(measuredSpacing.problems, compact.problems);
  const inside = Math.max(...sample.groups.flatMap(group => {
    const items = group.items.map(collect);
    return items.length === 1 ? [0] : items.map((item, i) =>
      Math.min(...items.filter((_, j) => j !== i).map(other => gap(item, other))));
  }));
  const metrics = {
    bbox: [bbox.left + dx, bbox.top + dy, bbox.width, bbox.height],
    layoutShape: sample.layoutShape, art, placement: {x: plan.x, y: dy, scale: plan.scale},
    margins: [bbox.left + dx, bbox.top + dy, frame.width - bbox.right - dx, frame.height - bbox.bottom - dy],
    captionGap: captionBandTop - bbox.bottom - dy,
    fill: [100 * bbox.width / safeWidth, 100 * bbox.height / bodyHeight],
    offset: [(bbox.left + bbox.right + 2 * dx - safe.left - safe.right) / 2, (bbox.top + bbox.bottom + 2 * dy - bodyTop - safe.bottom) / 2],
    minText, mainHeights, illustrationShare, tallestSupporting, clearance,
    edgeRun: edgeParallelRun(relationArrows.map(stroke => pathSamples(arrowShaft(stroke))), bbox), relationLengths,
    ...measuredSpacing, partGap: geometry.partGap, paperGap: geometry.paperGap, treeGaps: geometry.treeGaps,
    rowGaps: compact.rowGaps, relatedGaps: compact.relatedGaps, markGaps: compact.markGaps,
    nearest: nearest.id, nearestPoint: nearest.point,
    labelAttachments: audit.labelAttachments, mainSubjects: audit.mainSubjects,
    textBounds: marks.filter(mark => mark.text).map(({id, left, top, right, bottom}) =>
      ({id, left: left + dx, top: top + dy, right: right + dx, bottom: bottom + dy})),
    inside, between, ratios: boxes.map(box => Math.max(box.width / box.height, box.height / box.width)),
  };
  console.log(sample.title, JSON.stringify(metrics));
  const comparison = metrics.comparison;
  const balance = require('./scripts/still-layout.cjs').artBalance(art,
    {x: bbox.left + dx, y: bbox.top + dy, width: bbox.width, height: bbox.height});
  metrics.balance = balance;
  const failures = stillProblems({...metrics, clipped: bbox.left + dx < safe.left || bbox.right + dx > safe.right ||
    bbox.top + dy < bodyTop || bbox.bottom + dy > safe.bottom - frame.artCaptionClearance,
    centre: [metrics.offset[0] / safeWidth, metrics.offset[1] / bodyHeight],
    supportingHeight: tallestSupporting, bodyHeight: 48, relation: sample.relation, shape: sample.shape,
  }, {comparison: !!comparison, centreLimit: comparison ? .08 : .05,
    maxWidth: sample.id === 'bootstrap-patterns-caption-6' ? 95 : undefined,
    // Interpret the approved chapter's upper ink budget in pixels when caption space grows.
    maxHeight: Math.max(80, 80 * (976 - bodyTop) / bodyHeight)});
  if (inside * 2 > between) failures.push('items in a group are too far apart');
  if (chapterLayout && !balance.pass) failures.push('body ink is off-centre in the art area');
  if (illustrationShare < (sample.minimumIllustrationShare ?? 0)) failures.push('illustration share too small');
  const tightArrow = metrics.middleArrowClearance !== null && metrics.middleArrowClearance < 40;
  if (comparison && (comparison.dashes < 6 || metrics.maxPersonGap > 32 || metrics.middleGap < 120 || tightArrow)) {
    failures.push('comparison dashes or name-box gap');
  }
  const boxesForHeads = strokes.filter(stroke => stroke.mark?.kind === 'enclosure').map(({mark}) => {
    const {x, y, w, h} = mark;
    return {left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2};
  });
  for (const arrow of relationArrows) {
    if (!arrow.head && !arrow.headless) failures.push(arrow.id + ': missing arrowhead geometry');
  }
  const arrowheads = relationArrows.filter(stroke => stroke.head).map(stroke => {
    const {tip, left, right} = stroke.head;
    const project = ({x, y}) => ({x: x * plan.scale + dx, y: y * plan.scale + dy});
    const head = {tip: project(tip), left: project(left), right: project(right)};
    return {id: stroke.id, ...head, ...arrowheadMetrics(stroke.head, rgbInk(picture, frame.width), boxesForHeads)};
  });
  for (const head of arrowheads) if (!head.pass) failures.push(head.id + ': malformed or occluded arrowhead');
  for (const stroke of strokes.filter(stroke => stroke.closedOutline)) {
    if (!/Z\s*$/i.test(stroke.outlinePath ?? '')) failures.push(stroke.id + ': outline is open');
  }
  const invalid = failures.length > 0;
  return {...metrics, arrowheads, invalid, failures};
}

const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const fmt = (n, digits = 1) => n.toFixed(digits);
const jpeg = file => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=960:540',
  '-c:v', 'mjpeg', '-f', 'image2pipe', '-']).toString('base64');

function sampleTextContrast() {
  const {entityPalette, sourceHighlightColor, sourceHighlightOpacity} = require('./src/videos/whiteboard/board/entityPalette');
  const {boardInk, boardAccent} = require('./src/videos/whiteboard/board/teachingDrawingParts');
  const {caption} = require('./src/videos/whiteboard/board/presentation-layout.json');
  const rgb = hex => hex.slice(1).match(/../g).map(channel => parseInt(channel, 16));
  const luminance = channels => channels.map(value => value / 255)
    .map(srgb => srgb <= .04045 ? srgb / 12.92 : ((srgb + .055) / 1.055) ** 2.4)
    .reduce((total, value, i) => total + value * [.2126, .7152, .0722][i], 0);
  const contrast = (foreground, background) => {
    const [dark, light] = [luminance(rgb(foreground)), luminance(background)].sort((a, b) => a - b);
    return (light + .05) / (dark + .05);
  };
  const board = rgb('#fffef8');
  const inUse = [...new Set(Object.values(entityPalette))];
  return Math.min(contrast('#ffffff', rgb(caption.background)),
    ...[boardInk, boardAccent, ...inUse].map(color => contrast(color, board)),
    ...Object.keys(entityPalette).map(kind => contrast(boardInk, rgb(sourceHighlightColor(kind)).map((channel, i) =>
      Math.round(channel * sourceHighlightOpacity + board[i] * (1 - sourceHighlightOpacity))))));
}

const {labelKinds, sourceKinds} = require('./src/chapterTwoCaptionDesigns');
const {entityPalette, sourceHighlightColor, sourceHighlightOpacity} = require('./src/videos/whiteboard/board/entityPalette');
const {boardAccent} = require('./src/videos/whiteboard/board/teachingDrawingParts');
const {createElement} = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const svgOf = stroke => renderToStaticMarkup(createElement('svg', null, stroke.draw(1)));
const matchesPaint = (svg, color) => svg.includes('stroke="' + color + '"') || svg.includes('fill="' + color + '"');

function auditViewColor(sample) {
  const strokes = [...sample.groups.flatMap(sampleStrokes), ...sample.links ?? []];
  const expectedEdges = new Map([
    ['research-at', 'place'], ['research-studied', 'thing'], ['known-edge', 'thing'], ['known-rel', 'thing'],
    ['new-edge', 'thing'], ['left-edge', 'thing'], ['right-edge', 'award'], ['found-pick-0', 'person'], ['found-pick-1', 'thing'],
  ]);
  const redFocus = new Map([
    ['bootstrap-patterns-caption-7', ['wrong-pattern']],
    ['where-patterns-stop-caption-1', ['award-particle-5']],
    ['where-patterns-stop-caption-3', ['possible-identity', 'identity-question']],
  ]);
  const failures = [];
  const highlights = sample.highlights ?? [];
  let typed = 0;
  for (const stroke of strokes) {
    const svg = svgOf(stroke);
    const text = stroke.mark?.text;
    const material = stroke.mark?.material || stroke.id.startsWith('award-word-');
    const kind = !material && (labelKinds.get(text) ?? (/^\d{4}\u5e74$/.test(text) ? 'year' : undefined));
    const edge = expectedEdges.get(stroke.id.replace(/-label$/, ''));
    const glyph = /^turn-.*-person$/.test(stroke.id) ? 'person' : /^turn-.*-flask$/.test(stroke.id) ? 'thing' : undefined;
    const expected = kind || edge || glyph;
    if (expected) {
      typed++;
      if (!matchesPaint(svg, entityPalette[expected])) failures.push(stroke.id + ': incorrect entity ink');
    }
    if (kind) {
      const box = strokes.find(candidate => candidate.mark?.kind === 'enclosure' &&
        (stroke.id.replace(/-(text|label)$/, '') === candidate.id ||
        stroke.id.replace(/-text$/, '-outline') === candidate.id ||
        stroke.id.replace(/-name$/, '-box') === candidate.id ||
        stroke.id.replace(/-name$/, '-person-box') === candidate.id));
      if (box && !matchesPaint(svgOf(box), entityPalette[kind])) failures.push(box.id + ': incorrect box ink');
    }
    if (material) {
      const required = [...sourceKinds].filter(([term]) => text?.includes(term)).map(([, kind]) => kind).sort();
      const actual = highlights.filter(highlight => highlight.word === stroke.id).map(highlight => highlight.kind).sort();
      if (required.join() !== actual.join()) failures.push(stroke.id + ': missing source highlight');
    }
    if (matchesPaint(svg, boardAccent) && !stroke.judge && !redFocus.get(sample.id)?.includes(stroke.id)) {
      failures.push(stroke.id + ': red ink outside the judgment or focus');
    }
  }
  for (const highlight of highlights) {
    const svg = svgOf(highlight);
    if (!matchesPaint(svg, sourceHighlightColor(highlight.kind)) || !svg.includes('opacity="' + sourceHighlightOpacity + '"')) {
      failures.push(highlight.id + ': incorrect source highlight paint');
    }
  }
  const contrast = sampleTextContrast();
  if (contrast < 4.5) failures.push('Text contrast below 4.5:1');
  return {typed, highlights: highlights.length, contrast, failures};
}

async function saveColorSample(panels, report) {
  const baseline = JSON.parse(await readFile(join(review, 'ch2-approval-evidence.json'), 'utf8'));
  const every = test => report.every(test);
  verifyApprovals(new URL('./approved.json', import.meta.url), {...baseline,
    headings: every(view => !!view.headingBounds),
    captionStyle: every(view => !captionProblems(view.captionMetrics).length),
    relationShape: every(view => !!view.layoutShape && !view.invalid),
    centering: every(view => view.balance.pass),
    mirrored: every(view => view.layoutShape !== 'comparison' || !!view.comparison),
    entities: every(view => !view.problems.detachedLabels.length && !view.problems.freeText.length),
    arrows: every(view => !view.problems.facingPorts.length && !view.problems.arrowObstructions.length),
    spacing: every(view => !view.problems.neighbouringGroups.length && !view.problems.partClearance.length && !view.invalid),
    entityColors: every(view => !view.color?.failures.length),
    arrowheads: every(view => view.arrowheads.every(head => head.pass)),
    reviewChapterPages: reviewChapterPages(await readFile(join(review, 'index.html'), 'utf8'), story.chapters.length),
  }, 'proof');
  const images = join(review, base);
  await mkdir(images, {recursive: true});
  const reference = 'ch1-reference.png';
  // Both the source highlights and the typed graph are visible at this point in the example.
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-ss', '67.18', '-i', join(project, 'out/video/ch1.mp4'),
    '-frames:v', '1', join(images, reference)]);
  for (const {id} of report) for (const side of ['before', 'after']) {
    const name = id + '-' + side + '.png';
    await rename(join(scratch, name), join(images, name));
  }
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Chapter 2 color sample</title>
<style>
body{margin:0;background:#f4f5f2;color:#24343a;font:16px/1.5 system-ui}
main{max-width:1440px;padding:24px;margin:auto}h1{margin:0}h2{font-size:1.15rem;margin:1.5rem 0 .6rem}
.pair{display:grid;grid-template-columns:repeat(2,minmax(320px,1fr));gap:16px;overflow-x:auto}
figure{margin:0}figcaption{padding-bottom:4px;font-weight:600}img{display:block;width:100%;height:auto}
.reference{width:min(100%,720px)}a{display:block}
</style>
<main><h1>Chapter 2 color sample</h1>
<p>Chapter 1’s palette identifies people, places, things and awards. Arrows take the color of the entity they point to.</p>
<section><h2>Chapter 1 reference</h2><figure class="reference"><a href="${base}/${reference}">
<img src="${base}/${reference}" width="1920" height="1080" alt="Chapter 1 board with color-coded entities and arrows">
</a></figure></section>
${panels.join('\n')}</main></html>`;
  await writeFile(join(review, base + '-checks.json'), JSON.stringify({textContrast: sampleTextContrast(), stills: report}, null, 2) + '\n');
  await writeFile(join(review, base + '.html'), html);
}

const entryFolder = await mkdtemp(join(project, 'src/.compose-sample-'));
await mkdir(review, {recursive: true});
const scratch = await mkdtemp(join(review, '.compose-sample-'));
let serveUrl;
let browser;
try {
  const entryPoint = join(entryFolder, 'index.ts');
  await writeFile(entryPoint, "import {registerRoot} from 'remotion';\nimport {SampleRoot} from '../chapterTwoCompositionSample';\nregisterRoot(SampleRoot);\n");
  serveUrl = await bundle({entryPoint});
  browser = await openBrowser('chrome', {browserExecutable: process.env.WHITEBOARD_CHROME || null});
  const renderer = {serveUrl, puppeteerInstance: browser};
  const panels = [];
  const report = [];
  const beforeFolder = join(review, base + '-before');
  if (chapterLayout && !colorSample) await mkdir(beforeFolder, {recursive: true});
  const invalid = [];
  const graphFrames = [];
  const eraserFrames = [];
  let title;
  let headingReference;
  const captionReference = join(review, 'ch1-caption-frame-330.png');
  if (colorSample) {
    headingReference = headingMetrics(presentationPixels(pixels(captionReference)).heading);
    if (!headingReference) throw new Error('Chapter 1 reference frame must show its heading');
    if (sampleTextContrast() < 4.5) throw new Error('Sample text contrast is below 4.5:1');
  }
  if (chapterLayout && !auditIds && !colorSample) {
    if (!await access(captionReference).then(() => true, () => false)) {
      execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', join(review, '../video/ch1.mp4'),
        '-vf', 'select=eq(n\\,330)', '-frames:v', '1', captionReference]);
    }
    title = join(scratch, 'title-card.png');
    const openingCaption = narrationLines(story, chapter)[0].text;
    const probe = (sample, caption, progress, headingProgress = progress) =>
      ({sample, caption, progress, headingProgress, headingShift});
    const eraseProof = [1, chapterSamples.length - 2].flatMap(sample =>
      [0, .23, .5, .77, 1].map(erase => ({...probe(sample, '', 1), erase})));
    const inputProps = {pictures: [probe(-1, openingCaption, 1), probe(-1, '', 0), probe(-1, '', .18),
      probe(1, '', 0), probe(1, '', .12, 1), ...eraseProof]};
    const composition = await selectComposition({...renderer, id: 'chapter-two-approved', inputProps});
    const files = ['title-card.png', 'title-start.png', 'title-pen.png', 'scene-start.png', 'scene-pen.png'];
    for (let i = 0; i < eraseProof.length; i++) eraserFrames.push('erase-' + (i + 1) + '.png');
    files.push(...eraserFrames);
    for (const [frame, file] of files.entries()) await renderStill({...renderer, composition, inputProps,
      frame, output: join(scratch, file), imageFormat: 'png'});
    const titlePixels = presentationPixels(pixels(title));
    const opening = {number: titleCard.opening.number, title: titleCard.opening.title};
    const failures = [...presentationProblems({opening: titlePixels.body && opening, expectedOpening: opening,
      start: presentationPixels(pixels(join(scratch, 'title-start.png'))),
      drawing: presentationPixels(pixels(join(scratch, 'title-pen.png')))}),
    ...presentationProblems({start: presentationPixels(pixels(join(scratch, 'scene-start.png')), headingShift),
      drawing: presentationPixels(pixels(join(scratch, 'scene-pen.png')), headingShift), expectedHeading: true,
      still: presentationPixels(pixels(join(scratch, 'scene-pen.png')), headingShift), headingShift})];
    if (failures.length) throw new Error(failures.join('\n'));
    if ([1, 2, 3, 6, 7, 8].some(i => eraserPixels(pixels(join(scratch, eraserFrames[i]))) < 20)) {
      throw new Error('The outlined eraser is absent during its sweep');
    }
    const referencePixels = pixels(captionReference);
    headingReference = headingMetrics(presentationPixels(referencePixels).heading);
    if (!headingReference) throw new Error('Chapter 1 reference frame must show its heading');
    headingReference.top += headingShift;
    const titleInfo = {opening, headingBottom: headingBottom + headingShift, headingReference,
      blankTitle: 'title-start.png', drawingTitle: 'title-pen.png', blankScene: 'scene-start.png', drawingScene: 'scene-pen.png'};
    await writeFile(join(scratch, 'presentation-checks.json'), JSON.stringify(titleInfo, null, 2) + '\n');
    panels.push(`<section><h2 lang="ja">${escape(opening.number + ' ' + opening.title)}</h2>
      <figure><img src="data:image/jpeg;base64,${jpeg(title)}" alt="${escape(opening.title)}" width="960" height="540"></figure></section>`);
  }
  const views = colorSample ? chapterColorSamples : chapterLayout ? chapterSamples : samples;
  for (const [index, sample] of views.entries()) {
    if (auditOnly && auditIds && !auditIds.includes(sample.id)) continue;
    const beat = beats.find(beat => sample.id === 'whole-captioned' ? beat.whole : beat.line === sample.id && !beat.whole);
    const caption = sample.id === 'opening' ? narrationLines(story, chapter)[0].text
      : continuousCaption(beat.end - 1, timed.cues, timing, FPS);
    const before = join(scratch, sample.id + '-before.png');
    const after = join(scratch, sample.id + '-after.png');
    const marks = join(scratch, sample.id + '-marks.png');
    const lines = join(scratch, sample.id + '-lines.png');
    const boxes = join(scratch, sample.id + '-boxes.png');
    const body = join(scratch, sample.id + '-body.png');
    const savedBefore = chapterLayout ? join(beforeFolder, sample.id + '.png') : join(review, base, sample.id + '-before.png');
    const oldFrame = join(review, 'ch2-storyboard', sample.id + '.png');
    const hasBefore = await access(savedBefore).then(() => true, () => false);
    if (chapterLayout && !hasBefore && !colorSample) await copyFile(oldFrame, savedBefore);
    await copyFile(!colorSample && (chapterLayout || hasBefore) ? savedBefore : oldFrame, before);
    const nonPairLines = sample.pairBoxPadding ? join(scratch, sample.id + '-non-pair-lines.png') : null;
    const layers = [[after, 'all'], [body, 'body'], [marks, 'marks'], [lines, 'lines'], [boxes, 'boxes']];
    if (nonPairLines) layers.push([nonPairLines, 'non-pair-lines']);
    for (const [output, layer] of layers) {
      const inputProps = {caption, layer, chapterLayout, headingShift, colorSample};
      const id = colorSample ? 'chapter-two-color-sample' : chapterLayout ? 'chapter-two-caption-designs' : 'chapter-two-composition-sample';
      const composition = await selectComposition({...renderer, id, inputProps});
      await renderStill({...renderer, composition, inputProps, frame: index, output, imageFormat: 'png'});
    }
    const m = measure(sample, body, marks, lines, boxes, nonPairLines);
    if (sample.heading) {
      const chrome = presentationPixels(pixels(after), headingShift);
      m.failures.push(...presentationProblems({expectedHeading: sample.heading, headingReference, still: chrome, headingShift}));
      m.heading = sample.heading;
      m.headingBounds = chrome.heading;
      m.invalid = m.failures.length > 0;
    }
    if (chapterLayout) {
      m.captionMetrics = captionMetrics(pixels(after), caption);
      m.failures.push(...captionProblems(m.captionMetrics));
      m.invalid = m.failures.length > 0;
    }
    if (chapterLayout) {
      m.color = auditViewColor(sample);
      m.failures.push(...m.color.failures);
      m.invalid = m.failures.length > 0;
    }
    report.push({id: sample.id, title: sample.title, caption,
      timeSeconds: sample.id === 'opening' ? 0 : (beat.end - 1) / FPS, ...m});
    if (sample.comparison) graphFrames.push(body);
    const signpost = graphFrames.length === 2 && sample.comparison ? checkSameGraph(...graphFrames) : undefined;
    if (m.invalid) invalid.push(sample.title);
    if (colorSample) {
      const figures = ['before', 'after'].map(side => {
        const file = `${base}/${sample.id}-${side}.png`;
        return `<figure><figcaption>${side === 'before' ? 'Current' : 'Chapter 1 palette'}</figcaption>
        <a href="${file}"><img src="${file}" width="1920" height="1080" loading="lazy" alt="${escape(sample.title + ' ' + side)}"></a></figure>`;
      });
      panels.push(`<section><h2 lang="ja">${escape(sample.title)}</h2><div class="pair">${figures.join('')}</div></section>`);
      continue;
    }
    const heights = sample.pairBoxPadding
      ? ['person', 'flask', 'cross'].map(part => {
        const heights = Object.entries(m.mainHeights).filter(([id]) => id.endsWith('-' + part)).map(([, height]) => height);
        const min = Math.min(...heights), max = Math.max(...heights);
        return `${part} ${min === max ? min : min + '–' + max} px`;
      })
      : Object.entries(m.mainHeights).map(([id, height]) => `${id} ${height} px`);
    const panel = (view, file, detail) => `<figure><a href="${chapterLayout ? `${base}${view === 'before' ? '-before' : ''}/${sample.id}.png` : `${base}/${sample.id}-${view}.png`}"><img
      src="data:image/jpeg;base64,${jpeg(file)}" alt="${escape(sample.title)} ${view}" width="960" height="540"></a>
      <figcaption><strong>${view === 'before' ? 'Before' : 'After'}</strong>${detail}</figcaption></figure>`;
    panels.push(`<section><h2 lang="ja">${escape(sample.title)}</h2><div class="pair">
      ${chapterLayout ? '' : panel('before', before, '')}
      ${panel('after', after, `<p lang="ja">${escape(caption)}</p><p>${escape(m.failures.join(', ') || 'Checks passed')}</p><dl>
        <dt>Ink bounds</dt><dd>${m.bbox[2]} × ${m.bbox[3]} px at (${m.bbox[0]}, ${m.bbox[1]})</dd>
        <dt>Fill</dt><dd>${fmt(m.fill[0])}% wide × ${fmt(m.fill[1])}% high</dd>
        <dt>Center offset</dt><dd>${m.offset[0]} px horizontal, ${m.offset[1]} px vertical</dd>
        <dt>Margins</dt><dd>${m.margins.join(' / ')} px (left, top, right, bottom)</dd>
        <dt>Space above caption</dt><dd>${m.captionGap} px</dd>
        <dt>Smallest text ink</dt><dd>${m.minText} px</dd>
        ${heights.length ? `<dt>Main subject heights</dt><dd>${heights.join(' / ')}</dd>` : ''}
        <dt>Illustration area</dt><dd>${fmt(m.illustrationShare)}% of content bounds</dd>
        <dt>Min. line clearance</dt><dd>${fmt(m.clearance)} px</dd>
        <dt>Edge-parallel run</dt><dd>${fmt(m.edgeRun)} px (150 px limit)</dd>
        ${Object.keys(m.relationLengths).length ? `<dt>Relation arrows</dt><dd>${Object.values(m.relationLengths).map(length => fmt(length) + ' px').join(' / ')}</dd>` : ''}
        <dt>Min. box gap</dt><dd>${m.boxGap === null ? '—' : fmt(m.boxGap)} px</dd>
        <dt>Min. clearance between parts</dt><dd>${m.partGap === null ? '—' : fmt(m.partGap) + ' px'}</dd>
        ${m.rowGaps.length ? `<dt>Max. phrase gap</dt><dd>${fmt(Math.max(...m.rowGaps.map(gap => gap.ratio)), 2)} text heights</dd>` : ''}
        ${m.relatedGaps.length ? `<dt>Max. related row gap</dt><dd>${fmt(Math.max(...m.relatedGaps.map(gap => gap.ratio)), 2)} text heights</dd>` : ''}
        ${m.markGaps.length ? `<dt>Max. judgment-mark distance</dt><dd>${fmt(Math.max(...m.markGaps.map(gap => gap.distance)))} px</dd>` : ''}
        ${m.treeGaps.length ? `<dt>Vertical gaps between tree levels</dt><dd>${m.treeGaps.map(gap => gap + ' px').join(' / ')}</dd>` : ''}
        <dt>Min. text gap</dt><dd>${m.textGap === null ? 'One label' : fmt(m.textGap) + ' px'}</dd>
        ${m.padding === null ? '' : `<dt>Min. entity padding</dt><dd>${fmt(m.padding)} px</dd>`}
        ${m.unitGap === null ? '' : `<dt>Min. art-to-own-label gap</dt><dd>${fmt(m.unitGap)} px</dd>`}
        ${m.personGap === null ? '' : `<dt>Min. bust-to-name gap</dt><dd>${fmt(m.personGap)} px</dd>`}
        ${m.bannerGap === null ? '' : `<dt>Banner to name boxes</dt><dd>${fmt(m.bannerGap)} px</dd>`}
        ${m.middleGap === null ? '' : `<dt>Gap between name boxes</dt><dd>${fmt(m.middleGap)} px</dd>`}
        ${m.middleArrowClearance === null ? '' : `<dt>Signpost arrow to name boxes</dt><dd>${fmt(m.middleArrowClearance)} px</dd>`}
        ${m.comparison ? `<dt>Comparison alignment</dt><dd>Y difference ${fmt(m.comparison.maxYDiff)} px, size difference ${fmt(m.comparison.maxSizeDiff, 2)}%, mirror offset ${fmt(m.comparison.maxMirrorOffset)} px</dd>
        <dt>Label alignment</dt><dd>Max. label offset ${fmt(m.comparison.maxLabelOffset)} px, one font size, ${m.comparison.wraps.length} wrapped labels</dd>
        <dt>Identity dashes</dt><dd>${m.comparison.dashes}</dd>` : ''}
        ${m.pairIconHeight === null ? '' : `<dt>Smallest pair icon</dt><dd>${m.pairIconHeight} px</dd>
        <dt>Min. pair glyph padding</dt><dd>${fmt(m.pairPadding)} px</dd>`}
        ${signpost ? `<dt>Signpost to names</dt><dd>${Object.values(signpost).map(distance => fmt(distance) + ' px').join(' / ')}</dd>` : ''}
        <dt>Inside / between groups</dt><dd>${fmt(m.inside)} / ${Number.isFinite(m.between) ? fmt(m.between) : '—'} px</dd>
        <dt>Group proportions</dt><dd>${m.ratios.map(r => fmt(r, 2) + ':1').join(' / ')}</dd>
      </dl>`)}
    </div>${chapterLayout ? `<details><summary>Before</summary>${panel('before', before, '')}</details>` : ''}</section>`);
  }
  if (colorSample) {
    if (invalid.length) {
      await writeFile(join(review, base + '-failed-checks.json'), JSON.stringify(report, null, 2) + '\n');
      throw new Error('Color sample failed still checks: ' + invalid.join(', '));
    }
    await saveColorSample(panels, report);
  } else if (auditOnly) {
    await writeFile(join(review, base + (auditIds ? '-audit-selection' : '-audit-baseline') + '.json'), JSON.stringify(report, null, 2) + '\n');
    process.exitCode = invalid.length ? 1 : 0;
  } else {
  if (invalid.length) {
    await writeFile(join(review, base + '-failed-checks.json'), JSON.stringify(report, null, 2) + '\n');
    throw new Error('Outside the requested layout limits: ' + invalid.join(', '));
  }
  const chapterNumber = story.chapters.indexOf(chapter) + 1;
  const contactName = `ch${chapterNumber}-contact.png`;
  if (chapterLayout) {
    requireCompositionReview(chapterSamples.map(({id}) => id), report);
    await makeContactSheet([title, ...chapterSamples.map(({id}) => join(scratch, id + '-after.png'))],
      scratch, join(scratch, contactName));
    const {countedItemsProblems} = require('./scripts/still-layout.cjs');
    const strokesOf = sample => [...sample.groups.flatMap(sampleStrokes), ...sample.links ?? []];
    const overviewStrokes = chapterSamples.at(-1).groups.flatMap(sampleStrokes);
    const count = strokesOf(chapterSamples.find(view => view.id === 'read-by-pattern-caption-1'));
    const wordsOf = strokes => strokes.flatMap(stroke => stroke.mark?.text ? [stroke.mark.text] : []);
    const comparisons = chapterSamples.filter(view => view.comparison).flatMap(strokesOf);
    const {getPointAtLength} = require('@remotion/paths');
    const {Trace} = require('./src/videos/whiteboard/kit');
    const {PresentationMarker} = require('./src/videos/whiteboard/kit');
    const {createElement} = require('react');
    const {renderToStaticMarkup} = require('react-dom/server');
    const path = 'M200 440 C200 180 640 180 640 440';
    const progress = Array.from({length: 29}, (_, i) => (i + .5) / 30);
    const expected = progress.map(p => getPointAtLength(path, getLength(path) * p));
    const points = progress.map(p => {
      const html = renderToStaticMarkup(createElement(PresentationMarker.Provider, {value: true},
        createElement(Trace, {d: path, p, tip: true})));
      const match = html.match(/data-marker-tip="" transform="translate\(([^ ]+) ([^ ]+)\)/);
      if (!match) throw new Error('The rendered marker has no tip position');
      return {x: Number(match[1]), y: Number(match[2])};
    });
    const every = fn => report.every(fn);
    const style = require('./src/videos/whiteboard/board/presentation-layout.json').caption;
    const evidence = {
      titleCard: !!title,
      headings: every(view => !view.heading || !!view.headingBounds),
      pen: !penPathProblems(points, expected).length,
      emptyStart: ['title-start.png', 'scene-start.png'].every(name =>
        !presentationPixels(pixels(join(scratch, name)), headingShift).body),
      eraserProof: eraserFrames.length === 10,
      overviewEnclosures: overviewStrokes.at(-1)?.id === 'overview-shape' &&
        chapterSamples.slice(0, -1).every(view => !strokesOf(view).some(stroke => stroke.id === 'overview-shape')),
      captionStyle: style.glyphHeight === 33 && style.background === '#68747c' && every(view => !captionProblems(view.captionMetrics).length),
      captionSpeech: narrationLines(story, chapter).every(line => !line.caption || line.caption === line.text),
      relationShape: every(view => !!view.layoutShape && !view.invalid),
      centering: every(view => view.balance.pass),
      mirrored: report.filter(view => view.layoutShape === 'comparison').every(view => !!view.comparison),
      entities: every(view => !view.problems.detachedLabels.length && !view.problems.freeText.length),
      arrows: every(view => !view.problems.facingPorts.length && !view.problems.arrowObstructions.length),
      spacing: every(view => !view.problems.neighbouringGroups.length && !view.problems.partClearance.length && !view.invalid),
    entityColors: every(view => !view.color?.failures.length),
    arrowheads: every(view => view.arrowheads.every(head => head.pass)),
    reviewChapterPages: reviewChapterPages(await readFile(join(review, 'index.html'), 'utf8'), story.chapters.length),
      assetOrigins: ['Open Peeps', 'Tabler'].every(library => comparisons.some(stroke => stroke.referenceLibrary === library)),
      smallCount: !countedItemsProblems({count: 3, drawings: count.filter(stroke => /^few-\d+-top$/.test(stroke.id))
        .map(({id}) => id), labels: wordsOf(count)}).length,
    };
    verifyApprovals(new URL('./approved.json', import.meta.url), evidence, 'proof');
    await writeFile(join(review, 'ch2-approval-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    await makeContactSheet(eraserFrames.map(file => join(scratch, file)), scratch, join(scratch, 'ch2-eraser-sequence.png'), 5);
    await rename(join(scratch, 'ch2-eraser-sequence.png'), join(review, 'ch2-eraser-sequence.png'));
  }
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Chapter 2 composition sample</title><style>
body{font:16px/1.5 system-ui;color:var(--foreground,#243431);margin:0}main{max-width:1250px;margin:auto}
h1{font-size:1.35rem}h2{font-size:1.05rem}section{padding-bottom:1.25rem}
.pair{display:grid;grid-template-columns:repeat(2,minmax(235px,1fr));gap:16px;overflow-x:auto}
.chapter .pair{display:block}.chapter h2{margin-top:1.8rem}
figure{margin:0}img{display:block;width:100%;height:auto}figcaption{padding-top:.4rem}p{margin:.2rem 0}
dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:.05rem .65rem;margin:.35rem 0;font-size:.82rem}
dt{font-weight:600}dd{margin:0}a{color:inherit}</style>
<main class="${chapterLayout ? 'chapter' : 'comparison'}"><h1>${chapterLayout ? 'Chapter 2 captioned storyboard' : 'Chapter 2 composition sample'}</h1>
<p>Body measurements exclude the scene heading and caption bands. Illustration share divides the drawings’ bounding rectangle by the body ink bounds. Comparison frames may fill up to the safe area.</p>
${chapterLayout ? `<p><a href="${contactName}">Contact sheet of all stills</a> · <a href="ch2-eraser-sequence.png">Eraser sequence</a> · <a href="pen-compare.mp4">Pen comparison</a> (previous on the left)</p>` : ''}
${panels.join('\n')}</main></html>`;
  const images = join(review, base);
  await mkdir(images, {recursive: true});
  if (title) for (const file of ['title-card.png', 'title-start.png', 'title-pen.png',
    'scene-start.png', 'scene-pen.png', 'presentation-checks.json']) {
    await rename(join(scratch, file), join(images, file));
  }
  for (const sample of chapterLayout ? chapterSamples : samples) {
    if (chapterLayout) {
      await rename(join(scratch, sample.id + '-after.png'), join(images, sample.id + '.png'));
    }
    else for (const side of ['before', 'after']) {
      const name = sample.id + '-' + side + '.png';
      await rename(join(scratch, name), join(images, name));
    }
  }
  await writeFile(join(review, base + '-checks.json'), JSON.stringify(report, null, 2) + '\n');
  if (chapterLayout) await rename(join(scratch, contactName), join(review, contactName));
  await writeFile(join(scratch, base + '.html'), html);
  await rename(join(scratch, base + '.html'), join(review, base + '.html'));
  }
} finally {
  await browser?.close({silent: true});
  await Promise.all([serveUrl, scratch, entryFolder].filter(Boolean).map(folder => rm(folder, {force: true, recursive: true})));
}
