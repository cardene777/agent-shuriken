import {createElement, Fragment} from 'react';
import {reversePath} from '@remotion/paths';
import story from '../story.json';
import {
  boardHeading, box, boxSeries, kindTag, liftLabel, rowCenters, sideAttachment, sourceDocumentLayout,
} from './videos/whiteboard/board/boardParts';
import {colors} from './videos/whiteboard/board/boardKit';
import {type Source} from './videos/whiteboard/board/sourceCards';
import {FPS} from './videos/whiteboard/board/WholeSample';
import {createBoardTimeline, splitCaption, type BoardSlide, type CameraRect} from './videos/whiteboard/board/timeline';
import {MarkerTip, PathArrow, Writing, writingWidth, type Point} from './videos/whiteboard/kit';
import {enclosure, icon, label, pen, portedEdge, type Mark, type Stroke} from './videos/whiteboard/part1/chapterCore';

export {FPS};

const violet = '#5147ba';
const people = '#996621';
const documentColor = '#617579';
const textSize = 46;
const {material, terms: names, relations} = story.example;
const documentLines = material.slice(0, 3);
const bodySize = 56;
const headingSize = 75;
const annotationSize = 49;
const peopleColumn = 2476;
const nameWidth = 564;
const nodeHeight = 142;
const targetLeft = 3108;
const topic = (w: number) => ({x: targetLeft + w / 2, w});
const graphNodes = {
  alias: {text: names.alias, x: peopleColumn, y: 600, w: nameWidth, h: nodeHeight, color: people, kind: 'person', tag: '人'},
  marie: {text: names.marie, x: peopleColumn, y: 960, w: nameWidth, h: nodeHeight, color: people, kind: 'person', tag: '人'},
  pierre: {text: names.pierre, x: peopleColumn, y: 1337, w: nameWidth, h: nodeHeight, color: people, kind: 'person', tag: '人'},
  prize: {text: names.prize, ...topic(536), y: 600, h: nodeHeight, color: violet, kind: 'trophy', tag: '賞'},
  radioactivity: {text: names.radioactivity, ...topic(306), y: 865, h: nodeHeight, color: documentColor, kind: 'topic', tag: '物'},
  university: {text: names.university, ...topic(378), y: 1130, h: nodeHeight, color: colors.teal, kind: 'globe', tag: '場所'},
  merged: {text: names.marie, x: peopleColumn, y: 865, w: nameWidth, h: 204, color: people, kind: 'person', tag: '人'},
  radium: {text: names.radium, ...topic(390), y: 1337, h: nodeHeight, color: documentColor, kind: 'topic', tag: '物'},
} as const;
const terms = [
  {text: names.marie, color: people}, {text: names.prize, color: violet},
  {text: names.radioactivity, color: colors.teal}, {text: names.university, color: colors.teal},
  {text: names.pierre, color: people}, {text: names.radium, color: colors.teal},
  {text: names.alias, color: people},
];
export const sourceSentences = documentLines.map(lines => lines.join(''));

function sourceLine(id: string, text: string, y: number, parent: string, highlighted: boolean,
  center: number, highlights = terms, size = textSize): Stroke {
  const stroke = label(id, text, center, y, size, colors.ink, [parent]);
  if (documentLines.some(lines => lines.includes(text))) stroke.mark!.material = true;
  if (!highlighted) return stroke;
  const pieces = text.split(new RegExp('(' + highlights.map(term => term.text).join('|') + ')', 'u'))
    .filter(Boolean);
  const width = writingWidth(text, size);
  let left = center - width / 2;
  const runs = pieces.map(piece => {
    const w = writingWidth(piece, size);
    const run = {piece, w, left, term: highlights.find(item => item.text === piece)};
    left += w;
    return run;
  });
  stroke.draw = p => createElement(Fragment, null, ...runs.map(({piece, w, left, term}) => {
    const progress = Math.max(0, Math.min(1, (center - width / 2 + width * p - left) / w));
    if (progress <= 0) return null;
    return createElement(Fragment, {key: left},
      term && createElement('rect', {x: left, y: y - 25 * size / textSize, width: w * progress,
        height: 53 * size / textSize, rx: 9, fill: term.color, opacity: .15}),
      createElement(Writing, {x: left + w / 2, y, size, color: term?.color ?? colors.ink,
        p: progress, children: piece}));
  }));
  return stroke;
}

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

const sheetDocumentX = 1020;
const documentY = [655, 880, 1105];
const sheetDocumentWidth = 1584;
const documentIconSize = 62;
const sheetDocumentSeries = boxSeries('chapter-documents', 'column', [sheetDocumentWidth], sheetDocumentX);
const documentsByNumber = sourceSentences.map((sentence, i) => {
  const id = 'read-document-' + (i + 1);
  const y = documentY[i];
  const {lines, usableWidth, iconX, lineX} = sourceDocumentLayout(
    sentence, sheetDocumentX, bodySize, documentIconSize, sheetDocumentWidth);
  const lineGap = 72;
  const frame = sheetDocumentSeries.frame(0, id, y, 124 + (lines.length - 1) * lineGap, documentColor);
  frame.mark!.sourceCard = true;
  frame.mark!.documentTextWidth = usableWidth;
  const paper = icon(id + '-paper', 'paper', iconX, y, documentIconSize, documentColor, [id]);
  const words = lines.map((text, row) => {
    const stroke = sourceLine(id + '-line-' + row, text, y + (row - (lines.length - 1) / 2) * lineGap,
      id, false, lineX, terms, bodySize);
    stroke.mark!.material = true;
    return stroke;
  });
  return {outline: [frame, paper], words};
});

const [chapter, ruleChapter] = story.chapters;
const [questionScene, construction, search, stages] = chapter.scenes;

const node = (id: keyof typeof graphNodes, lift = false): Stroke[] => {
  const {text, x, y, w, h, color} = graphNodes[id];
  const box = enclosure(id, x, y, w, h, color);
  box.mark!.kindBox = true;
  if (x === peopleColumn) box.mark!.boxSeries = {id: 'people', axis: 'column'};
  const name = label(id + '-name', text, x, id === 'merged' ? y + 36 : y, bodySize, color, [id]);
  name.mark!.nameOf = id;
  if (id === 'merged') {
    const alias = label('merged-alias', names.alias, x, y - 36, bodySize, color, [id]);
    alias.mark!.nameOf = id;
    return [box, alias, name];
  }
  const source = documentsByNumber.flatMap(document => document.words).find(stroke => stroke.mark?.text?.includes(text))?.mark;
  return [box, lift && source ? liftLabel(name, source, color) : name];
};

const tags = (...ids: (keyof typeof graphNodes)[]) => ids.flatMap(id => {
  const {x, y, w, h, kind, color, tag} = graphNodes[id];
  return kindTag(id, {x, y, w, h}, kind, tag, color, annotationSize);
});

const relation = (id: string, from: keyof typeof graphNodes, to: keyof typeof graphNodes, word: string, labelOffset = 15) => {
  const target = graphNodes[to];
  const source = graphNodes[from];
  const start = target.y === source.y ? .5 : target.y < source.y ? .17 : .92;
  const edge = portedEdge(id, from, 'right', start, to, 'left', .5, target.color);
  const x = (source.x + source.w / 2 + targetLeft) / 2 + labelOffset;
  const size = annotationSize;
  const width = writingWidth(word, size) + 4;
  const gap = 18;
  const route = edge.route!;
  const above = Math.min(...route.arrow.centerline.filter(point => Math.abs(point.x - x) <= width / 2 + 4)
    .map(point => point.y));
  const annotation = label(id + '-relation', word, x, above - size * 1.08 / 2 - gap,
    size, target.color, [], undefined, undefined, 'annotation');
  annotation.mark!.routeLabel = {routeId: id, axis: 'horizontal', lineGap: gap, abovePath: true};
  if (to === 'university') annotation.mark!.spokenAs = 'どこで研究していたのでしょう';
  return [edge, annotation];
};
const initialNodes = ['alias', 'marie', 'pierre', 'prize', 'radioactivity', 'university', 'radium'] as const;
const firstNodes = Object.fromEntries(initialNodes.map(id => [id, node(id, true)]));
const merged = node('merged');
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

const question = boardHeading('research-question', 'どこで研究したか', sheetDocumentX, 370, headingSize, violet);
const viewWidth = 2240;
const documentView: CameraRect = {x: sheetDocumentX - viewWidth / 2, y: 180, width: viewWidth, height: viewWidth * 9 / 16};
const graphView: CameraRect = {...documentView, x: 1850, y: 319};
const whole: CameraRect = {x: 0, y: -104, width: 3840, height: 2160};
const markDocument = (i: number, words: string[]) => documentsByNumber[i].words.flatMap(stroke =>
  highlightWords(stroke, words.map(word => ({text: word, color: terms.find(term => term.text === word)?.color ?? violet}))));
const aliasLink = pen('same-person-link', `M215 ${documentY[0]} C164 ${documentY[0]} 164 ${documentY[1]} 215 ${documentY[1]}`, people, 7);
const blocked = icon('broken-path', 'cross', peopleColumn, 780, 88, colors.vermilion);
const stageWords = ['名前を抜き出す', '種類を付ける', '同じ人をまとめる', '図をたどる'];
const stagePositions = [[1020, 1238], [3300, 426], [2476, 420], [2476, 1165]];
const stageLabels = stageWords.map((word, i) => {
  const [x, y] = stagePositions[i];
  const text = label('step-' + (i + 1), word, x, y, bodySize, violet);
  const number = label(text.id + '-number', String(i + 1), x - text.mark!.w / 2 - 70, y, bodySize, violet);
  text.mark!.spokenAs = ['名前を抜き出し', '種類を付け', '同じ人をまとめ', '図をたどりました'][i];
  return [number, text];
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
    'split-alias': [...node('alias'), ...tags('alias')],
    'split-marie': [...node('marie'), ...tags('marie')],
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
const colorsBySlot = {人: people, 場所: colors.teal, 物: '#356d91', 年: violet};
type Slot = keyof typeof colorsBySlot;
const research = ['人', 'は', '場所', 'で', '物', 'を研究した'] as const;
const discoveryPattern = ['人', 'は', '物', 'を発見した'] as const;
const learned = ['人', 'は', '物', 'を見つけた'] as const;
const award = ['人', 'は', '年', 'に', '物', 'を受けた'] as const;
const ruleX = 1700;
const rows = {research: 637, award: 982, discovery: 1327, learned: 1672};
const wholePattern: CameraRect = {x: -28, y: 58, width: 3840, height: 2160};
const view = (x: number, y: number): CameraRect => ({x: x - 1120, y: y - 545, width: 2240, height: 1260});
const leftView = view(672, 758);
const patternView = view(1162, 755);
const after = (strokes: Stroke[], predecessor: Stroke) =>
  strokes.map(stroke => ({...stroke, after: predecessor.id}));
const put = (id: string, strokes: Stroke[]) => {
  patternInk[id] = strokes;
  return id;
};

const originalHeading = boardHeading('pattern-documents', '3つの文書', 672, 372, headingSize, documentColor);
const patternHeading = boardHeading('sentence-patterns', '言い回し', ruleX, 329, headingSize, violet);
const extraHeading = boardHeading('other-documents', 'ほかの文書', 672, 1338, headingSize, '#52629b');
put('documents-heading', originalHeading);
put('pattern-heading', patternHeading);
put('extra-heading', extraHeading);

function patternDocument(id: string, passage: readonly string[], x: number, y: number, heading: Stroke, color: string, width = 1070) {
  const layout = sourceDocumentLayout(passage.join(''), x, bodySize, documentIconSize, width);
  const {usableWidth, iconX, lineX} = layout;
  const lines = layout.lines.length === 1 ? layout.lines : passage;
  const frame = enclosure(id + '-frame', x, y, width, 118 + (lines.length - 1) * 65, color);
  frame.mark!.sourceCard = true;
  frame.mark!.documentTextWidth = usableWidth;
  frame.mark!.boxSeries = {id: heading.id, axis: 'column'};
  const words = lines.map((text, row) => {
    const stroke = label(id + '-line-' + row, text, lineX, y + (row - (lines.length - 1) / 2) * 65, bodySize,
      colors.ink, [frame.id]);
    stroke.mark!.material = true;
    if (text === names.marie + 'は' || text === names.pierre + 'は') stroke.mark!.spokenAs = text;
    return stroke;
  });
  put(id, after([frame, icon(id + '-paper', 'paper', iconX, y, documentIconSize, color, [frame.id]), ...words], heading));
  return words;
}

const ruleDocuments = documentLines.map((lines, i) =>
  patternDocument('pattern-doc-' + (i + 1), lines, 672, [655, 910, 1142][i], originalHeading[1], documentColor));
const teaching = ruleChapter.teachingMaterial!;
const extra = teaching.map((lines, i) =>
  patternDocument('other-doc-' + (i + 1), lines, 672, [1575, 1810][i], extraHeading[1], '#52629b', 955));

const selection = (id: string, source: Stroke[], words: readonly string[]) =>
  put(id, source.flatMap(stroke => highlightWords(stroke, words.map((text, i) => ({
    text, color: [people, colors.teal, colorsBySlot.物][i % 3],
  })))));
const researchWords = [names.marie, names.university, names.radioactivity] as const;
const discoveredWords = [names.pierre, names.radium] as const;
const learnedWords = [names.marie, names.polonium] as const;
const awardWords = [names.alias, '1903年', names.prize] as const;

const researchHighlights = selection('research-names', ruleDocuments[0], researchWords);
const discoveryHighlights = selection('discovery-names', ruleDocuments[2], discoveredWords);
const seedHighlights = selection('seed-names', extra[0], discoveredWords);
const learnedHighlights = selection('learned-names', extra[1], learnedWords);
const awardHighlights = selection('award-names', ruleDocuments[1], awardWords);

function template(id: string, pieces: readonly string[], y: number, values: readonly string[],
  split: number, x = ruleX, color = violet) {
  const slots: Stroke[] = [];
  const strokes: Stroke[] = [];
  // Keep the fixed endings on the second row when the slots need more room.
  const lines = split ? [pieces.slice(0, split), pieces.slice(split)] : [pieces];
  let valueIndex = 0;
  lines.forEach((line, row) => {
    const lineY = y + (row - (lines.length - 1) / 2) * 170;
    const widths = line.map(piece => piece in colorsBySlot
      ? Math.max(126, writingWidth(values[valueIndex++] ?? '', bodySize) + 52) : writingWidth(piece, bodySize) + 4);
    const positions = rowCenters(widths, x, 22);
    line.forEach((piece, i) => {
      const center = positions[i];
      if (piece in colorsBySlot) {
        const slot = piece as Slot;
        const slotColor = color === violet ? colorsBySlot[slot] : color;
        const frame = enclosure(id + '-slot-' + slots.length, center, lineY, widths[i], 110, slotColor);
        slots.push(frame);
        const tag = label(frame.id + '-kind', slot, center + widths[i] / 2 - 52, lineY - 62, annotationSize,
          slotColor, [frame.id], id, undefined, 'annotation');
        tag.mark!.kindTag = {box: frame.id, part: 'word'};
        strokes.push(frame, tag);
      } else {
        strokes.push(label(id + '-fixed-' + row + '-' + i, piece, center, lineY, bodySize, color, [], id));
      }
    });
  });
  for (const stroke of strokes) stroke.mark!.templatePart = true;
  put(id, x === ruleX ? after(strokes, patternHeading[1]) : strokes);
  return slots;
}

const researchSlots = template('research-template', research, rows.research, researchWords, 4);
template('test-template', research, rows.discovery, researchWords, 4);
const discoverySlots = template('discovery-template', discoveryPattern, rows.discovery, discoveredWords, 2);
const learnedSlots = template('learned-template', learned, rows.learned, learnedWords, 2);
const awardSlots = template('award-template', award, rows.award, awardWords, 4);
const wrong = colors.vermilion;
put('wrong-template', [
  enclosure('wrong-slot-1', 1285, 1878, 80, 62, wrong),
  pen('wrong-join', 'M1325 1878h55', wrong),
  enclosure('wrong-slot-2', 1420, 1878, 80, 62, wrong),
  icon('wrong-pattern-cross', 'cross', 1500, 1878, 60, wrong),
]);
const wrongPairs = [1674, 1965].map((x, index) => {
  const id = 'wrong-pair-' + (index + 1);
  const y = 1878;
  return put(id, [enclosure(id + '-frame', x, y, 200, 84, wrong),
    icon(id + '-person', 'person', x - 47, y, 56, wrong, [id + '-frame'], id),
    icon(id + '-topic', 'topic', x + 47, y, 56, wrong, [id + '-frame'], id),
    icon(id + '-cross', 'cross', x + 139, y, 60, wrong, [], id)]);
});

function fill(id: string, slots: Stroke[], values: readonly string[], source: Stroke[]) {
  return slots.map(({mark}, i) => {
    const word = values[i];
    const origin = source.find(stroke => stroke.mark?.text?.includes(word))!.mark!;
    const copy = label(id + '-text-' + i, word, mark!.x, mark!.y, bodySize, colors.ink, [mark!.id],
      mark!.id.split('-slot-')[0]);
    copy.mark!.transferredWord = true;
    return put(id + '-' + i, [liftLabel(copy, origin, colors.ink)]);
  });
}

const researchFill = fill('fill-research', researchSlots, researchWords, ruleDocuments[0]);
const discoveryFill = fill('fill-discovery', discoverySlots, discoveredWords, ruleDocuments[2]);
const seedFill = fill('fill-seed', learnedSlots, discoveredWords, extra[0]);
const learnedFill = fill('fill-learned', learnedSlots, learnedWords, extra[1]);
const awardFill = fill('fill-award', awardSlots, awardWords, ruleDocuments[1]);

const stack = Array.from({length: 7}, (_, i) =>
  pen('stack-sheet-' + i, 'M172 ' + (374 + i * 9) + 'h222v54h-222z', documentColor, 5));
put('document-stack', stack);
put('computer', [icon('read-computer', 'robot', 1160, 388, 76, violet)]);
const spokenResearch = selection('research-ending', ruleDocuments[0], ['研究した']);
const failEnding = put('missed-ending', [
  ...ruleDocuments[2].flatMap(stroke => highlightWords(stroke, [{text: '発見した', color: wrong}])),
  icon('missed-ending-cross', 'cross', 1220, 1178, 69, wrong),
]);
const unknownNames = put('unknown-names', [icon('uncertain-link', 'cross', 2476, 780, 88, wrong)]);
const seedMatch = put('seed-match', [icon('seed-matches-check', 'check', 1240, 1580, 70, '#52629b')]);

function graphResult(id: string, key: keyof typeof graphNodes, origin: Mark) {
  const {text, x, y, w, h, color, kind, tag} = graphNodes[key];
  const frame = enclosure(key, x, y, w, h, color);
  frame.mark!.kindBox = true;
  if (x === peopleColumn) frame.mark!.boxSeries = {id: 'people', axis: 'column'};
  const name = label(id + '-label', text, x, y, bodySize, color, [frame.id]);
  name.mark!.nameOf = frame.id;
  name.mark!.transferredWord = true;
  return [frame, liftLabel(name, origin, color), ...kindTag(frame.id, {x, y, w, h}, kind, tag, color, annotationSize)];
}
const fromSlot = (groups: string[], index: number) => patternInk[groups[index]][0].mark!;
const researchPlace = relation('pattern-to-university', 'marie', 'university', '研究した場所');
researchPlace[1].mark!.spokenAs = '研究した';
const researchGraph = put('research-graph', [
  ...graphResult('research-person', 'marie', fromSlot(researchFill, 0)),
  ...graphResult('research-place', 'university', fromSlot(researchFill, 1)),
  ...graphResult('research-thing', 'radioactivity', fromSlot(researchFill, 2)),
  ...relation('pattern-to-radioactivity', 'marie', 'radioactivity', relations.radioactivity),
  ...researchPlace,
]);
const discoveryGraph = put('discovery-graph', [
  ...graphResult('discovery-person', 'pierre', fromSlot(discoveryFill, 0)),
  ...graphResult('discovery-thing', 'radium', fromSlot(discoveryFill, 1)),
  ...relation('pattern-to-radium', 'pierre', 'radium', relations.radium),
]);
const seedFromGraph = put('seed-from-graph', [
  traceRelation(patternInk[discoveryGraph].find(stroke => stroke.route)!, '#52629b'),
]);
const learnedPair = box('learned-pair', 3320, 1498, undefined, 172, '#52629b', learnedWords, {size: bodySize, gap: 1.1});
put('polonium-result', [learnedPair[0], ...learnedPair.slice(1).map((name, index) => {
  name.mark!.transferredWord = true;
  return liftLabel(name, fromSlot(learnedFill, index), '#52629b');
})]);
const [prizeArrow, prizeYear] = relation('pattern-to-prize', 'alias', 'prize', '1903年', -12);
prizeYear.mark!.transferredWord = true;
const awardGraph = put('award-graph', [
  ...graphResult('award-person', 'alias', fromSlot(awardFill, 0)),
  ...graphResult('award-prize', 'prize', fromSlot(awardFill, 2)),
  prizeArrow, liftLabel(prizeYear, fromSlot(awardFill, 1), violet),
]);

const loopY = 1510;
const loopNodes = [
  ...box('loop-pair', 2500, loopY, 140, 114, people, ['組'], {size: bodySize}),
  ...box('loop-pattern', 2780, loopY, 140, 114, violet, ['型'], {size: bodySize}),
];
put('loop', [
  ...loopNodes,
  portedEdge('pair-to-pattern', 'loop-pair', 'right', .24, 'loop-pattern', 'left', .24, people),
  portedEdge('pattern-to-pair', 'loop-pattern', 'left', .76, 'loop-pair', 'right', .76, violet),
]);

const source = (id: string) => ruleChapter.sources!.find(item => item.id === id)! as Source;
function makeCredit(id: string, x: number, y: number, titleLines: string[]) {
  const reference = source(id);
  const details = reference.kind === 'paper' ? [reference.authors, reference.venue + ' ' + reference.year] : ['実装'];
  const lines = [...titleLines, ...details];
  const card = box(id + '-reference', x, y, undefined, lines.length * 58 + 48, violet, lines, {size: 49, gap: 1.19});
  for (const stroke of card) stroke.mark!.sourceReference = true;
  return put(id, card);
}
const hearstCard = makeCredit('hearst', 3195, 348, ['Automatic Acquisition', 'of Hyponyms from', 'Large Text Corpora']);
const spacyCard = makeCredit('spacy', 2430, 328, ['spaCy Matcher']);
const dipreCard = makeCredit('dipre', 2500, 1753, ['Extracting Patterns', 'and Relations from', 'the World Wide Web']);
const snowballCard = makeCredit('snowball', 3230, 1753, ['Snowball: Extracting', 'Relations from Large', 'Plain-Text Collections']);
const snowballCredit = patternInk[snowballCard].splice(3);
put('snowball-credit', after(snowballCredit, patternInk[snowballCard][2]));

const chapter2Steps: BoardSlide['steps'][] = [
  [draw(['pattern-doc-2', 'pattern-doc-3'], 1), draw('document-stack', 1, '文書が1万', .4), hold()],
  [draw('computer', 1, 'コンピューターに任せます'), hold()],
  [camera(patternView, 1), draw([spokenResearch, 'pattern-heading', 'research-template'], 2), hold()],
  [draw([researchHighlights, ...researchFill], 2), erase(...researchFill), hold()],

  [draw(researchFill, 2, '空いた所に'), hold()],
  [camera(wholePattern, 1), draw(researchGraph, 2), erase(...researchFill), hold()],
  [draw('test-template', 1), draw(failEnding, .5, '何も拾えません'), hold()],
  [erase('test-template', failEnding), draw(['discovery-template', discoveryHighlights], 2),
    draw(discoveryFill, 1), draw(discoveryGraph, 2), hold()],
  [draw([hearstCard, spacyCard], 2, ['1992年', 'いまはspaCy']), erase(...discoveryFill), hold()],

  [draw('extra-heading', 1), hold()],
  [draw(seedFromGraph, 1, 'ピエール・キュリー'), hold()],
  [draw('other-doc-1', 1, 'ほかの文書', 1.5), draw([seedHighlights, seedMatch], 1), hold()],
  [draw(['learned-template', ...seedFill], 2), erase(...seedFill), hold()],
  [draw(['other-doc-2', learnedHighlights], 2), draw(learnedFill, 1),
    draw('polonium-result', 1), hold()],
  [draw('loop', 1), erase(...learnedFill), draw([dipreCard, snowballCard], 1, '1998年', 2.7), hold()],
  [draw('snowball-credit', 1), draw(['wrong-template', ...wrongPairs], 2, '間違った型'), hold()],

  [draw(['award-template', awardHighlights, ...awardFill], 2, '2つ目の文書', 1.3),
    draw(awardGraph, 2), hold()],
  [erase(...awardFill), hold()],
  [draw(unknownNames, .5, '同じ人'), hold()],
  [hold()],
];
let patternLine = 0;
const ruleScenes = ruleChapter.scenes.map(scene => ({
  id: scene.id,
  slides: scene.captions.map(({text}, index) => ({
    id: scene.id + '-caption-' + (index + 1), caption: text, captionParts: splitCaption(text),
    steps: chapter2Steps[patternLine++],
  })),
}));

const patternChapter = {
  id: ruleChapter.id,
  title: ruleChapter.title,
  ink: patternInk,
  persistentSheet: true,
  openingInk: ['documents-heading', 'pattern-doc-1'],
  byScene: Object.fromEntries(ruleScenes.map(({id, slides}) => [id, slides.map(slide => slide.id)])),
  timeline: createBoardTimeline(ruleScenes.flatMap(({slides}) => slides), FPS, leftView),
};

export const boards = [graphChapter, patternChapter];
