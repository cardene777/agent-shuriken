const MAX_OVERLAP = .2;
const MIN_TEXT_OPACITY = .2;
const SAMPLE_SECONDS = .25;

const area = ({width, height}) => width * height;
const totalArea = ({boxes}) => boxes.reduce((sum, box) => sum + area(box), 0);

function intersection(a, b) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}

function frameProblems({caption, visible}) {
  const problems = [];
  if (caption && !visible.length) problems.push('Caption is visible over an empty board');
  const texts = visible.filter(mark => mark.kind === 'text' && mark.opacity > MIN_TEXT_OPACITY);
  for (const [i, text] of texts.entries()) {
    for (const other of texts.slice(i + 1)) {
      const overlap = text.boxes.flatMap(box => other.boxes.map(otherBox => intersection(box, otherBox)))
        .reduce((sum, value) => sum + value, 0);
      const fraction = overlap / Math.min(totalArea(text), totalArea(other));
      if (fraction > MAX_OVERLAP) {
        problems.push(`Text ${text.id} and ${other.id} overlap by ${Math.round(fraction * 100)}% of the smaller area`);
      }
    }
  }
  return problems;
}

function checkFrames(readFrame, fps, [start, end]) {
  const frames = new Set();
  for (let sample = 0; Math.round(start + sample * SAMPLE_SECONDS * fps) <= end; sample++) {
    frames.add(Math.round(start + sample * SAMPLE_SECONDS * fps));
  }
  frames.add(end);
  const problems = [...frames].flatMap(frame => frameProblems(readFrame(frame))
    .map(problem => `${((frame - start) / fps).toFixed(3)}s (frame ${frame}): ${problem}`));
  return {problems, sampled: frames.size};
}

function checkInkEntries(timeline, ink, [start, end]) {
  const {boardTimelineState, drawInOrder} = require('./board-model.cjs');
  const problems = new Set();
  let previous = new Set();
  for (let frame = Math.max(0, start - 1); frame <= end; frame++) {
    const {active, drawings} = boardTimelineState(timeline, frame);
    const current = new Set();
    for (const {id, progress, together, frames} of drawings) {
      for (const stroke of drawInOrder(ink[id] ?? [], progress, together, frames)) {
        if (stroke.mark?.virtual && stroke.weight <= 0) continue;
        // Track ink even off camera so a pan over existing ink isn't an entrance.
        const key = JSON.stringify([id, stroke.id]);
        const draw = active.type === 'draw' && active.ids.includes(id);
        if (frame >= start && !previous.has(key) && (!draw || stroke.progress >= 1)) {
          problems.add(`${active.slideId} (frame ${frame}): ${stroke.id} enters without progressive drawing during ${active.type}`);
        }
        current.add(key);
      }
    }
    previous = current;
  }
  return [...problems];
}

function checkVideo(compositionId, frameRange) {
  const {boards, FPS, boardInkFrame} = require('./board-model.cjs');
  const {timeline, ink} = boards.find(board => board.id === compositionId);
  const range = frameRange ?? [0, timeline.duration - 1];
  const {problems, sampled} = checkFrames(frame => boardInkFrame(timeline, ink, frame), FPS, range);
  problems.push(...checkInkEntries(timeline, ink, range));
  if (problems.length) {
    throw new Error(`Video check failed for ${compositionId} (sampled ${sampled} frames):\n${problems.join('\n')}`);
  }
  console.log(`Video check passed for ${compositionId} (${sampled} frames sampled every ${SAMPLE_SECONDS}s)`);
}

if (require.main === module) {
  const {readStory, selectStory} = require('./story.cjs');
  const {sceneRange} = require('./board-model.cjs');
  const args = process.argv.slice(2);
  try {
    const {chapters} = selectStory(readStory(), args, 'check:video');
    if (args[0] === '--scene') {
      const {compositionId, frameRange} = sceneRange(args[1]);
      checkVideo(compositionId, frameRange);
    } else {
      for (const chapter of chapters) checkVideo(chapter.id);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {checkFrames, checkInkEntries, checkVideo, frameProblems};
