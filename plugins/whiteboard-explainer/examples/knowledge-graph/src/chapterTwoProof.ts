import story from '../story.json';
import {sheetAccent as accent, sheetInk as ink, type ContinuousProof} from './videos/whiteboard/board/continuousSheet';
import {researcherWithPaper, type PictureInk} from './videos/whiteboard/board/pictureStoryboard';
import {writingWidth} from './videos/whiteboard/kit';
import {icon, label, leftLabel, pen, type Stroke} from './videos/whiteboard/part1/chapterCore';

const {material, terms} = story.example;
const chapter = story.chapters.find(item => item.id === 'extract-with-rules')!;
const text = (id: string, value: string, x: number, y: number, size = 52, color = ink) => label(id, value, x, y, size, color);
const line = (id: string, path: string, color = ink, width = 9) => pen(id, path, color, width);
const heading = (value: string) => leftLabel('heading', value, 140, 138, 72, ink);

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
  hair: 'arc' | 'wave' | 'round') {
  const source = chapter.sources!.find(source => source.id === id)!;
  if (source.kind !== 'paper' || !source.year) throw new Error('Missing paper year for ' + id);
  return researcherWithPaper(id, names, title, source.year, x, y, ink, accent, hair);
}

const hearst = paper('hearst', ['ハースト'], '下位語', 1310, 547, 'wave');
const spacyName = chapter.methodPreview!.introductions.find(intro => intro.source === 'spacy')!.label;
const spacy: PictureInk[] = [
  {...icon('spacy-tool', 'tool', 1445, 846, 133, ink), toolFor: 'spacy'},
  text('spacy-name', spacyName, 1600, 846, 49, accent),
];
const dipre = paper('dipre', ['ブリン'], 'DIPRE', 1065, 382, 'round');
const snowball = paper('snowball', ['アギッチェイン', 'グラバーノ'], 'Snowball', 1065, 771, 'arc');
const research = material[0].join('');

function graphNode(id: string, name: string, kind: string, x: number, y: number, width: number) {
  const left = x - width / 2;
  return [
    line(id + '-outline', `M${left + 18} ${y - 50} q-17 0 -18 17 v67 q2 16 18 16 h${width - 35} q17 -1 17 -16 v-66 q-1 -16 -17 -16 Z`, ink, 7),
    text(id + '-name', name, x, y + 4, 48),
    text(id + '-kind', kind, x + width / 2 - 57, y - 78, 37, accent),
  ];
}

export const chapterTwoProof: ContinuousProof = {columns: 3, screens: [
  {
    id: 'reading', title: '読みきれない', lines: ['read-by-pattern-caption-2'],
    strokes: [
      heading('読みきれない'),
      line('paper-stack', 'M293 347 Q442 338 679 346 L754 501 Q526 491 364 508 Z M301 383 L371 534 Q563 516 760 525 M314 422 L384 565 Q540 549 764 554 M328 463 L401 596 Q587 581 774 583', ink, 12),
      line('paper-writing', 'M383 394 L635 392 M405 432 L655 431 M426 469 L590 465', ink, 7),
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
    id: 'patterns', title: '文の型', lines: ['read-by-pattern-caption-4', 'fill-the-pattern-caption-5'],
    introductions: {hearst, spacy},
    strokes: [
      heading('文の型'),
      ...sentence('example', [terms.marie, 'は', terms.university, 'で', terms.radioactivity, 'を研究した。'],
        288, [terms.marie, terms.university, terms.radioactivity]),
      arrow('word-to-slot', 'M532 353 Q520 406 530 467', 'M510 443 l20 24 18 -27', accent),
      ...slot('who', '人', 214, 541, 145), text('particle-one', 'は', 331, 541),
      ...slot('where', '場所', 452, 541, 150), text('particle-two', 'で', 571, 541),
      ...slot('what', '物', 691, 541, 145), text('phrase', 'を研究した', 903, 541, 45),
      ...slot('who-next', '人', 214, 720, 145), text('particle-three', 'は', 331, 720),
      ...slot('what-next', '物', 452, 720, 150), text('phrase-next', 'を発見した', 676, 720, 45),
      ...hearst, ...spacy,
    ],
  },
  {
    id: 'graph', title: '図になる', lines: ['fill-the-pattern-caption-2', 'fill-the-pattern-caption-4'],
    strokes: [
      heading('図になる'),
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
    id: 'pairs', title: '型を増やす', lines: ['bootstrap-patterns-caption-4', 'bootstrap-patterns-caption-6'],
    introductions: {dipre, snowball},
    strokes: [
      heading('型を増やす'),
      icon('person', 'person', 289, 351, 104, ink), icon('thing', 'topic', 632, 351, 100, ink),
      line('known-link', 'M359 351 Q465 345 560 351', ink),
      text('known-pair', '分かっている組', 459, 460, 53),
      arrow('pair-to-pattern', 'M715 403 C868 485 837 636 718 671', 'M743 642 l-25 29 39 9', accent),
      arrow('pattern-to-pair', 'M209 744 C99 654 112 487 213 410', 'M173 418 l40 -8 -8 38', accent),
      ...slot('who', '人', 286, 734, 125), text('particle', 'は', 388, 734),
      ...slot('what', '物', 483, 734, 125), text('new-form', 'を見つけた', 654, 734, 42),
      text('pattern', '新しい型', 465, 865, 53),
      ...dipre, ...snowball,
    ],
  },
  {
    id: 'wrong', title: '間違いも増える', lines: ['bootstrap-patterns-caption-7'],
    strokes: [
      heading('間違いも増える'),
      ...chapter.teachingMaterial!.flatMap((words, index) => sentence('other-' + index, words, 320 + 105 * index)),
      arrow('to-wrong-pattern', 'M960 493 v99', 'M931 567 l29 25 28 -25', accent),
      ...slot('who', '人', 705, 688, 132), text('join', 'と', 818, 688),
      ...slot('thing', '物', 929, 688, 132),
      arrow('to-wrong-pair', 'M1036 687 h138', 'M1145 661 l29 26 -29 25'),
      ...[645, 811].flatMap((y, index) => [
        icon('wrong-person-' + index, 'person', 1301, y, 101, ink),
        line('wrong-link-' + index, `M1368 ${y} h88`, ink),
        icon('wrong-thing-' + index, 'topic', 1522, y, 99, ink),
        icon('cross-' + index, 'cross', 1680, y, 90, accent),
      ]),
      text('bad-pattern', '間違った型', 812, 814, 49, accent),
    ],
  },
  {
    id: 'limits', title: '届かない所', lines: ['where-patterns-stop-caption-3', 'where-patterns-stop-caption-4'],
    strokes: [
      heading('届かない所'),
      icon('marie-person', 'person', 523, 336, 132, ink),
      icon('alias-person', 'person', 1373, 336, 132, ink),
      text('marie', terms.marie, 523, 465, 59),
      text('alias', terms.alias, 1373, 465, 59),
      text('same-question', '＝？', 960, 366, 94, accent),
      ...slot('pattern', '型', 365, 762, 158),
      line('outside', 'M477 761 C652 706 771 816 918 762 S1163 725 1317 764', ink, 7),
      icon('outside-no', 'cross', 1456, 762, 117, accent),
      text('outside-label', '型にない言い回し', 973, 866, 56),
    ],
  },
]};
