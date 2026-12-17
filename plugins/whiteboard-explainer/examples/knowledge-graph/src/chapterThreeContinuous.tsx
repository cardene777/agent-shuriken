import {boardAccent, boardInk, symbol} from './videos/whiteboard/board/teachingDrawingParts';
import {entityPalette} from './videos/whiteboard/board/entityPalette';
import {readingAreas, relationPath} from './videos/whiteboard/board/accumulatingBoard.cjs';
import {boardParts, chapterThree, title} from './chapterThreeStoryboard';
import {makeAccumulatingChapter} from './accumulatingChapter';

const {boxed, illustrated, illustratedIcon, document, sentence, publication, factTable,
  judgment, pier, flask, discovery, terms} = boardParts;
const order = ['source', 'facts', 'papers', 'wording', 'learning'];
const areas = readingAreas(order, 3);
areas.facts = {x: 1810, y: 95};
areas.wording = {x: 0, y: 1070};
areas.learning = {x: 1775, y: 1170};
const {ink, cues, addStrokes, place, words, edge, fan, shaft, head, cue, overview, titleCard, teaser, bindLabel, spaceBoxes,
  pointAt, discard, initialize} = makeAccumulatingChapter(chapterThree, areas, order, 1800);

titleCard(title.strokes, -248, 2.38, {x: 960, y: 488}, -765, chapterThree.openingCaptions[0]);
cues.push({id: 'opening', text: chapterThree.openingCaptions[1], area: 'source', mode: 'read', add: [
  place('stack', 'source', document('stack', 4, 1.48), 959, 347),
  place('quotation', 'source', sentence('quotation', discovery, 1140), 959, 555, .97),
]});
cue(0, 0, 'source', 'read', [head(0, 'source'), words('rule', 'source', '研究した', 959, 783),
  place('source-cross', 'source', judgment('source-cross'), 1152, 783, .72)], {reuse: ['quotation']});
ink.rule.discardable = true;
ink['source-cross'].discardable = true;
cue(0, 1, 'source', 'read', [place('pierre', 'source', pier('pierre'), 363, 832, .67),
  place('radium', 'source', flask('radium'), 1050, 832, .77),
  edge('discovery-edge', 'source', 'relation', ['pierre', 'right', 70], ['radium', 'left', 70], '発見した', entityPalette.thing, 99)], {reuse: ['quotation'], erase: ['rule', 'source-cross']});
cue(0, 2, 'source', 'read', [words('one-triple', 'source', '1組', 746, 952)], {reuse: ['pierre', 'radium', 'discovery-edge']});
cue(0, 3, 'facts', 'pan', [head(0, 'facts', '-facts'),
  place('triple-table', 'facts', factTable('triple-table', '発見した', [
    [terms.pierre, '発見した', terms.radium], [terms.marie, '研究した', terms.radioactivity], [terms.alias, '受けた', terms.prize],
  ]), 960, 706, .73),
]);
cue(0, 4, 'papers', 'pan', [
  head(0, 'papers', '-papers', -26), place('banko', 'papers', illustrated('banko', 'バンコ', 'peep-bun', 345), 364, 421, .86),
  place('textrunner', 'papers', publication('textrunner', 'TextRunner', 2007, 642), 1060, 331, .84),
  edge('authored', 'papers', 'relation', ['banko', 'right', 40], ['textrunner', 'left', 40]),
]);
cue(0, 5, 'papers', 'read', [
  place('reverb', 'papers', publication('reverb', 'ReVerb', 2011, 556), 1052, 724, .77),
  edge('improve', 'papers', 'flow', ['textrunner', 'bottom', -8], ['reverb', 'top']),
]);
cue(0, 6, 'papers', 'read', [
  place('corenlp-tool', 'papers', illustratedIcon('corenlp-tool', 'CoreNLP', 'robot', 210), 1540, 333, .85),
  edge('tool-link', 'papers', 'flow', ['reverb', 'right'], ['corenlp-tool', 'bottom'], undefined, boardInk, 70,
    (a, b) => `M${a.x} ${a.y} H${b.x - 55} Q${b.x} ${a.y} ${b.x} ${a.y - 55} V${b.y}`),
]);
const paperNotes = discard('heading-0-papers', 'banko', 'textrunner', 'authored', 'reverb', 'improve', 'corenlp-tool', 'tool-link');
cue(1, 0, 'wording', 'pan', [
  head(1, 'wording', '', -58), place('meaning', 'wording', boxed('meaning', '同じ意味', 360), 1008, 239),
  ...['発見した', '見つけた', '見いだした'].map((label, i) =>
    place('verb-' + i, 'wording', boxed('verb-' + i, label, 320), 491 + i * 517, 706, .95)),
  ...fan('branch', 'wording', 'meaning', ['verb-0', 'verb-1', 'verb-2'], 472),
], {erase: paperNotes, eraseBeforePan: true});
spaceBoxes('verb-0', 'verb-1', 'verb-2');
cue(1, 1, 'wording', 'compare', [
  place('question', 'wording', boxed('question', 'どの矢印？', 420), 1527, 394, .76),
  edge('compare-link', 'wording', 'continuation', ['radium', 'right', 60], ['meaning', 'right'], undefined,
    boardInk, 70, (a, b) => `M${a.x} ${a.y} Q1870 ${b.y} ${b.x} ${b.y}`)],
  {compare: ['source', 'wording'], evidence: 'どの矢印', extent: {x: 80, y: 668, width: 1740, height: 1283},
    duringPan: ['compare-link'], reuse: ['discovery-edge', 'verb-0', 'verb-1', 'verb-2']});
ink.question.discardable = true;
cue(2, 0, 'facts', 'return', [], {reuse: ['triple-table']});
cue(2, 1, 'facts', 'read', [], {reuse: ['triple-table']});
const tablePoints = [
  pointAt('triple-table', 'この2つの名前', [terms.pierre, terms.radium]),
  pointAt('triple-table', '「発見した」の例', ['発見した']),
];
const underlineIds = tablePoints.flatMap(point => point.markIds);
cue(2, 2, 'facts', 'read', [words('same-people', 'facts', '同じ名前が出る文', 961, 340, 54), ...underlineIds],
  {reuse: ['triple-table'], pointsTo: tablePoints});
cue(2, 3, 'learning', 'pan', [
  head(2, 'learning', '', -10), place('examples', 'learning', illustratedIcon('examples', '学ぶ例', 'book', 145), 950, 302, .70),
  ...[472, 950, 1428].map((x, i) =>
    place('sample-doc-' + i, 'learning', document('sample-doc-' + i, 0, .93), x, 764, .76)),
  ...fan('example-branch', 'learning', 'examples', ['sample-doc-0', 'sample-doc-1', 'sample-doc-2'], 569),
], {erase: discard('same-people', ...underlineIds), eraseBeforePan: true});
cue(2, 4, 'wording', 'return', [
  place('learned', 'wording', boxed('learned', '「発見した」と見分ける', 650), 491, 900, .77),
  bindLabel('learned-tether', 'wording', 'verb-0', 'learned'),
],
  {reuse: ['verb-0', 'verb-1', 'verb-2'], erase: ['question']});
cue(2, 5, 'learning', 'return', [place('mintz', 'learning', publication('mintz', 'ミンツたち', 2009, 495), 1378, 354, .76)], {reuse: ['examples']});
cue(2, 6, 'learning', 'read', [place('false-example', 'learning',
  sentence('false-example', [terms.pierre, 'は', terms.radium, 'について講演した。'], 1310), 865, 882, .86),
  place('false-cross', 'learning', judgment('false-cross'), 1582, 882, .69)]);
ink['false-example'].discardable = true;
ink['false-cross'].discardable = true;
cue(3, 0, 'learning', 'read', [words('certainty', 'learning', '組ごとに確かさの点', 944, 882, 65)],
  {erase: ['false-example', 'false-cross'], reuse: ['examples']});
const exampleNotes = discard('heading-2', 'examples', 'mintz', 'certainty', ...[0, 1, 2].map(i => 'sample-doc-' + i),
  'example-branch-trunk', 'example-branch-joint', ...[0, 1, 2].map(i => 'example-branch-' + i));
cue(3, 1, 'learning', 'read', [head(3, 'learning', '', -12), place('nell', 'learning', publication('nell', 'NELL', 2010, 510), 480, 460, .83),
  place('certain', 'learning', boxed('certain', '確かさが高い組', 520), 1375, 568),
  edge('learn-loop', 'learning', 'relation', ['nell', 'right', -25], ['certain', 'left', -16], '学ぶ', boardInk, 103),
  edge('learn-return', 'learning', 'repetition', ['certain', 'bottom', -70], ['nell', 'right', 48])], {erase: exampleNotes});
cue(3, 2, 'learning', 'read', [
  place('vault', 'learning', publication('vault', 'Knowledge Vault', 2014, 665), 906, 530, .85),
  ...[540, 710].map((y, i) => {
    const key = 'reading-' + i;
    addStrokes(key, 'learning', 215, y - 63, [symbol(key, 'paper', 0, 0, 96)]);
    ink[key].bounds = {x: ink[key].anchor.x - 36, y: ink[key].anchor.y - 38, width: 72, height: 76};
    return key;
  }),
  ...[540, 710].map((y, i) => {
    const id = 'merge-input-' + i;
    return shaft(id, 'learning', 'merge', relationPath('converge', {x: 274, y: y - 63}, {x: 437, y: 530}), {x: 360, y: y - 63});
  }),
  edge('combine', 'learning', 'merging', {x: 437, y: 530}, ['vault', 'left']),
], {erase: discard('nell', 'certain', 'learn-loop', 'learn-return')});
cue(3, 3, 'learning', 'read', [place('score', 'learning', boxed('score', '組ごとの点', 373), 1580, 530),
  edge('scoring-edge', 'learning', 'straight', ['vault', 'right'], ['score', 'left'])]);
cue(3, 4, 'learning', 'read', [place('deepdive', 'learning', boxed('deepdive', 'DeepDive', 540), 480, 560)],
  {reuse: ['score'], erase: discard('vault', 'reading-0', 'reading-1', 'merge-input-0', 'merge-input-1', 'combine', 'scoring-edge')});
function scoredSymbol(id: string, name: 'person' | 'tag', x: number) {
  addStrokes(id, 'learning', x, 830, [symbol(id, name, 0, 0, 116, name === 'person' ? entityPalette.person : entityPalette.thing)]);
  ink[id].bounds = {x: ink[id].anchor.x - 58, y: ink[id].anchor.y - 58, width: 116, height: 116};
  return id;
}
cue(3, 5, 'learning', 'read', [place('result', 'learning', boxed('result', '点付きの組', 468), 1200, 830),
  edge('deepdive-edge', 'learning', 'straight', ['deepdive', 'right'], ['result', 'top', -76], '計算する', boardInk, 112),
  scoredSymbol('scored-person', 'person', 390), scoredSymbol('scored-object', 'tag', 678),
  edge('scored-pair', 'learning', 'straight', ['scored-person', 'right'], ['scored-object', 'left']),
  edge('pair-result', 'learning', 'straight', ['scored-object', 'right'], ['result', 'left']),
], {reuse: ['score']});
cue(3, 6, 'facts', 'return', [
  place('alias', 'facts', illustrated('alias', terms.alias, 'peep-curls', 279), 1465, 340, .66),
  place('marie', 'facts', illustrated('marie', terms.marie, 'peep-bun', 279), 455, 340, .66),
  words('separate', 'facts', '＝？', 960, 382, 69, boardAccent),
], {reuse: ['triple-table'], erase: discard('deepdive', 'deepdive-edge'), eraseBeforePan: true,
  onDemand: [{phrase: 'キュリー夫人', ids: ['alias']}, {phrase: 'マリー・キュリー', ids: ['marie']}]});
cue(3, 7, 'learning', 'return', [teaser('learning', 'following', '次の章　文を読むモデル', 320, .86)], {reuse: ['score']});

overview(chapterThree.point, 'learning', {x: 90, y: -700, width: 3450, height: 3200}, 1045, {
  erase: discard('following'),
  groups: [
    {area: 'wording', bounds: {x: 158, y: 70, width: 1562, height: 954}},
    {area: 'facts', bounds: {x: 180, y: 89, width: 1480, height: 845}},
  ],
});
export const {ContinuousRoot} = initialize();
