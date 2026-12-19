// Leaders touch the ink. Arrowheads retain the deliberate gap used by the arrow part.
const leaderGap = 5;
const arrowGap = 22;
const {rectangleConnectorProblems} = require('./connector-shape.cjs');

function edgeDistance(point, {bounds, outlinePoints}) {
  if (outlinePoints?.length) {
    return Math.min(...outlinePoints.map(sample => Math.hypot(sample.x - point.x, sample.y - point.y)));
  }
  const dx = Math.max(bounds.x - point.x, point.x - bounds.x - bounds.width);
  const dy = Math.max(bounds.y - point.y, point.y - bounds.y - bounds.height);
  return dx < 0 && dy < 0 ? -Math.max(dx, dy) : Math.hypot(Math.max(0, dx), Math.max(0, dy));
}

function checkConnectorEnds(geometry, actions, declared) {
  const timeline = new Map(actions.map(action => [action.part + ':' + action.id, action]));
  const problems = [];
  const shapeProblems = [];
  let shaped = 0;
  let connectors = 0;
  for (const [part, groups] of geometry.entries()) {
    const bindings = declared[part] ?? {};
    const strokes = groups.flatMap(group => group.strokes);
    const drawn = new Map(strokes.map(stroke => [stroke.id, stroke]));
    const laneGroups = new Map();
    for (const stroke of strokes) {
      if (!stroke.connector) continue;
      connectors++;
      const fail = message => problems.push({part, connector: stroke.id, message});
      const link = bindings[stroke.id];
      if (!link || stroke.route?.length !== 2 || link[0] === link[1]) {
        fail('Needs distinct declared source and target ink');
        continue;
      }
      const begin = timeline.get(part + ':' + stroke.id)?.start;
      const [source, target] = link.map(id => drawn.get(id));
      if (source?.boxOutline && target?.boxOutline && stroke.routeSamples?.length) {
        shaped++;
        const lane = link[3]?.parallelLane;
        if (lane !== undefined) {
          const key = JSON.stringify(link.slice(0, 2).sort());
          if (!laneGroups.has(key)) laneGroups.set(key, []);
          laneGroups.get(key).push({id: stroke.id, lane});
        }
        for (const message of rectangleConnectorProblems(stroke.routeSamples, source.bounds, target.bounds, stroke.arrow, lane,
          link[3]?.cornerPorts === true)) {
          shapeProblems.push({part, connector: stroke.id, message});
        }
      }
      if (begin === undefined) fail('Connector has no drawing action');
      const membersFor = item => item.item ? strokes.filter(member => member.item === item.item &&
        !member.connector && !member.marker && !member.annotation) : [item];
      for (const [i, role] of ['source', 'target'].entries()) {
        const end = drawn.get(link[i]);
        const junction = i === 0 && link[2] === 'junction' && end?.connector && bindings[end.id];
        if (!end || (end.connector && !junction) || end.marker || !end.bounds) {
          fail(role + ' is not drawable anchor ink: ' + link[i]);
          continue;
        }
        const members = junction ? [end] : membersFor(end);
        if (members.some(member => !(timeline.get(part + ':' + member.id)?.end <= begin))) {
          fail(role + ' is still being drawn or is missing: ' + end.id);
        }
        const anchor = junction && end.routeSamples?.length
          ? {...end, outlinePoints: end.routeSamples.filter(Boolean)}
          : end;
        const gap = edgeDistance(stroke.route[i], anchor);
        if (gap > (stroke.arrow && !junction ? arrowGap : leaderGap)) {
          fail(role + ' misses ' + end.id + ' by ' + gap.toFixed(1) + ' px');
        }
      }
      if (link[2] === 'extract-name') {
        const source = drawn.get(link[0]), target = drawn.get(link[1]);
        const name = target && membersFor(target).find(member => member.text)?.text.content;
        if (!name || !source || !membersFor(source).some(member => member.text?.content === name)) {
          fail('The source document does not supply the name in the target box');
        }
      }
    }
    for (const group of laneGroups.values()) {
      const ordered = group.map(item => item.lane).sort((a, b) => a - b);
      if (ordered.length < 2 || ordered.some((value, i) => !Number.isFinite(value) ||
          Math.abs(value + ordered.at(-1 - i)) > 2 ||
          (i > 0 && value - ordered[i - 1] < 20))) {
        shapeProblems.push({part, connector: group.map(item => item.id).join(', '),
          message: 'Parallel relations must share a centered set of distinct ports'});
      }
    }
    for (const id of Object.keys(bindings)) {
      if (!drawn.get(id)?.connector) problems.push({part, connector: id, message: 'Declared connector is absent'});
    }
    for (const stroke of strokes.filter(ink => ink.annotation && /\u8a18\u8f09\u306a\u3057/u.test(ink.text?.content ?? ''))) {
      const connected = Object.values(bindings).some(([source, target]) =>
        (target === stroke.id && drawn.get(source)?.item !== stroke.item) ||
        (source === stroke.id && drawn.get(target)?.item !== stroke.item));
      if (!connected) problems.push({part, connector: stroke.id, message: 'Omission note has no painted leader to its source'});
    }
  }
  return {connectors, problems, shaped, shapeProblems};
}

module.exports = {checkConnectorEnds};
