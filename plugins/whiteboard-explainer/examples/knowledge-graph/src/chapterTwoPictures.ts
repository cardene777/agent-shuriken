import story from '../story.json';
import {enclosure, icon, label, pen} from './videos/whiteboard/part1/chapterCore';
import {teachingArrow} from './videos/whiteboard/board/teachingParts';
import {paperIllustration, picturedItem, researcherCharacter, type PictureBeat, type PictureInk, type PicturePlan}
  from './videos/whiteboard/board/pictureStoryboard';
import type {IconName} from './videos/whiteboard/kit';

const blue = '#5147ba';
const teal = '#167f8c';
const ochre = '#996621';
const red = '#b74d39';
const slate = '#43565c';
const i = (id: string, symbol: IconName, x: number, y = 470, size = 240, color = teal, word?: string, frame = false) =>
  picturedItem(id, symbol, x, y, size, color, word, frame);
const arrow = (id: string, x: number, end: number, y = 470, color = slate) =>
  teachingArrow(id, `M${x} ${y}H${end}`, color, [id + '-from', id + '-to']);
const beat = (id: string, scene: string, lines: number[], ink: PictureInk[], sentence?: true): PictureBeat =>
  ({id, lines: lines.map(line => scene + '-caption-' + line), ink, sentence});
const read = 'read-by-pattern';
const fill = 'fill-the-pattern';
const cycle = 'bootstrap-patterns';
const stop = 'where-patterns-stop';
const {material} = story.example;
const chapter = story.chapters[1];
const year = (id: string) => {
  const source = chapter.sources?.find(source => source.id === id);
  if (!source?.year) throw new Error('Missing publication year for ' + id);
  return source.year;
};
const relationship = (id: string, x: number, y: number, right: number, word: string, left = 'person' as IconName,
  target = 'topic' as IconName) => [
  ...i(id + '-person', left, x, y, 135, ochre, undefined, true),
  ...i(id + '-target', target, right, y, 135, teal, undefined, true),
  arrow(id + '-arrow', x + 103, right - 104, y),
  ...word ? [label(id + '-label', word, (x + right) / 2, y - 54, 42, teal)] : [],
];
const documents = (id: string, x: number, y: number) =>
  [-95, -37, 21].flatMap((offset, n) => i(id + '-' + n, 'paper', x + offset, y + (2 - n) * 37, 225, slate));
const template = (id: string, y: number, links: IconName[]) => {
  const xs = links.map((_, n) => 960 + (n - (links.length - 1) / 2) * 476);
  return [...links.flatMap((symbol, n) => [
    ...i(id + '-slot-' + n, symbol, xs[n], y, 190, n ? teal : ochre, undefined, true),
    ...n ? [label(id + '-word-' + n, n === 1 ? 'は' : 'で', (xs[n - 1] + xs[n]) / 2, y, 50, blue)] : [],
  ]), label(id + '-ending', 'を研究した', xs.at(-1)! + 304, y + 14, 44, blue)];
};

const hearst = [
  ...i('pattern', 'tag', 340, 452, 220, blue, '文の型', true),
  arrow('credit-link', 509, 682, 453, blue),
  ...researcherCharacter('hearst', 'hearst', 'ハースト', 834, 440, 1.03, blue, 'arc'),
  ...paperIllustration('hearst-paper', 'hearst', '上位語の抽出', year('hearst'), 1171, 443, .94, blue),
  ...i('spacy', 'tool', 1533, 457, 178, teal, 'spaCy').map((stroke, n) => n ? stroke : {...stroke, toolFor: 'spacy'}),
];
const research = [
  ...researcherCharacter('brin', 'dipre', 'ブリン', 300, 429, .9, blue, 'wave'),
  ...paperIllustration('dipre', 'dipre', 'DIPRE', year('dipre'), 594, 432, .85, blue),
  pen('study-divider', 'M815 240V645', slate, 4),
  ...researcherCharacter('agichtein', 'snowball', 'アギッチェイン', 1005, 429, .9, teal, 'round'),
  ...researcherCharacter('gravano', 'snowball', 'グラバーノ', 1255, 429, .9, teal, 'arc'),
  ...paperIllustration('snowball', 'snowball', 'Snowball', year('snowball'), 1580, 432, .85, teal),
  ...i('cycle-pair', 'team', 708, 790, 120, ochre),
  ...i('cycle-pattern', 'tag', 1225, 790, 120, teal),
  teachingArrow('cycle-learn', 'M795 771 Q961 674 1140 771', teal, ['cycle-pair', 'cycle-pattern']),
  teachingArrow('cycle-extract', 'M1140 822 Q961 917 795 822', blue, ['cycle-pattern', 'cycle-pair']),
];
const researchGraph = [
  ...i('study-person', 'person', 465, 473, 155, ochre, undefined, true),
  label('study-person-name', 'マリー', 465, 629, 48, ochre),
  ...i('study-topic', 'topic', 1400, 294, 151, teal, undefined, true),
  label('study-topic-name', '放射能', 1400, 456, 43, teal),
  ...i('study-place', 'globe', 1400, 643, 151, teal, undefined, true),
  label('study-place-name', 'パリ大学', 1400, 805, 43, teal),
  teachingArrow('study-relation', 'M585 445 C813 445 1022 294 1285 294', teal, ['study-person', 'study-topic']),
  teachingArrow('study-location', 'M585 501 C813 501 1022 643 1285 643', teal, ['study-person', 'study-place']),
  label('study-verb', '研究した', 956, 310, 42, teal),
  label('study-where', '研究した場所', 961, 619, 42, teal),
];
const overviewGraph = [
  ...relationship('prize', 561, 230, 1361, '1903年', 'person', 'trophy'),
  ...relationship('study', 561, 510, 1361, '研究した'),
  ...relationship('discovery', 561, 790, 1361, '発見した'),
  label('prize-person', 'キュリー夫人', 561, 375, 43, ochre),
  label('prize-award', 'ノーベル賞', 1361, 375, 43, teal),
  label('graph-study-name', 'マリー', 561, 655, 43, ochre),
  label('graph-study-topic', '放射能', 1361, 655, 43, teal),
  label('graph-discoverer', 'ピエール', 561, 935, 43, ochre),
  label('graph-discovered', 'ラジウム', 1361, 935, 43, teal),
];

const beats: PictureBeat[] = [
  beat('from-three-to-many', read, [1], [
    ...[-1, 0, 1].flatMap(n => i('documents-' + (n + 1), 'paper', 350 + n * 125, 461, 125, slate)),
    label('three', '3つの文書', 350, 632, 50, slate), arrow('scale', 574, 1044),
    ...documents('bundle', 1367, 427), label('count', '1万', 1330, 672, 65, slate),
  ]),
  beat('computer-needs-a-cue', read, [2], [
    ...documents('input', 404, 379), arrow('send', 560, 723, 403),
    ...i('computer', 'robot', 949, 410, 270, blue, '？'),
    ...i('unknown-person', 'person', 1315, 403, 110, ochre),
    ...i('unknown-connection', 'graph', 1513, 403, 110, teal),
    enclosure('sentence', 961, 755, 1472, 116, slate),
    label('wording', material[1].join(''), 961, 755, 54, slate, ['sentence']),
  ], true),
  beat('pattern-slots', read, [3, 4], template('pattern', 468, ['person', 'globe', 'topic'])),
  beat('fill-the-slots', fill, [1], [
    ...template('filled', 448, ['person', 'globe', 'topic']),
    label('name', 'マリー', 484, 665, 48, ochre), label('place', 'パリ大学', 960, 665, 48, teal),
    label('subject', '放射能', 1436, 665, 48, teal),
  ]),
  beat('words-become-a-graph', fill, [2], researchGraph),
  beat('mismatch', fill, [3], [
    ...i('research-rule', 'tag', 484, 472, 245, blue, '研究した', true),
    ...i('no-match', 'cross', 954, 466, 155, red),
    ...i('discovery-document', 'paper', 1436, 472, 245, slate, '発見した', true),
  ]),
  beat('another-pattern', fill, [4], [
    ...relationship('discover', 382, 477, 1110, '発見した'),
    ...i('success', 'check', 1482, 477, 173, teal),
    label('pierre', 'ピエール', 382, 631, 48, ochre), label('radium', 'ラジウム', 1110, 631, 48, teal),
  ]),
  beat('hearst-and-spacy', fill, [5], hearst),
  beat('start-with-a-known-pair', cycle, [1, 2], [
    ...relationship('known', 471, 464, 1057, '分かっている組'), arrow('to-search', 1179, 1311),
    ...i('search-by-pair', 'search', 1512, 469, 215, blue),
  ]),
  beat('find-and-clear-the-names', cycle, [3, 4], [
    ...i('search', 'search', 331, 460, 240, blue, undefined, true), arrow('found', 514, 682),
    ...i('example', 'paper', 909, 451, 258, slate, '見つけた', true), arrow('clear', 1118, 1286),
    ...i('new-template', 'tag', 1518, 451, 246, blue, '新しい型', true),
  ]),
  beat('new-pair', cycle, [5], [
    ...i('learned', 'tag', 303, 445, 228, blue, '見つけた', true), arrow('apply', 492, 698),
    ...relationship('new', 866, 473, 1482, '新しい組'),
    label('marie', 'マリー', 866, 633, 48, ochre), label('polonium', 'ポロニウム', 1482, 633, 48, teal),
  ]),
  beat('dipre-and-snowball', cycle, [6], research),
  beat('wrong-pattern-spreads', cycle, [7], [
    ...i('wrong-rule', 'tag', 381, 457, 238, red, '間違った型', true),
    arrow('spreads', 567, 803, 460, red),
    ...relationship('wrong-a', 1002, 320, 1448, ''), ...i('wrong-a-cross', 'cross', 1652, 320, 102, red),
    ...relationship('wrong-b', 1002, 636, 1448, ''), ...i('wrong-b-cross', 'cross', 1652, 636, 102, red),
  ]),
  beat('prize-in-the-graph', stop, [1, 2], overviewGraph),
  beat('the-missing-link', stop, [3, 4], [
    ...i('alias', 'person', 509, 345, 185, ochre, 'キュリー夫人', true),
    ...i('no-link', 'cross', 960, 354, 125, red),
    ...i('marie', 'person', 1414, 345, 185, ochre, 'マリー', true),
    ...i('fixed-pattern', 'tag', 514, 738, 114, blue, '型'),
    ...i('unmatched-words', 'chat', 1410, 738, 114, slate, '別の言い回し'),
    ...i('missed-words', 'cross', 960, 744, 98, red),
  ]),
];

export const chapterTwoPictures: PicturePlan = {
  beats,
  whole: ['computer-needs-a-cue', 'hearst-and-spacy', 'dipre-and-snowball', 'prize-in-the-graph'],
};
