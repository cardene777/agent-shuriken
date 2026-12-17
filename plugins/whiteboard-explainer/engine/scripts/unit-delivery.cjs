const {previewFrames} = require('../src/videos/whiteboard/board/accumulatingBoard.cjs');
const {speechBoardTiming} = require('./board-speech-plan.cjs');
const {pageCameraProblems} = require('./page-camera.cjs');

function unitTimeline(proof, clips, phraseRanges, fps) {
  const {stops, paceFrames} = proof.plan;
  const cameraProblems = pageCameraProblems(stops, proof.plan.ink ?? {});
  if (cameraProblems.length) throw new Error('Invalid reading cameras: ' + JSON.stringify(cameraProblems));
  const byId = Object.fromEntries(stops.map((stop, i) => [stop.id, paceFrames[i]]));
  const natural = previewFrames(stops, stop => byId[stop.id], stops.length, {});
  const {pointing, settle} = speechBoardTiming(stops, natural, clips, phraseRanges, paceFrames, fps);
  const plannedRecaps = new Map(proof.reviews.filter(unit => unit.recap).map(unit => [unit.stops.at(-1), unit.recap]));
  const frames = [], counts = [], cues = [], views = [], recaps = [], wipes = [];
  let index = 0, previousCamera, lastKey;
  const push = (frame, duration = 1) => {
    const key = JSON.stringify(frame);
    if (key === lastKey) counts[counts.length - 1] += duration;
    else { frames.push(frame); counts.push(duration); lastKey = key; }
    index += duration;
  };
  const pan = (from, to, i, recap) => {
    if (!from || JSON.stringify(from) === JSON.stringify(to)) return;
    for (let t = 1; t <= 24; t++) {
      const x = t / 24, ease = x * x * (3 - 2 * x);
      const camera = Object.fromEntries(Object.keys(to).map(key => [key, from[key] + (to[key] - from[key]) * ease]));
      push({i, progress: recap ? 1 : 0, moving: true, transition: ease, camera, recapAreas: recap});
    }
  };
  for (const [i, stop] of stops.entries()) {
    const start = index, camera = stop.camera, pen = paceFrames[i];
    const marks = (stop.pointsTo ?? []).flatMap(point => point.markIds).map(id => pointing[id]);
    const markerEnd = Math.max(0, ...marks.map(mark => mark.start + mark.frames));
    if (!i) push({i, camera, progress: 0});
    if (stop.erase?.length) {
      if (!proof.reviews.some(unit => unit.redraws?.some(redraw => redraw.cue === stop.id)) ||
        !previousCamera || JSON.stringify(previousCamera) !== JSON.stringify(camera)) {
        throw new Error('A replacement must be planned and take place on its current page: ' + stop.id);
      }
      const begin = index;
      for (let j = 1; j <= 14; j++) push({i, camera, progress: 0, erase: j / 14});
      wipes.push({id: stop.id, start: begin, end: index});
    }
    const motionStart = index;
    pan(previousCamera, camera, i);
    const motionFrames = index - motionStart;
    const speechStart = index, speechEnd = speechStart + Math.ceil(clips[stop.id].seconds * fps);
    cues.push({id: stop.id, start: speechStart, end: speechEnd});
    for (let j = 0; j < Math.max(pen, markerEnd); j++) {
      push({i, camera, progress: Math.min(1, (j + 1) / pen), readingFrame: j});
    }
    const rest = index;
    const holdEnd = Math.max(rest, speechEnd) + (i === stops.length - 1 ? Math.ceil(2.5 * fps) : settle);
    push({i, camera, progress: 1, readingFrame: markerEnd}, holdEnd - index);
    previousCamera = camera;
    const recap = plannedRecaps.get(stop.id);
    if (recap) {
      const start = index;
      pan(camera, recap.camera, i, recap.areas);
      const rest = index;
      push({i, camera: recap.camera, progress: 1, recapAreas: recap.areas}, Math.ceil(1.4 * fps));
      recaps.push({...recap, id: stop.id, start, rest, end: index});
      previousCamera = recap.camera;
    }
    views.push({id: stop.id, start, rest, holdEnd, end: index, motionFrames, drawingFrames: pen, caption: stop.text});
  }
  const pauses = cues.slice(1).map((cue, i) => ({after: cues[i].id, frames: cue.start - cues[i].end}));
  return {frames, counts, cues, views, recaps, pointing, wipes, pauses, length: index};
}

module.exports = {unitTimeline};
