import story from '../story.json';
import {sheetAccent as accent, sheetInk as ink, type ContinuousProof, type SheetArt} from './videos/whiteboard/board/continuousSheet';
import {researcherWithPaper, type PictureInk} from './videos/whiteboard/board/pictureStoryboard';
import {writingWidth} from './videos/whiteboard/kit';
import {icon, label, leftLabel, pen, type Stroke} from './videos/whiteboard/part1/chapterCore';

const {material, terms} = story.example;
const chapter = story.chapters.find(item => item.id === 'extract-with-rules')!;
const text = (id: string, value: string, x: number, y: number, size = 52, color = ink) => label(id, value, x, y, size, color);
const line = (id: string, path: string, color = ink, width = 9) => pen(id, path, color, width);

function arrow(id: string, path: string, head: string, color = ink) {
  return line(id, path + ' ' + head, color, 10);
}

function sentence(id: string, words: readonly string[], y: number, highlighted: readonly string[] = [], size = 47): Stroke[] {
  let x = 960 - writingWidth(words.join(''), size) / 2;
  return words.map((word, index) => {
    const stroke = leftLabel(id + '-' + index, word, x, y, size, highlighted.includes(word) ? accent : ink);
    x += writingWidth(word, size);
    return stroke;
  });
}

function slot(id: string, value: string, x: number, y: number, width: number) {
  const left = x - width / 2;
  return [line(id + '-outline', `M${left + 12} ${y - 38} l${width - 24} 2 q11 1 11 11 l1 53 q-1 12 -13 12 l-${width - 23} -2 q-11 -1 -11 -12 v-52 q0 -10 13 -12Z`, accent, 6),
    text(id + '-kind', value, x, y, 43, accent)];
}

function paper(id: string, names: readonly string[], title: string, x: number, y: number,
  hair: 'arc' | 'wave' | 'round', gesture: 'point' | 'hold' | 'present') {
  const source = chapter.sources!.find(source => source.id === id)!;
  if (source.kind !== 'paper' || !source.year) throw new Error('Missing paper year for ' + id);
  return researcherWithPaper(id, names, title, source.year, x, y, ink, accent, hair, gesture);
}

const hearst = [...paper('hearst', ['ハースト'], '下位語', 1300, 585, 'wave', 'point'), ...aside('hearst', '文の形', 1300, 369)];
const spacyName = chapter.methodPreview!.introductions.find(intro => intro.source === 'spacy')!.label;
const spacy: PictureInk[] = [
  {...icon('spacy-tool', 'tool', 1445, 846, 133, ink), toolFor: 'spacy'},
  text('spacy-name', spacyName, 1600, 846, 49, accent),
];
const dipre = [...paper('dipre', ['ブリン'], 'DIPRE', 1065, 382, 'round', 'hold'), ...aside('dipre', '組から型', 1065, 159)];
const snowball = [...paper('snowball', ['アギッチェイン', 'グラバーノ'], 'Snowball', 1065, 858, 'arc', 'present'),
  ...aside('agichtein', '型を探す', 1065, 643), ...aside('gravano', '組を拾う', 1375, 643)];
const research = material[0].join('');

function aside(id: string, words: string, x: number, y: number) {
  return [line(id + '-bubble', `M${x - 122} ${y} q0 -39 120 -39 q120 0 121 38 q0 33 -93 37 l-25 20 4 -20 q-124 0 -127 -36Z`, ink, 5),
    text(id + '-bubble-words', words, x, y, 42)];
}

function graphNode(id: string, name: string, kind: string, x: number, y: number, width: number) {
  const left = x - width / 2;
  return [
    line(id + '-outline', `M${left + 18} ${y - 50} q-17 0 -18 17 v67 q2 16 18 16 h${width - 35} q17 -1 17 -16 v-66 q-1 -16 -17 -16 Z`, ink, 7),
    text(id + '-name', name, x, y + 4, 48),
    text(id + '-kind', kind, x + width / 2 - 57, y - 78, 37, accent),
  ];
}

const layouts: (SheetArt & {title: string; lines: string[]; camera: [number, number, number]})[] = [
  {
    id: 'reading', x: 100, y: 130, scale: .82, camera: [-85, 50, 1680], title: '読みきれない', lines: ['read-by-pattern-caption-2'],
    strokes: [
      line('stack-top', 'M291 345 L696 344 L766 491 L361 500 Z', ink, 10),
      ...[24, 48, 72, 96].map((offset, index) => line('stack-sheet-' + index,
        `M${297 + offset / 4} ${346 + offset} L${361 + offset / 4} ${500 + offset} L${766 + offset / 5} ${491 + offset} L${754 + offset / 5} ${466 + offset}`,
        ink, 8)),
      line('paper-writing', 'M369 383 L641 380 M392 419 L660 414 M414 453 L611 450', ink, 7),
      text('count', '1万', 532, 674, 77, accent),
      arrow('to-machine', 'M821 481 Q938 466 1057 481', 'M1017 451 l40 30 -42 29'),
      line('screen', 'M1161 365 Q1382 352 1562 361 Q1585 366 1583 391 L1585 591 Q1582 617 1558 616 L1166 622 Q1138 620 1139 595 L1139 394 Q1138 368 1161 365 Z M1313 621 l-18 61 h130 l-17 -65 M1263 687 h198', ink, 12),
      line('face', 'M1256 445 v21 M1465 445 v21 M1335 516 q31 -27 63 0', ink, 16),
      text('question', '？', 1535, 273, 107, accent),
      ...sentence('example', [research], 863),
      line('example-underline', 'M365 910 Q964 906 1555 910', ink, 5),
    ],
  },
  {
    id: 'patterns', x: 1500, y: -35, scale: .84, camera: [1460, 85, 1700], title: '文の型', lines: ['read-by-pattern-caption-4', 'fill-the-pattern-caption-5'],
    introductions: {hearst, spacy},
    strokes: [
      ...sentence('example', [terms.marie, 'は', terms.university, 'で', terms.radioactivity, 'を研究した。'],
        288, [terms.marie, terms.university, terms.radioactivity]),
      arrow('word-to-slot', 'M532 353 Q520 406 530 467', 'M510 443 l20 24 18 -27', accent),
      ...slot('who', '人', 214, 541, 145), text('particle-one', 'は', 331, 541),
      ...slot('where', '場所', 452, 541, 150), text('particle-two', 'で', 571, 541),
      ...slot('what', '物', 691, 541, 145), text('phrase', 'を研究した', 943, 541, 49),
      ...slot('who-next', '人', 214, 720, 145), text('particle-three', 'は', 331, 720),
      ...slot('what-next', '物', 452, 720, 150), text('phrase-next', 'を発見した', 714, 720, 49),
      ...hearst, ...spacy,
    ],
  },
  {
    id: 'graph', x: 3030, y: 200, scale: .91, camera: [3060, 205, 1800], title: '図になる', lines: ['fill-the-pattern-caption-2', 'fill-the-pattern-caption-4'],
    strokes: [
      ...graphNode('marie', terms.marie, '人', 420, 430, 522),
      ...graphNode('pierre', terms.pierre, '人', 420, 782, 522),
      ...graphNode('university', terms.university, '場所', 1480, 326, 350),
      ...graphNode('subject', terms.radioactivity, '物', 1480, 544, 350),
      ...graphNode('radium', terms.radium, '物', 1480, 780, 350),
      arrow('studied-at', 'M692 414 Q965 413 1288 336', 'M1255 319 l33 17 -24 27', accent),
      arrow('studied', 'M692 443 Q992 461 1288 536', 'M1264 508 l24 28 -33 14', accent),
      arrow('discovered', 'M692 782 Q996 773 1288 781', 'M1254 760 l34 21 -33 20', accent),
      text('studied-at-label', '研究した場所', 978, 331, 43),
      text('studied-label', '研究した', 991, 546, 43),
      text('discovered-label', '発見した', 988, 727, 43),
    ],
  },
  {
    id: 'pairs', x: 2760, y: 1130, scale: .91, camera: [2782, 1150, 1850], title: '型を増やす', lines: ['bootstrap-patterns-caption-4', 'bootstrap-patterns-caption-6'],
    introductions: {dipre, snowball},
    strokes: [
      icon('person', 'person', 289, 351, 104, ink), icon('thing', 'topic', 632, 351, 100, ink),
      line('known-link', 'M359 351 Q465 345 560 351', ink),
      text('known-pair', '分かっている組', 459, 460, 53),
      arrow('pair-to-pattern', 'M715 403 C868 485 837 636 718 671', 'M743 642 l-25 29 39 9', accent),
      arrow('pattern-to-pair', 'M209 744 C99 654 112 487 213 410', 'M173 418 l40 -8 -8 38', accent),
      ...slot('who', '人', 286, 734, 125), text('particle', 'は', 388, 734),
      ...slot('what', '物', 483, 734, 125), text('new-form', 'を見つけた', 702, 734, 52),
      text('pattern', '新しい型', 465, 865, 53),
      ...dipre, ...snowball,
    ],
  },
  {
    id: 'wrong', x: 1300, y: 1380, scale: .88, camera: [1290, 1300, 1580], title: '間違いも増える', lines: ['bootstrap-patterns-caption-7'],
    strokes: [
      ...chapter.teachingMaterial!.flatMap((words, index) => sentence('other-' + index, words, 230 + 114 * index, [], 53)),
      arrow('to-wrong-pattern', 'M960 410 Q980 522 933 624', 'M921 583 l12 41 39 -19', accent),
      ...slot('who', '人', 705, 688, 132), text('join', 'と', 818, 688),
      ...slot('thing', '物', 929, 688, 132),
      arrow('to-wrong-pair', 'M1036 687 h138', 'M1145 661 l29 26 -29 25'),
      ...[645, 811].flatMap((y, index) => [
        icon('wrong-person-' + index, 'person', 1301, y, 101, ink),
        line('wrong-link-' + index, `M1368 ${y} h88`, ink),
        icon('wrong-thing-' + index, 'topic', 1522, y, 99, ink),
        icon('cross-' + index, 'cross', 1640, y, 90, accent),
      ]),
      text('bad-pattern', '間違った型', 812, 814, 49, accent),
    ],
  },
  {
    id: 'limits', x: 0, y: 1150, scale: .89, camera: [40, 1155, 1620], title: '届かない所', lines: ['where-patterns-stop-caption-3', 'where-patterns-stop-caption-4'],
    strokes: [
      icon('marie-person', 'person', 523, 336, 132, ink),
      icon('alias-person', 'person', 1250, 336, 132, ink),
      text('marie', terms.marie, 523, 465, 59),
      text('alias', terms.alias, 1250, 465, 59),
      text('same-question', '＝？', 960, 366, 94, accent),
      ...slot('pattern', '型', 365, 762, 158),
      line('outside', 'M477 761 C652 706 771 816 918 762 S1163 725 1260 764', ink, 7),
      icon('outside-no', 'cross', 1375, 762, 117, accent),
      text('outside-label', '型にない言い回し', 973, 866, 56),
    ],
  },
];

const art: SheetArt[] = layouts.map(({id, x, y, scale, strokes, introductions}) => ({id, x, y, scale, strokes, introductions}));

function flowingLine(id: string, from: [number, string, number, number], bend: string,
  to: [number, string, number, number]) {
  const anchor = ([index, stroke, x, y]: [number, string, number, number]) => {
    const item = art[index];
    return {art: item.id, stroke, point: `${item.x + x * item.scale} ${item.y + y * item.scale}`};
  };
  const start = anchor(from), end = anchor(to);
  return {from: start, to: end, stroke: line(id, `M${start.point} ${bend} ${end.point}`, accent, 11)};
}

export const chapterTwoProof: ContinuousProof = {
  art,
  screens: layouts.map(({id, title, lines, camera: [x, y, width]}) =>
    ({id, title, lines, focus: id, camera: {x, y, width, height: width * 9 / 16}})),
  links: [
    flowingLine('underline-to-slots', [0, 'example-underline', 1555, 910], 'C1480 875 1480 720 1530 620 S1590 455', [1, 'who-outline', 142, 541]),
    flowingLine('pattern-to-graph', [1, 'phrase-next', 835, 720], 'C2450 611 2437 785 2650 788 S3020 660', [2, 'marie-outline', 161, 431]),
    flowingLine('radium-to-known-pair', [2, 'radium-outline', 1480, 830], 'C4380 1090 4270 1190 4020 1195 S3440 1225', [3, 'thing', 632, 303]),
    flowingLine('loop-to-more-documents', [3, 'pattern-to-pair', 209, 744], 'C2865 1820 2870 1650 2765 1640 S2690 1581', [4, 'other-0-1', 1494, 255]),
    flowingLine('missed-pair-to-limits', [4, 'who-outline', 637, 721], 'C1760 2050 1700 1980 1610 1890 S1400 1805', [5, 'outside-no', 1429, 762]),
  ],
};
