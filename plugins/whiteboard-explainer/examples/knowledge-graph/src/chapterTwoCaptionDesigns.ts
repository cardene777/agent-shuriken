import story from '../story.json';
const captions = story.stillWords;
import {enclosure, leftLabel, pen, type Stroke} from './videos/whiteboard/part1/chapterCore';
import {writingWidth} from './videos/whiteboard/kit';
import {openEnclosure} from './videos/whiteboard/board/continuousSheet';
import {referenceIllustration} from './videos/whiteboard/board/referenceIllustrations';
import {compactGroupScale, frameRegions} from './videos/whiteboard/board/compositionLayout.cjs';
import {entityPalette, type EntityKind} from './videos/whiteboard/board/entityPalette';
import {boardInk, bubble, computer, connector, documentStack, facingConnector, highlightedSentence,
  letter, paperSheet, resultMark, sentenceTypeHighlights, symbol} from './videos/whiteboard/board/teachingDrawingParts';

const {material, terms} = story.example;
export const sourceKinds = new Map<string, EntityKind>([
  ...[terms.marie, terms.alias, terms.pierre].map(name => [name, 'person'] as const),
  ...[terms.radioactivity, terms.radium, terms.polonium].map(name => [name, 'thing'] as const),
  [terms.university, 'place'], [terms.prize, 'award'], [captions.awardYear, 'year'],
]);
export const labelKinds = new Map<string, EntityKind>([
  ...sourceKinds, ...[captions.hearst, captions.brin, captions.agichtein, captions.gravano, captions.person]
    .map(name => [name, 'person'] as const),
  [captions.place, 'place'], [captions.thing, 'thing'], [captions.year, 'year'], [captions.prize, 'award'],
]);
const inkFor = (text: string) => {
  const kind = labelKinds.get(text);
  return kind ? entityPalette[kind] : boardInk;
};
const chapter = story.chapters.find(chapter => chapter.id === 'extract-with-rules')!;
const researchWords = [terms.marie, captions.topic, terms.university, captions.at, terms.radioactivity, captions.studiedFull];
const discoveryWords = [terms.pierre, captions.topic, terms.radium, captions.discoveredFull];
const learnedWords = [terms.pierre, captions.topic, terms.radium, captions.foundFull];
for (const [parts, source] of [[researchWords, material[0]], [discoveryWords, material[2]], [learnedWords, chapter.teachingMaterial![0]]]) {
  if (parts.join('') !== source.join('')) throw new Error('A captioned example must preserve the source sentence');
}
const point = (x: number, y: number) => ({x, y});
const words = (id: string, text: string, x: number, y: number, size = 58, color = boardInk) =>
  letter(id, text, x, y, size, color);
const arrow = (id: string, x: number, y: number, endX: number, endY: number, color?: string) =>
  connector(id, point(x, y), point(endX, endY), {color});
const stroke = (id: string, path: string, color = boardInk) => pen(id, path, color, 5);
const edgeLabel = (id: string, text: string, x: number, y: number, relationFor: string, size = 58, color = boardInk) =>
  ({...words(id, text, x, y, size, color), relationFor});
const boundArrow = (id: string, from: ReturnType<typeof point>, to: ReturnType<typeof point>, boundDrawings: string[], color?: string) =>
  ({...connector(id, from, to, {color}), boundDrawings});

function entity(id: string, text: string, x: number, y: number, size = 56, height = 118, color = inkFor(text)) {
  const width = writingWidth(text, size) + 68;
  return {x, y, width, height, drawing: [
    enclosure(id + '-outline', x, y, width, height, color), words(id + '-text', text, x, y - 1, size, color),
  ]};
}

function sentence(id: string, parts: readonly string[], y: number, size = 58) {
  const drawing = highlightedSentence(id, parts, 960, y, [], size);
  return {drawing, highlights: sentenceTypeHighlights(drawing, sourceKinds),
    ids: parts.map((_, i) => id + '-' + i)};
}

function quoteUnderline(id: string, parts: readonly string[], y: number, size: number) {
  const width = writingWidth(parts.join(''), size) - 12;
  return stroke(id + '-underline', `M${960 - width / 2} ${y + size}q${width / 2} 7 ${width} 0`);
}

function quotedSentence(id: string, parts: readonly string[], y: number, size: number) {
  const quote = sentence(id, parts, y, size);
  return {...quote, drawing: [...quote.drawing, quoteUnderline(id, parts, y, size)]};
}

function nameBelow(id: string, text: string, drawing: string, x: number, bottom: number, size = 56,
  baselineOffset = -1, height = 118, supporting = false, color = inkFor(text)) {
  const y = bottom + 35 + height / 2;
  const [box, label] = entity(id, text, x, y, size, height, color).drawing;
  return [{...box, attachment: {drawing, label: box.id, supporting}},
    baselineOffset === -1 ? label : words(label.id, text, x, y + baselineOffset, size, color)];
}

function pictured(id: string, label: string, drawing: Parameters<typeof referenceIllustration>[1],
  x: number, bottom: number, height: number, name = id + '-name', color?: string): StillStroke[] {
  return [
    {...referenceIllustration(id, drawing, x, bottom - height / 2, height),
      mainSubject: drawing.startsWith('peep-') ? 'person' : 'object'},
    ...nameBelow(name, label, id, x, bottom, undefined, undefined, undefined, false, color),
  ];
}

function researchGraph() {
  const baseline = 590;
  const {person, place, thing} = entityPalette;
  return [
    ...pictured('research-place', terms.university, 'building', 412, baseline, 205, undefined, place),
    ...pictured('research-person', terms.marie, 'peep-bun', 960, baseline, 355, undefined, person),
    ...pictured('research-object', terms.radioactivity, 'flask', 1508, baseline, 205, undefined, thing),
    boundArrow('research-at', point(855, 492), point(510, 492), ['research-person', 'research-place'], place),
    boundArrow('research-studied', point(1065, 492), point(1443, 492), ['research-person', 'research-object'], thing),
    edgeLabel('research-at-label', captions.at, 683, 413, 'research-at', 64, place),
    edgeLabel('research-studied-label', captions.studied, 1254, 413, 'research-studied', undefined, thing),
  ];
}

function toolScene(): StillStroke[] {
  return [
    ...pictured('hearst', captions.hearst, 'peep-curls', 444, 592, 340, 'hearst-name'),
    ...paperSheet('hearst-paper', captions.hearstPaper, 1992, 939, 370, 266, 295, 58, boardInk, {yearColor: entityPalette.year}),
    {...symbol('tool', 'tool', 1476, 482, 230), mainSubject: 'object'},
    ...nameBelow('spacy-label', 'spaCy', 'tool', 1476, 585, 60, -8),
    boundArrow('tool-test', point(1072, 465), point(1383, 465), ['tool']),
    edgeLabel('tool-test-label', captions.tryPattern, 1228, 393, 'tool-test'),
  ];
}

function knownPair() {
  return [
    ...pictured('known-person', terms.pierre, 'peep-bun', 505, 564, 312, 'known-who'),
    ...pictured('known-thing', terms.radium, 'flask', 1415, 564, 270, 'known-what'),
    boundArrow('known-edge', point(594, 448), point(1352, 448), ['known-person', 'known-thing'], entityPalette.thing),
    edgeLabel('known-rel', captions.discovered, 973, 362, 'known-edge', undefined, entityPalette.thing),
  ];
}

function foundPair() {
  const size = 58, y = 269, underlineY = 331;
  const quote = sentence('found', learnedWords, y, size);
  let next = 960 - writingWidth(learnedWords.join(''), size) / 2;
  const spans = learnedWords.map(text => {
    const start = next, width = writingWidth(text, size);
    next += width;
    return {start, width};
  });
  const pictures = [['find-person', terms.pierre, 'peep-bun', 490, 'search-who'],
    ['find-thing', terms.radium, 'flask', 1430, 'search-what']] as const;
  return {strokes: [...quote.drawing, ...pictures.flatMap(([id, name, part, x, box], i) => {
    const {start, width} = spans[i * 2];
    return [
      stroke(id + '-underline', `M${start+6} ${underlineY}q${(width-12)/2} 5 ${width-12} 0`),
      {...connector('found-pick-' + i, point(start + width / 2, underlineY + 3),
        i === 1 ? point(1387, 418) : point(x + 10, 409),
        {color: inkFor(name), bend: i === 1 ? point(1170, 437) : point(550, 390)}),
        boundDrawings: [id]},
      ...pictured(id, name, part, x, 680, 270, box),
    ];
  })], ids: quote.ids, highlights: quote.highlights};
}

function extract(id: string, parts: readonly string[], indices: number[], slots: string[],
  discovery = false) {
  const size = discovery ? 68 : 59, y = discovery ? 293 : 422, bottom = 788;
  const underlineY = y + size - 1;
  const slotHeight = discovery ? 126 : 118;
  const sentence = highlightedSentence(id, parts, 960, y, [], size);
  const total = writingWidth(parts.join(''), size);
  let next = 960 - total / 2;
  const spans = parts.map(text => {
    const width = writingWidth(text, size);
    const x = next;
    next += width;
    return {x, width};
  });
  return {strokes: [
    ...(discovery ? [quoteUnderline(id, parts, y - 1, size)] : [symbol(id + '-page', 'paper', 960, 315, 125)]),
    ...sentence,
    ...indices.flatMap((index, i) => {
      const {x, width} = spans[index], cx = x + width / 2;
      const lane = discovery ? [462, 1458][i] : indices.length === 2 ? [530, 1390][i] : [484, 1018, 1468][i];
      return [
        ...(discovery ? [] : [stroke(id + '-underline-' + i, `M${x + 8} ${underlineY}q${(width - 16) / 2} 6 ${width - 16} 0`)]),
        connector(id + '-maps-' + i, point(cx, underlineY + 4), point(lane, bottom - slotHeight / 2),
          {color: inkFor(slots[i]), bend: point(lane, (underlineY + bottom - slotHeight / 2) / 2)}),
        ...entity(id + '-slot-' + i, slots[i], lane, bottom, discovery ? 66 : 54, slotHeight,
          inkFor(slots[i])).drawing,
      ];
    }),
  ], textUnits: [parts.map((_, i) => id + '-' + i)], highlights: sentenceTypeHighlights(sentence, sourceKinds)};
}

function newPair() {
  const baseline = 694;
  return [
    ...pictured('new-person', terms.marie, 'peep-bun', 505, baseline, 312, 'new-who'),
    ...pictured('new-thing', terms.polonium, 'flask', 1415, baseline, 270, 'new-what'),
    boundArrow('new-edge', point(594, 578), point(1352, 578), ['new-person', 'new-thing'], entityPalette.thing),
  ];
}

function mismatch(id: string, verb: string): DesignedStill {
  const source = [terms.pierre, captions.topic, terms.radium, 'を', captions.discovered + '。'];
  if (source.join('') !== material[2].join('')) throw new Error('The comparison must quote the source sentence');
  const slotTop = 1.70, slotSize = 3.36;
  const unit = compactGroupScale({width: writingWidth(source.join(''), 1), height: .5 + slotTop + slotSize},
    frameRegions().art);
  const y = 410, rowTop = y + slotTop * unit, slotHeight = slotSize * unit;
  const rowY = rowTop + slotHeight / 2;
  const quote = sentence(id + '-quote', source, y, unit);
  let x = 960 - writingWidth(source.join(''), unit) / 2;
  const columns = source.map(value => {
    const width = writingWidth(value, unit), left = x;
    x += width;
    return {left, right: x, center: left + width / 2};
  });
  const toSlot = (i: number, kind: string, left: number, right: number) => {
    const center = (left + right) / 2, key = id + '-slot-' + i;
    const color = inkFor(kind);
    return {
      enclosure: key + '-outline', text: key + '-text',
      drawing: [enclosure(key + '-outline', center, rowY, right - left, slotHeight, color),
        words(key + '-text', kind, center, rowY, unit, color),
        stroke(key + '-underline', `M${columns[i].left + 5} ${y + .88 * unit}Q${center} ${y + .98 * unit} ${columns[i].right - 5} ${y + .88 * unit}`),
        stroke(key + '-guide', `M${center} ${y + .93 * unit}Q${center - 2} ${y + 1.20 * unit} ${center} ${rowTop}`)]
    };
  };
  const wordGap = .39 * unit;
  const whoRight = columns[1].left - wordGap;
  const who = toSlot(0, captions.person, whoRight - 4.7 * unit, whoRight);
  const what = toSlot(2, captions.thing, columns[2].left + wordGap, columns[3].left - wordGap);
  const underY = y + .88 * unit;
  const verbId = id + '-verb-pair';
  const verbEnd = columns[4].left + writingWidth(captions.discovered, unit);
  const verbX = (columns[4].left + verbEnd) / 2;
  const markY = (underY + rowY - .85 * unit) / 2;
  const patternVerb = id + '-pattern-verb', particle = id + '-particle';
  const patternText = [who.text, particle, what.text, patternVerb];
  return {
    id, relation: 'correspondence', shape: 'slots',
    strokes: [...quote.drawing, ...who.drawing, ...what.drawing,
      words(particle, captions.topic, columns[1].center, rowY, unit),
      leftLabel(patternVerb, verb, columns[3].left, rowY, unit, boardInk),
      stroke(id + '-verb-underline', `M${columns[4].left + 5} ${underY}Q${verbX} ${underY + 5} ${verbEnd - 5} ${underY}`),
      stroke(verbId, `M${verbX} ${underY + 2}Q${verbX + 4} ${markY} ${verbX} ${rowY - .85 * unit}`),
      {...resultMark(id + '-cross', '×', verbX, markY + 3, unit * 1.26), judge: verbId}],
    textUnits: [quote.ids, patternText],
    highlights: quote.highlights,
    compact: {
      rows: [quote.ids, [who.enclosure, particle, what.enclosure, patternVerb]], text: [...quote.ids, ...patternText],
      ink: {x: columns[0].left, y: y - .5 * unit, width: x - columns[0].left, height: rowTop + slotHeight - y + .5 * unit},
    },
  };
}

function sources() {
  const authors = [
    ['brin', captions.brin, 'peep-bun', 276], ['agichtein', captions.agichtein, 'peep-curls', 938],
    ['gravano', captions.gravano, 'peep-bun', 1600],
  ] as const;
  const pattern = entity('cycle-pattern', captions.sentencePattern, 680, 325, 62);
  const pair = entity('cycle-pair', captions.pair, 1255, 325, 62);
  const paperText = {titleOffset: -38, lineSpacing: 109, yearColor: entityPalette.year};
  const start = pattern.x + pattern.width / 2;
  const end = pair.x - pair.width / 2;
  return [
    ...pattern.drawing, ...pair.drawing,
    connector('cycle-to-pair', point(start, 295), point(end, 295), {bend: point(975, 174)}),
    connector('cycle-to-pattern', point(end, 357), point(start, 357), {bend: point(975, 434)}),
    ...authors.flatMap(([id, name, picture, x]) => pictured(id + '-drawing', name, picture, x, 671, 230, id + '-label')),
    ...paperSheet('dipre-paper', 'DIPRE', 1998, 515, 543, 270, 262, 64, boardInk, paperText),
    ...paperSheet('snowball-paper', 'Snowball', 2000, 1265, 543, 356, 262, 64, boardInk, paperText),
  ];
}

function overview(): StillStroke[] {
  return [
    ...documentStack('overview-docs', 435, 345, '', .82),
    ...nameBelow('overview-read', captions.documents, 'overview-docs', 435, 407),
    connector('overview-doc-to-pattern', point(571, 337), point(843, 347), {bend: point(709, 283)}),
    ...entity('overview-pattern', captions.sentencePattern, 960, 347, 55).drawing,
    {...connector('overview-pattern-to-graph', point(1077, 347), point(1360, 337), {bend: point(1220, 283)}),
      boundDrawings: ['overview-graph']},
    {...symbol('overview-graph', 'graph', 1455, 335, 178), mainSubject: 'object'},
    ...nameBelow('overview-graph-label', captions.relations, 'overview-graph', 1455, 408),
    arrow('overview-loop-drop', 960, 406, 960, 702),
    ...entity('overview-pair', captions.pairToPattern, 960, 761, 54).drawing,
    ...entity('overview-errors', captions.wrongPairs, 442, 761, 54).drawing,
    arrow('overview-wrong', 792, 731, 611, 781),
    ...entity('overview-limit', captions.separateNames, 1455, 761, 54).drawing,
    arrow('overview-to-limits', 1455, 561, 1455, 702),
    openEnclosure('overview-shape', {x: 756, y: 328, width: 405, height: 489}),
  ];
}

type StillStroke = Stroke & {mainSubject?: 'person' | 'object'; boundDrawings?: string[]; judge?: string};
export type CompactRows = {rows: string[][]; text: string[]};
export type SourceHighlights = ReturnType<typeof sentenceTypeHighlights>;
type DesignedStill = {id: string; relation: string; shape: string; strokes: StillStroke[]; textUnits?: string[][]; highlights?: SourceHighlights;
  compact?: CompactRows & {ink: {x: number; y: number; width: number; height: number}}};
const design = (id: string, relation: string, shape: string, strokes: StillStroke[], textUnits?: string[][]): DesignedStill =>
  ({id, relation, shape, strokes, textUnits});
const correspondence = (id: string, args: Parameters<typeof extract>) => {
  const {strokes, textUnits, highlights} = extract(...args);
  return {...design(id, 'correspondence', 'slots', strokes, textUnits), highlights};
};
const found = foundPair();
const added = quotedSentence('added', chapter.teachingMaterial![1], 289, 64);

export const designedStills: DesignedStill[] = [
  design('opening', 'flow', 'horizontal', [
    ...documentStack('opening-sheets', 470, 614, '', 1.33, 5),
    arrow('opening-read', 684, 584, 862, 584),
    ...computer('opening-machine', 1080, 574, 'ready', 1.2),
    arrow('opening-link', 1297, 584, 1420, 584),
    {...symbol('opening-graph', 'graph', 1530, 584, 185), mainSubject: 'object'},
    words('opening-title', captions.openingHeading, 960, 260, 76),
  ]),
  design('read-by-pattern-caption-1', 'growth', 'tree', [
    ...[430, 960, 1490].flatMap((x, i) => [
      ...documentStack('few-' + i, x, 414, '', .88, 0),
      facingConnector('grow-' + i, {id: 'few-' + i, x, y: 378.5, width: 264, height: 93},
        {id: 'many-' + i, x, y: 652, width: 264, height: 98}, 'down'),
      ...documentStack('many-' + i, x, 686, '', .88, 5),
      ...(i === 1 ? nameBelow('many-count', captions.tenThousand, 'many-1', x, 767, 58, -4, 110) : []),
    ]),
  ]),
  design('read-by-pattern-caption-2', 'flow', 'horizontal', [
    ...documentStack('pages', 478, 445, '', 1.28, 5),
    ...nameBelow('pages-count', captions.tenThousand, 'pages', 478, 562, 60),
    ...computer('machine', 1420, 412, 'question', 1.3).filter(part => part.id !== 'machine-question'),
    {...words('machine-question', '\uFF1F', 1420, 374, 64), judge: 'machine'},
    arrow('input', 686, 421, 1224, 421),
    ...bubble('find', captions.whereNames, 1353, 722, 63, point(1415, 588))
      .map(part => ({...part, auditContainer: part.id === 'find-outline'})),
  ]),
  correspondence('read-by-pattern-caption-3', ['research-shape', researchWords, [0, 2, 4], [captions.person, captions.place, captions.thing]]),
  correspondence('read-by-pattern-caption-4', ['pattern-shape', researchWords, [0, 2, 4], [captions.person, captions.place, captions.thing]]),
  correspondence('fill-the-pattern-caption-1', ['filled-shape', researchWords, [0, 2, 4], [terms.marie, terms.university, terms.radioactivity]]),
  design('fill-the-pattern-caption-2', 'flow', 'horizontal', researchGraph()),
  mismatch('fill-the-pattern-caption-3', captions.studiedObject),
  correspondence('fill-the-pattern-caption-4', ['discovery', discoveryWords, [0, 2], [captions.person, captions.thing], true]),
  design('fill-the-pattern-caption-5', 'flow', 'horizontal', toolScene()),
  design('bootstrap-patterns-caption-1', 'growth', 'tree', [
    {...referenceIllustration('author', 'peep-bun', 960, 358, 310), mainSubject: 'person'},
    ...[436, 960, 1484].flatMap((x, i) => [
      {...facingConnector('write-' + i, {id: 'author', x: 960, y: 358, width: 182, height: 310},
        {id: 'variant-' + i + '-outline', x, y: 730, width: 0, height: 118}, 'down'), boundDrawings: ['author']},
      ...entity('variant-' + i, [captions.studied, captions.discovered, captions.found][i], x, 730).drawing,
    ]),
  ]),
  design('bootstrap-patterns-caption-2', 'flow', 'horizontal', knownPair()),
  {...design('bootstrap-patterns-caption-3', 'correspondence', 'slots', found.strokes, [found.ids]), highlights: found.highlights},
  correspondence('bootstrap-patterns-caption-4', ['learned', learnedWords, [0, 2], [captions.person, captions.thing]]),
  {...design('bootstrap-patterns-caption-5', 'correspondence', 'slots', [
    ...added.drawing, ...newPair(),
  ], [added.ids]), highlights: added.highlights},
  design('bootstrap-patterns-caption-6', 'flow', 'cycle', sources()),
  mismatch('where-patterns-stop-caption-4', captions.foundObject),
  design('whole-captioned', 'flow', 'horizontal', overview()),
];
