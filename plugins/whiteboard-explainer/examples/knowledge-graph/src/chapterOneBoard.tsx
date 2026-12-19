import {reversePath} from '@remotion/paths';
import story from '../story.json';
import {readingAreas} from './videos/whiteboard/board/accumulatingBoard.cjs';
import {enclosure, pen} from './videos/whiteboard/part1/chapterCore';
import {entityPalette as colors} from './videos/whiteboard/board/entityPalette';
import {boardAccent, letter} from './videos/whiteboard/board/teachingDrawingParts';
import {boardParts} from './chapterThreeStoryboard';
import {makeAccumulatingChapter} from './accumulatingChapter';

const script = story.chapters[0];
const {boxed, illustratedIcon, sentence, research, award, discovery, terms} = boardParts;
const order = ['source', 'graph', 'answer', 'stages'];
const areas = readingAreas(order, 2);
const {ink, place, words, addStrokes, head, cue, edge, overview, titleCard, teaser, spaceLabels, initialize} =
  makeAccumulatingChapter(script, areas, order);
titleCard([
  letter('title-number', '第1章', 0, -191, 96, colors.place),
  letter('title-text', script.title, 0, 85, 100),
  pen('title-underline', 'M-575 145 Q-287 136 0 145 T575 145', '#dbb751', 15),
], -167, 1, {x: 0, y: 0}, -669, script.openingNarration);

const clue = (id: string, text: string, x: number, y: number) =>
  place(id, 'source', boxed(id, text, 300), x, y, .68);
cue(0, 0, 'source', 'read', [head(0, 'source'), words('doc-one', 'source', '1', 257, 338, 54),
  place('quote-one', 'source', sentence('quote-one', research, 1250), 980, 360, .94),
  words('doc-two', 'source', '2', 257, 479, 54),
  place('quote-two', 'source', sentence('quote-two', award, 1250), 980, 505, .94),
  words('doc-three', 'source', '3', 257, 615, 54),
  place('quote-three', 'source', sentence('quote-three', discovery, 1250), 980, 646, .94),
  place('opening-question', 'source', boxed('opening-question', '1903年に賞を受けた人の研究先は？', 960), 960, 782, .69),
]);
cue(0, 1, 'source', 'read', [clue('award-clue', '1903年の賞', 415, 951)], {reuse: ['quote-two']});
cue(0, 2, 'source', 'read', [clue('missing-place', '研究先は？', 1505, 951)], {reuse: ['quote-two']});
ink['missing-place'].discardable = true;
cue(0, 3, 'source', 'read', [clue('place-clue', 'パリ大学', 1505, 951)],
  {reuse: ['quote-one'], erase: ['missing-place']});
cue(0, 4, 'source', 'read', [clue('same-person', '同じ人', 960, 951)],
  {reuse: ['quote-one', 'quote-two']});
cue(0, 5, 'source', 'read', [
  edge('clue-to-person', 'source', 'straight', ['award-clue', 'right'], ['same-person', 'left'], undefined, colors.year),
  edge('clue-to-place', 'source', 'straight', ['same-person', 'right'], ['place-clue', 'left'], undefined, colors.place),
], {reuse: ['quote-one', 'quote-two', 'same-person']});

const node = (id: string, text: string, x: number, y: number, w: number) =>
  place(id, 'graph', boxed(id, text, w), x, y, .75);
const graphTag = (id: string, type: string, color: string) => {
  const box = ink[id].bounds!;
  const rightColumn = ink[id].anchor.x - areas.graph.x > 960;
  const x = box.x - areas.graph.x + (rightColumn ? box.width + 84 : 62);
  const y = rightColumn ? ink[id].anchor.y : box.y - 64;
  const key = addStrokes(id + '-tag', 'graph', x, y, [
    enclosure(id + '-tag-frame', 0, 0, 119, 76, color),
    letter(id + '-tag-text', type, 0, 0, 45, color),
    pen(id + '-tag-stem', rightColumn ? 'M-59 0h-25' : 'M0 39v24', color, 5),
  ]);
  ink[key].bounds = {x: areas.graph.x + x - (rightColumn ? 88 : 62), y: y - 42,
    width: rightColumn ? 150 : 124, height: rightColumn ? 84 : 108};
  return key;
};
cue(1, 0, 'graph', 'pan', [head(1, 'graph'),
  node('alias', terms.alias, 536, 340, 430), node('prize', terms.prize, 1405, 340, 565),
  node('marie', terms.marie, 536, 566, 536), node('university', terms.university, 1405, 562, 400),
  node('radioactivity', terms.radioactivity, 1405, 744, 338),
  node('pierre', terms.pierre, 536, 922, 564), node('radium', terms.radium, 1405, 922, 338)]);
cue(1, 1, 'graph', 'read', [
  edge('alias-to-prize', 'graph', 'straight', ['alias', 'right'], ['prize', 'left'], '1903年', colors.year, 63),
  edge('marie-at-draft', 'graph', 'straight', ['marie', 'right', -19], ['university', 'left', -19], '研究した場所', colors.place, 63),
  edge('marie-studied-draft', 'graph', 'relation', ['marie', 'right', 32], ['radioactivity', 'left'], '研究した', colors.thing, -72),
], {reuse: ['alias', 'marie']});
cue(1, 2, 'graph', 'read', [
  graphTag('alias', '人', colors.person), graphTag('marie', '人', colors.person),
  graphTag('pierre', '人', colors.person), graphTag('prize', '賞', colors.award),
  graphTag('university', '場所', colors.place), graphTag('radioactivity', '物', colors.thing), graphTag('radium', '物', colors.thing),
], {reuse: ['alias', 'marie', 'pierre', 'prize', 'university']});
const mergeDrafts = ['alias', 'alias-tag', 'alias-to-prize', 'marie', 'marie-tag', 'marie-at-draft', 'marie-studied-draft'];
mergeDrafts.forEach(id => {ink[id].discardable = true;});
const merged = addStrokes('merged-person', 'graph', 536, 555, [
  enclosure('merged-name-box', 0, 0, 500, 232, colors.person),
  letter('merged-main-name', terms.marie, 0, -60, 53, colors.person),
  letter('merged-other-name', terms.alias, 0, 56, 51, colors.person),
]);
ink[merged].bounds = {x: ink[merged].anchor.x - 250, y: 439, width: 500, height: 232};
cue(1, 3, 'graph', 'read', [
  merged, graphTag(merged, '人', colors.person),
  edge('marie-to-prize', 'graph', 'relation', [merged, 'top', 175], ['prize', 'left'], '1903年', colors.year, 110),
  edge('studied-at', 'graph', 'straight', [merged, 'right', -4], ['university', 'left', -11], '研究した場所', colors.place, 66),
  edge('studied', 'graph', 'relation', [merged, 'right', 72], ['radioactivity', 'left'], '研究した', colors.thing, -72),
], {reuse: ['prize', 'university', 'radioactivity'], erase: mergeDrafts});
cue(1, 4, 'graph', 'read', [edge('discovery', 'graph', 'straight', ['pierre', 'right'], ['radium', 'left'],
  '発見した', colors.thing, 57)], {reuse: ['pierre']});
cue(1, 5, 'graph', 'compare', [], {
  compare: ['source', 'graph'], evidence: '2つの文書が同じ人のノードでつながりました',
  extent: {x: 185, y: 111, width: 3335, height: 925},
  reuse: ['quote-one', 'quote-two', 'merged-person', 'marie-to-prize', 'studied-at'],
});

cue(2, 0, 'graph', 'return', [addStrokes('trace-award-reverse', 'graph', 0, 0, [
  pen('trace-answer-backwards', reversePath(ink['marie-to-prize'].arrow!.traces[0].d), colors.award, 19, .40),
])], {reuse: ['prize', 'marie-to-prize', 'merged-person']});
cue(2, 1, 'answer', 'pan', [head(2, 'answer'),
  place('answer-question', 'answer', boxed('answer-question', '研究先はどこか？', 550), 960, 337, .88),
  place('answer-origin', 'answer', boxed('answer-origin', '1903年の賞', 400), 460, 667, .83),
  place('answer-focus', 'answer', illustratedIcon('answer-focus', terms.university, 'globe', 145), 1450, 620, .88),
  edge('answer-route', 'answer', 'straight', ['answer-origin', 'right'], ['answer-focus', 'left', 54], '同じ人の研究先', colors.place, 84),
]);

const stages = ['名前を抜き出す', '種類を付ける', '同じ人をまとめる', '図をたどる'];
cue(3, 0, 'stages', 'pan', [head(3, 'stages'),
  ...stages.map((name, i) => place('stage-' + i, 'stages', illustratedIcon('stage-' + i, name,
    (['scissors', 'tag', 'person', 'search'] as const)[i], 138), i % 2 ? 1425 : 495, 326 + Math.floor(i / 2) * 240, .76))]);
cue(3, 1, 'stages', 'read', [
  place('counter-alias', 'stages', boxed('counter-alias', terms.alias), 525, 811, .68),
  place('counter-marie', 'stages', boxed('counter-marie', terms.marie), 1370, 811, .68),
  words('counter-cross', 'stages', '×', 960, 811, 76, boardAccent),
], {reuse: ['stage-2']});
cue(3, 2, 'stages', 'read', [], {reuse: ['counter-cross', 'stage-0', 'stage-3']});
cue(3, 3, 'stages', 'read', [teaser('stages', 'ch2-signpost', '次の章　名前を抜き出す', 963, .66)],
  {reuse: ['stage-0']});
spaceLabels('doc-one', 'quote-one', 'doc-two', 'quote-two', 'doc-three', 'quote-three', 'opening-question',
  'award-clue', 'missing-place', 'place-clue', 'same-person');
spaceLabels('alias', 'alias-tag', 'marie', 'marie-tag', 'pierre', 'pierre-tag', 'prize', 'prize-tag',
  'university', 'university-tag', 'radioactivity', 'radioactivity-tag', 'radium', 'radium-tag',
  'merged-person', 'merged-person-tag', 'alias-to-prize', 'marie-to-prize', 'marie-at-draft',
  'marie-studied-draft', 'studied-at', 'studied', 'discovery');
spaceLabels('answer-question', 'answer-origin', 'answer-focus', 'answer-route');
spaceLabels('stage-0', 'stage-1', 'stage-2', 'stage-3', 'counter-alias', 'counter-marie', 'counter-cross', 'ch2-signpost');
overview(script.point, 'stages', {x: 0, y: -700, width: 3640, height: 3550}, 1040);
export const {ContinuousRoot} = initialize();
