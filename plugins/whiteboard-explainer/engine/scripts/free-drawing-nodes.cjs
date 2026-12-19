const {rectGap} = require('./page-artwork.cjs');
const {documentCountSpelling} = require('./script-terms.cjs');

const rimSuffix = /-(?:rim|border)$/u;
const japaneseSpacing = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3001\u3002\u300d][\p{Zs}\t]+(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{N}\u3001\u3002\u300c])|\p{N}[\p{Zs}\t]+(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/u;
const boardDelimiter = /(?:\s\u30fb|\u30fb\s|[\p{L}\p{N}]\s*[:\uff1a]\s*[\p{L}\p{N}]|[\p{Script=Han}\p{Script=Hiragana}]\u30fb[\p{Script=Han}\p{Script=Hiragana}])/u;
const spelledCount = /(?:[\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341]+|[\uff10-\uff19]+)\u3064/u;
const scoreNames = /^(?:\u78ba\u304b|\u8981\u78ba\u8a8d)$/u;
const entityKinds = /^(?:\u4eba|\u5834\u6240|\u7269|\u8cde|\u5e74)$/u;

function outlinesWithinScope(outline, drawnParts, scope) {
  const {bounds: a} = outline;
  const {bounds: b} = scope;
  if (!a || !b || b.height < 12 || b.width < 40) return false;
  const center = a.x + a.width / 2;
  const boxUnderBrace = center >= b.x - 6 && center <= b.x + b.width + 6;
  const gap = Math.min(...[outline, ...drawnParts].filter(piece => piece.bounds)
    .map(piece => rectGap(piece.bounds, b)));
  return boxUnderBrace && gap <= 105;
}

function membersOnSameSide(members, {bounds}) {
  if (!bounds || members.some(member => !member?.bounds)) return false;
  const boxes = members.map(member => member.bounds);
  const bottom = bounds.y + bounds.height;
  return boxes.every(box => box.y + box.height <= bounds.y + 8) ||
    boxes.every(box => box.y >= bottom - 8) ||
    boxes.every(box => box.x >= bounds.x && box.y >= bounds.y &&
      box.x + box.width <= bounds.x + bounds.width && box.y + box.height <= bottom);
}

function floatingNodeProblems(geometry, bindings, declarations = []) {
  const problems = [];
  let boxes = 0;
  const used = new Set();
  for (const [part, groups] of geometry.entries()) {
    const ink = new Map(groups.flatMap(({strokes}) => strokes.map(stroke => [stroke.id, stroke])));
    const attached = new Set(Object.entries(bindings[part] ?? {}).flatMap(([connector, ends]) =>
      ink.get(connector)?.connector ? ends.slice(0, 2) : []));
    for (const [id, outline] of ink) {
      const base = id.replace(rimSuffix, '');
      if (base === id) continue;
      boxes++;
      if ([...ink.keys()].some(word => word.startsWith(base + '-quote-'))) continue;
      const reviewed = declarations.filter(([page, box]) => page === part && box === id);
      if (attached.has(id) && !reviewed.length) continue;
      const [, , role, scopeId] = reviewed[0] ?? [];
      const scope = ink.get(scopeId);
      const members = declarations.filter(([page, , kind, target]) =>
        page === part && kind === 'scope' && target === scopeId);
      const sameItem = [...ink.values()].filter(stroke =>
        stroke.item === outline.item && outline.item && !stroke.groupScope && !stroke.connector);
      const valid = reviewed.length === 1 && role === 'scope' && scope?.groupScope &&
        members.length >= 2 && membersOnSameSide(members.map(([, box]) => ink.get(box)), scope) &&
        outlinesWithinScope(outline, sameItem, scope);
      if (valid) used.add(reviewed[0]);
      else problems.push({part, id, message: 'Box needs a bound line or a drawn grouping bracket'});
    }
  }
  for (const declaration of declarations) {
    if (!used.has(declaration)) problems.push({part: declaration[0], id: declaration[1],
      message: 'Unused, duplicate or invalid box grouping declaration'});
  }
  return {boxes, problems};
}

function distanceToInk(box, stroke) {
  if (!stroke.bounds) return Infinity;
  const samples = stroke.routeSamples?.filter(Boolean);
  return samples?.length
    ? Math.min(...samples.map(point => rectGap(box, {...point, width: 0, height: 0})))
    : rectGap(box, stroke.bounds);
}

function drawingClarityProblems(geometry, bindings = {}) {
  const problems = [];
  let checked = 0;
  for (const [part, groups] of geometry.entries()) {
    const byId = new Map(groups.map(group => [group.id, group]));
    const groupsByInk = new Map(groups.flatMap(group => group.strokes.map(stroke => [stroke.id, group])));
    const all = groups.flatMap(group => group.strokes).filter(stroke => !stroke.marker && stroke.bounds);
    const connected = new Set(Object.entries(bindings[part] ?? {})
      .filter(([id]) => all.some(stroke => stroke.id === id && stroke.connector))
      .flatMap(([, ids]) => ids.slice(0, 2)));
    const add = (stroke, message) => problems.push({part, id: stroke.id, message});
    const usable = stroke => !stroke.marker && stroke.bounds && !stroke.judgment;
    for (const group of groups) {
      const strokes = group.strokes.filter(stroke => !stroke.marker && stroke.bounds);
      const declared = (group.attachesTo ?? []).flatMap(id => byId.get(id)?.strokes ?? []).filter(usable);
      const tool = strokes.find(stroke => stroke.iconName === 'tool');
      if (tool && declared.some(stroke => stroke.paperFor) && !strokes.some(stroke => connected.has(stroke.id))) {
        add(tool, 'A tool shown with a method needs a drawn connection to the method');
      }
      if (tool) {
        const name = strokes.find(stroke => stroke.text);
        const captions = groups.filter(candidate => candidate.attachesTo?.includes(group.id) &&
          !candidate.strokes.some(stroke => stroke.connector))
          .flatMap(candidate => candidate.strokes.filter(stroke => stroke.text && stroke.bounds));
        if (name && captions.some(caption => Math.abs(caption.bounds.x - name.bounds.x) > 8)) {
          add(tool, 'The illustration name and description need the same left edge');
        }
      }
      for (const stroke of strokes) {
        const {id, text, bounds, sourceText, judgment} = stroke;
        const content = text?.content?.trim();
        if (content && !sourceText) {
          if (/(?:\u3068\u3057\u3066\u3082|\u3053\u3068\u3082|\u3051\u308c\u3069|\u5834\u5408\u3082|\u9055\u3044\u3082|\u9055\u3048\u3082|\u8aa4\u7b54\u3082)[\u3002\uff01!]?$/u.test(content)) {
            add(stroke, 'Board sentence ends before its claim is complete');
          }
        }
        if (content && (content.match(documentCountSpelling) || spelledCount.test(content))) {
          add(stroke, 'Use Arabic digits for enumerated board counts');
        }
        if (text && (japaneseSpacing.test(text.content) ||
            (sourceText && /^\p{Zs}|\p{Zs}$/u.test(text.content)) ||
            boardDelimiter.test(text.content))) {
          add(stroke, 'Join Japanese prose without inserted spacing or separator marks');
        }
        if (content && scoreNames.test(content) && !strokes.some(candidate =>
          [id + '-rim', id + '-border'].includes(candidate.id)) &&
          strokes.some(candidate => candidate !== stroke && candidate.text &&
            Math.abs(bounds.y - candidate.bounds.y) <= (text.size ?? 36) * .65 &&
            rectGap(bounds, candidate.bounds) < (text.size ?? 36) * 1.5)) {
          add(stroke, 'A score needs its own badge or a distinct aligned line');
        }
        if (judgment && stroke.judgmentSamples?.length) {
          const crossing = all.find(other => other !== stroke && other.text && stroke.judgmentSamples.some(point =>
            point && point.x > other.bounds.x + 2 && point.x < other.bounds.x + other.bounds.width - 2 &&
            point.y > other.bounds.y + 2 && point.y < other.bounds.y + other.bounds.height - 2));
          if (crossing) add(stroke, 'Judgment mark crosses board text: ' + crossing.id);
        }
        if (group.id === 'chapter-title') continue;
        if (!judgment && (!text || sourceText || /-line-\d+$/u.test(id))) continue;
        const arrow = id.endsWith('-label') && strokes.find(candidate =>
          candidate.connector && candidate.id === id.slice(0, -6));
        const ownOutline = strokes.find(candidate => [id + '-rim', id + '-border'].includes(candidate.id));
        if (ownOutline && !judgment) continue;
        if (content && entityKinds.test(content)) {
          const subject = [...strokes, ...declared].find(candidate => rimSuffix.test(candidate.id) &&
            !all.some(other => other.id.startsWith(candidate.id.replace(rimSuffix, '') + '-quote-')) &&
            rectGap(bounds, candidate.bounds) <= 62);
          if (!subject) add(stroke, 'A kind label needs to sit by its named node');
        }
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
