function eraseEvents(views, fps) {
  const duration = Math.round(.75 * fps);
  return views.slice(0, -1).map(view => {
    const start = view.end - duration;
    if (start <= view.rest) throw new Error(view.id + ': leave time for the finished art and the eraser');
    if (view.spokenThrough > start) throw new Error(view.id + ': wait for the narration before erasing');
    return {id: view.id, start, end: view.end, sample: start + Math.floor(duration / 2)};
  });
}

function planFixedPen(views, sourceCues, fps) {
  let offset = 0, nextStart = 0;
  const pauses = [];
  const cues = sourceCues.map(cue => ({...cue}));
  const scheduled = views.map((view, i) => {
    const next = views[i + 1];
    const start = Math.max(view.start + offset, nextStart);
    const bodyStart = start + view.headingFrames;
    const rest = bodyStart + view.naturalFrames;
    const wipeLength = next ? Math.round(.75 * fps) : 0;
    const dwell = Math.floor(fps / 3) + wipeLength;
    const cue = sourceCues[view.cueIndex];
    if (!cue) throw new Error(view.id + ': missing verified speech cue');
    if (!i || views[i - 1].cueIndex !== view.cueIndex) {
      cues[view.cueIndex] = {...cue, start: cue.start + offset, end: cue.end + offset};
    }
    const spokenThrough = next?.cueIndex !== view.cueIndex ? cues[view.cueIndex].end : undefined;
    const end = Math.max(view.end + offset, rest + dwell, (spokenThrough ?? 0) + wipeLength);
    const extra = end - (view.end + offset);
    if (extra && next?.cueIndex !== view.cueIndex) {
      pauses.push({after: cue.id, at: cue.end, outputAt: cue.end + offset, frames: extra});
      offset += extra;
    }
    nextStart = end;
    return {...view, start, bodyStart, rest, end, spokenThrough, checkpoint: rest + Math.floor(fps / 6)};
  });
  const frames = scheduled.at(-1).end;
  return {views: scheduled, cues, pauses, frames};
}

function fixedPenProblems(views) {
  return views.flatMap(({id, start, bodyStart, rest, end, naturalFrames, headingFrames}, i) => {
    const problems = [];
    const drawn = rest - bodyStart;
    if (!(naturalFrames > 0 && drawn > 0) || Math.abs(naturalFrames / drawn - 1) > .05 ||
        bodyStart - start !== headingFrames) problems.push(id + ': pen speed differs from the chapter one schedule by more than 5%');
    if (!(start <= bodyStart && bodyStart < rest && rest < end) || end > (views[i + 1]?.start ?? end)) {
      problems.push(id + ': view cuts before its art is complete');
    }
    return problems;
  });
}

const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const difference = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI;

function penPathProblems(samples, reference) {
  const issues = [];
  for (const [i, point] of samples.entries()) {
    if (Math.hypot(point.x - reference[i].x, point.y - reference[i].y) > 1) {
      issues.push({frame: i, reason: 'pen leaves the stroke curve'});
    }
    if (!i || i === samples.length - 1) continue;
    const incoming = angle(samples[i - 1], point), outgoing = angle(point, samples[i + 1]);
    const sourceTurn = difference(angle(reference[i - 1], reference[i]), angle(reference[i], reference[i + 1]));
    const turn = difference(incoming, outgoing);
    if (turn > 28 && turn - sourceTurn > 12) issues.push({frame: i, reason: 'pen adds a sharp corner', turn, sourceTurn});
  }
  return issues;
}

function eraserPixels(data) {
  let count = 0;
  for (let i = 0; i < data.length; i += 3) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (Math.abs(r - 71) <= 13 && Math.abs(g - 125) <= 13 && Math.abs(b - 146) <= 13) count++;
  }
  return count;
}

module.exports = {eraseEvents, planFixedPen, fixedPenProblems, penPathProblems, eraserPixels};
