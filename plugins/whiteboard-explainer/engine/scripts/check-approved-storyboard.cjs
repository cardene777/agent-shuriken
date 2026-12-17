const {execFileSync} = require('node:child_process');
const {readFileSync, mkdirSync, renameSync} = require('node:fs');
const {join, dirname} = require('node:path');
const {captionMetrics, captionProblems, headingBottom, presentationPixels, presentationProblems} = require('./check-presentation.cjs');
const {frame, frameRegions} = require('../src/videos/whiteboard/board/compositionLayout.cjs');
const {eraseEvents, eraserPixels, fixedPenProblems} = require('../src/videos/whiteboard/board/presentationMotion.cjs');
const {checkDeliveryEncode} = require('./check-delivery-encode.cjs');
const {colorMatch} = require('./check-color-match.cjs');
const {arrowheadMetrics, rgbInk, missingRestInk} = require('./check-arrowheads.cjs');

const width = frame.width / 4, height = frame.height / 4, band = Math.floor(frameRegions().caption.y / 4);
const boardSize = width * band;
const frameSize = width * height;
const inkMask = (pixels, heading) => Uint8Array.from(pixels.subarray(0, boardSize),
  (value, i) => value < 175 && (!heading || i >= Math.floor(headingBottom / 4) * width) ? 1 : 0);
const headingMask = pixels => Uint8Array.from(pixels.subarray(0, boardSize),
  (value, i) => value < 175 && i < Math.floor(headingBottom / 4) * width ? 1 : 0);

function bounds(mask) {
  let left = width, right = 0, top = band, bottom = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const x = i % width, y = Math.floor(i / width);
    left = Math.min(left, x);
    right = Math.max(right, x + 1);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y + 1);
  }
  return {left, right, top, bottom};
}

function maskDelta(actual, reference, exclude = []) {
  let extra = 0, missing = 0, union = 0;
  for (let i = 0; i < boardSize; i++) {
    const x = i % width * 4, y = Math.floor(i / width) * 4;
    if (exclude.some(box => x >= box.x - 54 && x <= box.x + box.width + 54 &&
        y >= box.y - 54 && y <= box.y + box.height + 54)) continue;
    extra += actual[i] && !reference[i];
    missing += reference[i] && !actual[i];
    union += actual[i] || reference[i];
  }
  return {extra, missing, union};
}

function glyphHeight(mask, box) {
  let top = height, bottom = 0;
  for (let y = Math.max(0, Math.floor(box.top / 4) - 1); y < Math.min(band, Math.ceil(box.bottom / 4) + 1); y++) {
    for (let x = Math.max(0, Math.floor(box.left / 4) - 1); x < Math.min(width, Math.ceil(box.right / 4) + 1); x++) {
      if (!mask[y * width + x]) continue;
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  }
  return Math.max(0, bottom - top) * 4;
}

function selectExpression(frames) {
  if (frames.length === 1) return `eq(n\\,${frames[0]})`;
  const middle = Math.floor(frames.length / 2);
  return `(${selectExpression(frames.slice(0, middle))}+${selectExpression(frames.slice(middle))})`;
}
const filterFor = frames => 'select=' + selectExpression(frames);
const ff = args => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', ...args],
  {maxBuffer: 32 * 1024 * 1024});
function decode(file, frames, format = 'gray') {
  const filter = [...frames ? [filterFor(frames)] : [], `scale=${width}:${height},format=${format}`].join(',');
  return ff(['-i', file, '-an', '-vf', filter, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-']);
}

function checkApprovedStoryboard(file, review, report, extract, authored) {
  const browserDelivery = !!checkDeliveryEncode(file);
  const {views, captions, title, wipes} = report.storyboard;
  const proof = JSON.parse(readFileSync(join(review, authored?.proof ?? 'ch2-storyboard-checks.json'), 'utf8'));
  const story = authored ? proof.stops : proof;
  if (!views.length || story.map(view => view.id).join() !== views.map(view => view.id).join() ||
      story.some(view => view.invalid) || !captions.length) throw new Error('Missing approved and passing storyboard evidence');
  if (!title || title.start !== 0 || !(title.start < title.rest && title.rest < views[0].start)) {
    throw new Error('Opening title is missing or does not precede the first view');
  }
  if (story.some((view, i) => JSON.stringify(view.heading) !== JSON.stringify(views[i].heading))) {
    throw new Error('Rendered scene headings do not match the approved storyboard');
  }
  const presentationFolder = join(review, authored?.stills ?? 'ch2-storyboard');
  const presentation = authored ? proof.presentation
    : JSON.parse(readFileSync(join(presentationFolder, 'presentation-checks.json'), 'utf8'));
  const openingReport = JSON.parse(readFileSync(file + '.opening.json', 'utf8'));
  const opening = {number: openingReport.opening?.[0], title: openingReport.opening?.[1]};
  const chrome = frame => ff(['-ss', (frame / report.fps).toFixed(9), '-i', file,
    '-an', '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']);
  const size = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height,sample_aspect_ratio', '-of', 'csv=p=0', file], {encoding: 'utf8'}).trim();
  if (!['1920,1080,1:1', '1920,1080,N/A'].includes(size)) {
    throw new Error('Approved storyboard requires 1920 × 1080 square pixels: ' + size);
  }
  const lastRest = new Map(views.map(view => [view.id, (wipes?.find(wipe => wipe.id === view.id)?.start ?? view.end) - 1]));
  const checkpointsFor = view => [...new Set([view.rest, view.checkpoint, lastRest.get(view.id)])];
  const drawingFrames = ({bodyStart, rest}) => [.25, .5, .75].map(fraction =>
    Math.floor(bodyStart + (rest - bodyStart) * fraction));
  const frames = [...new Set([title.rest, ...views.flatMap(view => [...checkpointsFor(view), ...drawingFrames(view)]),
    ...captions.map(({frame}) => frame)])].sort((a, b) => a - b);
  const decoded = decode(file, frames);
  if (decoded.length !== frames.length * frameSize) throw new Error('Incomplete storyboard samples');
  const frameAt = frame => decoded.subarray(frames.indexOf(frame) * frameSize, (frames.indexOf(frame) + 1) * frameSize);
  const checkColor = authored ? proof.colors?.pass === true
    : story.every(view => view.color?.contrast >= 4.5 && !view.color.failures.length);
  const colorFrames = [...new Set(views.flatMap(checkpointsFor))].sort((a, b) => a - b);
  const colorVideo = checkColor ? decode(file, colorFrames, 'rgb24') : null;
  if (colorVideo && colorVideo.length !== colorFrames.length * frameSize * 3) throw new Error('Incomplete color samples');
  const actualTitle = inkMask(frameAt(title.rest));
  const expectedTitle = inkMask(decode(join(presentationFolder, authored ? 'title.png' : 'title-card.png')));
  const titleDelta = maskDelta(actualTitle, expectedTitle);
  const failures = presentationProblems({opening: titleDelta.union &&
    (titleDelta.extra + titleDelta.missing) / titleDelta.union < .09 ? opening : null,
  expectedOpening: presentation.opening, start: presentationPixels(chrome(0)),
  drawing: presentationPixels(chrome(Math.floor(title.rest / 2)))});
  const ledger = join(__dirname, '../approved.json');
  const hasLedger = require('node:fs').existsSync(ledger);
  const speedIssues = fixedPenProblems([title, ...views]);
  if (hasLedger) {
    const {sectionHeading} = require('../src/videos/whiteboard/board/PresentationChrome');
    const {drawSchedule} = require('../src/videos/whiteboard/board/boardInk');
    let curves;
    if (authored) {
      const {title: card, boardStops, drawingFor} = require('./authored-chapter.cjs').authoredArtwork(authored);
      curves = [{id: 'title', strokes: card.strokes},
        ...boardStops.map((view, index) => ({id: view.id, strokes: drawingFor(index)}))];
    } else {
      const {chapterSamples, sampleStrokes, titleCard} = require('../src/chapterTwoCompositionSample');
      curves = [{id: 'title', strokes: titleCard.strokes}, ...chapterSamples.map(view => ({
        id: view.id, strokes: [...view.groups.flatMap(sampleStrokes), ...view.links ?? []],
      }))];
    }
    const measured = [title, ...views];
    for (const [i, {id, strokes}] of curves.slice().entries()) {
      const expected = drawSchedule(strokes, 0, report.fps).at(-1)?.end;
      const heading = i > 0 && measured[i].heading?.id !== measured[i - 1].heading?.id && measured[i].heading;
      const headingFrames = heading ? drawSchedule(sectionHeading(heading), 0, report.fps).at(-1)?.end : 0;
      if (measured[i].id !== id || measured[i].naturalFrames !== expected || measured[i].headingFrames !== headingFrames) {
        speedIssues.push(id + ': exported timing differs from the chapter one stroke schedule');
      }
      if (heading) curves.push({id: heading.id, strokes: sectionHeading(heading), headingOnly: true});
    }
    failures.push(...require('./check-pen-motion.cjs').checkCurveStrokes(curves, report.fps));
  }
  failures.push(...speedIssues);
  if (hasLedger && !wipes?.length) failures.push('The render predates the required eraser events');
  if (wipes) {
    const expected = eraseEvents([{...title, id: 'title'}, ...views], report.fps);
    if (JSON.stringify(wipes) !== JSON.stringify(expected)) failures.push('Missing declared erase events');
    for (const wipe of wipes) {
      if (eraserPixels(chrome(wipe.sample)) >= 20) continue;
      failures.push(wipe.id + ': no outlined eraser during the declared wipe');
    }
    for (const view of views) {
      const wipe = wipes.find(wipe => wipe.id === view.id);
      if (!wipe) continue;
      const next = views[views.indexOf(view) + 1];
      const spokenEnd = next?.cueIndex !== view.cueIndex ? report.cues[view.cueIndex]?.end : undefined;
      if (spokenEnd > wipe.start) failures.push(view.id + ': erasing interrupts its narration');
    }
  }
  const results = views.map((view, i) => {
    const still = join(presentationFolder, view.id + '.png');
    const approved = decode(still);
    const colorStill = colorVideo && decode(still, undefined, 'rgb24');
    const reference = inkMask(approved, view.heading);
    const expected = bounds(reference);
    const checkpoints = checkpointsFor(view);
    if (!story[i].textBounds?.length) throw new Error(view.id + ': missing approved text bounds');
    let maxDelta = 0, maxScale = 0, maxInkDifference = 0, minText = Infinity, minColorMatch = 1;
    for (const checkpoint of checkpoints) {
      const actual = inkMask(frameAt(checkpoint), view.heading);
      if (colorVideo) {
        const offset = colorFrames.indexOf(checkpoint) * frameSize * 3;
        minColorMatch = Math.min(minColorMatch, colorMatch(colorVideo.subarray(offset, offset + frameSize * 3),
          colorStill, width, view.heading ? Math.floor(headingBottom / 4) : 0, band));
      }
      const loss = missingRestInk(actual, reference, width, view.heading ? Math.floor(headingBottom / 4) : 0, band);
      if (loss.length) failures.push(view.id + ': incomplete artwork at rest (frame ' + checkpoint +
        ', ' + loss.length + ' affected regions)');
      const box = bounds(actual);
      maxDelta = Math.max(maxDelta, ...Object.keys(box).map(key => Math.abs(box[key] - expected[key]) * 4));
      for (const [low, high] of [['left', 'right'], ['top', 'bottom']]) {
        maxScale = Math.max(maxScale, Math.abs((box[high] - box[low]) / (expected[high] - expected[low]) - 1));
      }
      const {extra, missing, union} = maskDelta(actual, reference);
      maxInkDifference = Math.max(maxInkDifference, (extra + missing) / union);
      const {art} = frameRegions({headed: !!view.heading});
      if (box.left < Math.floor(art.x / 4) || box.right > Math.ceil((art.x + art.width) / 4) ||
          box.top < Math.floor(art.y / 4) || box.bottom > band) failures.push(view.id + ': unsafe resting ink');
      const fill = [(box.right - box.left) / (art.width / 4), (box.bottom - box.top) / (art.height / 4)];
      // Quarter-resolution sampling can move an ink edge by one pixel.
      const approvedHeight = Math.max(.8, story[i].fill[1] / 100);
      const approvedWidth = Math.max(.8, story[i].fill[0] / 100);
      if (fill[0] < .59 || fill[1] < .49 || !story[i].comparison &&
          (fill[0] > approvedWidth + .01 || fill[1] > approvedHeight + .01)) {
        failures.push(view.id + ': resting ink fill is outside the storyboard range');
      }
      for (const mark of story[i].textBounds) {
        const actualHeight = glyphHeight(actual, mark);
        minText = Math.min(minText, actualHeight);
        if (actualHeight < 40 || Math.abs(actualHeight - glyphHeight(reference, mark)) > 4) {
          failures.push(view.id + ': rendered text differs in size or is missing: ' + mark.id);
        }
      }
    }
    if (maxDelta > 12 || maxScale > .025 || maxInkDifference > .09) {
      failures.push(`${view.id}: approved geometry differs (${maxDelta}px, ${maxScale}, ${maxInkDifference})`);
    }
    let previous = null;
    const draw = drawingFrames(view);
    const drawingEvidence = draw.map(frame => presentationPixels(chrome(frame)));
    const expectedHeading = view.heading;
    if (expectedHeading) {
      const delta = maskDelta(headingMask(frameAt(view.checkpoint)), headingMask(approved));
      if (!delta.union || (delta.extra + delta.missing) / delta.union > .09) {
        failures.push(view.id + ': scene heading differs from the approved artwork');
      }
    }
    const speaking = report.cues.some(cue => cue.start <= view.checkpoint && view.checkpoint < cue.end);
    const activeCaption = speaking && captions.findLast(item => item.frame <= view.checkpoint);
    if (activeCaption) failures.push(...captionProblems(captionMetrics(chrome(view.checkpoint), activeCaption.text))
      .map(problem => view.id + ': ' + problem));
    failures.push(...presentationProblems({expectedHeading, headingReference: presentation.headingReference,
      still: expectedHeading && presentationPixels(chrome(view.checkpoint)),
      start: presentationPixels(chrome(view.start))})
      .map(problem => view.id + ': ' + problem));
    for (const [index, drawing] of drawingEvidence.entries()) {
      failures.push(...presentationProblems({expectedHeading, still: drawing, drawing})
        .map(problem => view.id + ' at frame ' + draw[index] + ': ' + problem));
    }
    for (const [i, frame] of draw.entries()) {
      const ink = inkMask(frameAt(frame), view.heading);
      const marker = drawingEvidence[i].marker;
      const delta = maskDelta(ink, reference, [marker].filter(Boolean));
      if (delta.extra / delta.union > .045 || previous &&
          maskDelta(ink, previous.ink, [marker, previous.marker].filter(Boolean)).missing / delta.union > .035) {
        failures.push(`${view.id}: drawing moves or leaves the approved window at frame ${frame}`);
      }
      previous = {ink, marker};
    }
    const heads = story[i].arrowheads ?? [];
    if (heads.length) {
      const darkAt = rgbInk(chrome(lastRest.get(view.id)), frame.width);
      for (const head of heads) if (!arrowheadMetrics(head, darkAt).pass) {
        failures.push(view.id + ': clipped or squashed rendered arrowhead ' + head.id);
      }
    }
    if (minColorMatch < .7) failures.push(view.id + ': rendered colors differ from the storyboard');
    return {id: view.id, frame: view.checkpoint, maxDelta, maxScale, maxInkDifference, minText, minColorMatch};
  });
  for (const {frame, text} of captions) {
    failures.push(...captionProblems(captionMetrics(chrome(frame), text))
      .map(problem => `Caption at frame ${frame}: ${problem}`));
  }
  // Only sample the inside of the top caption padding. The art ends above it.
  const stripWidth = 160, stripHeight = 3, stride = stripWidth * stripHeight * 3;
  const strips = ff(['-i', file, '-an', '-vf', 'format=rgb24,crop=160:3:880:986', '-f', 'rawvideo', '-']);
  const end = views.at(-1).end;
  if (strips.length !== end * stride) failures.push('Caption sync requires an exact video-frame count');
  const colours = [104, 116, 124];
  let cueIndex = 0;
  for (let frame = 0; frame < end && strips.length === end * stride; frame++) {
    while (report.cues[cueIndex] && report.cues[cueIndex].end <= frame) cueIndex++;
    const cue = report.cues[cueIndex];
    const expected = !!cue && cue.start <= frame;
    let ink = 0;
    for (let i = frame * stride; i < (frame + 1) * stride; i += 3) {
      if (colours.every((value, channel) => Math.abs(strips[i + channel] - value) <= 8)) ink++;
    }
    if ((ink >= stripWidth) !== expected) {
      failures.push('Caption does not follow the verified speech at frame ' + frame);
      break;
    }
  }
  if (failures.length) throw new Error(failures.join('\n'));
  if (hasLedger) {
    const evidence = authored ? proof.approvals : JSON.parse(readFileSync(join(review, 'ch2-approval-evidence.json'), 'utf8'));
    const storyData = require('./authored-chapter.cjs').withAuthoredChapter(require('./story.cjs').readStory());
    require('./approved-proofs.cjs').verifyApprovals(ledger, {...evidence, entityColors: checkColor,
      ...require('./make-pages.cjs').reviewPageEvidence(
        readFileSync(join(review, 'index.html'), 'utf8'), storyData),
      fixedPenCadence: true, eraserEvents: !!wipes?.length, browserDelivery, completeRest: true}, 'video');
  }
  if (extract) {
    mkdirSync(extract, {recursive: true});
    ff(['-y', '-i', file, '-an', '-vf', filterFor(results.map(view => view.frame)), '-fps_mode', 'passthrough',
      join(extract, 'frame-%03d.png')]);
    results.forEach(({id}, i) => renameSync(join(extract, `frame-${String(i + 1).padStart(3, '0')}.png`), join(extract, id + '.png')));
  }
  console.log(JSON.stringify({file, results, captionSamples: captions.length}));
  return results;
}

if (require.main === module) {
  const [file, review, extract] = process.argv.slice(2);
  try {
    checkApprovedStoryboard(file, review ?? join(dirname(file), '../review'),
      JSON.parse(readFileSync(file + '.narration.json', 'utf8')), extract);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = {checkApprovedStoryboard};
