import story from '../story.json';
const captions = story.stillWords;
import {enclosure, pen, type Stroke} from './videos/whiteboard/part1/chapterCore';
import {writingWidth} from './videos/whiteboard/kit';
import {openEnclosure} from './videos/whiteboard/board/continuousSheet';
import {referenceIllustration} from './videos/whiteboard/board/referenceIllustrations';
import {boardInk, bubble, computer, connector, documentStack, highlightedSentence,
  letter, paperSheet, resultMark, symbol} from './videos/whiteboard/board/teachingDrawingParts';

const {material, terms} = story.example;
const chapter = story.chapters.find(chapter => chapter.id === 'extract-with-rules')!;
const researchWords = [terms.marie, captions.topic, terms.university, captions.at, terms.radioactivity, captions.studiedFull];
const discoveryWords = [terms.pierre, captions.topic, terms.radium, captions.discoveredFull];
const learnedWords = [terms.pierre, captions.topic, terms.radium, captions.foundFull];
for (const [parts, source] of [[researchWords, material[0]], [discoveryWords, material[2]], [learnedWords, chapter.teachingMaterial![0]]]) {
  if (parts.join('') !== source.join('')) throw new Error('A captioned example must preserve the source sentence');
}
const point = (x: number, y: number) => ({x, y});
const words = (id: string, text: string, x: number, y: number, size = 58) => letter(id, text, x, y, size);
const arrow = (id: string, x: number, y: number, endX: number, endY: number) =>
  connector(id, point(x, y), point(endX, endY));
const stroke = (id: string, path: string) => pen(id, path, boardInk, 5);
const edgeLabel = (id: string, text: string, x: number, y: number, relationFor: string, size = 58) =>
  ({...words(id, text, x, y, size), relationFor});
const boundArrow = (id: string, from: ReturnType<typeof point>, to: ReturnType<typeof point>, boundDrawings: string[]) =>
  ({...connector(id, from, to), boundDrawings});

function entity(id: string, text: string, x: number, y: number, size = 56, height = 118) {
  const width = writingWidth(text, size) + 68;
  return {x, y, width, height, drawing: [
    enclosure(id + '-outline', x, y, width, height, boardInk), words(id + '-text', text, x, y - 1, size),
  ]};
}

function sentence(id: string, parts: readonly string[], y: number, size = 58) {
  return {drawing: highlightedSentence(id, parts, 960, y, [], size),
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
  baselineOffset = -1, height = 118) {
  const y = bottom + 35 + height / 2;
  const [box, label] = entity(id, text, x, y, size, height).drawing;
  return [{...box, attachment: {drawing, label: box.id}},
    baselineOffset === -1 ? label : words(label.id, text, x, y + baselineOffset, size)];
}

function pictured(id: string, label: string, drawing: Parameters<typeof referenceIllustration>[1],
  x: number, bottom: number, height: number, name = id + '-name'): StillStroke[] {
  return [
    {...referenceIllustration(id, drawing, x, bottom - height / 2, height),
      mainSubject: drawing.startsWith('peep-') ? 'person' : 'object'},
    ...nameBelow(name, label, id, x, bottom),
  ];
}

function researchGraph() {
  const baseline = 590;
  return [
    ...pictured('research-place', terms.university, 'building', 412, baseline, 205),
    ...pictured('research-person', terms.marie, 'peep-bun', 960, baseline, 355),
    ...pictured('research-object', terms.radioactivity, 'flask', 1508, baseline, 205),
    boundArrow('research-at', point(855, 492), point(510, 492), ['research-person', 'research-place']),
    boundArrow('research-studied', point(1065, 492), point(1443, 492), ['research-person', 'research-object']),
    edgeLabel('research-at-label', captions.at, 683, 413, 'research-at', 64),
    edgeLabel('research-studied-label', captions.studied, 1254, 413, 'research-studied'),
  ];
}

function toolScene(): StillStroke[] {
  return [
    ...pictured('hearst', captions.hearst, 'peep-curls', 444, 592, 340, 'hearst-name'),
    ...paperSheet('hearst-paper', captions.hearstPaper, 1992, 939, 370, 266, 295, 58),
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
    boundArrow('known-edge', point(594, 448), point(1352, 448), ['known-person', 'known-thing']),
    edgeLabel('known-rel', captions.discovered, 973, 362, 'known-edge'),
  ];
}

function foundPair() {
  const size = 58, y = 219, underlineY = 281;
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
      {...connector('found-pick-' + i, point(start + width / 2, underlineY + 3), point(x, 409), {bend: point(x, 337)}),
        boundDrawings: [id]},
      ...pictured(id, name, part, x, 680, 270, box),
    ];
  })], ids: quote.ids};
}

function extract(id: string, parts: readonly string[], indices: number[], slots: string[],
  discovery = false) {
  const size = discovery ? 68 : 59, y = discovery ? 223 : 354, bottom = 788;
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
    ...(discovery ? [quoteUnderline(id, parts, y - 1, size)] : [symbol(id + '-page', 'paper', 960, 247, 125)]),
    ...sentence,
    ...indices.flatMap((index, i) => {
      const {x, width} = spans[index], cx = x + width / 2;
      const lane = discovery ? [462, 1458][i] : indices.length === 2 ? [530, 1390][i] : [484, 1018, 1468][i];
      return [
        ...(discovery ? [] : [stroke(id + '-underline-' + i, `M${x + 8} ${underlineY}q${(width - 16) / 2} 6 ${width - 16} 0`)]),
        arrow(id + '-maps-' + i, cx, underlineY + 4, lane, bottom - slotHeight / 2),
        ...entity(id + '-slot-' + i, slots[i], lane, bottom, discovery ? 66 : 54, slotHeight).drawing,
      ];
    }),
  ], textUnits: [parts.map((_, i) => id + '-' + i)]};
}

function newPair() {
  const baseline = 694;
  return [
    ...pictured('new-person', terms.marie, 'peep-bun', 505, baseline, 312, 'new-who'),
    ...pictured('new-thing', terms.polonium, 'flask', 1415, baseline, 270, 'new-what'),
    boundArrow('new-edge', point(594, 578), point(1352, 578), ['new-person', 'new-thing']),
  ];
}

function patternRow(id: string, left: string, right: string, suffix: string, y: number) {
  return [...entity(id + '-a', left, 520, y).drawing, words(id + '-particle', captions.topic, 730, y),
    ...entity(id + '-b', right, 980, y).drawing, words(id + '-verb', suffix, 1360, y)];
}

function sources() {
  const authors = [
    ['brin', captions.brin, 'peep-bun', 403], ['agichtein', captions.agichtein, 'peep-curls', 906],
    ['gravano', captions.gravano, 'peep-bun', 1478],
  ] as const;
  const pattern = entity('cycle-pattern', captions.sentencePattern, 680, 245, 62);
  const pair = entity('cycle-pair', captions.pair, 1255, 245, 62);
  const start = pattern.x + pattern.width / 2;
  const end = pair.x - pair.width / 2;
  return [
    ...pattern.drawing, ...pair.drawing,
    connector('cycle-to-pair', point(start, 216), point(end, 216), {bend: point(975, 97)}),
    connector('cycle-to-pattern', point(end, 279), point(start, 279), {bend: point(975, 393)}),
    ...authors.flatMap(([id, name, picture, x]) => pictured(id + '-drawing', name, picture, x, 671, 234, id + '-label')),
    ...paperSheet('dipre-paper', 'DIPRE', 1998, 645, 495, 276, 320, 64, boardInk),
    ...paperSheet('snowball-paper', 'Snowball', 2000, 1196, 495, 352, 320, 64, boardInk),
  ];
}

function overview(): StillStroke[] {
  return [
    ...documentStack('overview-docs', 435, 347, '', .90),
    ...nameBelow('overview-read', captions.documents, 'overview-docs', 435, 417),
    connector('overview-doc-to-pattern', point(571, 347), point(843, 347), {bend: point(709, 278)}),
    ...entity('overview-pattern', captions.sentencePattern, 960, 347, 55).drawing,
    {...connector('overview-pattern-to-graph', point(1077, 347), point(1360, 347), {bend: point(1220, 278)}),
      boundDrawings: ['overview-graph']},
    {...symbol('overview-graph', 'graph', 1455, 347, 195), mainSubject: 'object'},
    ...nameBelow('overview-graph-label', captions.relations, 'overview-graph', 1455, 428),
    arrow('overview-loop-drop', 960, 406, 960, 725),
    ...entity('overview-pair', captions.pairToPattern, 960, 784, 54).drawing,
    ...entity('overview-errors', captions.wrongPairs, 442, 784, 54).drawing,
    arrow('overview-wrong', 792, 754, 611, 804),
    ...entity('overview-limit', captions.separateNames, 1455, 784, 54).drawing,
    arrow('overview-to-limits', 1455, 581, 1455, 725),
    openEnclosure('overview-shape', {x: 756, y: 267, width: 405, height: 574}),
  ];
}

type StillStroke = Stroke & {mainSubject?: 'person' | 'object'; boundDrawings?: string[]};
type DesignedStill = {id: string; relation: string; shape: string; strokes: StillStroke[]; textUnits?: string[][]};
const design = (id: string, relation: string, shape: string, strokes: StillStroke[], textUnits?: string[][]): DesignedStill =>
  ({id, relation, shape, strokes, textUnits});
const correspondence = (id: string, args: Parameters<typeof extract>) => {
  const {strokes, textUnits} = extract(...args);
  return design(id, 'correspondence', 'slots', strokes, textUnits);
};
const discovery = quotedSentence('different', material[2], 252, 66);
const found = foundPair();
const added = quotedSentence('added', chapter.teachingMaterial![1], 234, 64);
const outside = sentence('outside-example', material[2], 800, 68);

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
    ...documentStack('few', 432, 517, '', 1.21, 1),
    ...nameBelow('few-count', captions.three, 'few', 432, 552, 58, -1, 110),
    ...[310, 491, 672].flatMap((y, i) => [
      arrow('grow-' + i, 607, 521, 1420 - 100, y - 15),
      ...documentStack('many-' + i, 1420, y, '', .80, 5),
      ...(i === 2 ? nameBelow('many-count', captions.tenThousand, 'many-2', 1420, 747, 58, -4, 110) : []),
    ]),
  ]),
  design('read-by-pattern-caption-2', 'flow', 'horizontal', [
    ...documentStack('pages', 478, 445, '', 1.28, 5),
    ...nameBelow('pages-count', captions.tenThousand, 'pages', 478, 562, 60),
    ...computer('machine', 1420, 412, 'question', 1.3).filter(part => part.id !== 'machine-question'),
    words('machine-question', '\uFF1F', 1420, 374, 64),
    arrow('input', 686, 421, 1224, 421),
    ...bubble('find', captions.whereNames, 1353, 722, 63, point(1415, 588))
      .map(part => ({...part, auditContainer: part.id === 'find-outline'})),
  ]),
  correspondence('read-by-pattern-caption-3', ['research-shape', researchWords, [0, 2, 4], [captions.person, captions.place, captions.thing]]),
  correspondence('read-by-pattern-caption-4', ['pattern-shape', researchWords, [0, 2, 4], [captions.person, captions.place, captions.thing]]),
  correspondence('fill-the-pattern-caption-1', ['filled-shape', researchWords, [0, 2, 4], [terms.marie, terms.university, terms.radioactivity]]),
  design('fill-the-pattern-caption-2', 'flow', 'horizontal', researchGraph()),
  design('fill-the-pattern-caption-3', 'comparison', 'mirror', [
    ...discovery.drawing, ...patternRow('rejected-pattern', captions.person, captions.thing, captions.studiedObject, 747),
    resultMark('reject', '×', 960, 484, 132),
  ], [discovery.ids]),
  correspondence('fill-the-pattern-caption-4', ['discovery', discoveryWords, [0, 2], [captions.person, captions.thing], true]),
  design('fill-the-pattern-caption-5', 'flow', 'horizontal', toolScene()),
  design('bootstrap-patterns-caption-1', 'growth', 'tree', [
    {...referenceIllustration('author', 'peep-bun', 960, 322, 310), mainSubject: 'person'},
    {...stroke('author-trunk', 'M960 476V499'), boundDrawings: ['author']},
    ...[436, 960, 1484].flatMap((x, i) => [
      boundArrow('write-' + i, point(960, 499), point(x, 671), ['author']),
      ...entity('variant-' + i, [captions.studied, captions.discovered, captions.found][i], x, 730).drawing,
    ]),
  ]),
  design('bootstrap-patterns-caption-2', 'flow', 'horizontal', knownPair()),
  design('bootstrap-patterns-caption-3', 'correspondence', 'slots', found.strokes, [found.ids]),
  correspondence('bootstrap-patterns-caption-4', ['learned', learnedWords, [0, 2], [captions.person, captions.thing]]),
  design('bootstrap-patterns-caption-5', 'correspondence', 'slots', [
    ...added.drawing, ...newPair(),
  ], [added.ids]),
  design('bootstrap-patterns-caption-6', 'flow', 'cycle', sources()),
  design('where-patterns-stop-caption-4', 'cause', 'vertical', [
    ...patternRow('known-pattern', captions.person, captions.thing, captions.foundObject, 306), resultMark('outside', '×', 960, 490, 126),
    ...outside.drawing, stroke('outside-underline', 'M339 861Q960 867 1567 861'),
  ], [outside.ids]),
  design('whole-captioned', 'flow', 'horizontal', overview()),
];
