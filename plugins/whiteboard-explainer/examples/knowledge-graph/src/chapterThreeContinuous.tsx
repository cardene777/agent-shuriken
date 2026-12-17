import {boardAccent, boardInk, symbol} from './videos/whiteboard/board/teachingDrawingParts';
import {entityPalette} from './videos/whiteboard/board/entityPalette';
import {relationPath} from './videos/whiteboard/board/accumulatingBoard.cjs';
import {boardParts, chapterThree, title} from './chapterThreeStoryboard';
import {makeAccumulatingChapter, type Point} from './accumulatingChapter';

const {boxed, illustrated, illustratedIcon, document, sentence, publication, factTable,
  judgment, pier, flask, discovery, terms} = boardParts;
const areas: Record<string, Point> = {
  source: {x: 0, y: 0}, wording: {x: 1810, y: 0}, learning: {x: 3620, y: 0},
  papers: {x: 0, y: 1160}, facts: {x: 1810, y: 1160}, scoring: {x: 3620, y: 1160},
};
const order = ['source', 'papers', 'wording', 'facts', 'learning', 'scoring'];
const {ink, cues, addStrokes, place, words, edge, fan, shaft, head, cue, overview, initialize} =
  makeAccumulatingChapter(chapterThree, areas, order);

// One origin for each piece of ink. Later captions identify it by key.
cues.push({id: 'title', text: chapterThree.openingCaptions[0], area: 'source', mode: 'read', focus: {x: 1810, y: -852},
  add: [addStrokes('title', 'wording', -1320, -1513, title.strokes, 2.38)]});
ink.title.anchor = {x: 2775, y: -335};
cues.push({id: 'opening', text: chapterThree.openingCaptions[1], area: 'source', mode: 'read', add: [
  place('stack', 'source', document('stack', 4, 1.48), 959, 347),
  place('quotation', 'source', sentence('quotation', discovery, 1140), 959, 555, .97),
]});
cue(0, 0, 'source', 'read', [head(0, 'source'), words('rule', 'source', '研究した', 959, 783),
  place('source-cross', 'source', judgment('source-cross'), 1152, 783, .72)], {reuse: ['quotation']});
ink.rule.discardable = true;
ink['source-cross'].discardable = true;
cue(0, 1, 'source', 'read', [place('pierre', 'source', pier('pierre'), 559, 770, .67),
  place('radium', 'source', flask('radium'), 1362, 770, .77),
  edge('discovery-edge', 'source', 'relation', ['pierre', 'right', 70], ['radium', 'left', 70], '発見した', entityPalette.thing, 99)], {reuse: ['quotation'], erase: ['rule', 'source-cross']});
cue(0, 2, 'source', 'read', [words('one-triple', 'source', '1組', 1005, 894)], {reuse: ['pierre', 'radium', 'discovery-edge']});
cue(0, 3, 'facts', 'pan', [
  place('triple-table', 'facts', factTable('triple-table', '発見した', [
    [terms.pierre, '発見した', terms.radium], [terms.marie, '研究した', terms.radioactivity], [terms.alias, '受けた', terms.prize],
  ]), 960, 706, .73),
  place('marie', 'facts', illustrated('marie', terms.marie, 'peep-bun', 279), 455, 340, .66),
  place('alias', 'facts', illustrated('alias', terms.alias, 'peep-curls', 279), 1465, 340, .66),
]);
cue(0, 4, 'papers', 'pan', [
  head(0, 'papers', '-papers', -26), place('banko', 'papers', illustrated('banko', 'バンコ', 'peep-bun', 345), 390, 421, .86),
  place('textrunner', 'papers', publication('textrunner', 'TextRunner', 2007, 642), 1060, 331, .84),
  edge('authored', 'papers', 'relation', ['banko', 'right', 40], ['textrunner', 'left', 40]),
]);
cue(0, 5, 'papers', 'read', [
  place('reverb', 'papers', publication('reverb', 'ReVerb', 2011, 556), 1052, 704, .77),
  edge('improve', 'papers', 'flow', ['textrunner', 'bottom', -8], ['reverb', 'top']),
]);
cue(0, 6, 'papers', 'read', [place('corenlp-tool', 'papers', illustratedIcon('corenlp-tool', 'CoreNLP', 'robot', 153), 1560, 795, .71),
  edge('tool-link', 'papers', 'flow', ['reverb', 'right'], ['corenlp-tool', 'left'])]);
cue(1, 0, 'wording', 'pan', [
  head(1, 'wording'), place('meaning', 'wording', boxed('meaning', '同じ意味', 360), 960, 294),
  ...['発見した', '見つけた', '見いだした'].map((label, i) =>
    place('verb-' + i, 'wording', boxed('verb-' + i, label, 320), 486 + i * 468, 718, .95)),
  ...fan('branch', 'wording', 'meaning', ['verb-0', 'verb-1', 'verb-2'], 492),
]);
cue(1, 1, 'wording', 'compare', [
  words('question', 'wording', 'どの矢印？', 959, 908, 71),
  edge('compare-link', 'wording', 'continuation', ['radium', 'right', 60], ['verb-0', 'left'])],
  {compare: ['source', 'wording'], evidence: 'どの矢印', extent: {x: 290, y: 118, width: 3133, height: 834},
    duringPan: ['compare-link'], reuse: ['discovery-edge', 'verb-0', 'verb-1', 'verb-2']});
ink.question.discardable = true;
cue(2, 0, 'facts', 'return', [head(2, 'facts', '-facts')], {reuse: ['triple-table']});
cue(2, 1, 'facts', 'read', [], {reuse: ['triple-table']});
cue(2, 2, 'facts', 'read', [words('same-people', 'facts', '同じ名前が出る文', 961, 267, 54)], {reuse: ['triple-table']});
cue(2, 3, 'learning', 'pan', [
  head(2, 'learning'), place('examples', 'learning', illustratedIcon('examples', '学ぶ例', 'book', 145), 950, 307, .70),
  ...[472, 950, 1428].map((x, i) =>
    place('sample-doc-' + i, 'learning', document('sample-doc-' + i, 0, .93), x, 734, .76)),
  ...fan('example-branch', 'learning', 'examples', ['sample-doc-0', 'sample-doc-1', 'sample-doc-2'], 552),
]);
cue(2, 4, 'wording', 'return', [words('learned', 'wording', '「発見した」と見分ける', 960, 884, 66)],
  {reuse: ['verb-0', 'verb-1', 'verb-2'], erase: ['question']});
cue(2, 5, 'learning', 'return', [place('mintz', 'learning', publication('mintz', 'ミンツたち', 2009, 495), 1378, 354, .76)], {reuse: ['examples']});
cue(2, 6, 'learning', 'read', [place('false-example', 'learning',
  sentence('false-example', [terms.pierre, 'は', terms.radium, 'について講演した。'], 1310), 865, 862, .86),
  place('false-cross', 'learning', judgment('false-cross'), 1582, 862, .69)]);
ink['false-example'].discardable = true;
ink['false-cross'].discardable = true;
cue(3, 0, 'learning', 'read', [words('certainty', 'learning', '組ごとに確かさの点', 944, 862, 65)],
  {erase: ['false-example', 'false-cross'], reuse: ['examples']});
cue(3, 1, 'scoring', 'pan', [head(3, 'scoring', '', -12), place('nell', 'scoring', publication('nell', 'NELL', 2010, 510), 593, 334, .83),
  place('certain', 'scoring', boxed('certain', '確かな組', 370), 1380, 453),
  edge('learn-loop', 'scoring', 'relation', ['nell', 'right', -25], ['certain', 'left', -16], '学ぶ', boardInk, 103),
  edge('learn-return', 'scoring', 'repetition', ['certain', 'bottom', -70], ['nell', 'right', 48])]);
cue(3, 2, 'scoring', 'read', [
  place('vault', 'scoring', publication('vault', 'Knowledge Vault', 2014, 665), 788, 622, .66),
  ...[540, 710].map((y, i) => {
    const key = 'reading-' + i;
    addStrokes(key, 'scoring', 209, y, [symbol(key, 'paper', 0, 0, 76)]);
    ink[key].bounds = {x: ink[key].anchor.x - 36, y: ink[key].anchor.y - 38, width: 72, height: 76};
    return key;
  }),
  ...[540, 710].map((y, i) => {
    const id = 'merge-input-' + i;
    return shaft(id, 'scoring', 'merge', relationPath('converge', {x: 261, y}, {x: 389, y: 622}), {x: 360, y});
  }),
  edge('combine', 'scoring', 'merging', {x: 389, y: 622}, ['vault', 'left']),
]);
cue(3, 3, 'scoring', 'read', [place('score', 'scoring', boxed('score', '組ごとの点', 373), 1390, 622),
  edge('scoring-edge', 'scoring', 'flow', ['vault', 'right'], ['score', 'left'])]);
cue(3, 4, 'scoring', 'read', [words('deepdive', 'scoring', 'DeepDive', 640, 833, 60)], {reuse: ['score']});
cue(3, 5, 'scoring', 'read', [words('result', 'scoring', '点付きの組', 1340, 833, 55),
  edge('deepdive-edge', 'scoring', 'relation', ['deepdive', 'right'], ['result', 'left'], '計算する', boardInk, 79)], {reuse: ['score']});
cue(3, 6, 'facts', 'return', [words('separate', 'facts', '＝？', 960, 382, 69, boardAccent)], {reuse: ['marie', 'alias']});
cue(3, 7, 'scoring', 'return', [place('following', 'scoring', boxed('following', '次の章　文を読むモデル', 1640, true), 977, 943, .69)], {reuse: ['score']});

overview(chapterThree.point, 'scoring', {x: 0, y: -595, width: 5460, height: 2840}, 1045);
export const {ContinuousRoot} = initialize();
