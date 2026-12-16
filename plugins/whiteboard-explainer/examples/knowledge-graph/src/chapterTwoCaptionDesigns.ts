import story from '../story.json';
const captions = story.stillWords;
import {enclosure, pen, type Stroke} from './videos/whiteboard/part1/chapterCore';
import {writingWidth} from './videos/whiteboard/kit';
import {openEnclosure} from './videos/whiteboard/board/continuousSheet';
import {referenceIllustration} from './videos/whiteboard/board/referenceIllustrations';
import {blackboardEraser, boardAccent, boardInk, computer, connector, documentStack, highlightedSentence,
  letter, resultMark, symbol} from './videos/whiteboard/board/teachingDrawingParts';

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

function entity(id: string, text: string, x: number, y: number, size = 56) {
  const width = writingWidth(text, size) + 68;
  const height = 118;
  return {x, y, width, height, drawing: [
    enclosure(id + '-outline', x, y, width, height, boardInk), words(id + '-text', text, x, y - 1, size),
  ]};
}

function sentence(id: string, parts: readonly string[], y: number, size = 58) {
  return {drawing: highlightedSentence(id, parts, 960, y, [], size),
    ids: parts.map((_, i) => id + '-' + i)};
}

function extract(id: string, parts: readonly string[], indices: number[], slots: string[]) {
  const size = 59, y = 354, bottom = 788;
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
    symbol(id + '-page', 'paper', 960, 229, 125),
    ...sentence,
    ...indices.flatMap((index, i) => {
      const {x, width} = spans[index], cx = x + width / 2;
      const lane = indices.length === 2 ? [530, 1390][i] : [484, 1018, 1468][i];
      return [
        stroke(id + '-underline-' + i, `M${x + 8} 412q${(width - 16) / 2} 6 ${width - 16} 0`),
        arrow(id + '-maps-' + i, cx, 416, lane, bottom - 59),
        ...entity(id + '-slot-' + i, slots[i], lane, bottom, 54).drawing,
      ];
    }),
  ], textUnits: [parts.map((_, i) => id + '-' + i)]};
}

function pair(id: string, left: string, right: string, kind: 'flask' | 'medal' = 'flask', relation?: string) {
  return [
    referenceIllustration(id + '-person', 'peep-bun', 505, 400, 300),
    referenceIllustration(id + '-thing', kind, 1415, 400, 270),
    ...entity(id + '-who', left, 505, 735, 56).drawing,
    ...entity(id + '-what', right, 1415, 735, 56).drawing,
    arrow(id + '-edge', 649, 427, 1275, 427),
    ...(relation ? [words(id + '-rel', relation, 960, 337, 58)] : []),
  ];
}

function graph() {
  return [
    ...pair('study', terms.marie, terms.radioactivity, 'flask', captions.studied),
    ...entity('place', terms.university, 960, 219, 58).drawing,
    arrow('place-line', 655, 325, 811, 265),
  ];
}

function patternRow(id: string, left: string, right: string, suffix: string, y: number) {
  return [...entity(id + '-a', left, 520, y).drawing, words(id + '-particle', captions.topic, 730, y),
    ...entity(id + '-b', right, 980, y).drawing, words(id + '-verb', suffix, 1360, y)];
}

function sources() {
  const authors = [
    ['brin', captions.brin, 'peep-bun', 400], ['agichtein', captions.agichtein, 'peep-curls', 914],
    ['gravano', captions.gravano, 'peep-bun', 1450],
  ] as const;
  const pattern = entity('cycle-pattern', captions.sentencePattern, 747, 191, 52);
  const pair = entity('cycle-pair', captions.pair, 1200, 191, 52);
  const start = pattern.x + pattern.width / 2;
  const end = pair.x - pair.width / 2;
  return [
    ...pattern.drawing, ...pair.drawing,
    arrow('cycle-to-pair', start, 146, end, 211),
    arrow('cycle-to-pattern', end, 238, start, 173),
    ...authors.flatMap(([id, name, picture, x]) => [
      referenceIllustration(id + '-drawing', picture, x, 433, 300),
      ...entity(id + '-label', name, x, 685, 54).drawing,
    ]),
    words('dipre', captions.dipreYear, 463, 830), words('snowball', captions.snowballYear, 1170, 830),
  ];
}

function overview() {
  return [
    ...documentStack('overview-docs', 435, 261, '', .75),
    words('overview-read', captions.documents, 435, 387),
    arrow('overview-doc-to-pattern', 585, 264, 808, 264),
    ...entity('overview-pattern', captions.sentencePattern, 960, 263, 55).drawing,
    arrow('overview-pattern-to-graph', 1096, 264, 1294, 264),
    symbol('overview-graph', 'graph', 1455, 263, 195), words('overview-graph-label', captions.relations, 1455, 416),
    arrow('overview-loop-drop', 960, 324, 960, 593),
    ...entity('overview-pair', captions.pairToPattern, 960, 652, 54).drawing,
    ...entity('overview-errors', captions.wrongPairs, 442, 652, 54).drawing,
    arrow('overview-wrong', 764, 652, 612, 652),
    ...entity('overview-limit', captions.separateNames, 1455, 652, 54).drawing,
    arrow('overview-to-limits', 1455, 469, 1455, 593),
    openEnclosure('overview-shape', {x: 754, y: 187, width: 410, height: 544}),
    ...blackboardEraser('overview-eraser', 1200, 755, 100, 115),
  ];
}

type DesignedStill = {id: string; relation: string; shape: string; strokes: Stroke[]; textUnits?: string[][]};
const design = (id: string, relation: string, shape: string, strokes: Stroke[], textUnits?: string[][]): DesignedStill =>
  ({id, relation, shape, strokes, textUnits});
const correspondence = (id: string, args: Parameters<typeof extract>) => {
  const {strokes, textUnits} = extract(...args);
  return design(id, 'correspondence', 'slots', strokes, textUnits);
};
const discovery = sentence('different', material[2], 240, 54);
const found = sentence('found', chapter.teachingMaterial![0], 264, 55);
const added = sentence('added', chapter.teachingMaterial![1], 189, 59);
const outside = sentence('outside-example', material[2], 795, 59);

export const designedStills: DesignedStill[] = [
  design('opening', 'flow', 'horizontal', [
    ...documentStack('opening-sheets', 400, 495, '', 1.33, 5),
    arrow('opening-read', 644, 465, 822, 465),
    ...computer('opening-machine', 1040, 455, 'ready', 1.2),
    arrow('opening-link', 1257, 465, 1380, 465),
    symbol('opening-graph', 'graph', 1490, 465, 185),
    words('opening-title', captions.openingHeading, 960, 180, 76),
    words('opening-stage', captions.openingFlow, 960, 781, 63),
  ]),
  design('read-by-pattern-caption-1', 'growth', 'tree', [
    ...documentStack('few', 960, 290, '', .95, 1), words('few-count', captions.three, 960, 394, 59),
    ...[465, 960, 1455].flatMap((x, i) => [
      arrow('grow-' + i, 960 + (i - 1) * 85, 454, x, 620),
      ...documentStack('many-' + i, x, 722, '', 1.05, 5),
      ...(i === 1 ? [words('many-count', captions.tenThousand, x, 867, 59)] : []),
    ]),
  ]),
  design('read-by-pattern-caption-2', 'flow', 'horizontal', [
    ...documentStack('pages', 493, 444, '', 1.45, 5), words('pages-count', captions.tenThousand, 493, 645, 59),
    ...computer('machine', 1420, 440, 'question', 1.45),
    arrow('input', 705, 441, 1208, 441), words('find', captions.whereNames, 960, 754, 65),
  ]),
  correspondence('read-by-pattern-caption-3', ['research-shape', researchWords, [0, 2, 4], [captions.person, captions.place, captions.thing]]),
  correspondence('read-by-pattern-caption-4', ['pattern-shape', researchWords, [0, 2, 4], [captions.person, captions.place, captions.thing]]),
  correspondence('fill-the-pattern-caption-1', ['filled-shape', researchWords, [0, 2, 4], [terms.marie, terms.university, terms.radioactivity]]),
  design('fill-the-pattern-caption-2', 'flow', 'horizontal', graph()),
  design('fill-the-pattern-caption-3', 'comparison', 'mirror', [
    ...discovery.drawing, ...patternRow('rejected-pattern', captions.person, captions.thing, captions.studiedObject, 700),
    resultMark('reject', '×', 960, 438, 132),
  ], [discovery.ids]),
  correspondence('fill-the-pattern-caption-4', ['discovery', discoveryWords, [0, 2], [captions.person, captions.thing]]),
  design('fill-the-pattern-caption-5', 'flow', 'horizontal', [
    referenceIllustration('hearst', 'peep-curls', 463, 380, 350),
    symbol('hearst-paper', 'paper', 961, 378, 255), symbol('tool', 'tool', 1455, 378, 255),
    ...entity('hearst-name', captions.hearst, 463, 737).drawing,
    words('paper-date', captions.hearstYear, 961, 736, 65), words('spacy', 'spaCy', 1455, 736, 65),
  ]),
  design('bootstrap-patterns-caption-1', 'growth', 'tree', [
    referenceIllustration('author', 'peep-bun', 960, 297, 225),
    ...[436, 960, 1484].flatMap((x, i) => [
      arrow('write-' + i, 960 + (i - 1) * 70, 451, x, 644),
      ...entity('variant-' + i, [captions.studied, captions.discovered, captions.found][i], x, 703).drawing,
    ]),
  ]),
  design('bootstrap-patterns-caption-2', 'flow', 'horizontal', pair('known', terms.pierre, terms.radium, 'flask', captions.discovered)),
  design('bootstrap-patterns-caption-3', 'flow', 'vertical', [
    ...found.drawing, symbol('find', 'search', 960, 497, 280),
    ...entity('search-who', terms.pierre, 487, 752, 52).drawing, ...entity('search-what', terms.radium, 1433, 752).drawing,
  ], [found.ids]),
  correspondence('bootstrap-patterns-caption-4', ['learned', learnedWords, [0, 2], [captions.person, captions.thing]]),
  design('bootstrap-patterns-caption-5', 'correspondence', 'slots', [
    ...added.drawing, ...pair('new', terms.marie, terms.polonium),
  ], [added.ids]),
  design('bootstrap-patterns-caption-6', 'flow', 'cycle', sources()),
  design('where-patterns-stop-caption-4', 'cause', 'vertical', [
    ...patternRow('known-pattern', captions.person, captions.thing, captions.foundObject, 306), resultMark('outside', '×', 960, 490, 126),
    ...outside.drawing,
  ], [outside.ids]),
  design('whole-captioned', 'flow', 'horizontal', overview()),
];
