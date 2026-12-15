import {createElement, Fragment} from 'react';
import {getLength, getPointAtLength, translatePath} from '@remotion/paths';
import story from '../story.json';
import {
  boardHeading, box, boxSeries, boxWidth, fitBoardCamera, iconBoxLayout, kindTag, liftLabel, rowCenters,
  sideAttachment, sideLabel, sourceDocumentLayout, stackRow,
} from './videos/whiteboard/board/boardParts';
import {colors} from './videos/whiteboard/board/boardKit';
import {pinnedSources, sourceCards, sourceTimeline, sourceView, type Source} from './videos/whiteboard/board/sourceCards';
import {FPS} from './videos/whiteboard/board/WholeSample';
import {createBoardTimeline, splitCaption, type BoardSlide, type CameraRect} from './videos/whiteboard/board/timeline';
import {MarkerTip, PathArrow, Writing, writingWidth, type Point} from './videos/whiteboard/kit';
import {enclosure, icon, label, pen, portedEdge, portedElbowEdge, type Stroke} from './videos/whiteboard/part1/chapterCore';

export {FPS};

const violet = '#5147ba';
const people = '#996621';
const documentColor = '#617579';
const documentX = 960;
const textSize = 46;
const nameSize = 44;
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

const paperSize = 62;
const documentWidths = documentLines.map(lines => iconBoxLayout(lines, documentX, textSize, paperSize).w);
const documentSeries = boxSeries('source-documents', 'column', documentWidths, documentX);
const documentCard = iconBoxLayout(documentLines[0], documentX, textSize, paperSize, documentSeries.width);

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
const marks = (strokes: readonly Stroke[]) => strokes.flatMap(({mark}) => mark ? [mark] : []);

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

const bendFraction = .10;
const relation = (id: string, from: keyof typeof graphNodes, to: keyof typeof graphNodes, word: string) => {
  const target = graphNodes[to];
  const source = graphNodes[from];
  const start = target.y === source.y ? .5 : target.y < source.y ? .17 : .83;
  const edge = target.y === source.y ? portedEdge(id, from, 'right', .5, to, 'left', .5, target.color) :
    portedElbowEdge(id, from, 'right', start, to, 'left', .5, 'horizontal-middle', target.color, bendFraction);
  const fromRight = source.x + source.w / 2;
  const bendX = fromRight + (targetLeft - fromRight) * bendFraction;
  const size = annotationSize;
  const gap = 18;
  const annotation = label(id + '-relation', word, (bendX + targetLeft) / 2,
    target.y - size * 1.08 / 2 - gap, size, target.color, [], undefined, undefined, 'annotation');
  annotation.mark!.routeLabel = {routeId: id, axis: 'horizontal', lineGap: gap, targetSegment: true};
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
// Keep the shared final segment and its label in place when the source port changes.
const arrowJoint = targetLeft - 235;
const changingShaft = (edge: Stroke, color: string): Stroke => {
  const route = edge.route!;
  const start = route.ports.from.point;
  const end = route.ports.to.point;
  const elbow = start.x + (end.x - start.x) * bendFraction;
  const path = start.y === end.y ? `M${start.x} ${start.y}H${arrowJoint}` :
    `M${start.x} ${start.y}H${elbow}V${end.y}H${arrowJoint}`;
  const shaft = pen(edge.id, path, color);
  return {...shaft, route: {...route, id: route.id.replace(/^merged-/, '')}, inkLength: getLength(path)};
};
const arrowColor = [violet, documentColor, colors.teal];
const arrows = originalRelations.map(([edge], i) => changingShaft(edge, arrowColor[i]));
const arrowEnds = originalRelations.flatMap(([edge, annotation], i) => {
  const end = edge.route!.ports.to.point;
  const path = `M${arrowJoint} ${end.y}H${end.x}`;
  const full = edge.route!.arrow;
  const joint = {x: arrowJoint, y: end.y};
  const geometry = {...full, shaft: [joint, ...full.shaft.filter(point => point.x > arrowJoint)]};
  const tail = pen(edge.id + '-end', path, arrowColor[i]);
  tail.draw = p => createElement(PathArrow, {geometry, color: arrowColor[i], p});
  return [tail, annotation];
});
const mergedArrows = [mergedPrize, mergedResearch, mergedUniversity]
  .map(([edge], i) => changingShaft(edge, arrowColor[i]));
const answerCheck = sideAttachment(icon('answer-check', 'check', targetLeft + 520, 1130, 86, colors.teal));
function traceRelation(stroke: Stroke, color: string, reverse = false): Stroke {
  const {centerline} = stroke.route!.arrow;
  const points = reverse ? [...centerline].reverse() : centerline;
  const d = 'M' + points.map(({x, y}) => x + ' ' + y).join(' L');
  const length = getLength(d);
  const trace = pen(stroke.id + '-trace', d, color, 22, .48);
  return {...trace, draw(p) {
    const point = p > 0 && p < .99 ? getPointAtLength(d, length * p) : null;
    return createElement(Fragment, null, trace.draw(p),
      point && createElement('circle', {cx: point.x, cy: point.y, r: 12, fill: color, stroke: '#fffffc', strokeWidth: 3}));
  }};
}

const question = boardHeading('research-question', 'どこで研究したか', sheetDocumentX, 370, headingSize, violet);
const viewWidth = 2240;
const documentView: CameraRect = {x: sheetDocumentX - viewWidth / 2, y: 180, width: viewWidth, height: viewWidth * 9 / 16};
const graphView: CameraRect = {...documentView, x: 1850, y: 319};
const whole: CameraRect = {x: 0, y: -104, width: 3840, height: 2160};
const markDocument = (i: number, words: string[]) => documentsByNumber[i].words.flatMap(stroke =>
  highlightWords(stroke, words.map(word => ({text: word, color: terms.find(term => term.text === word)?.color ?? violet}))));
const aliasLink = pen('same-person-link', `M215 ${documentY[0]}h-38V${documentY[1]}h38`, people, 7);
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

const draw = (ids: string | string[], seconds: number, at?: string | readonly string[]): BoardSlide['steps'][number] =>
  ({type: 'draw', ids: typeof ids === 'string' ? [ids] : ids, seconds, at});
const hold = (): BoardSlide['steps'][number] => ({type: 'hold', seconds: 2.5});
const camera = (to: CameraRect, seconds = 1.5): BoardSlide['steps'][number] => ({type: 'camera', to, seconds});
const erase = (...ids: string[]): BoardSlide['steps'][number] => ({type: 'erase', ids, seconds: 1.1});
const sceneSteps: [typeof questionScene, BoardSlide['steps'][]][] = [
  [questionScene, [
    [draw(['question', 'read-1', 'read-2', 'read-3'], 4), hold()],
    [draw('mark-award', .69, '1903年'), hold()],
    [hold()],
    [draw('mark-research', .69, 'パリ大学'), hold()],
    [draw('same-person-link', .58, 'マリー・キュリー'), hold()],
    [camera(whole), draw('mark-extract', .8), hold()],
  ]],
  [construction, [
    [draw(['alias', 'prize', 'marie', 'university'], 4.8, 'つなぐために'), hold()],
    [draw(['radioactivity', 'pierre', 'radium'], 3.5), draw(['arrows', 'arrow-ends'], 1.3, '箱と箱'), hold()],
    [camera(graphView, 1.35), draw(['separate-kinds-people', 'kind-pierre'], .5, '人、場所'),
      draw(['kind-place', 'kind-prize', 'kind-radioactivity', 'kind-radium'], 1.5), hold()],
    [erase('alias', 'marie', 'arrows', 'separate-kinds-people'), draw('graph', 4.1, '同じ人'), hold()],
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
      draw(['split-alias', 'split-marie', 'arrows', 'separate-kinds-people'], 4.7), draw('broken-path', .4, '離れたまま'), hold()],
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
      ['paper-' + (i + 1), outline], ['read-' + (i + 1), words],
    ])),
    question,
    'mark-award': markDocument(1, [names.alias, '1903年', names.prize]),
    'mark-research': markDocument(0, [names.marie, names.university]),
    'mark-extract': [...markDocument(0, [names.radioactivity]), ...markDocument(2, [names.pierre, names.radium])],
    'same-person-link': [aliasLink],
    ...firstNodes,
    'split-alias': node('alias'),
    'split-marie': node('marie'),
    graph: [...merged, ...tags('merged'), ...mergedArrows],
    arrows, 'arrow-ends': arrowEnds, discovery,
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
  openingInk: ['paper-1', 'paper-2', 'paper-3'],
  byScene: Object.fromEntries(sceneSlides.map(({id, slides}) => [id, slides.map(slide => slide.id)])),
  timeline: createBoardTimeline(sceneSlides.flatMap(({slides}) => slides), FPS, documentView),
};

// Move panel ink on the same sheet. Keep the routes and bounds in sheet coordinates too.
const panelStride = 3200;
const panelView = (view: CameraRect, panel: number) => ({...view, x: view.x + panel * panelStride});

function place(strokes: Stroke[], panel: number, prefix = ''): Stroke[] {
  const dx = panel * panelStride;
  const point = (p: Point) => ({...p, x: p.x + dx});
  const id = (value: string) => prefix + value;
  const mark = (value: NonNullable<Stroke['mark']>): NonNullable<Stroke['mark']> => ({
    ...value, x: value.x + dx, id: id(value.id), parents: value.parents.map(id),
    routeLabel: value.routeLabel && {...value.routeLabel, routeId: id(value.routeLabel.routeId)},
    boundary: value.boundary && (p => value.boundary!({...p, x: p.x - dx})),
  });
  return strokes.map(stroke => {
    const route = stroke.route;
    const arrow = route?.arrow;
    return {
      ...stroke,
      id: id(stroke.id),
      draw: p => createElement('g', {transform: `translate(${dx} 0)`}, stroke.draw(p)),
      mark: stroke.mark && mark(stroke.mark),
      path: stroke.path && {...stroke.path, d: translatePath(stroke.path.d, dx, 0)},
      route: route && arrow && {
        ...route, id: id(route.id), from: id(route.from), to: id(route.to), d: translatePath(route.d, dx, 0),
        ports: {
          from: {...route.ports.from, point: point(route.ports.from.point)},
          to: {...route.ports.to, point: point(route.ports.to.point)},
        },
        arrow: {...arrow, centerline: arrow.centerline.map(point), shaft: arrow.shaft.map(point),
          tip: point(arrow.tip), left: point(arrow.left), right: point(arrow.right)},
      },
    };
  });
}

const [ruleScene, hearstScene, bootstrapScene, missesScene, sourcesScene] = ruleChapter.scenes;
const boardMiddle = 488;
const ruleSize = 48;
const ruleHeight = 108;
const ruleGap = 48;
const ruleSlots = [{text: '〈人〉', color: people}, {text: '〈物〉', color: colors.teal}];
const ruleTexts = [
  '〈人〉は…〈物〉を' + relations.radioactivity,
  '〈人〉は〈物〉を' + relations.radium,
];
const ruleWidths = ruleTexts.map(text => boxWidth([text], ruleSize));
const ruleDocumentHeight = 164;
const documentNameSize = 44;
const statusSize = 64;
const chapterRow = (strokes: Stroke[], first: string, ...rest: string[]) =>
  stackRow('rule-extraction', strokes, first, ...rest);

function ruleCard(id: string, index: number, y: number, series: ReturnType<typeof boxSeries>,
  rejected = false): Stroke[] {
  const highlights = rejected ? [...ruleSlots, {text: relations.radioactivity, color: colors.vermilion}] : ruleSlots;
  return [
    series.frame(index, id, y, ruleHeight, violet),
    sourceLine(id + '-pattern', ruleTexts[index], y, id, true, series.positions[index], highlights, ruleSize),
  ];
}

function ruleDocument(id: string, index: number, y: number, highlights: typeof terms = [],
  status?: 'check' | 'cross', tag: 'normal' | 'compact' | 'hidden' = 'normal'): Stroke[] {
  const x = documentX;
  const {w, iconX, lineX} = documentCard;
  const frame = documentSeries.frame(index, id, y, ruleDocumentHeight, documentColor);
  const name = '文書' + (index + 1);
  const tagSize = tag === 'compact' ? 40 : documentNameSize;
  const tagGap = tag === 'compact' ? 25 : ruleGap;
  return chapterRow([
    frame,
    ...(tag === 'hidden' ? [] : [sideLabel(id + '-name', name, frame.mark!, tagGap, tagSize, documentColor)]),
    icon(id + '-paper', 'paper', iconX, y, paperSize, documentColor, [id]),
    ...documentLines[index].map((text, row) =>
      sourceLine(id + '-line-' + row, text, y + (row - .5) * 60, id, highlights.length > 0, lineX, highlights)),
    ...(status ? [sideAttachment(icon(id + '-status', status, x + w / 2 + ruleGap + statusSize / 2, y, statusSize,
      status === 'check' ? colors.teal : colors.vermilion))] : []),
  ], id);
}

const extractionExamples = [
  {document: 0, person: names.marie, thing: names.radioactivity, verb: relations.radioactivity},
  {document: 2, person: names.pierre, thing: names.radium, verb: relations.radium},
];
const extractionPeople = extractionExamples.map(({person}) => boxWidth([person], nameSize));
const extractionThings = extractionExamples.map(({thing}) => boxWidth([thing], nameSize));
const extractionGap = 216;
const edgeHeight = 110;

function extractedEdge(id: string, index: number, x: number, y: number): Stroke[] {
  const {person, thing, verb} = extractionExamples[index];
  const [personX, thingX] = rowCenters([Math.max(...extractionPeople), Math.max(...extractionThings)],
    x, extractionGap);
  const personSeries = boxSeries('extracted-people', 'column', extractionPeople, personX);
  const thingSeries = boxSeries('extracted-things', 'column', extractionThings, thingX);
  const from = id + '-person';
  const to = id + '-thing';
  const personFrame = personSeries.frame(index, from, y, edgeHeight, people);
  const thingFrame = thingSeries.frame(index, to, y, edgeHeight, colors.teal);
  const edge = portedEdge(id + '-edge', from, 'right', .5, to, 'left', .5, colors.teal);
  const verbX = (edge.route!.ports.from.point.x + edge.route!.ports.to.point.x) / 2;
  return chapterRow([
    personFrame, label(from + '-name', person, personX, y, nameSize, people, [from]),
    thingFrame, label(to + '-name', thing, thingX, y, nameSize, colors.teal, [to]),
    edge, label(id + '-relation', verb, verbX, y - 48, 36, colors.teal, [], undefined, undefined, 'annotation'),
    sideAttachment(icon(id + '-check', 'check', thingX + thingSeries.width / 2 + ruleGap + statusSize / 2, y, statusSize, colors.teal)),
  ], from, to);
}

const introductionHeight = ruleHeight + (ruleDocumentHeight + ruleGap) * documentLines.length;
const ruleColumn = boxSeries('extraction-rules', 'column', ruleWidths, documentX);
const rulePair = boxSeries('extraction-rules', 'row', ruleWidths, documentX, ruleGap);
const singleRule = (id: string, index: number, y: number, rejected = false) =>
  chapterRow(ruleCard(id, index, y, ruleColumn, rejected), id);
const pairedRule = (id: string, index: number, y: number, first: string, second: string) =>
  chapterRow(ruleCard(id, index, y, rulePair), first, second);
const introductionTop = boardMiddle - introductionHeight / 2;
const introductionRuleY = introductionTop + ruleHeight / 2;
const firstDocumentY = introductionTop + ruleHeight + ruleGap + ruleDocumentHeight / 2;
const introduction = [
  ...singleRule('introduction-rule', 0, introductionRuleY),
  ...documentLines.flatMap((_, i) => ruleDocument('introduction-document-' + i, i,
    firstDocumentY + i * (ruleDocumentHeight + ruleGap), [], undefined, 'compact')),
];
const ruleView = fitBoardCamera(marks(introduction), 100, 67);
const ruleY = boardMiddle - (ruleDocumentHeight + ruleGap) / 2;
const testedDocumentY = boardMiddle + (ruleHeight + ruleGap) / 2;
const researchMatch = terms.filter(({text}) => [names.marie, names.radioactivity].includes(text));
const discoveryMatch = terms.filter(({text}) => [names.pierre, names.radium].includes(text));

const researchScan = singleRule('scan-research-rule', 0, ruleY);
const researchDocument = ruleDocument('test-research', 0, testedDocumentY, researchMatch, 'check');
const rejectedScan = singleRule('rejected-rule', 0, ruleY, true);
const rejectedDocument = ruleDocument('test-discovery', 2, testedDocumentY,
  [{text: relations.radium, color: colors.vermilion}], 'cross');

const resultOffset = (edgeHeight + ruleGap) / 2;
const resultRuleY = ruleY - resultOffset;
const resultDocumentY = testedDocumentY - resultOffset;
const resultEdgeY = resultDocumentY + (ruleDocumentHeight + edgeHeight) / 2 + ruleGap;
const researchResult = [
  ...singleRule('result-research-rule', 0, resultRuleY),
  ...ruleDocument('result-research-document', 0, resultDocumentY, researchMatch),
];
const priorRule = pairedRule('prior-research-rule', 0, resultRuleY, 'prior-research-rule', 'result-discovery-rule');
const discoveryRule = pairedRule('result-discovery-rule', 1, resultRuleY,
  'prior-research-rule', 'result-discovery-rule');
const discoveryResult = ruleDocument('result-discovery-document', 2, resultDocumentY, discoveryMatch);
const researchEdge = extractedEdge('research-result', 0, documentX, resultEdgeY);
const discoveryEdge = extractedEdge('discovery-result', 1, documentX, resultEdgeY);
const recapPairHeight = ruleHeight + ruleGap + edgeHeight;
const recapTop = boardMiddle - recapPairHeight - 36;
const recap = extractionExamples.flatMap((_, index) => {
  const top = recapTop + index * (recapPairHeight + 72);
  return [
    ...singleRule('recap-rule-' + index, index, top + ruleHeight / 2),
    ...extractedEdge('recap-result-' + index, index, documentX, top + ruleHeight + ruleGap + edgeHeight / 2),
  ];
});
function cardRows(heights: number[], gap = ruleGap) {
  const height = heights.reduce((sum, value) => sum + value, 0) + gap * (heights.length - 1);
  let top = boardMiddle - height / 2;
  return heights.map(value => {
    const y = top + value / 2;
    top += value + gap;
    return y;
  });
}

function chapterView(width: number): CameraRect {
  const scale = width / 1920;
  return {x: documentX - width / 2, y: boardMiddle * (1 - scale), width, height: 1080 * scale};
}

function exampleDocument(id: string, lines: string[], y: number, highlights: typeof terms = []): Stroke[] {
  const {w, iconX, lineX} = iconBoxLayout(lines, documentX, textSize, paperSize);
  const frame = enclosure(id, documentX, y, w, ruleDocumentHeight, documentColor);
  return chapterRow([
    frame,
    sideLabel(id + '-name', '例文', frame.mark!, ruleGap, documentNameSize, documentColor),
    icon(id + '-paper', 'paper', iconX, y, paperSize, documentColor, [id]),
    ...lines.map((text, i) =>
      sourceLine(id + '-line-' + i, text, y + (i - .5) * 60, id, highlights.length > 0, lineX, highlights)),
  ], id);
}

function patternCard(id: string, text: string, y: number, highlights: typeof terms): Stroke[] {
  return chapterRow([
    enclosure(id, documentX, y, boxWidth([text], ruleSize), ruleHeight, violet),
    sourceLine(id + '-pattern', text, y, id, true, documentX, highlights, ruleSize),
  ], id);
}

const hearstSlots = [{text: '〈例〉', color: colors.teal}, {text: '〈種類〉', color: violet}];
const category = '元素';
const hearstMatches = [{text: names.radium, color: colors.teal}, {text: category, color: violet}];
const hearstLines = ['ラジウムのような元素を', '発見した。'];
const [hearstPatternY, hearstDocumentY] = cardRows([ruleHeight, ruleDocumentHeight]);
const [hearstFinalPatternY, hearstFinalDocumentY, hearstEdgeY] =
  cardRows([ruleHeight, ruleDocumentHeight, edgeHeight]);

function hearstReading(id: string, patternY: number, docY: number, match: boolean) {
  return [
    ...patternCard(id + '-rule', '〈例〉のような〈種類〉', patternY, hearstSlots),
    ...exampleDocument(id + '-example', hearstLines, docY, match ? hearstMatches : []),
  ];
}

const hearstOpening = hearstReading('hearst-opening', hearstPatternY, hearstDocumentY, false);
const hearstMatch = hearstReading('hearst-match', hearstPatternY, hearstDocumentY, true);
const hearstResult = hearstReading('hearst-result', hearstFinalPatternY, hearstFinalDocumentY, true);
const typeSeries = boxSeries('hearst-nodes', 'row',
  hearstMatches.map(({text}) => boxWidth([text], nameSize)), documentX, 154);
const [radiumX, categoryX] = typeSeries.positions;
const typeLink = chapterRow([
  typeSeries.frame(0, 'hearst-radium', hearstEdgeY, edgeHeight, colors.teal),
  label('hearst-radium-name', names.radium, radiumX, hearstEdgeY, nameSize, colors.teal, ['hearst-radium']),
  typeSeries.frame(1, 'hearst-category', hearstEdgeY, edgeHeight, violet),
  label('hearst-category-name', category, categoryX, hearstEdgeY, nameSize, violet, ['hearst-category']),
  portedEdge('hearst-type-link', 'hearst-radium', 'right', .5, 'hearst-category', 'left', .5, violet),
  label('hearst-type-label', '種類', documentX, hearstEdgeY - 48, 36, violet, [], undefined, undefined, 'annotation'),
], 'hearst-radium', 'hearst-category');

const pairHeight = ruleDocumentHeight;
const polonium = 'ポロニウム';
const bootstrapExample = ['マリー・キュリーは', 'ポロニウムを発見した。'];
const bootstrapMatches = [{text: names.marie, color: people}, {text: polonium, color: colors.teal}];
const pairWidths = [boxWidth([names.pierre, names.radium], nameSize), boxWidth([names.marie, polonium], nameSize)];

function seedCard(id: string, y: number, example: boolean): Stroke[] {
  const lines = example ? [names.marie, polonium] : [names.pierre, names.radium];
  return chapterRow(box(id, documentX, y, Math.max(...pairWidths), pairHeight, people,
    [[lines[0], people], [lines[1], colors.teal]], {size: nameSize, gap: 1.25}), id);
}

const seedStart = seedCard('bootstrap-seed', boardMiddle, false);
const [findSeedY, findDocumentY] = cardRows([pairHeight, ruleDocumentHeight]);
const seedDocument = [
  ...seedCard('bootstrap-search-seed', findSeedY, false),
  ...ruleDocument('bootstrap-source', 2, findDocumentY, discoveryMatch),
];
const [learnDocumentY, learnRuleY] = cardRows([ruleDocumentHeight, ruleHeight]);
const ruleWords = [{text: 'は', color: violet}, {text: 'を発見した', color: violet}];
const sourceWords = ruleDocument('bootstrap-words', 2, learnDocumentY, [...discoveryMatch, ...ruleWords]);
const learnedRule = patternCard('bootstrap-learned', ruleTexts[1], learnRuleY, [...ruleSlots, ...ruleWords]);
const [applyRuleY, applyDocumentY, applyPairY] = cardRows([ruleHeight, ruleDocumentHeight, pairHeight]);
const appliedRule = [
  ...patternCard('bootstrap-apply-rule', ruleTexts[1], applyRuleY, ruleSlots),
  ...exampleDocument('bootstrap-example', bootstrapExample, applyDocumentY, bootstrapMatches),
];
const newPair = seedCard('bootstrap-pair', applyPairY, true);
const loopGap = 164;
const [loopRuleY, loopPairY] = cardRows([ruleHeight, pairHeight], loopGap);
const loopCards = [
  ...patternCard('bootstrap-loop-rule', ruleTexts[1], loopRuleY, ruleSlots),
  ...seedCard('bootstrap-loop-pair', loopPairY, true),
];
const loopPort = (width: number, offset: number) => .5 + offset / width;
const loopArrowOffset = 92;
const loopRuleWidth = ruleWidths[1];
const loopPairWidth = Math.max(...pairWidths);
const loopArrows = [
  portedEdge('bootstrap-grow', 'bootstrap-loop-rule', 'bottom', loopPort(loopRuleWidth, -loopArrowOffset),
    'bootstrap-loop-pair', 'top', loopPort(loopPairWidth, -loopArrowOffset), colors.teal),
  portedEdge('bootstrap-repeat', 'bootstrap-loop-pair', 'top', loopPort(loopPairWidth, loopArrowOffset),
    'bootstrap-loop-rule', 'bottom', loopPort(loopRuleWidth, loopArrowOffset), violet),
  label('bootstrap-repeat-label', '次の種', documentX + loopArrowOffset + 104,
    loopRuleY + (ruleHeight + loopGap) / 2, 38, violet, [], undefined, undefined, 'annotation'),
];

const [missRuleY, missDocumentY] = cardRows([ruleHeight, ruleDocumentHeight]);
const awardMiss = [{text: '受けた', color: colors.vermilion}];
const missedAward = [
  ...ruleTexts.flatMap((_, i) => pairedRule('miss-rule-' + i, i, missRuleY, 'miss-rule-0', 'miss-rule-1')),
  ...ruleDocument('miss-document-1', 1, missDocumentY, awardMiss, 'cross'),
];
const [aliasFirstY, aliasSecondY, aliasNodeY] = cardRows([ruleDocumentHeight, ruleDocumentHeight, edgeHeight]);
const aliasSeries = boxSeries('separate-names', 'row',
  [names.alias, names.marie].map(name => boxWidth([name], nameSize)), documentX, 160);
const separateNames = chapterRow([
  ...ruleDocument('separate-document-1', 0, aliasFirstY, [{text: names.marie, color: people}]),
  ...ruleDocument('separate-document-2', 1, aliasSecondY, [{text: names.alias, color: people}]),
  ...[names.alias, names.marie].flatMap((name, i) => {
    const id = 'separate-name-' + i;
    return [
      aliasSeries.frame(i, id, aliasNodeY, edgeHeight, people),
      label(id + '-label', name, aliasSeries.positions[i], aliasNodeY, nameSize, people, [id]),
    ];
  }),
  label('separate-names-sign', '≠', documentX, aliasNodeY, 56, colors.vermilion),
], 'separate-name-0', 'separate-name-1');

const summaryRows = [
  {status: 'check', color: colors.teal, labels: ['正確', '費用ほぼ0']},
  {status: 'cross', color: colors.vermilion, labels: ['言い回しごとに規則', '名寄せしない']},
] as const;
const summarySize = 54;
const summaryIconSize = 64;
const summaryIconGap = 28;
const summaryWidths = [0, 1].map(i => Math.max(...summaryRows.map(({labels}) => writingWidth(labels[i], summarySize)))
  + summaryIconSize + summaryIconGap);
const summaryXs = rowCenters(summaryWidths, documentX, 72);
const summaryYs = cardRows([summaryIconSize, summaryIconSize], 70);
const ruleSummary = summaryRows.flatMap(({status, color, labels}, row) =>
  labels.flatMap((text, column) => {
    const id = 'summary-' + row + '-' + column;
    const y = summaryYs[row];
    const left = summaryXs[column] - summaryWidths[column] / 2;
    const iconX = left + summaryIconSize / 2;
    const lineX = left + summaryIconSize + summaryIconGap + writingWidth(text, summarySize) / 2;
    return [
      icon(id + '-status', status, iconX, y, summaryIconSize, color),
      label(id + '-label', text, lineX, y, summarySize, colors.ink, [id + '-status']),
    ];
  }));
const ruleSources = ruleChapter.sources! as Source[];
const ruleInk: Record<string, Stroke[]> = {};
const ruleSceneSlides: typeof sceneSlides = [];
let panel = 0;

type Panel = {id: string; strokes: Stroke[]; view: CameraRect; drawTime?: number};
const boardPanel = (id: string, strokes: Stroke[], view = sourceView(strokes), drawTime = 1.1): Panel =>
  ({id, strokes, view, drawTime});

function addRuleScene(scene: typeof ruleScene, parts: Panel[]) {
  const slides = scene.captions.map(({text, narration}, index) => {
    const part = parts[index];
    const location = panelView(part.view, panel);
    ruleInk[part.id] = place(part.strokes, panel);
    const steps = [
      ...(panel > 0 ? [camera(location)] : []),
      draw(part.id, part.drawTime ?? 1.1), hold(),
    ];
    panel++;
    return {id: scene.id + '-caption-' + (index + 1), caption: narration ?? text, steps};
  });
  ruleSceneSlides.push({id: scene.id, slides});
}

const credit = (scene: {id: string; sources?: string[]}, ...parts: Panel[]) => {
  const sources = scene.sources!.map(id => ruleSources.find(source => source.id === id)!);
  const id = scene.id + '-sources';
  return [
    boardPanel(id, sourceCards(id, sources, 'ja')),
    ...parts.map(part => ({...part, strokes: [...part.strokes, ...pinnedSources(part.id + '-credit', sources, part.view)]})),
  ];
};

addRuleScene(ruleScene, [
  boardPanel('introduction', introduction, ruleView, 1.5),
  boardPanel('researchScan', [...researchScan, ...researchDocument], ruleView),
  boardPanel('researchResult', [...researchResult, ...researchEdge], ruleView),
  ...credit(ruleScene,
    boardPanel('rejectedScan', [...rejectedScan, ...rejectedDocument], ruleView),
    boardPanel('discoveryResult', [...priorRule, ...discoveryRule, ...discoveryResult, ...discoveryEdge], ruleView),
    boardPanel('recap', recap, ruleView)),
]);
addRuleScene(hearstScene, [
  boardPanel('hearstOpening', hearstOpening, chapterView(1250)),
  boardPanel('hearstMatch', hearstMatch, chapterView(1250)),
  ...credit(hearstScene, boardPanel('hearstResult', [...hearstResult, ...typeLink], chapterView(1250))),
]);
addRuleScene(bootstrapScene, [
  boardPanel('seedStart', seedStart, fitBoardCamera(marks(seedStart), 175)),
  boardPanel('seedDocument', seedDocument, chapterView(1400)),
  boardPanel('sourceWords', [...sourceWords, ...learnedRule], chapterView(1400)),
  boardPanel('appliedRule', [...appliedRule, ...newPair], chapterView(1400)),
  ...credit(bootstrapScene, boardPanel('loopCards', [...loopCards, ...loopArrows], chapterView(1400))),
]);
addRuleScene(missesScene, [
  boardPanel('missedAward', missedAward, fitBoardCamera(marks(missedAward), 120, 104)),
  ...credit(missesScene,
    boardPanel('separateNames', separateNames, chapterView(1375)),
    boardPanel('ruleSummary', ruleSummary, fitBoardCamera(marks(ruleSummary), 220))),
]);
const timelineId = sourcesScene.id + '-timeline';
addRuleScene(sourcesScene, [
  boardPanel(timelineId, sourceTimeline(timelineId, ruleSources, 'ja', undefined, undefined, sourcesScene.title)),
]);

export const boards = [graphChapter, {
  id: ruleChapter.id,
  title: ruleChapter.title,
  ink: ruleInk,
  byScene: Object.fromEntries(ruleSceneSlides.map(({id, slides}) => [id, slides.map(slide => slide.id)])),
  timeline: createBoardTimeline(ruleSceneSlides.flatMap(({slides}) => slides), FPS, ruleView),
}];
