const {rectGap} = require('./page-artwork.cjs');

const nonNodeRoles = new Set(['heading', 'label', 'slot', 'list-item']);
const maximumGap = 120;

function floatingNodeProblems(geometry, bindings, declarations = []) {
  const problems = [];
  let boxes = 0;
  const used = new Set();
  for (const [part, groups] of geometry.entries()) {
    const ink = new Map(groups.flatMap(({strokes}) => strokes.map(stroke => [stroke.id, stroke])));
    const attached = new Set(Object.entries(bindings[part] ?? {}).flatMap(([connector, ends]) =>
      ink.get(connector)?.connector ? ends.slice(0, 2) : []));
    for (const [id, outline] of ink) {
      const base = id.replace(/-(?:rim|border)$/u, '');
      if (base === id) continue;
      boxes++;
      if (attached.has(id)) continue;
      if ([...ink.keys()].some(word => word.startsWith(base + '-quote-'))) continue;
      const reviewed = declarations.filter(([page, box]) => page === part && box === id);
      const [, , role, subject] = reviewed[0] ?? [];
      const target = ink.get(subject);
      const valid = reviewed.length === 1 && nonNodeRoles.has(role) && target &&
        !target.marker && !subject.startsWith(base + '-') && subject !== base &&
        outline.bounds && target.bounds && rectGap(outline.bounds, target.bounds) <= maximumGap;
      if (valid) used.add(reviewed[0]);
      else problems.push({part, id, message: 'Box has no bound connection or visibly attached non-node role'});
    }
  }
  for (const declaration of declarations) {
    if (!used.has(declaration)) problems.push({part: declaration[0], id: declaration[1],
      message: 'Unused, duplicate or invalid non-node role declaration'});
  }
  return {boxes, problems};
}

module.exports = {floatingNodeProblems};
