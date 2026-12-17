import {boardAccent, boardInk, symbol} from './videos/whiteboard/board/teachingDrawingParts';
import {gold} from './videos/whiteboard/kit';
import {pen} from './videos/whiteboard/part1/chapterCore';
import {entityPalette} from './videos/whiteboard/board/entityPalette';
import {readingAreas} from './videos/whiteboard/board/accumulatingBoard.cjs';
import {boardParts, chapterThree} from './chapterThreeStoryboard';
import {makeAccumulatingChapter} from './accumulatingChapter';

const {boxed, illustrated, illustratedIcon, document, sentence, publication, factTable,
  judgment, pier, flask, discovery, terms} = boardParts;
const order = ['intro', 'extract', 'wording', 'facts', 'certainty', 'aliases'];
const areas = readingAreas(order, 3);
const {cues, addStrokes, place, words, edge, fan, head, cue, teaser, spaceBoxes, bindLabel, labelEdge,
  pointAt, initialize} = makeAccumulatingChapter(chapterThree, areas, order, undefined,
  {x: -135, y: -480, width: 5700, height: 3206.25});

cues.push({id: 'title', area: 'intro', mode: 'read', text: chapterThree.openingCaptions[0], add: [
  words('heading-intro', 'intro', '第3章', 935, 243, 87, '#137e92'),
  words('chapter-name', 'intro', chapterThree.title, 935, 475, 121),
  addStrokes('chapter-underline', 'intro', 350, 573, [pen('chapter-underline', 'M0 4 Q390 -8 1160 6', gold, 14)]),
]});
cues.push({id: 'opening', area: 'intro', mode: 'read', text: chapterThree.openingCaptions[1], add: [
  place('intro-doc', 'intro', illustratedIcon('intro-doc', '文書', 'paper', 180), 385, 770, .90),
  place('intro-verbs', 'intro', illustratedIcon('intro-verbs', '動詞', 'graph', 160), 920, 770, .90),
  place('intro-facts', 'intro', illustratedIcon('intro-facts', '分かっている事実', 'table', 171), 1440, 770, .90),
]});

cue(0, 0, 'extract', 'pan', [head(0, 'extract', '', -14),
  place('quotation', 'extract', sentence('quotation', discovery, 1410), 935, 353, .87),
  words('previous-method', 'extract', '型に無い言い回し', 1150, 475, 54),
  bindLabel('type-mismatch-note', 'extract', 'quotation', 'previous-method')]);
cue(0, 1, 'extract', 'read', [
  place('pierre', 'extract', pier('pierre'), 454, 578, .69),
  place('radium', 'extract', flask('radium'), 1410, 578, .71),
  edge('discovery-edge', 'extract', 'relation', ['pierre', 'right'], ['radium', 'left'], '発見した', entityPalette.thing, 94),
]);
cue(0, 2, 'extract', 'read', [], {reuse: ['discovery-edge', 'pierre', 'radium']});
cue(0, 3, 'extract', 'read', [place('other-docs', 'extract', document('other-docs', 2, .83), 1490, 217, .75)]);
cue(0, 4, 'extract', 'read', [
  place('text-runner', 'extract', publication('text-runner', 'TextRunner', 2007, 455, 230), 512, 864, .80),
  place('banko', 'extract', illustrated('banko', 'バンコたち', 'peep-bun', 170), 183, 847, .63),
  bindLabel('text-runner-author', 'extract', 'text-runner', 'banko', 'left'),
]);
cue(0, 5, 'extract', 'read', [
  place('reverb', 'extract', publication('reverb', 'ReVerb', 2011, 416, 230), 1061, 864, .80),
  edge('text-runner-to-reverb', 'extract', 'straight', ['text-runner', 'right'], ['reverb', 'left']),
]);
cue(0, 6, 'extract', 'read', [
  place('corenlp', 'extract', illustratedIcon('corenlp', 'CoreNLP', 'robot', 155), 1585, 825, .80),
  edge('reverb-to-corenlp', 'extract', 'straight', ['reverb', 'right'], ['corenlp', 'left']),
]);

cue(1, 0, 'wording', 'pan', [
  head(1, 'wording', '', -42),
  place('meaning', 'wording', boxed('meaning', '同じ意味', 360), 931, 263),
  ...['発見した', '見つけた', '見いだした'].map((label, i) =>
    place('wording-' + i, 'wording', boxed('wording-' + i, label, 332), 404 + i * 527, 738, .96)),
  ...fan('wording-branch', 'wording', 'meaning', ['wording-0', 'wording-1', 'wording-2'], 492),
]);
spaceBoxes('wording-0', 'wording-1', 'wording-2');
cue(1, 1, 'wording', 'read', [place('which', 'wording', boxed('which', 'どの矢印？', 440), 931, 921, .84)]);

cue(2, 0, 'facts', 'pan', [head(2, 'facts'),
  place('fact-table', 'facts', factTable('fact-table', '発見した'), 933, 441, .96)]);
cue(2, 1, 'facts', 'read', [], {reuse: ['fact-table']});
const points = [
  pointAt('fact-table', 'この2つの名前', [terms.pierre, terms.radium]),
  pointAt('fact-table', '「発見した」の例', ['発見した']),
];
cue(2, 2, 'facts', 'read', points.flatMap(point => point.markIds), {pointsTo: points});
cue(2, 3, 'facts', 'read', [
  place('examples', 'facts', illustratedIcon('examples', '学ぶ例が集まる', 'book', 140), 453, 734, .90),
  place('example-docs', 'facts', document('example-docs', 3, 1.09), 1055, 770, .92),
  edge('gather-examples', 'facts', 'relation', ['examples', 'right', 18], ['example-docs', 'left', 0], undefined),
]);
cue(2, 4, 'facts', 'read', [labelEdge('recognize', 'gather-examples', '発見したと判断', 127, -55)]);
cue(2, 5, 'facts', 'read', [place('mintz', 'facts', publication('mintz', 'ミンツたち', 2009, 490, 247), 1519, 711, .80)]);
cue(2, 6, 'facts', 'read', [
  place('false-example', 'facts', sentence('false-example', [terms.radium, 'について講演した'], 1060), 1170, 962, .98),
  place('false-cross', 'facts', judgment('false-cross'), 1645, 962, .77),
]);

cue(3, 0, 'certainty', 'pan', [
  head(3, 'certainty', '', -17), place('rated-pierre', 'certainty', pier('rated-pierre'), 377, 427, .77),
  place('rated-radium', 'certainty', flask('rated-radium'), 1472, 450, .84),
  words('score', 'certainty', '組ごとの確かさ', 950, 303, 70),
]);
cue(3, 1, 'certainty', 'read', [
  place('nell', 'certainty', publication('nell', 'NELL', 2010, 363, 235), 405, 819, .88),
  words('nell-purpose', 'certainty', '次の学びに使う', 405, 969, 58),
]);
cue(3, 2, 'certainty', 'read', [
  place('vault', 'certainty', publication('vault', 'Knowledge Vault', 2014, 570, 235), 938, 819, .88),
  words('vault-purpose', 'certainty', '読み方を合わせる', 938, 969, 58),
]);
cue(3, 3, 'certainty', 'read', [
  edge('rated-discovery', 'certainty', 'relation', ['rated-pierre', 'right', -27], ['rated-radium', 'left', -27],
    '発見した　確か', entityPalette.thing, 98),
  edge('rated-lecture', 'certainty', 'relation', ['rated-pierre', 'right', 17], ['rated-radium', 'left', 17],
    '講演した　要確認', boardAccent, -104, (a, b) =>
      `M${a.x} ${a.y} Q${(a.x+b.x)/2} ${(a.y+b.y)/2+75} ${b.x} ${b.y}`, true),
]);
cue(3, 4, 'certainty', 'read', [
  place('deepdive', 'certainty', illustratedIcon('deepdive', 'DeepDive', 'robot', 155), 1495, 795, .81),
  words('deepdive-purpose', 'certainty', '確かさを計算する', 1495, 969, 58),
]);
cue(3, 5, 'certainty', 'read', []);

cue(3, 6, 'aliases', 'pan', [
  words('heading-aliases', 'aliases', '別々の名前', 933, 170, 82, '#5140ae'),
  addStrokes('alias-heading-rule', 'aliases', 690, 221, [pen('alias-heading-rule', 'M0 0 Q240 -5 486 2', '#5140ae', 7)]),
  place('alias', 'aliases', illustrated('alias', terms.alias, 'peep-curls', 389, 554), 451, 500, .87),
  place('marie', 'aliases', illustrated('marie', terms.marie, 'peep-bun', 389, 554), 1417, 500, .87),
  words('alias-question', 'aliases', '＝？', 933, 548, 118, boardAccent, 'judgment'),
]);
cue(3, 7, 'aliases', 'read', [teaser('aliases', 'following', '次の章　文を読むモデル', 884, .98)]);

export const {ContinuousRoot} = initialize();
