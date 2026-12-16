function checkWritingOrder(timeline, ink, fps, [start, end]) {
  require('./board-model.cjs');
  const {drawSchedule} = require('../src/videos/whiteboard/board/boardInk');
  const drawnGroups = new Set(timeline.steps.flatMap(step => step.type === 'draw' ? step.ids : []));
  const textByBox = new Map();
  for (const id of drawnGroups) {
    const group = ink[id] ?? [];
    for (const {mark, weight, liftedFrom} of group) {
      if (!weight || mark?.kind !== 'text' || mark.virtual || mark.kindTag) continue;
      const parent = mark.nameOf ?? mark.parents.at(-1);
      if (!parent) continue;
      // A word can be inserted into a previously finished, empty slot.
      if (liftedFrom && !group.some(stroke => stroke.mark?.id === parent)) continue;
      if (!textByBox.has(parent)) textByBox.set(parent, new Set());
      textByBox.get(parent).add(mark.id);
    }
  }

  const problems = [];
  const spans = new Map();
  for (const step of timeline.steps) {
    if (step.type !== 'draw') continue;
    for (const id of step.ids) for (const stroke of ink[id] ?? []) {
      if (!stroke.writingGroup) continue;
      const span = spans.get(stroke.writingGroup);
      spans.set(stroke.writingGroup, {start: span?.start ?? step.start, end: step.end});
    }
  }
  for (const step of timeline.steps) {
    if (step.end <= start || step.start > end || step.type === 'hold') continue;
    const moves = step.type === 'turn' || ['x', 'y', 'width', 'height'].some(key =>
      step.cameraFrom[key] !== step.cameraTo[key]);
    if (!moves) continue;
    for (const [group, span] of spans) if (step.start < span.end && step.end > span.start) {
      problems.push(`${step.slideId} (frame ${step.start}): camera moves before writing group ${group} is finished`);
    }
  }
  const completed = new Map();
  const openBoxes = new Set();
  for (const step of timeline.steps) {
    if (step.start > end) break;
    if (step.type === 'turn' || step.type === 'replace' || (step.type === 'erase' && !step.ids?.length)) {
      completed.clear();
      openBoxes.clear();
    } else if (step.type === 'erase') {
      for (const id of step.ids) {
        for (const stroke of ink[id] ?? []) {
          completed.delete(stroke.id);
          openBoxes.delete(stroke.id);
        }
      }
    }
    if (step.type !== 'draw') continue;
    const each = (step.end - step.start) / step.ids.length;
    const entries = step.ids.flatMap((id, index) => {
      const begin = step.start + Math.round(each * index);
      const frames = step.start + Math.round(each * (index + 1)) - begin;
      return drawSchedule(ink[id] ?? [], frames, fps, step.fixedPace ?? false).map(({stroke, start, end}) => ({
        stroke,
        frame: begin + Math.min(start + 1, frames - 1),
        complete: begin + Math.min(end + 1, frames - 1),
      }));
    });
    for (const {stroke, frame, complete} of entries) {
      const report = message => {
        if (frame >= start && frame <= end) problems.push(`${step.slideId} (frame ${frame}): ${message}`);
      };
      if (stroke.after && (completed.get(stroke.after) ?? Infinity) > frame) {
        report(`${stroke.id} starts before its heading or preceding stroke ${stroke.after} is complete`);
      }
      if (stroke.mark?.kind === 'enclosure' && !stroke.mark.virtual && textByBox.has(stroke.id)) {
        for (const box of openBoxes) {
          if (box === stroke.id) continue;
          const missing = [...textByBox.get(box)].filter(id => (completed.get(id) ?? Infinity) > frame);
          if (missing.length) report(`Box ${stroke.id} starts before box ${box} finishes its text (${missing.join(', ')})`);
          else openBoxes.delete(box);
        }
        openBoxes.add(stroke.id);
      }
      // The renderer first reaches full progress one frame after the pen's work ends.
      completed.set(stroke.id, complete);
    }
  }
  return problems;
}

module.exports = {checkWritingOrder};
