const {rectGap} = require('./page-artwork.cjs');
const {documentCountSpelling} = require('./script-terms.cjs');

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

function distanceToInk(box, stroke) {
  if (!stroke.bounds) return Infinity;
  return stroke.routeSamples?.length
    ? Math.min(...stroke.routeSamples.map(point => rectGap(box, {...point, width: 0, height: 0})))
    : rectGap(box, stroke.bounds);
}

function drawingClarityProblems(geometry) {
  const problems = [];
  let checked = 0;
  for (const [part, groups] of geometry.entries()) {
    const byId = new Map(groups.map(group => [group.id, group]));
    const groupsByInk = new Map(groups.flatMap(group => group.strokes.map(stroke => [stroke.id, group])));
    const all = groups.flatMap(group => group.strokes).filter(stroke => !stroke.marker && stroke.bounds);
    const add = (stroke, message) => problems.push({part, id: stroke.id, message});
    const usable = stroke => !stroke.marker && stroke.bounds && !stroke.judgment;
    for (const group of groups) {
      if (group.id === 'chapter-title') continue;
      const strokes = group.strokes.filter(stroke => !stroke.marker && stroke.bounds);
      const declared = (group.attachesTo ?? []).flatMap(id => byId.get(id)?.strokes ?? []).filter(usable);
      for (const stroke of strokes) {
        const {id, text, bounds, sourceText, judgment} = stroke;
        const content = text?.content?.trim();
        if (content && !sourceText) {
          if (/(?:\u3068\u3057\u3066\u3082|\u3053\u3068\u3082|\u3051\u308c\u3069|\u5834\u5408\u3082|\u9055\u3044\u3082|\u9055\u3048\u3082|\u8aa4\u7b54\u3082)[\u3002\uff01!]?$/u.test(content)) {
            add(stroke, 'Board sentence ends before its claim is complete');
          }
          if (content.match(documentCountSpelling)) {
            add(stroke, 'Use the caption spelling 3\u3064\u306e\u6587\u66f8');
          }
        }
        if (sourceText && /(?:^|[^\x00-\x7f])[\p{Zs}\t]+(?=[^\x00-\x7f]|$)|^[\p{Zs}\t]/u.test(text.content)) {
          add(stroke, 'Extra space in a Japanese source sentence');
        }
        if (!judgment && (!text || sourceText || /-line-\d+$/u.test(id))) continue;
        const arrow = id.endsWith('-label') && strokes.find(candidate =>
          candidate.connector && candidate.id === id.slice(0, -6));
        const ownOutline = strokes.find(candidate => [id + '-rim', id + '-border'].includes(candidate.id));
        if (ownOutline && !judgment) continue;
        const rowSlots = strokes.filter(candidate => /-(?:rim|border)$/u.test(candidate.id) &&
          rectGap(bounds, candidate.bounds) <= 112 &&
          Math.abs(bounds.y + bounds.height / 2 - candidate.bounds.y - candidate.bounds.height / 2) <= 14);
        if (!judgment && /^[\u306f\u304c\u3092\u306b\u3068\u306e]$/u.test(content) &&
            rowSlots.some(candidate => candidate.bounds.x < bounds.x) &&
            rowSlots.some(candidate => candidate.bounds.x > bounds.x)) continue;
        if (text && !judgment && !arrow && declared.length &&
            (group.attachesTo?.length ?? 0) > 1 &&
            !strokes.some(candidate => candidate.connector || candidate.id.endsWith('-rim') || candidate.groupScope) &&
            !group.attachesTo.some(target => byId.get(target)?.strokes.some(candidate => candidate.connector))) {
          add(stroke, 'A detached note cannot link several subjects by placement alone');
        }
        const boundBy = all.filter(candidate => candidate.route?.some(point =>
          rectGap(bounds, {...point, width: 0, height: 0}) < 20));
        const local = strokes.filter(candidate => candidate !== stroke && usable(candidate) &&
          (judgment || !candidate.text));
        const subjects = arrow ? [arrow] : [...declared, ...local, ...boundBy];
        if (!judgment && (!subjects.length || group.id.includes('heading'))) continue;
        const gap = Math.min(...subjects.map(subject => distanceToInk(bounds, subject)));
        const limit = arrow ? Math.max(60, (text?.size ?? 40) * 1.65) : 70;
        checked++;
        if (gap > limit) add(stroke, 'Ink is too far from the item it labels or judges');
        if (arrow) {
          const unrelated = all.filter(candidate => candidate.id.endsWith('-rim') &&
            !declared.includes(candidate) && !groupsByInk.get(candidate.id).attachesTo?.includes(group.id));
          if (unrelated.some(candidate => distanceToInk(bounds, candidate) + 12 < gap)) {
            add(stroke, 'Arrow label is nearer to an unrelated box than to its own arrow');
          }
        }
      }
      const quotes = strokes.filter(stroke => stroke.sourceText);
      for (const stroke of quotes) {
        const index = stroke.id.lastIndexOf('-');
        const nextId = stroke.id.slice(0, index + 1) + (Number(stroke.id.slice(index + 1)) + 1);
        const next = quotes.find(candidate => candidate.id === nextId);
        if (next && Math.abs(next.bounds.y - stroke.bounds.y) < 3 &&
            next.bounds.x - stroke.bounds.x - stroke.bounds.width > stroke.text.size * .25) {
          add(next, 'Extra visual gap in a Japanese source sentence');
        }
      }
    }
  }
  return {checked, problems};
}

module.exports = {floatingNodeProblems, drawingClarityProblems};
