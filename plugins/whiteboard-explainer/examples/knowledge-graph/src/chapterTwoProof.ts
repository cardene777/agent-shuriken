import story from '../story.json';
import type {ContinuousProof, SheetArt, SheetWindow} from './videos/whiteboard/board/continuousSheet';
import {bubble, computer, connector, connectorLabel, documentStack, graphEdge, graphNode, highlightedSentence, letter,
  pairMark, paperSheet, patternSlot, researcher, resultMark, symbol, toolPart, type Hair, type Pose} from './videos/whiteboard/board/teachingDrawingParts';

const {terms} = story.example;
const chapter = story.chapters.find(item => item.id === 'extract-with-rules')!;
const p = (x: number, y: number) => ({x, y});

function publication(id: string, title: string, x: number, y: number) {
  const source = chapter.sources!.find(source => source.id === id);
  if (!source || source.kind !== 'paper' || !source.year) throw new Error('Missing publication for ' + id);
  return paperSheet(id, title, source.year, x, y);
}

function person(source: string, index: number, name: string, x: number, y: number, pose: Pose, hair: Hair, words: string) {
  return [...researcher(source + '-' + index, source, name, x, y, pose, hair),
    ...bubble(source + '-speech-' + index, words, x, y - 142)];
}

const hearst = [...person('hearst', 0, 'ハースト', 1300, 1091, 'pointing', 'wave', '文の形'),
  ...publication('hearst', '下位語', 1588, 1078)];
const spacy = toolPart('spacy', 'spaCy', 1005, 1090);
const dipre = [...person('dipre', 0, 'ブリン', 3045, 1220, 'holding', 'round', '組から型'),
  ...publication('dipre', 'DIPRE', 3318, 1197)];
const snowball = [
  ...person('snowball', 0, 'アギッチェイン', 2720, 1590, 'waving', 'arc', '型を探す'),
  ...person('snowball', 1, 'グラバーノ', 3015, 1590, 'thinking', 'side', '組を拾う'),
  ...publication('snowball', 'Snowball', 3302, 1582),
];

const drawings: Omit<SheetArt, 'x' | 'y' | 'scale'>[] = [
  {id: 'reading', strokes: [
    ...documentStack('documents', 415, 305, '1万', 1.32, 5),
    connector('to-computer', p(648, 316), p(835, 316)),
    ...computer('computer', 1034, 311, 'question', 1.13),
  ]},
  {id: 'sentence', strokes: [
    ...highlightedSentence('research', [terms.marie, 'は', terms.university, 'で', terms.radioactivity, 'を研究した。'],
      725, 615, [terms.marie, terms.university, terms.radioactivity], 46),
  ]},
  {id: 'patterns', introductions: {hearst, spacy}, strokes: [
    ...patternSlot('who', '人', 538, 793), letter('particle-one', 'は', 629, 793, 40),
    ...patternSlot('where', '場所', 751, 793), letter('particle-two', 'で', 868, 793, 40),
    ...patternSlot('what', '物', 962, 793), letter('phrase', 'を研究した', 1159, 793, 46),
    ...hearst, ...spacy,
  ]},
  {id: 'discovery', strokes: [
    ...patternSlot('who', '人', 1390, 877), letter('particle', 'は', 1476, 877, 38),
    ...patternSlot('what', '物', 1582, 877), letter('phrase', 'を発見した', 1528, 949, 44),
  ]},
  {id: 'graph', strokes: [
    ...graphNode('pierre', terms.pierre, '人', 2065, 877, 468),
    ...graphNode('marie', terms.marie, '人', 2065, 630, 468),
    ...graphNode('university', terms.university, '場所', 2755, 494, 285),
    ...graphNode('subject', terms.radioactivity, '物', 2755, 752, 285),
    ...graphEdge('studied-at', p(2320, 616), p(2591, 510), '研究した場所', p(2445, 477)),
    ...graphEdge('studied', p(2320, 644), p(2591, 740), '研究した', p(2454, 760)),
    ...graphEdge('discovered', p(2320, 877), p(2591, 921), '発見した', p(2440, 813)),
  ]},
  {id: 'radium', strokes: graphNode('radium', terms.radium, '物', 2755, 925, 285)},
  {id: 'known', strokes: [
    ...pairMark('known', 2651, 1131), letter('known-label', '分かっている組', 2651, 1220, 42),
  ]},
  {id: 'pairs', introductions: {dipre, snowball}, strokes: [
    connector('pair-to-pattern', p(2485, 1149), p(2108, 1317), {bend: p(2225, 1135), accent: true}),
    connector('pattern-to-pair', p(2406, 1378), p(2815, 1131), {bend: p(3010, 1360), accent: true}),
    ...dipre, ...snowball,
  ]},
  {id: 'new-pattern', strokes: [
    ...patternSlot('who', '人', 2164, 1365, 100), letter('particle', 'は', 2246, 1365, 36),
    ...patternSlot('what', '物', 2330, 1365, 100), letter('form', 'を見つけた', 2224, 1434),
  ]},
  {id: 'wrong', strokes: [
    ...chapter.teachingMaterial!.flatMap((words, index) =>
      highlightedSentence('other-' + index, words, 1440, 1540 + 110 * index, [], 48)),
    ...[1580, 1722].flatMap((y, index) => [
      ...pairMark('bad-' + index, 2050, y, .89), resultMark('cross-' + index, '×', 2255, y, 72),
    ]),
  ]},
  {id: 'wrong-pattern', strokes: [
    ...patternSlot('who', '人', 1650, 1365), letter('and', 'と', 1742, 1365, 39),
    ...patternSlot('thing', '物', 1842, 1365), letter('bad-pattern', '間違った型', 1742, 1434, 42),
  ]},
  {id: 'limits', strokes: [
    symbol('marie', 'person', 270, 1245, 128), symbol('alias', 'person', 860, 1245, 128),
    letter('marie-name', terms.marie, 270, 1372), letter('alias-name', terms.alias, 860, 1372),
    resultMark('same-question', '＝？', 565, 1250, 84),
    ...patternSlot('pattern', '型', 300, 1720), letter('outside-label', '型にない言い回し', 615, 1720),
    resultMark('outside', '×', 877, 1720, 84), connectorLabel('next-chapter', '次の章', 1210, 1720, 44),
  ]},
];
const art: SheetArt[] = drawings.map(drawing => ({...drawing, x: 0, y: 0, scale: 1}));

function view(id: string, title: string, lines: string[], include: string[], x: number, y: number, width: number): SheetWindow {
  return {id, title, lines, focus: id, include, camera: {x, y, width, height: width * 9 / 16}};
}

export const chapterTwoProof: ContinuousProof = {
  art,
  screens: [
    view('reading', '読みきれない', ['read-by-pattern-caption-2'], ['sentence'], 0, 0, 1450),
    view('patterns', '文の型', ['read-by-pattern-caption-4', 'fill-the-pattern-caption-5'], ['sentence', 'discovery'], 68, 492, 1810),
    view('graph', '図になる', ['fill-the-pattern-caption-2', 'fill-the-pattern-caption-4'], ['discovery', 'radium'], 1230, 340, 1820),
    view('pairs', '型を増やす', ['bootstrap-patterns-caption-4', 'bootstrap-patterns-caption-6'], ['radium', 'known', 'new-pattern'], 1860, 779, 1810),
    view('wrong', '間違いも増える', ['bootstrap-patterns-caption-7'], ['new-pattern', 'wrong-pattern'], 850, 1100, 1680),
    view('limits', '届かない所', ['where-patterns-stop-caption-3', 'where-patterns-stop-caption-4'], [], 0, 1050, 1460),
  ],
  links: [
    {showIn: 'patterns', reason: '文の場所を型に入れる', from: {art: 'sentence', stroke: 'research-2'},
      to: {art: 'patterns', stroke: 'where-outline'}, stroke: connector('sentence-to-pattern', p(737, 659), p(751, 738), {accent: true})},
    {showIn: 'graph', reason: '発見の型から人物を図に入れる', from: {art: 'discovery', stroke: 'what-outline'},
      to: {art: 'graph', stroke: 'pierre-outline'}, stroke: connector('pattern-to-graph', p(1660, 877), p(1810, 877), {accent: true})},
    {showIn: 'pairs', reason: '図のラジウムを分かっている組に戻す', from: {art: 'radium', stroke: 'radium-outline'},
      to: {art: 'known', stroke: 'known-tag'}, stroke: connector('graph-to-pair', p(2755, 984), p(2755, 1072), {accent: true})},
    {showIn: 'wrong', reason: '組から作る型が間違いを増やすこともある', from: {art: 'new-pattern', stroke: 'who-outline'},
      to: {art: 'wrong-pattern', stroke: 'thing-outline'}, stroke: connector('new-to-wrong', p(2093, 1365), p(1918, 1365), {accent: true})},
    {showIn: 'limits', reason: '型にない言い回しを次の章で扱う', from: {art: 'limits', stroke: 'outside'},
      to: {art: 'limits', stroke: 'next-chapter'}, stroke: connector('to-next-chapter', p(943, 1720), p(1120, 1720), {accent: true})},
  ],
};
