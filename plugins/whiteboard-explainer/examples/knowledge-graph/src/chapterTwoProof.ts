import story from '../story.json';
import type {ContinuousProof, SheetArt} from './videos/whiteboard/board/continuousSheet';
import {bubble, computer, connector, documentStack, graphEdge, graphNode, highlightedSentence, letter, pairMark,
  paperSheet, patternSlot, researcher, resultMark, symbol, toolPart, type Hair, type Pose} from './videos/whiteboard/board/teachingDrawingParts';
import type {IconName} from './videos/whiteboard/kit';

const {material, terms} = story.example;
const chapter = story.chapters.find(item => item.id === 'extract-with-rules')!;
const research = material[0].join('');
const p = (x: number, y: number) => ({x, y});

function publication(id: string, title: string, x: number, y: number) {
  const source = chapter.sources!.find(source => source.id === id);
  if (!source || source.kind !== 'paper' || !source.year) throw new Error('Missing publication for ' + id);
  return paperSheet(id, title, source.year, x, y);
}

function person(source: string, index: number, name: string, x: number, y: number, pose: Pose, hair: Hair, words: string) {
  return [...researcher(source + '-' + index, source, name, x, y, pose, hair), ...bubble(source + '-speech-' + index, words, x, y - 142)];
}

const hearst = [...person('hearst', 0, 'ハースト', 1110, 555, 'pointing', 'wave', '文の形'),
  ...publication('hearst', '下位語', 1358, 548)];
const spacy = toolPart('spacy', 'spaCy', 1250, 766);
const dipre = [...person('dipre', 0, 'ブリン', 1080, 427, 'holding', 'round', '組から型'),
  ...publication('dipre', 'DIPRE', 1355, 415)];
const snowball = [
  ...person('snowball', 0, 'アギッチェイン', 1000, 758, 'waving', 'arc', '型を探す'),
  ...person('snowball', 1, 'グラバーノ', 1296, 758, 'thinking', 'round', '組を拾う'),
  ...publication('snowball', 'Snowball', 1540, 733),
];

const layouts: (SheetArt & {title: string; lines: string[]})[] = [
  {id: 'reading', x: 0, y: 0, scale: 1, title: '読みきれない', lines: ['read-by-pattern-caption-2'], strokes: [
    ...documentStack('documents', 580, 335, '1万', 1.32, 5),
    connector('to-computer', p(812, 342), p(1055, 342)),
    ...computer('computer', 1260, 335, 'question', 1.19),
    ...highlightedSentence('example', [research], 910, 738),
  ]},
  {id: 'patterns', x: 1510, y: 65, scale: 1, title: '文の型', lines: ['read-by-pattern-caption-4', 'fill-the-pattern-caption-5'],
    introductions: {hearst, spacy}, strokes: [
      ...highlightedSentence('example', [terms.marie, 'は', terms.university, 'で', terms.radioactivity, 'を研究した。'], 961, 200,
        [terms.marie, terms.university, terms.radioactivity], 39),
      connector('to-slots', p(642, 247), p(642, 292), {accent: true}),
      ...patternSlot('who', '人', 488, 346), letter('particle-one', 'は', 576, 346, 38),
      ...patternSlot('where', '場所', 681, 346), letter('particle-two', 'で', 776, 346, 38),
      ...patternSlot('what', '物', 864, 346), letter('phrase', 'を研究した', 1047, 346, 38),
      ...patternSlot('second-who', '人', 488, 666), letter('particle-three', 'は', 576, 666, 38),
      ...patternSlot('second-what', '物', 671, 666), letter('phrase-two', 'を発見した', 847, 666, 38),
      ...hearst, ...spacy,
    ]},
  {id: 'graph', x: 3020, y: -50, scale: 1, title: '図になる', lines: ['fill-the-pattern-caption-2', 'fill-the-pattern-caption-4'], strokes: [
    ...graphNode('marie', terms.marie, '人', 735, 360, 480),
    ...graphNode('pierre', terms.pierre, '人', 735, 710, 480),
    ...graphNode('university', terms.university, '場所', 1445, 253, 285),
    ...graphNode('subject', terms.radioactivity, '物', 1445, 481, 285),
    ...graphNode('radium', terms.radium, '物', 1445, 710, 285),
    ...graphEdge('studied-at', p(996, 344), p(1281, 263), '研究した場所', p(1137, 200)),
    ...graphEdge('studied', p(996, 381), p(1281, 472), '研究した', p(1150, 521)),
    ...graphEdge('discovered', p(996, 710), p(1281, 710), '発見した', p(1139, 651)),
  ]},
  {id: 'pairs', x: 3020, y: 795, scale: 1, title: '型を増やす', lines: ['bootstrap-patterns-caption-4', 'bootstrap-patterns-caption-6'],
    introductions: {dipre, snowball}, strokes: [
      ...pairMark('known', 659, 426, 1.02), letter('known-label', '分かっている組', 659, 514, 42),
      connector('pair-to-pattern', p(834, 443), p(830, 673), {bend: p(927, 552), accent: true}),
      connector('pattern-to-pair', p(457, 679), p(479, 445), {bend: p(374, 553), accent: true}),
      ...patternSlot('who', '人', 526, 714, 100), letter('particle', 'は', 602, 714, 34),
      ...patternSlot('what', '物', 682, 714, 100), letter('form', 'を見つけた', 694, 806),
      ...dipre, ...snowball,
    ]},
  {id: 'wrong', x: 1510, y: 918, scale: 1, title: '間違いも増える', lines: ['bootstrap-patterns-caption-7'], strokes: [
    ...chapter.teachingMaterial!.flatMap((words, index) => highlightedSentence('other-' + index, words, 960, 382 + 109 * index, [], 49)),
    connector('find-wrong-pattern', p(727, 550), p(727, 686), {accent: true}),
    ...patternSlot('who', '人', 591, 753), letter('and', 'と', 678, 753, 38),
    ...patternSlot('thing', '物', 768, 753), letter('bad-pattern', '間違った型', 677, 872, 43),
    connector('to-wrong-pairs', p(848, 753), p(986, 753)),
    ...[753, 893].flatMap((y, index) => [...pairMark('wrong-' + index, 1162, y, .95), resultMark('cross-' + index, '×', 1375, y, 72)]),
  ]},
  {id: 'limits', x: 0, y: 805, scale: 1, title: '届かない所', lines: ['where-patterns-stop-caption-3', 'where-patterns-stop-caption-4'], strokes: [
    symbol('marie', 'person', 455, 416, 128), symbol('alias', 'person', 1121, 416, 128),
    letter('marie-name', terms.marie, 455, 557), letter('alias-name', terms.alias, 1121, 557),
    resultMark('same-question', '＝？', 807, 424, 84),
    ...patternSlot('pattern', '物', 520, 759), connector('to-unknown', p(599, 759), p(930, 759), {arrow: false}),
    resultMark('outside', '×', 1027, 759, 84), letter('outside-label', '型にない言い回し', 799, 842),
  ]},
];

type Transition = {id: string; first: IconName; second: IconName; reason: string; x: number; y: number};
const transitions: Transition[] = [
  {id: 'sentence-to-pattern', first: 'paper', second: 'tag', reason: '文書から文の型を見つける', x: 1715, y: 459},
  {id: 'pattern-to-graph', first: 'tag', second: 'graph', reason: '型から拾った言葉を図にする', x: 3225, y: 489},
  {id: 'graph-to-known-pair', first: 'graph', second: 'person', reason: '図から既知の組を選ぶ', x: 4260, y: 914},
  {id: 'pattern-to-error', first: 'cross', second: 'tag', reason: '間違った型から間違った組が出る', x: 3225, y: 1330},
  {id: 'error-to-limit', first: 'search', second: 'cross', reason: '拾えない言い回しも調べる', x: 1715, y: 1470},
];
const shared = transitions.map(({id, first, second, x, y}) =>
  ({id, x, y, scale: 1, strokes: [symbol('first', first, -73, 0, 62), symbol('second', second, 73, 0, 62)]}));
export const chapterTwoProof: ContinuousProof = {
  art: [...layouts, ...shared],
  screens: layouts.map(({id, title, lines, x, y}) => ({id, title, lines, focus: id, camera: {x, y, width: 1920, height: 1080}})),
  links: transitions.map(({id, x, y, reason}, index) => ({
    views: [layouts[index].id, layouts[index + 1].id],
    reason,
    from: {art: id, stroke: index < 3 ? 'first' : 'second'},
    to: {art: id, stroke: index < 3 ? 'second' : 'first'},
    stroke: connector(id, p(x + (index < 3 ? -25 : 25), y), p(x + (index < 3 ? 25 : -25), y), {accent: true}),
  })),
};
