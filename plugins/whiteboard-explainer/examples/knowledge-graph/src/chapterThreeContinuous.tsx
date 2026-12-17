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
areas.papers = {x: 3540, y: 475};
areas.wording = {x: 0, y: 1070};
areas.learning = {x: 1775, y: 1170};
const {ink, cues, addStrokes, place, words, edge, fan, shaft, head, cue, overview, titleCard, teaser, bindLabel, spaceBoxes,
  pointAt, discard, initialize} = makeAccumulatingChapter(chapterThree, areas, order, 2585);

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
], {erase: discard('heading-0-facts'), eraseBeforePan: true});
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
cue(2, 0, 'facts', 'return', [head(2, 'facts', '-facts')], {reuse: ['triple-table']});
cue(2, 1, 'facts', 'read', [], {reuse: ['triple-table']});
const tablePoints = [
  pointAt('triple-table', 'この2つの名前', [terms.pierre, terms.radium]),
  pointAt('triple-table', '「発見した」の例', ['発見した']),
];
const markerIds = tablePoints.flatMap(point => point.markIds);
cue(2, 2, 'facts', 'read', [words('same-people', 'facts', '同じ名前が出る文', 961, 340, 54), ...markerIds],
  {reuse: ['triple-table'], pointsTo: tablePoints});
cue(2, 3, 'learning', 'pan', [
  head(2, 'learning', '', -10), place('examples', 'learning', illustratedIcon('examples', '学ぶ例', 'book', 145), 950, 302, .70),
  ...[472, 950, 1428].map((x, i) =>
    place('sample-doc-' + i, 'learning', document('sample-doc-' + i, 0, .93), x, 764, .76)),
  ...fan('example-branch', 'learning', 'examples', ['sample-doc-0', 'sample-doc-1', 'sample-doc-2'], 569),
], {erase: discard('same-people', ...markerIds), eraseBeforePan: true});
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
cue(3, 0, 'learning', 'read', [words('certainty', 'learning', '組ごとに確かさを付ける', 944, 882, 65)],
  {erase: ['false-example', 'false-cross'], reuse: ['examples']});
const exampleNotes = discard('mintz', 'certainty');
cue(3, 1, 'papers', 'return', [head(3, 'papers', '', -12), place('nell', 'papers', publication('nell', 'NELL', 2010, 510), 480, 460, .83),
  place('certain', 'papers', boxed('certain', '確かさが高い組', 520), 1375, 568),
  edge('learn-loop', 'papers', 'relation', ['nell', 'right', -25], ['certain', 'left', -16], '学ぶ', boardInk, 103),
  edge('learn-return', 'papers', 'repetition', ['certain', 'bottom', -70], ['nell', 'right', 48])],
  {reuse: [], revisit: true, erase: exampleNotes, eraseBeforePan: true});
cue(3, 2, 'papers', 'read', [
  place('vault', 'papers', publication('vault', 'Knowledge Vault', 2014, 665), 906, 530, .85),
  ...[540, 710].map((y, i) => {
    const key = 'reading-' + i;
    addStrokes(key, 'papers', 215, y - 63, [symbol(key, 'paper', 0, 0, 96)]);
    ink[key].bounds = {x: ink[key].anchor.x - 36, y: ink[key].anchor.y - 38, width: 72, height: 76};
    return key;
  }),
  ...[540, 710].map((y, i) => {
    const id = 'merge-input-' + i;
    shaft(id, 'papers', 'merge', relationPath('converge', {x: 274, y: y - 63}, {x: 437, y: 530}), {x: 360, y: y - 63});
    ink[id].requires = ['reading-' + i, 'vault'];
    return id;
  }),
  edge('combine', 'papers', 'merging', {x: 437, y: 530}, ['vault', 'left']),
], {erase: discard('nell', 'certain')});
cue(3, 3, 'papers', 'read', [
  place('score', 'papers', boxed('score', '組ごとの確かさ', 440), 960, 323, .78),
  place('rated-pierre', 'papers', boxed('rated-pierre', terms.pierre, 495), 455, 625, .87),
  place('rated-radium', 'papers', boxed('rated-radium', terms.radium, 325), 1460, 625, .93),
  edge('rated-discovery', 'papers', 'relation', ['rated-pierre', 'right', -25], ['rated-radium', 'left', -25],
    '発見した　確か', entityPalette.thing, 101),
  edge('rated-lecture', 'papers', 'repetition', ['rated-pierre', 'right', 32], ['rated-radium', 'left', 32],
    '講演した　要確認', boardAccent, -147, undefined, true),
], {erase: discard('vault', 'reading-0', 'reading-1'),
  onDemand: [{phrase: '確かさを求めました', ids: ['rated-pierre', 'rated-radium', 'rated-discovery', 'rated-lecture']}]});
cue(3, 4, 'papers', 'read', [place('deepdive', 'papers', boxed('deepdive', 'DeepDive', 425), 960, 330, .86)],
  {reuse: ['rated-pierre'], erase: discard('score')});
cue(3, 5, 'papers', 'read', [place('result', 'papers', boxed('result', '確かさ付きの組', 468), 960, 330, .84)],
  {reuse: ['rated-pierre', 'rated-radium'], erase: discard('deepdive')});
cue(3, 6, 'facts', 'return', [
  place('alias', 'facts', illustrated('alias', terms.alias, 'peep-curls', 279), 1465, 340, .66),
  place('marie', 'facts', illustrated('marie', terms.marie, 'peep-bun', 279), 455, 340, .66),
  words('separate', 'facts', '＝？', 960, 382, 69, boardAccent, 'judgment'),
], {reuse: ['triple-table'], erase: discard('result'), eraseBeforePan: true,
  onDemand: [{phrase: 'キュリー夫人', ids: ['alias']}, {phrase: 'マリー・キュリー', ids: ['marie']}]});
cue(3, 7, 'papers', 'return', [teaser('papers', 'following', '次の章　文を読むモデル', 315, .86)], {reuse: ['rated-pierre']});

overview(chapterThree.point, 'papers', {x: 75, y: -595, width: 5210, height: 2905}, 1045, {
  erase: discard('following'),
  groups: [
    {area: 'source', bounds: {x: 115, y: 72, width: 1570, height: 950}},
    {area: 'wording', bounds: {x: 158, y: 70, width: 1562, height: 954}},
    {area: 'facts', bounds: {x: 180, y: 89, width: 1480, height: 845}},
    {area: 'learning', bounds: {x: 145, y: 64, width: 1535, height: 826}},
    {area: 'papers', bounds: {x: 145, y: 65, width: 1535, height: 825}},
  ],
});
export const {ContinuousRoot} = initialize();
