import story from '../story.json';
import {chapterTitleCard} from './videos/whiteboard/board/PresentationChrome';
import {entityPalette as colors} from './videos/whiteboard/board/entityPalette';
import {enclosure, label, pen} from './videos/whiteboard/part1/chapterCore';
import {boardAccent, boardInk, symbol} from './videos/whiteboard/board/teachingDrawingParts';
import {boardParts} from './chapterThreeStoryboard';
import {makeAccumulatingChapter} from './accumulatingChapter';

const script = story.chapters[1];
const {boxed, document, illustrated, illustratedIcon, judgment, publication, sentence, research, discovery, award, terms} = boardParts;
const areas = {documents: {x: 0, y: 0}, pattern: {x: 1810, y: 0}, graph: {x: 3620, y: 0},
  cycle: {x: 3620, y: 1160}, wrong: {x: 1810, y: 1160}, limits: {x: 0, y: 1160}};
const order = Object.keys(areas);
const {cues, ink, place, words, addStrokes, head, cue, edge, overview, initialize} =
  makeAccumulatingChapter(script, areas, order);
type Area = keyof typeof areas;
const card = chapterTitleCard(script, 2, 'ja');
const cardId = addStrokes('title', 'pattern', -1320, -1513, card.strokes, 2.38);
ink[cardId].anchor = {x: 2775, y: -335};
cues.push({id: 'title', text: script.openingNarration, area: 'documents', mode: 'read', add: [cardId], focus: {x: 1810, y: -852}});

const node = (id: string, area: Area, name: string, x: number, y: number, w: number, scale = .8) =>
  place(id, area, boxed(id, name, w), x, y, scale);
const quote = (id: string, area: Area, line: string[], y: number) =>
  place(id, area, sentence(id, line, 1340), 960, y);
const row = (id: string, area: Area, slots: string[], particles: string[], positions: number[], y: number) => [
  ...slots.map((name, i) => node(id + '-slot-' + i, area, name, positions[i], y, 172, .76)),
  ...particles.map((word, i) => words(id + '-word-' + i, area, word,
    i < slots.length - 1 ? (positions[i] + positions[i + 1]) / 2 : positions[i] + 245, y, 53)),
];

function wordCenters(id: string, area: Area, values: string[]) {
  return values.map(value => {
    const b = ink[id].text.find(mark => mark.text === value)!.bounds;
    return b.x + b.width / 2 - areas[area].x;
  });
}
function correspondence(id: string, area: Area, xs: number[], fromY: number, toY: number) {
  return xs.map((x, i) => {
    const key = addStrokes(id + '-line-' + i, area, x, fromY,
      [pen(id + '-line-' + i, `M0 0 Q-4 ${(toY - fromY) / 2} 0 ${toY - fromY}`, boardInk, 5)]);
    ink[key].bounds = {x: areas[area].x + x - 6, y: areas[area].y + fromY, width: 12, height: toY - fromY};
    return key;
  });
}
const researchId = quote('research-quote', 'pattern', research, 370);
const researchXs = wordCenters(researchId, 'pattern', [terms.marie, terms.university, terms.radioactivity]);
const researchLines = correspondence('research', 'pattern', researchXs, 431, 581);
researchLines.forEach(id => { ink[id].discardable = true; });
const awardId = quote('award-quote', 'limits', award, 368);
const awardXs = wordCenters(awardId, 'limits', [terms.alias, '1903年', terms.prize]);

cue(0, 0, 'documents', 'read', [head(0, 'documents'),
  ...[465, 960, 1455].flatMap((x, i) => [
    place('doc-' + i, 'documents', document('doc-' + i, 0, .94), x, 327),
    place('doc-stack-' + i, 'documents', document('doc-stack-' + i, 2, 1.32), x, 610),
    edge('scale-docs-' + i, 'documents', 'straight', ['doc-' + i, 'bottom'], ['doc-stack-' + i, 'top']),
  ]),
  words('document-volume', 'documents', '1万', 960, 787, 72)]);
cue(0, 1, 'documents', 'read', [
  place('reader', 'documents', illustratedIcon('reader', '名前はどこ？', 'robot', 158), 1444, 785, .75),
], {reuse: ['doc-stack-0', 'document-volume']});
cue(0, 2, 'pattern', 'pan', [head(0, 'pattern', '-pattern'), researchId, ...researchLines,
  ...row('research-slots', 'pattern', ['人', '場所', '物'], ['は', 'で', 'を研究した'], researchXs, 643)]);
cue(0, 3, 'pattern', 'read', [words('pattern-name', 'pattern', '文の型', 1503, 761, 54)],
  {reuse: ['research-quote', 'research-slots-slot-0', 'research-slots-slot-1', 'research-slots-slot-2']});
cue(1, 0, 'pattern', 'read', [
  ...[terms.marie, terms.university, terms.radioactivity].map((term, i) => words('fill-' + i, 'pattern', term,
    researchXs[i], 748, i === 0 ? 43 : 50, [colors.person, colors.place, colors.thing][i]))],
  {reuse: ['research-quote', 'research-slots-slot-0']});
cue(1, 1, 'graph', 'pan', [head(1, 'graph'),
  node('researcher', 'graph', terms.marie, 440, 435, 490),
  node('research-place', 'graph', terms.university, 1380, 327, 430),
  node('research-subject', 'graph', terms.radioactivity, 1380, 539, 350),
  edge('place-link', 'graph', 'relation', ['researcher', 'right', -31], ['research-place', 'left'], 'で', colors.place, 102),
  edge('subject-link', 'graph', 'relation', ['researcher', 'right', 31], ['research-subject', 'left'], '研究した', colors.thing, -77),
  words('same-graph', 'graph', '第1章と同じつながり', 960, 774, 58),
]);
cue(1, 2, 'pattern', 'return', [quote('discovery-quote', 'pattern', discovery, 487),
  place('no-match', 'pattern', judgment('no-match'), 1445, 657, .95)], {reuse: ['research-slots-slot-0'], erase: researchLines});
ink['no-match'].discardable = true;
cue(1, 3, 'pattern', 'read', [
  ...row('discovery-slots', 'pattern', ['人', '物'], ['は', 'を発見した'], [570, 960], 864),
], {reuse: ['discovery-quote'], erase: ['no-match']});
ink['same-graph'].discardable = true;
const hearst = [
  place('hearst', 'graph', illustrated('hearst', 'ハースト', 'peep-curls', 245), 380, 786, .81),
  place('hearst-paper', 'graph', publication('hearst-paper', '下位語', 1992, 450), 882, 781, .75),
];
const tryTool = [
  place('spacy', 'graph', illustratedIcon('spacy', 'spaCy', 'tool', 152), 1440, 789, .82),
  edge('try-tool', 'graph', 'straight', ['hearst-paper', 'right'], ['spacy', 'left', 27], '試す', boardInk, 94),
];
cue(1, 4, 'graph', 'return', [],
  {reuse: ['researcher'], erase: ['same-graph'], addAt: {ハースト: hearst, spaCy: tryTool}});
cue(2, 0, 'cycle', 'pan', [head(2, 'cycle'),
  node('known-pair', 'cycle', '分かっている組', 500, 430, 476),
  node('new-pattern', 'cycle', '新しい型', 1380, 430, 405),
  words('many-verbs', 'cycle', '発見した　見つけた　見いだした', 960, 749, 64),
]);
cue(2, 1, 'cycle', 'read', [
  words('pair-discovery', 'cycle', terms.pierre, 429, 562, 45, colors.person),
  words('pair-dash', 'cycle', '―', 687, 561, 42),
  words('pair-radium', 'cycle', terms.radium, 814, 561, 45, colors.thing),
], {reuse: ['known-pair']});
ink['many-verbs'].discardable = true;
cue(2, 2, 'cycle', 'read', [quote('other-doc', 'cycle', [terms.pierre, 'は', terms.radium, 'を見つけた。'], 715)],
  {reuse: ['pair-discovery'], erase: ['many-verbs']});
cue(2, 3, 'cycle', 'read', [edge('find-pattern', 'cycle', 'relation', ['known-pair', 'right', -24], ['new-pattern', 'left', -24],
  '探す', boardInk, 104), words('new-rule', 'cycle', '人は物を見つけた', 1380, 558, 51)], {reuse: ['other-doc']});
cue(2, 4, 'cycle', 'read', [
  edge('repeat-pattern', 'cycle', 'repetition', ['new-pattern', 'left', 31], ['known-pair', 'right', 31]),
  words('new-pair', 'cycle', terms.marie, 717, 833, 52, colors.person),
  words('new-dash', 'cycle', '―', 1010, 833, 44),
  words('new-polonium', 'cycle', terms.polonium, 1228, 833, 52, colors.thing),
], {reuse: ['new-pattern']});
const papers = [
  ...[['brin', 'ブリン', 300], ['agichtein', 'アギッチェイン', 890], ['gravano', 'グラバーノ', 1560]].map(([id, name, x], i) =>
    place(String(id), 'cycle', illustrated(String(id), String(name), i === 1 ? 'peep-curls' : 'peep-bun', 274),
      Number(x), 820, .82)),
  place('dipre-1998', 'cycle', publication('dipre-1998', 'DIPRE', 1998, 335, 193), 557, 761, .78),
  place('snowball-2000', 'cycle', publication('snowball-2000', 'Snowball', 2000, 465, 193), 1254, 761, .78),
];
const pairDrafts = ['other-doc', 'new-pair', 'new-dash', 'new-polonium'];
cue(2, 5, 'cycle', 'read', [], {reuse: ['known-pair', 'new-pattern'],
  addAt: {ブリン: [papers[0], papers[3]], アギッチェイン: [papers[1]], グラバーノ: [papers[2], papers[4]]},
  eraseAt: {ブリン: pairDrafts}});
pairDrafts.forEach(id => { ink[id].discardable = true; });
function wrongNode(id: string, x: number, y: number, root = false) {
  const width = root ? 310 : 235, height = 65;
  addStrokes(id, 'wrong', x, y, root ? [
    enclosure(id, 0, 0, width, height, boardAccent), label(id + '-name', '人 と 物', 0, 0, 50, boardAccent),
  ] : [
    enclosure(id, 0, 0, width, height, boardInk),
    symbol(id + '-person', 'person', -68, 0, 46, colors.person),
    pen(id + '-link', 'M-41 0h30', boardInk, 5),
    symbol(id + '-object', 'tag', 16, 0, 46, colors.thing),
    pen(id + '-cross-a', 'M57 -16q13 8 28 31', boardInk, 8),
    pen(id + '-cross-b', 'M83 -18q-11 14 -30 31', boardInk, 8),
  ]);
  ink[id].bounds = {x: ink[id].anchor.x - width / 2, y: ink[id].anchor.y - height / 2, width, height};
  return id;
}
cue(2, 6, 'wrong', 'pan', [head(2, 'wrong', '-wrong', -23),
  wrongNode('wrong-pattern', 960, 238, true),
  ...[[960], [730, 1190], [410, 770, 1150, 1510]].flatMap((xs, level) => xs.map((x, i) =>
    wrongNode(`wrong-${level}-${i}`, x, 457 + level * 219))),
  ...['wrong-0-0', 'wrong-1-0', 'wrong-1-1', 'wrong-2-0', 'wrong-2-1', 'wrong-2-2', 'wrong-2-3'].map((to, i) => {
    const from = ['wrong-pattern', 'wrong-0-0', 'wrong-0-0', 'wrong-1-0', 'wrong-1-0', 'wrong-1-1', 'wrong-1-1'][i];
    return edge('wrong-branch-' + i, 'wrong', 'branching', [from, 'bottom'], [to, 'top']);
  }),
]);
cue(3, 0, 'limits', 'pan', [head(3, 'limits'),
  awardId, ...correspondence('award', 'limits', awardXs, 428, 492),
  ...row('award-slots', 'limits', ['人', '年', '賞'], ['は', 'に', 'を受けた'], awardXs, 553)]);
cue(3, 1, 'limits', 'read', [
  node('separate-marie', 'limits', terms.marie, 538, 789, 507),
  node('separate-alias', 'limits', terms.alias, 1373, 789, 507),
  words('identity-question', 'limits', '＝？', 960, 789, 74, boardAccent),
], {reuse: ['award-quote']});
cue(3, 2, 'limits', 'read', [
  place('later', 'limits', boxed('later', '後の章', 328, true), 960, 923, .69),
], {reuse: ['separate-marie', 'separate-alias', 'identity-question']});
ink['discovery-quote'].discardable = ink['pattern-name'].discardable = true;
const fills = ['fill-0', 'fill-1', 'fill-2'];
fills.forEach(id => { ink[id].discardable = true; });
cue(3, 3, 'pattern', 'return', [
  quote('outside-pattern', 'pattern', [terms.pierre, 'は', terms.radium, 'を見いだした。'], 492),
  place('outside-cross', 'pattern', judgment('outside-cross'), 1400, 860, .77),
  place('ch3-signpost', 'pattern', boxed('ch3-signpost', '次の章　型を決めずに拾う', 880, true), 1114, 752, .56),
], {reuse: ['research-quote', 'discovery-slots-slot-0'], erase: ['discovery-quote', 'pattern-name', ...fills]});
overview(script.point, 'pattern', {x: 0, y: -595, width: 5460, height: 2860}, 1036);
export const {ContinuousRoot} = initialize();
