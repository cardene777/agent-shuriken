import {reversePath} from '@remotion/paths';
import story from '../story.json';
import {pen} from './videos/whiteboard/part1/chapterCore';
import {entityPalette as colors} from './videos/whiteboard/board/entityPalette';
import {openEnclosure} from './videos/whiteboard/board/continuousSheet';
import {boardAccent, letter} from './videos/whiteboard/board/teachingDrawingParts';
import {boardParts} from './chapterThreeStoryboard';
import {makeAccumulatingChapter} from './accumulatingChapter';

const script = story.chapters[0];
const {boxed, illustratedIcon, sentence, research, award, discovery, terms} = boardParts;
const areas = {source: {x: 0, y: 0}, graph: {x: 1810, y: 0}, answer: {x: 1810, y: 1160}, stages: {x: 0, y: 1160}};
const order = ['source', 'graph', 'answer', 'stages'];
const {cues, ink, place, words, addStrokes, head, cue, edge, overview, initialize} =
  makeAccumulatingChapter(script, areas, order);
const cardId = addStrokes('title', 'source', 960, -238, [
  letter('title-number', '第1章', 0, -191, 96, colors.place),
  letter('title-text', script.title, 0, 85, 110),
  pen('title-underline', 'M-640 180 Q-308 171 0 180 T640 180', '#dbb751', 15),
]);
ink[cardId].anchor = {x: 960, y: -223};
cues.push({id: 'title', text: script.openingNarration, area: 'source', mode: 'read', add: [cardId], focus: {x: 0, y: -740}});
cue(0, 0, 'source', 'read', [head(0, 'source'), words('doc-one', 'source', '1', 257, 338, 54),
  place('quote-one', 'source', sentence('quote-one', research, 1250), 980, 360, .94),
  words('doc-two', 'source', '2', 257, 479, 54),
  place('quote-two', 'source', sentence('quote-two', award, 1250), 980, 505, .94),
  words('doc-three', 'source', '3', 257, 615, 54),
  place('quote-three', 'source', sentence('quote-three', discovery, 1250), 980, 646, .94),
  words('opening-question', 'source', '1903年　どこで研究したか', 960, 750, 68),
]);
cue(0, 1, 'source', 'read', [words('award-clue', 'source', '1903年の賞', 1445, 888, 54, colors.year)], {reuse: ['quote-two']});
cue(0, 2, 'source', 'read', [words('missing-place', 'source', '研究先は？', 480, 880, 54)], {reuse: ['quote-two']});
ink['missing-place'].discardable = true;
cue(0, 3, 'source', 'read', [words('place-clue', 'source', 'パリ大学', 480, 892, 54, colors.place)],
  {reuse: ['quote-one'], erase: ['missing-place']});
cue(0, 4, 'source', 'read', [words('same-person', 'source', '同じ人', 960, 954, 54, colors.person)],
  {reuse: ['quote-one', 'quote-two']});
cue(0, 5, 'source', 'read', [], {reuse: ['quote-one', 'quote-two', 'same-person']});

const node = (id: string, text: string, x: number, y: number, w: number) =>
  place(id, 'graph', boxed(id, text, w), x, y, .75);
cue(1, 0, 'graph', 'pan', [head(1, 'graph'),
  node('alias', terms.alias, 510, 322, 430), node('prize', terms.prize, 1410, 322, 552),
  node('marie', terms.marie, 510, 583, 536), node('university', terms.university, 1410, 583, 380),
  node('radioactivity', terms.radioactivity, 1410, 729, 320),
  node('pierre', terms.pierre, 510, 906, 564), node('radium', terms.radium, 1410, 906, 320)]);
cue(1, 1, 'graph', 'read', [
  edge('alias-to-prize', 'graph', 'straight', ['alias', 'right'], ['prize', 'left'], '1903年', colors.year, 61),
  edge('studied-at', 'graph', 'straight', ['marie', 'right', -24], ['university', 'left', -24], '研究した場所', colors.place, 61),
  edge('studied', 'graph', 'relation', ['marie', 'right', 27], ['radioactivity', 'left'], '研究した', colors.thing, -66),
], {reuse: ['alias', 'marie']});
cue(1, 2, 'graph', 'read', [
  words('person-kind', 'graph', '人', 251, 499, 49, colors.person),
  words('award-kind', 'graph', '賞', 1544, 237, 49, colors.award),
  words('place-kind', 'graph', '場所', 1528, 496, 49, colors.place),
], {reuse: ['alias', 'marie', 'pierre', 'prize', 'university']});
ink.alias.discardable = ink['alias-to-prize'].discardable = true;
cue(1, 3, 'graph', 'read', [
  words('alias-as-name', 'graph', 'キュリー夫人も同じ人', 461, 433, 50, colors.person),
  edge('marie-to-prize', 'graph', 'relation', ['marie', 'top', 87], ['prize', 'left'], '1903年', colors.year, 105),
], {reuse: ['marie', 'prize'], erase: ['alias', 'alias-to-prize']});
cue(1, 4, 'graph', 'read', [edge('discovery', 'graph', 'straight', ['pierre', 'right'], ['radium', 'left'],
  '発見した', colors.thing, 66)], {reuse: ['pierre']});
cue(1, 5, 'graph', 'compare', [], {
  compare: ['source', 'graph'], evidence: '2つの文書が1人の箱でつながりました',
  extent: {x: 185, y: 111, width: 3320, height: 898},
  reuse: ['quote-one', 'quote-two', 'marie', 'marie-to-prize', 'studied-at'],
});

cue(2, 0, 'graph', 'return', [addStrokes('prize-ring', 'graph', 0, 0, [
  openEnclosure('trace-prize', {x: 1120, y: 232, width: 544, height: 174}, 0),
  pen('trace-answer-backwards', reversePath(ink['marie-to-prize'].arrow!.traces[0].d), colors.award, 19, .42),
])], {reuse: ['prize', 'marie-to-prize', 'marie']});
cue(2, 1, 'answer', 'pan', [head(2, 'answer'),
  place('answer-focus', 'answer', illustratedIcon('answer-focus', terms.university, 'globe', 289), 960, 615),
  words('answer-question', 'answer', '1903年に賞を受けた人の研究先', 960, 322, 76, colors.place)]);

const stages = ['名前を抜き出す', '種類を付ける', '同じ人をまとめる', '図をたどる'];
cue(3, 0, 'stages', 'pan', [head(3, 'stages'),
  ...stages.map((name, i) => place('stage-' + i, 'stages', illustratedIcon('stage-' + i, name,
    (['scissors', 'tag', 'person', 'search'] as const)[i], 160), i % 2 ? 1400 : 520, 386 + Math.floor(i / 2) * 242, .78))]);
cue(3, 1, 'stages', 'read', [
  place('counter-alias', 'stages', boxed('counter-alias', terms.alias), 525, 842, .68),
  place('counter-marie', 'stages', boxed('counter-marie', terms.marie), 1370, 842, .68),
  words('counter-cross', 'stages', '×', 960, 842, 76, boardAccent),
], {reuse: ['stage-2']});
cue(3, 2, 'stages', 'read', [words('stages-key', 'stages', 'どの作業も答えにつながる', 960, 926, 54)], {reuse: ['stage-0', 'stage-3']});
cue(3, 3, 'source', 'return', [place('ch2-signpost', 'source', boxed('ch2-signpost', '次の章　名前を抜き出す', 840, true),
  960, 831, .63)], {reuse: ['quote-one', 'quote-two', 'quote-three']});
overview(script.point, 'source', {x: 0, y: -478, width: 3640, height: 2743}, 1020);
export const {ContinuousRoot} = initialize();
