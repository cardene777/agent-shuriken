import {boardAccent, boardInk, symbol} from './videos/whiteboard/board/teachingDrawingParts';
import {gold} from './videos/whiteboard/kit';
import {pen} from './videos/whiteboard/part1/chapterCore';
import {entityPalette} from './videos/whiteboard/board/entityPalette';
import {readingAreas} from './videos/whiteboard/board/accumulatingBoard.cjs';
import {boardParts, chapterThree} from './chapterThreeStoryboard';
import {makeAccumulatingChapter} from './accumulatingChapter';

const {boxed, illustrated, illustratedIcon, document, sentence, publication, factTable,
  judgment, pier, flask, discovery, terms} = boardParts;
const order = ['intro', 'extract', 'lineage', 'wording', 'facts', 'caveat', 'certainty', 'systems', 'aliases'];
const areas = readingAreas(order, 3, {x: 330, y: 340});
const {cues, ink, addStrokes, place, words, edge, fan, head, cue, teaser, spaceBoxes, bindLabel, labelEdge,
  pointAt, groupPage, ownInk, headingNote, sameCardRow, initialize} = makeAccumulatingChapter(chapterThree, areas, order, undefined,
  {x: -550, y: 15, width: 7350, height: 4134.375});

cues.push({id: 'title', area: 'intro', mode: 'read', text: chapterThree.openingCaptions[0], add: [
  words('heading-intro', 'intro', '第3章', 935, 243, 87, '#137e92'),
  words('chapter-name', 'intro', chapterThree.title, 935, 475, 121),
  ownInk(addStrokes('chapter-underline', 'intro', 350, 573, [pen('chapter-underline', 'M0 4 Q390 -8 1160 6', gold, 14)]), 'chapter-name'),
]});
cues.push({id: 'opening', area: 'intro', mode: 'read', text: chapterThree.openingCaptions[1], add: [
  place('intro-doc', 'intro', illustratedIcon('intro-doc', '文書', 'paper', 180), 385, 770, .90),
  place('intro-verbs', 'intro', illustratedIcon('intro-verbs', '動詞', 'graph', 160), 920, 770, .90),
  place('intro-facts', 'intro', illustratedIcon('intro-facts', '分かっている事実', 'table', 171), 1440, 770, .90),
]});

const discoveryWords = [...discovery.slice(0, -1), 'を', '発見した', '。'];
const quote = place('quotation', 'extract', sentence('quotation', discoveryWords, 1410), 991, 446, 1.07);
const verbMark = pointAt(quote, '名前と名前の間にある動詞', ['発見した']);
cue(0, 0, 'extract', 'pan', [head(0, 'extract', '', -14), quote]);
const wordCenter = (text: string) => {
  const {bounds} = ink[quote].text.find(word => word.text === text)!;
  return bounds.x + bounds.width / 2 - areas.extract.x;
};
const entityRow = (id: string, part: ReturnType<typeof pier>, name: string, scale: number, baseline: number) => {
  const {bounds, port} = part;
  const offset = (port!.y - bounds.y - bounds.height / 2) * scale;
  return place(id, 'extract', part, wordCenter(name), baseline - offset, scale);
};
const pierre = entityRow('pierre', pier('pierre'), terms.pierre, .68, 789);
const radium = entityRow('radium', flask('radium'), terms.radium, .68, 789);
const discoveryEdge = edge('discovery-edge', 'extract', 'relation', [pierre, 'right'], [radium, 'left'],
  '発見した', entityPalette.thing, 113);
cue(0, 1, 'extract', 'read', [
  pierre, radium, discoveryEdge, ...verbMark.markIds,
  ownInk(words('previous-method', 'extract', '型に無い言い回し',
    ink[discoveryEdge].anchor.x - areas.extract.x, 888, 47), discoveryEdge),
], {pointsTo: [verbMark]});
cue(0, 2, 'extract', 'read', [], {reuse: [discoveryEdge, pierre, radium]});
cue(0, 3, 'extract', 'read', [
  place('other-docs', 'extract', document('other-docs', 2, .74), 184, 412, .75),
  bindLabel('sentence-source', 'extract', quote, 'other-docs', 'left'),
]);
cue(0, 4, 'lineage', 'pan', [
  head(0, 'lineage', '-lineage', -18, 0, '動詞で組を作る手法の変遷'),
  place('text-runner', 'lineage', publication('text-runner', 'TextRunner', 2007, 438, 230), 493, 578, .90),
  place('banko', 'lineage', illustrated('banko', 'バンコたち', 'peep-bun', 188), 495, 347, .59),
  bindLabel('text-runner-author', 'lineage', 'banko', 'text-runner'),
]);
cue(0, 5, 'lineage', 'read', [
  place('reverb', 'lineage', publication('reverb', 'ReVerb', 2011, 416, 230), 1040, 578, .88),
  edge('text-runner-to-reverb', 'lineage', 'straight', ['text-runner', 'right'], ['reverb', 'left']),
]);
cue(0, 6, 'lineage', 'read', [
  place('corenlp', 'lineage', illustratedIcon('corenlp', 'CoreNLP', 'robot', 155), 1571, 529, .82),
  edge('reverb-to-corenlp', 'lineage', 'straight', ['reverb', 'right'], ['corenlp', 'left']),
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
  place('examples', 'facts', illustratedIcon('examples', '学ぶ例が集まる', 'book', 140), 357, 737, .90),
  place('example-docs', 'facts', document('example-docs', 3, 1.09), 1130, 770, .92),
  edge('gather-examples', 'facts', 'relation', ['examples', 'right', 18], ['example-docs', 'left', 0], undefined),
]);
cue(2, 4, 'facts', 'read', [labelEdge('recognize', 'gather-examples', '発見したと判断', 119, -14)]);
cue(2, 5, 'facts', 'read', [
  headingNote(place('mintz', 'facts', publication('mintz', 'ミンツたち', 2009, 440, 214), 1580, 191, .68)),
]);
cue(2, 6, 'caveat', 'pan', [
  head(2, 'caveat', '-caveat', 0, 0, '同じ名前でも別の内容'),
  place('false-example', 'caveat', sentence('false-example', [terms.pierre, 'は', terms.radium, 'について講演した。'], 1500),
    918, 490, .98),
  place('false-cross', 'caveat', judgment('false-cross'), 615, 763, 1.16),
  place('caveat-result', 'caveat', boxed('caveat-result', '発見した例ではない', 690), 1070, 764, .94),
]);

cue(3, 0, 'certainty', 'pan', [
  head(3, 'certainty', '', -17), place('rated-pierre', 'certainty', pier('rated-pierre'), 515, 550, .86),
  place('rated-radium', 'certainty', flask('rated-radium'), 1375, 568, .90),
  words('score', 'certainty', '組ごとの確かさ', 950, 303, 70),
]);
const systemCard = (id: string, title: string, year: number | null, purpose: string, column: number) => {
  const x = 315 + column * 590;
  const card = place(id, 'systems', publication(id, title, year, 580, 165, {size: 52, titleOffset: -36, lineSpacing: 75}), x, 531, .91);
  const b = ink[card].bounds!;
  const label = ownInk(words(id + '-purpose', 'systems', purpose, x, b.y - areas.systems.y + b.height + 62, 50), card);
  return [card, label] as const;
};
const nell = systemCard('nell', 'NELL', 2010, '次の学びに使う', 0);
const vault = systemCard('vault', 'Knowledge Vault', 2014, '読み方を合わせる', 1);
const deepdive = systemCard('deepdive', 'DeepDive', null, '確かさを計算する', 2);
sameCardRow(nell, vault, deepdive);
cue(3, 1, 'systems', 'pan', [head(3, 'systems', '-systems', 115, 0, '確かさの使い方', 72), ...nell]);
cue(3, 2, 'systems', 'read', [...vault]);
cue(3, 3, 'certainty', 'return', [
  edge('rated-discovery', 'certainty', 'relation', ['rated-pierre', 'right', -27], ['rated-radium', 'left', -27],
    '発見した　確か', entityPalette.thing, 98),
  edge('rated-lecture', 'certainty', 'relation', ['rated-pierre', 'right', 17], ['rated-radium', 'left', 17],
    '講演した　要確認', boardAccent, -104, (a, b) =>
      `M${a.x} ${a.y} Q${(a.x+b.x)/2} ${(a.y+b.y)/2+75} ${b.x} ${b.y}`, true),
], {reuse: ['rated-pierre', 'rated-radium']});
cue(3, 4, 'systems', 'return', [...deepdive], {reuse: ['nell', 'vault']});
cue(3, 5, 'systems', 'read', []);

cue(3, 6, 'aliases', 'pan', [
  head(3, 'aliases', '-aliases', 0, 0, '別々の名前'),
  place('alias', 'aliases', illustrated('alias', terms.alias, 'peep-curls', 389, 554), 451, 500, .87),
  place('marie', 'aliases', illustrated('marie', terms.marie, 'peep-bun', 389, 554), 1417, 500, .87),
  words('alias-question', 'aliases', '＝？', 933, 548, 118, boardAccent, 'judgment'),
]);
cue(3, 7, 'aliases', 'read', [teaser('aliases', 'following', '次の章　文を読むモデル', 884, .98)]);

// Items sharing one illustration or comparison need no drawn connector between them.
groupPage('intro', 'heading-intro', 'chapter-name', 'intro-doc', 'intro-verbs', 'intro-facts');
groupPage('extract', quote, pierre, radium);
groupPage('lineage', 'text-runner');
groupPage('wording', 'meaning', 'which');
groupPage('facts', 'fact-table', 'examples', 'mintz');
groupPage('caveat', 'false-example', 'false-cross', 'caveat-result');
groupPage('certainty', 'rated-pierre', 'rated-radium', 'score');
groupPage('systems', nell[0], vault[0], deepdive[0]);
groupPage('aliases', 'alias', 'marie', 'alias-question', 'following');

export const {ContinuousRoot} = initialize();
