// Leaders touch the ink. Arrowheads retain the deliberate gap used by the arrow part.
const leaderGap = 5;
const arrowGap = 22;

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
  let connectors = 0;
  for (const [part, groups] of geometry.entries()) {
    const bindings = declared[part] ?? {};
    const strokes = groups.flatMap(group => group.strokes);
    const drawn = new Map(strokes.map(stroke => [stroke.id, stroke]));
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
    for (const id of Object.keys(bindings)) {
      if (!drawn.get(id)?.connector) problems.push({part, connector: id, message: 'Declared connector is absent'});
    }
  }
  return {connectors, problems};
}

module.exports = {checkConnectorEnds};
