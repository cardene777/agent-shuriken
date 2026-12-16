import {createElement, Fragment} from 'react';
import {reversePath} from '@remotion/paths';
import story from '../story.json';
import {chapterTwoPictures} from './chapterTwoPictures';
import {sideAttachment} from './videos/whiteboard/board/boardParts';
import {
  closeView, graphArrow, graphBox, graphBoxSize, jobLabel, liftedWord, pageCell, phraseRow, phraseSlot,
  sheetView, sourceDocumentPage, teachingArrow, teachingCard, teachingColors, teachingHeading, teachingLabel, type PhraseSlot,
} from './videos/whiteboard/board/teachingParts';
import {frameTeachingSlides, teachingView} from './videos/whiteboard/board/teachingCamera';
import type {ReviewPage} from './videos/whiteboard/board/pageLayout';
import {colors} from './videos/whiteboard/board/boardKit';
import {FPS} from './videos/whiteboard/board/WholeSample';
import {createBoardTimeline, splitCaption, type BoardSlide, type CameraRect} from './videos/whiteboard/board/timeline';
import {MarkerTip, PathArrow, Writing, writingWidth, type Point} from './videos/whiteboard/kit';
import {enclosure, icon, label, leftLabel, pen, type Stroke} from './videos/whiteboard/part1/chapterCore';

export {FPS};

const {violet, people, document: documentColor} = teachingColors;
const {material, terms: names, relations} = story.example;
const documentLines = material.slice(0, 3);
const peopleColumn = 2476;
const targetLeft = 3108;
const topic = (type: Parameters<typeof graphBoxSize>[0]) => targetLeft + graphBoxSize(type) / 2;
const graphNodes = {
  alias: {text: names.alias, x: peopleColumn, y: 600, type: 'person', color: people, symbol: 'person', word: '人'},
  marie: {text: names.marie, x: peopleColumn, y: 960, type: 'person', color: people, symbol: 'person', word: '人'},
  pierre: {text: names.pierre, x: peopleColumn, y: 1337, type: 'person', color: people, symbol: 'person', word: '人'},
  prize: {text: names.prize, x: topic('award'), y: 600, type: 'award', color: violet, symbol: 'trophy', word: '賞'},
  radioactivity: {text: names.radioactivity, x: topic('subject'), y: 865, type: 'subject', color: documentColor, symbol: 'topic', word: '物'},
  university: {text: names.university, x: topic('place'), y: 1130, type: 'place', color: colors.teal, symbol: 'globe', word: '場所'},
  merged: {text: names.marie, x: peopleColumn, y: 865, type: 'person', color: people, symbol: 'person', word: '人'},
  radium: {text: names.radium, x: topic('thing'), y: 1337, type: 'thing', color: documentColor, symbol: 'topic', word: '物'},
} as const;
const terms = [
  {text: names.marie, color: people}, {text: names.prize, color: violet},
  {text: names.radioactivity, color: colors.teal}, {text: names.university, color: colors.teal},
  {text: names.pierre, color: people}, {text: names.radium, color: colors.teal},
  {text: names.alias, color: people},
];
export const sourceSentences = documentLines.map(lines => lines.join(''));

function highlightWords(stroke: Stroke, highlights = terms): Stroke[] {
  const mark = stroke.mark;
  if (mark?.kind !== 'text' || !mark.text || !mark.textSize) return [];
  const {x, y, text, textSize: size} = mark;
  const left = x - writingWidth(text, size) / 2;
  const matches = highlights.map(({text: word, color}) => ({word, color, index: text.indexOf(word)}))
    .filter(({index}) => index >= 0).sort((a, b) => a.index - b.index);
  return matches.map(({word, color, index}) => {
    const start = left + writingWidth(text.slice(0, index), size);
    const width = writingWidth(word, size);
    return {id: stroke.id + '-highlight-' + index, weight: 1, inkLength: width, mark: {...mark, virtual: true},
      draw: p => createElement(Fragment, null,
        createElement('rect', {x: start, y: y - size * .56,
          width: width * p, height: size * 1.12, rx: 9, fill: color, opacity: .2}),
        p < 1 && createElement(MarkerTip, {x: start + width * p, y, color, angle: 37}))};
  });
}

const {
  title: question, documents: documentsByNumber,
} = sourceDocumentPage('research-question', 'どこで研究したか', sourceSentences, {x: 1020, y: 370});
const documentY = documentsByNumber.map(document => document.y);

const [chapter, ruleChapter] = story.chapters;
const [questionScene, construction, search, stages] = chapter.scenes;
type GraphKey = keyof typeof graphNodes;
const makeNode = (id: GraphKey, options?: Parameters<typeof graphBox>[6], dy = 0) => {
  const node = graphNodes[id];
  return graphBox(id, {x: node.x, y: node.y + dy}, node.type, node.color, node, node.text, {
    ...options, column: node.type === 'person' ? 'people' : undefined,
  });
};

const initialNodes = ['alias', 'marie', 'pierre', 'prize', 'radioactivity', 'university', 'radium'] as const;
const chapterNodes = {
  ...Object.fromEntries(initialNodes.map(id => {
    const text = graphNodes[id].text;
    const source = documentsByNumber.flatMap(document => document.words)
      .find(stroke => stroke.mark?.text?.includes(text))?.mark;
    return [id, makeNode(id, {source})];
  })) as Record<typeof initialNodes[number], ReturnType<typeof makeNode>>,
  merged: makeNode('merged', {alias: names.alias}),
};
const firstNodes = Object.fromEntries(initialNodes.map(id => [id, chapterNodes[id].ink]));
const merged = chapterNodes.merged.ink;
const tags = (...ids: GraphKey[]) => ids.flatMap(id => chapterNodes[id].tag);
const relation = (id: string, from: GraphKey, to: GraphKey, word: string) => graphArrow(
  id, chapterNodes[from].frame.mark!, chapterNodes[to].frame.mark!, word, graphNodes[to].color,
  to === 'university' ? {spokenAs: 'どこで研究していたのでしょう'} : undefined);
const originalRelations = [
  relation('to-prize', 'alias', 'prize', '1903年'),
  relation('to-radioactivity', 'marie', 'radioactivity', '研究した'),
  relation('to-university', 'marie', 'university', '研究した場所'),
];
const discovery = relation('to-radium', 'pierre', 'radium', relations.radium);
const mergedPrize = relation('merged-to-prize', 'merged', 'prize', '1903年');
const mergedResearch = relation('merged-to-radioactivity', 'merged', 'radioactivity', '研究した');
const mergedUniversity = relation('merged-to-university', 'merged', 'university', '研究した場所');
const arrows = originalRelations.flat();
const mergedArrows = [mergedPrize, mergedResearch, mergedUniversity].flat();
const answerCheck = sideAttachment(icon('answer-check', 'check', targetLeft + 520, 1130, 86, colors.teal));
function traceRelation(stroke: Stroke, color: string, reverse = false): Stroke {
  const route = stroke.route!;
  const d = reverse ? reversePath(route.inkPath) : route.inkPath;
  return {...pen(stroke.id + '-trace', d, color, 22, .48), tracesRoute: {id: route.id, reverse},
    draw: p => createElement(PathArrow, {d, p, color, width: 22, opacity: .48})};
}

const documentView = closeView({x: -100, y: 180});
const graphView = closeView({x: 1850, y: 319});
const whole = sheetView({x: 0, y: -104});
const markDocument = (i: number, words: string[]) => documentsByNumber[i].words.flatMap(stroke =>
  highlightWords(stroke, words.map(word => ({text: word, color: terms.find(term => term.text === word)?.color ?? violet}))));
const aliasLink = pen('same-person-link', `M215 ${documentY[0]} C164 ${documentY[0]} 164 ${documentY[1]} 215 ${documentY[1]}`, people, 7);
const blocked = icon('broken-path', 'cross', peopleColumn, 780, 88, colors.vermilion);
const stageWords = ['名前を抜き出す', '種類を付ける', '同じ人をまとめる', '図をたどる'];
const stagePositions = [[1020, 1238], [3300, 426], [2476, 420], [2476, 1165]];
const stageLabels = stageWords.map((word, i) => {
  const [x, y] = stagePositions[i];
  return jobLabel('step-' + (i + 1), i + 1, word,
    ['名前を抜き出し', '種類を付け', '同じ人をまとめ', '図をたどりました'][i], {x, y});
});
question[0].mark!.spokenAs = 'どこで研究していたのでしょう';

const draw = (ids: string | string[], seconds: number, at?: string | readonly string[], leadSeconds?: number): BoardSlide['steps'][number] =>
  ({type: 'draw', ids: typeof ids === 'string' ? [ids] : ids, seconds, at, leadSeconds});
const hold = (): BoardSlide['steps'][number] => ({type: 'hold', seconds: 2.5});
const camera = (to: CameraRect, seconds = 1.5): BoardSlide['steps'][number] => ({type: 'camera', to, seconds});
const erase = (...ids: string[]): BoardSlide['steps'][number] => ({type: 'erase', ids, seconds: 1.1});
const sceneSteps: [typeof questionScene, BoardSlide['steps'][]][] = [
  [questionScene, [
    [draw(['read-2', 'paper-3', 'read-3'], 4), hold()],
    [draw('mark-award', .69, '1903年'), hold()],
    [hold()],
    [draw('mark-research', .69, 'パリ大学'), hold()],
    [draw('same-person-link', .58, 'マリー・キュリー'), hold()],
    [camera(whole), draw('mark-extract', .8), hold()],
  ]],
  [construction, [
    [draw(['alias', 'prize', 'radioactivity', 'marie'], 4.8, 'つなぐために'), hold()],
    [draw(['university', 'pierre', 'radium'], 3.5), draw('arrows', 1.3, '箱と箱'), hold()],
    [camera(graphView, 1.35), draw(['separate-kinds-people', 'kind-pierre'], .5, '人、場所'),
      draw(['kind-place', 'kind-prize', 'kind-radioactivity', 'kind-radium'], 1.5), hold()],
    [erase('alias', 'marie', 'arrows', 'separate-kinds-people'), draw('graph', 4.1, '同じ人', .7), hold()],
    [draw('discovery', 1, 'ピエール・キュリー'), hold()],
    [hold()],
  ]],
  [search, [
    [draw('query-first', .72, '矢印を逆にたどる'), hold()],
    [draw('query-answer', .9, '研究先へ進む'), hold()],
  ]],
  [stages, [
    [camera(whole), draw(['stage-1', 'stage-2', 'stage-3', 'stage-4'], 4,
      ['名前を抜き出し', '種類を付け', '同じ人をまとめ', '図をたどりました']), hold()],
    [camera(graphView, 1.35), erase('graph', 'query-first', 'query-answer'),
      draw(['split-alias', 'split-marie', 'arrows'], 4.7), draw('broken-path', .4, '離れたまま'), hold()],
    [hold()],
    [camera(documentView, 1.8), hold()],
  ]],
];
const sceneSlides: {id: string; slides: BoardSlide[]}[] = sceneSteps.map(([scene, steps]) => ({
  id: scene.id,
  slides: scene.captions.map(({text}, i) => ({
    id: scene.id + '-caption-' + (i + 1), caption: text, captionParts: splitCaption(text), steps: steps[i],
  })),
}));

const graphChapter = {
  id: chapter.id,
  title: chapter.title,
  ink: {
    ...Object.fromEntries(documentsByNumber.flatMap(({outline, words}, i) => [
      ['paper-' + (i + 1), outline.map(stroke => ({...stroke, after: question[1].id}))],
      ['read-' + (i + 1), words.map(stroke => ({...stroke, after: question[1].id}))],
    ])),
    question,
    'mark-award': markDocument(1, [names.alias, '1903年', names.prize]),
    'mark-research': markDocument(0, [names.marie, names.university]),
    'mark-extract': [...markDocument(0, [names.radioactivity]), ...markDocument(2, [names.pierre, names.radium])],
    'same-person-link': [aliasLink],
    ...firstNodes,
    'split-alias': [...makeNode('alias').ink, ...tags('alias')],
    'split-marie': [...makeNode('marie').ink, ...tags('marie')],
    graph: [...merged, ...tags('merged'), ...mergedArrows],
    arrows, discovery,
    'separate-kinds-people': tags('alias', 'marie'),
    'kind-pierre': tags('pierre'),
    'kind-place': tags('university'),
    'kind-prize': tags('prize'),
    'kind-radioactivity': tags('radioactivity'),
    'kind-radium': tags('radium'),
    'query-first': [traceRelation(mergedPrize[0], violet, true)],
    'query-answer': [traceRelation(mergedUniversity[0], colors.teal), answerCheck],
    ...Object.fromEntries(stageLabels.map((ink, i) => ['stage-' + (i + 1), ink])),
    'broken-path': [blocked],
  },
  persistentSheet: true,
  openingInk: ['question', 'paper-1', 'read-1', 'paper-2'],
  byScene: Object.fromEntries(sceneSlides.map(({id, slides}) => [id, slides.map(slide => slide.id)])),
  timeline: createBoardTimeline(sceneSlides.flatMap(({slides}) => slides), FPS, documentView),
};

const patternInk: Record<string, Stroke[]> = {};
const put = (id: string, strokes: Stroke[]) => {
  patternInk[id] = strokes;
  return id;
};
const after = (strokes: Stroke[], predecessor: Stroke) => strokes.map(stroke => ({
  ...stroke, after: stroke.after ?? predecessor.id,
}));
const depicts = (stroke: Stroke, phrase: string): Stroke => ({...stroke, depicts: phrase});
const lock = (group: string, ...ids: string[]) => {
  for (const id of ids) for (const stroke of patternInk[id]) stroke.writingGroup = group;
};

// The cells share one coordinate system so lifted words travel with the pen and camera.
const A = {...pageCell(0, 0), height: 780};
const B = {...pageCell(0, 1), y: 780, height: 1380};
const C = pageCell(1, 1);
const D = pageCell(1, 0);
const on = (cell: CameraRect, x: number, y: number) => ({x: cell.x + x, y: cell.y + y});
const leftView = teachingView(A, 2240);
const patternView = teachingView(B, 2240);
const countView = teachingView({...A, width: 2140}, 2240);
const computerView = {...patternView, minInkHeight: .6};
const pairView = teachingView({...A, height: 1160}, 2240);
const transferView = teachingView({...A, height: 2020}, 2240);
const resultView = teachingView(C, 2240);
const cycleView = teachingView(D, 2240);
const wholePattern = teachingView({...A, width: 3840, height: 2160}, 3840, true);
const cut = (to: CameraRect) => ({type: 'camera' as const, to, seconds: 0, cut: true as const});
const other = '#52629b';
const wrong = colors.vermilion;

const chapterTwoDocuments = sourceDocumentPage('pattern-documents', '3つの文書', sourceSentences,
  on(A, 980, 133), documentColor, documentColor, 1, {first: 199, spacing: 172});
put('documents-heading', chapterTwoDocuments.title);
const ruleDocuments = chapterTwoDocuments.documents.map(({outline, words}, i) => {
  if (i === 1) {
    put('pattern-doc-2-outline', after([outline[0]], chapterTwoDocuments.title[1]));
    put('pattern-doc-2', [{...outline[1], after: outline[0].id}, ...after(words, outline[1])]);
  } else {
    put('pattern-doc-' + (i + 1), after([...outline, ...words], chapterTwoDocuments.title[1]));
  }
  return words;
});

const patternHeading = teachingHeading('sentence-patterns', '言い回し', on(B, 960, 50));
put('pattern-heading', patternHeading);
function template(id: string, parts: readonly (string | PhraseSlot)[], at: Point, heading: Stroke) {
  const {ink, slots} = phraseRow(id, parts, at);
  for (const stroke of ink) {
    const text = stroke.mark?.text;
    if (text === 'は' || text === 'で' || text === 'に') stroke.mark!.spokenAs = text;
    if (text === 'を研究した') stroke.mark!.spokenAs = '研究した';
    if (text === 'を発見した') stroke.mark!.spokenAs = '発見した';
    if (text === 'を見つけた') stroke.mark!.spokenAs = '見つけた';
    if (text === 'を受けた') stroke.mark!.spokenAs = '受けた';
  }
  put(id, after(ink, heading));
  return slots;
}
const {person, place, subject, thing, year, award} = phraseSlot;
const researchSlots = template('research-template', [person, 'は', place, 'で', subject, 'を研究した'],
  on(B, 960, 280), patternHeading[1]);
const discoverySlots = template('discovery-template', [person, 'は', thing, 'を発見した'],
  on(B, 960, 585), patternHeading[1]);
template('award-template', [person, 'は', year, 'に', award, 'を受けた'], on(B, 952, 1010), patternHeading[1]);

const researchWords = [names.marie, names.university, names.radioactivity];
const discoveredWords = [names.pierre, names.radium];
const learnedWords = [names.marie, names.polonium];
const awardWords = [names.alias, '1903年', names.prize];
const selection = (id: string, source: Stroke[], words: readonly string[], color?: string) =>
  put(id, source.flatMap(stroke => highlightWords(stroke, words.map((text, i) => ({
    text, color: color ?? [people, colors.teal, documentColor][i % 3],
  })))));
const researchHighlights = selection('research-names', ruleDocuments[0], researchWords);
const discoveryHighlights = selection('discovery-names', ruleDocuments[2], discoveredWords);
const awardHighlights = selection('award-names', ruleDocuments[1], awardWords);
const spokenResearch = selection('research-ending', ruleDocuments[0], ['研究した']);
const failEnding = selection('missed-ending', ruleDocuments[2], ['発見した'], wrong);
const fixedResearch = patternInk['research-template'].filter(stroke => stroke.mark?.text === 'を研究した');
const triedEnding = selection('tried-ending', fixedResearch, ['研究した'], wrong);
const mismatchCross = icon('missed-ending-cross', 'cross', B.x + 1866, B.y + 280, 62, wrong);
mismatchCross.mark!.group = 'research-template';
put('mismatch-cross', [depicts(mismatchCross, '何も拾えません')]);

function fill(id: string, slots: Stroke[], values: readonly string[], source: Stroke[]) {
  return slots.map(({mark}, i) => {
    const word = values[i];
    const origin = source.find(stroke => stroke.mark?.text?.includes(word))!.mark!;
    return put(id + '-' + i, [liftedWord(id + '-text-' + i, word, mark!, origin)]);
  });
}
const researchFill = fill('fill-research', researchSlots, researchWords, ruleDocuments[0]);
const discoveryFill = fill('fill-discovery', discoverySlots, discoveredWords, ruleDocuments[2]);

function documentBundle(id: string, {x, y}: Point, phrase: string) {
  const left = x - 72;
  const sheets = [
    pen(id + '-top', `M${left} ${y}l22 -20h122l-22 20z`, documentColor),
    pen(id + '-sides', `M${left} ${y}v104h122l22 -20v-104`, documentColor),
    pen(id + '-corner', `M${x + 50} ${y}v104`, documentColor, 5),
    ...[35, 70].map(offset =>
      pen(id + '-edge-' + offset, `M${left} ${y + offset}h122l22 -20`, documentColor, 5)),
  ];
  return put(id, [
    ...sheets.map(stroke => ({...depicts(stroke, phrase), picture: id})),
    teachingLabel(id + '-count', '1万', {x, y: y + 184}, documentColor),
  ]);
}
const firstBundle = documentBundle('document-stack', on(A, 1940, 423), '1万');
const stack = on(B, 735, 464);
const computerBundle = documentBundle('computer-stack', stack, '読みきれない');
const computer = on(B, 1185, 518);
put('computer', [depicts(icon('read-computer', 'robot', computer.x, computer.y, 164, violet), 'コンピューター')]);
put('send-documents', [teachingArrow('bundle-to-computer',
  `M${stack.x + 72} ${computer.y}H${computer.x - 77}`,
  documentColor, [computerBundle, 'computer'])]);
const questionMark = label('computer-doubt-mark', '？', computer.x, B.y + 384, 56, violet,
  ['read-computer'], undefined, undefined, 'annotation');
questionMark.mark!.spokenAs = '知りません';
put('computer-doubt', [questionMark]);

const {documents: [example]} = sourceDocumentPage('read-example', '', [sourceSentences[0]],
  on(B, 960, 885), documentColor, documentColor, 4, {first: 0, spacing: 0, width: 1368, textSize: 50});
const exampleLine = example.words[0].mark!;
put('computer-example', [...example.outline, ...example.words]);
const text = exampleLine.text!;
const size = exampleLine.textSize!;
const left = exampleLine.x - writingWidth(text, size) / 2;
const questionParts = [names.marie, names.university, names.radioactivity, '研究した'];
put('computer-question', questionParts.flatMap((part, index) => {
  const start = left + writingWidth(text.slice(0, text.indexOf(part)), size);
  const width = writingWidth(part, size);
  const x = start + width / 2;
  const y = example.y + 64;
  const name = index < 3;
  const color = name ? people : colors.teal;
  const id = 'computer-part-' + index;
  const annotation = label(id + '-label', name ? '名前？' : 'つながり？', x, y + 72, 42, color,
    [exampleLine.id], undefined, undefined, 'annotation');
  annotation.mark!.spokenAs = name ? '名前' : 'つながり';
  const half = Math.min(width / 2 - 5, 55);
  return [pen(id + '-bracket', `M${x - half} ${y}v19h${half * 2}v-19`, color, 5), annotation];
}));

const resultNodes = {} as Record<GraphKey, ReturnType<typeof makeNode>>;
function graphResult(key: GraphKey, source: Stroke) {
  const rise = key === 'pierre' || key === 'radium' ? 36 : key === 'university' ? 20 : 0;
  const result = makeNode(key, {includeTag: true, source: source.mark!}, C.y - 510 - rise);
  resultNodes[key] = result;
  return result.ink;
}
function resultArrow(id: string, from: GraphKey, to: GraphKey, word: string, spokenAs?: string) {
  return graphArrow(id, resultNodes[from].frame.mark!, resultNodes[to].frame.mark!, word, graphNodes[to].color,
    {spokenAs});
}
put('research-graph', [
  ...graphResult('marie', patternInk[researchFill[0]][0]),
  ...graphResult('university', patternInk[researchFill[1]][0]),
  ...graphResult('radioactivity', patternInk[researchFill[2]][0]),
  ...resultArrow('pattern-to-radioactivity', 'marie', 'radioactivity', relations.radioactivity),
  ...resultArrow('pattern-to-university', 'marie', 'university', '研究した場所', '研究した'),
]);
put('discovery-graph', [
  ...graphResult('pierre', patternInk[discoveryFill[0]][0]),
  ...graphResult('radium', patternInk[discoveryFill[1]][0]),
  ...resultArrow('pattern-to-radium', 'pierre', 'radium', relations.radium),
]);
put('award-graph', [
  ...graphResult('alias', ruleDocuments[1].find(stroke => stroke.mark?.text?.includes(names.alias))!),
  ...graphResult('prize', ruleDocuments[1].find(stroke => stroke.mark?.text?.includes(names.prize))!),
  ...resultArrow('pattern-to-prize', 'alias', 'prize', '1903年'),
]);
put('unknown-names', [depicts(icon('uncertain-link', 'cross', C.x + 556, C.y + 325, 80, wrong), '同じ人')]);

const pairHeading = teachingHeading('known-pair-heading', '組', on(D, 442, 129), people);
const extraHeading = teachingHeading('other-documents-heading', 'ほかの文書', on(D, 1300, 487), other);
const typeHeading = teachingHeading('learned-type-heading', '型', on(D, 187, 771));
put('known-pair-heading', pairHeading);
put('extra-heading', extraHeading);
put('type-heading', typeHeading);
const known = teachingCard('known-pair', discoveredWords, on(D, 417, 403), people);
put('known-pair', after(known, pairHeading[1]));
const fresh = teachingCard('new-pair', learnedWords, on(D, 417, 403), people);
put('polonium-result', after(fresh, pairHeading[1]));
const extra = ruleChapter.teachingMaterial!.map((lines, i) => {
  const text = teachingLabel('other-document-' + (i + 1), lines.join(''), on(D, 1190, 655 + i * 112), other);
  text.mark!.material = true;
  text.mark!.spokenAs = lines.join('').slice(0, -1);
  put('other-doc-' + (i + 1), after([text], extraHeading[1]));
  return [text];
});
const seedHighlights = selection('seed-names', extra[0], discoveredWords);
const learnedHighlights = selection('learned-names', extra[1], learnedWords);
template('learned-template', [person, 'は', thing, 'を見つけた'], on(D, 994, 972), typeHeading[1]);
const y = D.y;
const x = D.x;
put('pair-to-document', [teachingArrow('pair-to-document-arrow',
  `M${x + 701} ${y + 403} C${x + 834} ${y + 405} ${x + 908} ${y + 541} ${x + 960} ${y + 612}`, other,
  ['known-pair', 'other-doc-1'])]);
put('document-to-type', [teachingArrow('document-to-type-arrow',
  `M${x + 1772} ${y + 655} C${x + 1880} ${y + 681} ${x + 1880} ${y + 943} ${x + 1696} ${y + 968}`, violet,
  ['other-doc-1', 'learned-template'])]);
put('type-to-pair', [teachingArrow('type-to-pair-arrow',
  `M${x + 307} ${y + 982} C${x + 76} ${y + 1002} ${x + 82} ${y + 801} ${x + 98} ${y + 734} S${x + 150} ${y + 542} ${x + 269} ${y + 491}`, people,
  ['learned-template', 'polonium-result'])]);
const wrongTitle = teachingHeading('wrong-pattern-heading', '間違った型', on(D, 437, 904), wrong);
const wrongRow = phraseRow('wrong-pattern', [person, 'と', subject], on(D, 1330, 966), 'incorrect');
put('wrong-template', [...wrongTitle, ...after(wrongRow.ink, wrongTitle[1])]);
const wrongPairs = [355, 480].flatMap((y, i) => [
  icon('wrong-pair-person-' + i, 'person', D.x + 252, D.y + y, 62, people),
  pen('wrong-pair-link-' + i, `M${D.x + 297} ${D.y + y}h91`, wrong),
  icon('wrong-pair-thing-' + i, 'topic', D.x + 433, D.y + y, 62, documentColor),
  icon('wrong-pair-cross-' + i, 'cross', D.x + 550, D.y + y, 62, wrong),
].map(stroke => depicts(stroke, '間違った組')));
put('wrong-pairs', wrongPairs);
put('wrong-pair-path', [teachingArrow('wrong-pair-arrow',
  `M${x + 819} ${y + 922} C${x + 780} ${y + 870} ${x + 692} ${y + 839} ${x + 630} ${y + 831} S${x + 435} ${y + 764} ${x + 394} ${y + 499}`, wrong,
  ['wrong-template', 'wrong-pairs'])]);

function credit(id: string, lines: string[], at: Point) {
  const card = teachingCard(id + '-reference', lines, at, violet);
  card[1].mark!.spokenAs = lines[0].split(' ')[0];
  return put(id, card);
}
const hearstCard = credit('hearst', ['ハースト 1992年', '論文'], on(B, 376, 798));
const spacyCard = credit('spacy', ['spaCy', 'ツール'], on(B, 1470, 798));
const dipreCard = credit('dipre', ['DIPRE 1998年', '論文'], on(D, 982, 245));
const snowballCard = credit('snowball', ['Snowball 2000年', '論文'], on(D, 1540, 245));
lock('source documents', 'documents-heading', 'pattern-doc-1', 'pattern-doc-2-outline', 'pattern-doc-2', 'pattern-doc-3');
lock('computer example', computerBundle, 'computer', 'send-documents', 'computer-doubt', 'computer-example', 'computer-question');
lock('sentence pattern', 'pattern-heading', 'research-template');
lock('known pair', 'known-pair-heading', 'known-pair');
lock('other documents', 'extra-heading', 'other-doc-1', 'pair-to-document');
lock('learned pattern', 'type-heading', 'learned-template', 'document-to-type');
lock('wrong pairs', 'wrong-template', 'wrong-pair-path', 'wrong-pairs');

const chapter2Steps: BoardSlide['steps'][] = [
  [draw(['pattern-doc-2', 'pattern-doc-3'], 1), camera(countView, 1), draw(firstBundle, 1), hold()],
  [hold(), camera(computerView, 1), draw([computerBundle, 'computer', 'send-documents', 'computer-doubt'], 1,
    'コンピューターに任せます', .25), draw(['computer-example', 'computer-question'], 1), hold()],
  [{type: 'hold', seconds: .75, minimum: true},
    erase(firstBundle, computerBundle, 'computer', 'send-documents', 'computer-doubt', 'computer-example', 'computer-question'),
    camera(pairView, 1), draw([spokenResearch, 'pattern-heading', 'research-template'], 2), hold()],
  [draw(researchHighlights, 1), hold()],

  [draw(researchFill, 2, '空いた所に'), hold()],
  [camera(resultView, 1), draw('research-graph', 2), hold()],
  [cut(pairView), erase(...researchFill), draw([triedEnding, failEnding, 'mismatch-cross'], .5, '何も拾えません'), hold()],
  [erase(triedEnding, failEnding, 'mismatch-cross'), camera(patternView, 1),
    draw(['discovery-template', discoveryHighlights, ...discoveryFill], 2), hold()],
  [camera(resultView, 1), draw('discovery-graph', 1), camera(patternView, 1),
    draw([hearstCard, spacyCard], 2), erase(...discoveryFill), hold()],

  [cut(resultView), hold()],
  [hold(), camera(cycleView, 1), draw(['known-pair-heading', 'known-pair'], 2), hold()],
  [draw(['extra-heading', 'other-doc-1', seedHighlights, 'pair-to-document'], 2), hold()],
  [draw(['type-heading', 'learned-template', 'document-to-type'], 2), hold()],
  [draw(['other-doc-2', learnedHighlights], 2), erase('known-pair'),
    draw(['polonium-result', 'type-to-pair'], 2), hold()],
  [draw([dipreCard, snowballCard], 1, '1998年', .5), hold()],
  [erase('type-heading', 'learned-template', 'polonium-result', 'type-to-pair', 'document-to-type', 'pair-to-document'),
    draw(['wrong-template', 'wrong-pair-path', 'wrong-pairs'], 1), hold()],

  [hold(), camera(transferView, 1), draw(['award-template', awardHighlights], 2), camera(resultView, 1),
    draw('award-graph', 2), hold()],
  [hold()],
  [draw('unknown-names', .5, '同じ人'), hold()],
  [cut(wholePattern), hold()],
];

let patternLine = 0;
// Keep the approved audio cues when a teaching line starts with a different camera move.
const twoFrameLeads = new Set(['read-by-pattern-caption-1', 'read-by-pattern-caption-3', 'fill-the-pattern-caption-2']);
const ruleScenes = ruleChapter.scenes.map(scene => ({
  id: scene.id,
  slides: scene.captions.map(({text}, index) => {
    const id = scene.id + '-caption-' + (index + 1);
    return {id, caption: text, captionParts: splitCaption(text), steps: chapter2Steps[patternLine++],
      voiceLeadFrames: twoFrameLeads.has(id) ? 2 : 1};
  }),
}));
const patternOpening = ['documents-heading', 'pattern-doc-1', 'pattern-doc-2-outline'];
const framedPattern = frameTeachingSlides(ruleScenes.flatMap(({slides}) => slides), patternInk, leftView, patternOpening);

const revisedPairs = [
  icon('review-paper', 'paper', 42, 55, 52, other),
  leftLabel('review-other-docs-title', 'ほかの文書', 80, 55, 48, other),
  label('review-wrong-type-title', '誤った型', 1175, 55, 48, wrong, [], undefined, undefined, 'heading'),
  label('review-wrong-pairs-title', '誤った組', 1423, 55, 48, wrong, [], undefined, undefined, 'heading'),
  enclosure('review-other-docs', 510, 248, 1020, 274, other),
  ...ruleChapter.teachingMaterial!.map((lines, i) =>
    label('review-source-' + i, lines.join(''), 510, 198 + i * 104, 48, colors.ink, ['review-other-docs'])),
  enclosure('review-wrong-type', 1173, 248, 176, 274, wrong),
  enclosure('review-type-person', 1173, 166, 108, 68, wrong, ['review-wrong-type']),
  enclosure('review-type-object', 1173, 330, 108, 68, wrong, ['review-wrong-type']),
  ...['人', 'と', '物'].map((word, i) =>
    label('review-type-' + i, word, 1173, 166 + i * 82, 48, wrong, ['review-wrong-type'])),
  enclosure('review-wrong-pairs', 1431, 248, 224, 274, wrong),
  ...[191, 305].flatMap((y, i) => [
    icon('review-person-' + i, 'person', 1365, y, 45, people, ['review-wrong-pairs']),
    pen('review-pair-' + i, `M1392 ${y}h15`, wrong, 5),
    icon('review-object-' + i, 'topic', 1435, y, 45, documentColor, ['review-wrong-pairs']),
    icon('review-cross-' + i, 'cross', 1501, y, 46, wrong, ['review-wrong-pairs']),
  ]),
  teachingArrow('review-docs-to-type', 'M1020 248H1085', wrong, ['review-other-docs', 'review-wrong-type']),
  teachingArrow('review-type-to-pairs', 'M1261 248H1319', wrong, ['review-wrong-type', 'review-wrong-pairs']),
];

const reviewPages: ReviewPage[] = [
  {id: 'documents', title: '3つの文書', icon: 'paper',
    rows: [['pattern-doc-1'], ['pattern-doc-2-outline', 'pattern-doc-2'], ['pattern-doc-3']],
    legacyOnly: ['documents-heading']},
  {id: 'pairs', title: '組から型を探す', icon: 'search',
    revisedContent: revisedPairs,
    rows: [['extra-heading', 'other-doc-1', seedHighlights, 'other-doc-2', learnedHighlights,
      'wrong-template', 'wrong-pair-path', 'wrong-pairs']],
    legacyOnly: ['known-pair-heading', dipreCard, snowballCard],
    credits: [{name: 'DIPRE', year: 1998, kind: 'paper', label: '論文'}, {name: 'Snowball', year: 2000, kind: 'paper', label: '論文'}]},
  {id: 'patterns', title: '言い回し', icon: 'tag',
    rows: [['research-template'], ['discovery-template'], ['award-template']],
    legacyOnly: ['pattern-heading', hearstCard, spacyCard],
    credits: [{name: 'ハースト', year: 1992, kind: 'paper', label: '論文'}, {name: 'spaCy', kind: 'tool', label: 'ツール'}]},
  {id: 'graph', title: '拾ったつながり', icon: 'graph',
    rows: [['award-graph'], ['research-graph', 'unknown-names'], ['discovery-graph']]},
];

const patternChapter = {
  id: ruleChapter.id,
  title: ruleChapter.title,
  ink: patternInk,
  persistentSheet: true,
  openingInk: patternOpening,
  reviewPages,
  picturePlan: chapterTwoPictures,
  byScene: Object.fromEntries(ruleScenes.map(({id, slides}) => [id, slides.map(slide => slide.id)])),
  timeline: createBoardTimeline(framedPattern.slides, FPS, framedPattern.initialCamera),
};

export const boards = [graphChapter, patternChapter];
