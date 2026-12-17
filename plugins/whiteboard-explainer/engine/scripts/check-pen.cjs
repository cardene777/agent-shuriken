const {getSubpaths, normalizePath, parsePath, reversePath} = require('@remotion/paths');
const {renderToStaticMarkup} = require('react-dom/server');

function routeProblems(stroke) {
  const {route} = stroke;
  const {arrowStrokePath} = require('../src/videos/whiteboard/kit');
  const markup = renderToStaticMarkup(stroke.draw(1));
  const paths = [...markup.matchAll(/<path\b[^>]*\bd="([^"]*)"/g)];
  const expected = arrowStrokePath(route.d, route.arrow);
  const issues = [];
  if (getSubpaths(route.d).length !== 1 || getSubpaths(route.inkPath ?? '').length !== 1 ||
      paths.length !== 1 || paths[0][1] !== route.inkPath || route.inkPath !== expected || stroke.path) {
    issues.push('Arrow needs one continuous path from its source through its head');
  }
  const commands = parsePath(normalizePath(route.d));
  const [start, ...segments] = commands;
  const {from, to} = route.ports;
  const level = Math.abs(from.point.y - to.point.y) < .01;
  const vertical = Math.abs(from.point.x - to.point.x) < .01;
  const [segment] = segments;
  if (start?.type !== 'M' || segments.length !== 1 ||
      (level || vertical ? segment.type !== 'L' : segment.type !== 'C' ||
        Math.abs(segment.cp2y - to.point.y) > .01)) {
    issues.push('Arrow shaft must be straight or a smooth curve with a level entrance');
  }
  return issues;
}

function checkPen(timeline, ink, fps) {
  const {boardTimelineState, drawInOrder} = require('./board-model.cjs');
  const {drawSchedule} = require('../src/videos/whiteboard/board/boardInk');
  const issues = new Set();
  const report = (step, message) => issues.add(`${step.slideId}: ${message}`);
  const present = new Map();
  const checked = new Set();
  for (const step of timeline.steps) {
    if (step.type === 'draw') for (const [index, id] of step.ids.entries()) {
      const group = ink[id] ?? [];
      const live = [...present.values()].flat();
      const frames = Math.round((step.end - step.start) * (index + 1) / step.ids.length) -
        Math.round((step.end - step.start) * index / step.ids.length);
      const schedule = drawSchedule(group, frames, fps, step.fixedPace ?? false);
      if (schedule.at(-1)?.end > frames - 2) report(step, `Pen leaves ${id} unfinished`);
      for (const [i, stroke] of group.entries()) {
        const {route, outlinePath, path, tracesRoute, mark} = stroke;
        if (!checked.has(stroke)) {
          if ([outlinePath, path?.d].some(d => d && getSubpaths(d).length !== 1)) {
            report(step, `${stroke.id} needs one continuous path`);
          }
          if (route) for (const issue of routeProblems(stroke)) report(step, `${stroke.id}: ${issue}`);
          checked.add(stroke);
        }
        const owner = mark?.routeLabel?.routeId;
        if (owner && group[i - 1]?.route?.id !== owner) {
          report(step, `${stroke.id} must follow its whole arrow in the same ink group`);
        }
        if (tracesRoute) {
          const original = [...live, ...group.slice(0, i)].find(other => other.route?.id === tracesRoute.id)?.route?.inkPath;
          if (!original || path?.d !== (tracesRoute.reverse ? reversePath(original) : original)) {
            report(step, `${stroke.id} must trace its whole arrow in one movement`);
          }
        }
        if (route) for (const {route: other} of [...live, ...group.slice(0, i)]) {
          if (!other || route.from !== other.from) continue;
          const a = route.arrow.centerline;
          const b = other.arrow.centerline;
          if (Math.hypot(a[0].x - b[0].x, a[0].y - b[0].y) < 24 ||
              a.some(p => b.some(q => Math.hypot(p.x - q.x, p.y - q.y) <= 8))) {
            report(step, `${stroke.id} and ${other.id} need separate ports and must stay apart`);
          }
        }
      }
      present.set(id, group);
    }
    if (step.type === 'erase') {
      const ids = new Set(step.ids ?? present.keys());
      const removed = [...ids].flatMap(id => present.get(id) ?? []);
      const erasedMarks = new Set(removed.map(stroke => stroke.mark?.id));
      const kept = [...present].filter(([id]) => !ids.has(id)).flatMap(([, group]) => group);
      const keptRoutes = new Set(kept.flatMap(({route}) => route ? [route.id] : []));
      const erasedRoutes = new Set(removed.flatMap(({route}) => route ? [route.id] : []));
      for (const {id, route, mark, tracesRoute} of kept) {
        if ((route && (erasedMarks.has(route.from) || erasedMarks.has(route.to))) ||
            erasedRoutes.has(mark?.routeLabel?.routeId) || erasedRoutes.has(tracesRoute?.id)) {
          report(step, `Erasure leaves part of the arrow at ${id}`);
        }
      }
      for (const {id, mark} of removed) {
        if (keptRoutes.has(mark?.routeLabel?.routeId)) report(step, `Erasure leaves part of the arrow at ${id}`);
      }
      for (const id of ids) present.delete(id);
    }
    if (step.type === 'turn' || step.type === 'replace') present.clear();
  }

  let unfinished = new Map();
  let previouslyDrawn = new Set();
  for (let frame = 0; frame < timeline.duration; frame++) {
    const {active, drawings} = boardTimelineState(timeline, frame);
    const painted = new Map(drawings.flatMap(({id, progress, together, frames, fixedPace}) =>
      drawInOrder(ink[id] ?? [], progress, together, frames, fixedPace)
        .map(stroke => [JSON.stringify([id, stroke.id]), stroke])));
    const drawing = new Map([...painted].filter(([, stroke]) => stroke.progress < 1));
    if (drawing.size > 1) report(active, 'More than one mark is being drawn at once');
    for (const [key, stroke] of unfinished) {
      const next = painted.get(key);
      if (!next || next.progress <= stroke.progress ||
          (next.progress < 1 && [...painted.keys()].some(other => other !== key && !previouslyDrawn.has(other)))) {
        report(active, `Pen pauses or leaves ${stroke.id} unfinished`);
      }
    }
    unfinished = drawing;
    previouslyDrawn = new Set(painted.keys());
  }
  for (const stroke of unfinished.values()) report(timeline.steps.at(-1), `Pen leaves ${stroke.id} unfinished`);
  return [...issues];
}

module.exports = {checkPen};
