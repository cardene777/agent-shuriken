import {createElement, Fragment} from 'react';
import {getLength, getPointAtLength} from '@remotion/paths';
import story from '../story.json';
import {Label} from './videos/styles-v2/frame';
import {boxSeries, boxWidth, compactGap, fitBoardCamera, iconBoxLayout, rowCenters} from './videos/whiteboard/board/boardParts';
import {colors} from './videos/whiteboard/board/boardKit';
import {FPS} from './videos/whiteboard/board/WholeSample';
import {createBoardTimeline, type BoardSlide, type CameraRect} from './videos/whiteboard/board/timeline';
import {Writing, writingWidth} from './videos/whiteboard/kit';
import {enclosure, icon, label, pen, portedEdge, portedElbowEdge, type Stroke} from './videos/whiteboard/part1/chapterCore';

export {FPS};

const violet = '#5147ba';
const people = '#996621';
const documentColor = '#617579';
const documentY = [263, 488, 713];
const documentX = 960;
const documentHeight = 176;
const textSize = 46;
const lineGap = 63;
const nameSize = 48;
const mergeOffset = 57;
const nodeArrival = .65;
const cardExit = .75;
const {documentLines, terms: names, relations} = story.example;
const leftWidths = [boxWidth([names.marie, '（' + names.alias + '）'], nameSize), boxWidth([names.pierre], nameSize)];
const rightWidths = [names.prize, names.radioactivity, names.university, names.radium]
  .map(text => boxWidth([text], nameSize));
const leftWidth = Math.max(...leftWidths);
const rightWidth = Math.max(...rightWidths);
const [peopleColumn, topicColumn] = rowCenters([leftWidth, rightWidth], documentX, compactGap(rightWidth, .46));
const topicLeft = topicColumn - rightWidth / 2;
const peopleNodes = boxSeries('people-nodes', 'column', leftWidths, peopleColumn);
const topicNodes = boxSeries('topic-nodes', 'column', rightWidths, topicColumn);
function node(text: string, color: string, y: number, series: typeof peopleNodes, index: number, h = 110) {
  return {text, color, x: series.positions[index], y, w: series.width, h,
    frame: (id: string) => series.frame(index, id, y, h, color)};
}
const nodes = {
  marie: node(names.marie, people, 402, peopleNodes, 0, 218),
  prize: node(names.prize, violet, 232, topicNodes, 0),
  radioactivity: node(names.radioactivity, colors.teal, 402, topicNodes, 1),
  university: node(names.university, colors.teal, 572, topicNodes, 2),
  pierre: node(names.pierre, people, 743, peopleNodes, 1),
  radium: node(names.radium, colors.teal, 743, topicNodes, 3),
};
const terms = [
  ...Object.values(nodes).map(({text, color}) => ({text, color})),
  {text: names.alias, color: nodes.marie.color},
];
export const sourceSentences = documentLines.map(lines => lines.join(''));

function lineY(y: number, row: number) {
  return y + (row - .5) * lineGap;
}

const paperSize = 62;
const documentWidths = documentLines.map(lines => iconBoxLayout(lines, documentX, textSize, paperSize).w);
const documentSeries = boxSeries('source-documents', 'column', documentWidths, documentX);
const documentCard = iconBoxLayout(documentLines[0], documentX, textSize, paperSize, documentSeries.width);

function sourceLine(id: string, text: string, y: number, parent: string, highlighted: boolean,
  center: number, highlights = terms): Stroke {
  const stroke = label(id, text, center, y, textSize, colors.ink, [parent]);
  if (!highlighted) return stroke;
  stroke.draw = () => {
    const pieces = text.split(new RegExp('(' + highlights.map(term => term.text).join('|') + ')', 'u'));
    let x = center - writingWidth(text, textSize) / 2;
    return createElement(Fragment, null, ...pieces.filter(Boolean).map((piece, index) => {
      const w = writingWidth(piece, textSize);
      const term = highlights.find(item => item.text === piece);
      const left = x;
      x += w;
      return createElement(Fragment, {key: index},
        term && createElement('rect', {x: left, y: y - 25, width: w, height: 53, rx: 9, fill: term.color, opacity: .15}),
        createElement(Label, {x: left + w / 2, y, fontSize: textSize, fontWeight: 690,
          fill: term?.color ?? colors.ink, textLength: w, lengthAdjust: 'spacingAndGlyphs'}, piece));
    }));
  };
  return stroke;
}

function documents(stage: 'read' | 'highlight'): Stroke[] {
  return documentLines.flatMap((lines, i) => {
    const highlighted = stage === 'highlight';
    const id = stage + '-document-' + (i + 1);
    const y = documentY[i];
    const {iconX, lineX} = documentCard;
    return [
      documentSeries.frame(i, id, y, documentHeight, documentColor),
      icon(id + '-paper', 'paper', iconX, y, paperSize, documentColor, [id]),
      ...lines.map((text, row) =>
        sourceLine(id + '-line-' + row, text, lineY(y, row), id, highlighted, lineX)),
    ];
  });
}

function termOrigins() {
  const origins = new Map<string, {x: number; y: number}>();
  documentLines.forEach((lines, document) => {
    lines.forEach((line, row) => {
      for (const {text} of terms) {
        const offset = line.indexOf(text);
        if (offset === -1) continue;
        const prefix = line.slice(0, offset);
        const x = documentCard.lineX - writingWidth(line, textSize) / 2 + writingWidth(prefix, textSize)
          + writingWidth(text, textSize) / 2;
        origins.set(text, {x, y: lineY(documentY[document], row)});
      }
    });
  });
  return origins;
}

function movingTag(id: string, text: string, from: {x: number; y: number}, x: number, y: number,
  color: string, parent: string): Stroke {
  const stroke = label(id, text, x, y, nameSize, color, [parent]);
  const position = (p: number) => ({
    x: from.x + (x - from.x) * p,
    y: from.y + (y - from.y) * p,
    size: textSize + (nameSize - textSize) * p,
  });
  stroke.draw = p => {
    const point = position(p);
    const w = writingWidth(text, point.size);
    return createElement(Fragment, null,
      createElement('rect', {
        x: point.x - w / 2 - 6, y: point.y - point.size * .56,
        width: w + 12, height: point.size * 1.12, rx: 9, fill: color, opacity: .15,
      }),
      createElement(Writing, {...point, color, children: text}));
  };
  stroke.markAt = p => {
    const {x, y, size} = position(p);
    return {...stroke.mark!, x, y, w: writingWidth(text, size) + 4, h: size * 1.08,
      parents: p > nodeArrival ? [parent] : []};
  };
  return stroke;
}

function graphNodes(merging: boolean): Stroke[] {
  const origins = termOrigins();
  const nameOffset = merging ? mergeOffset : 34;
  const result = Object.entries(nodes).flatMap(([id, node]) => {
    const {x, y, color, text} = node;
    const frame = node.frame(id);
    const name = merging && id === 'marie'
      ? movingTag(id + '-name', text, origins.get(text)!, x, y - nameOffset, color, id)
      : label(id + '-name', text, x, id === 'marie' ? y - nameOffset : y, nameSize, color, [id]);
    if (merging) {
      const outline = frame.draw;
      const opacity = (p: number) => Math.max(0, (p - nodeArrival) / (1 - nodeArrival));
      frame.draw = p => createElement('g', {opacity: opacity(p)}, outline(1),
        id === 'marie' && p >= .82 && createElement('path', {
          d: `M${x - 10} ${y - 5}h20 M${x - 10} ${y + 5}h20`,
          stroke: color, strokeWidth: 4, strokeLinecap: 'round',
        }));
      frame.markAt = p => p > nodeArrival ? frame.mark : undefined;
      if (id !== 'marie') {
        const writing = name.draw;
        name.draw = p => createElement('g', {opacity: opacity(p)}, writing(1));
        name.markAt = p => p > nodeArrival ? name.mark : undefined;
      }
    }
    return [frame, name];
  });
  const departingCards = merging ? documents('highlight').map(stroke => ({
    ...stroke,
    draw: (p: number) => p < cardExit
      ? createElement('g', {opacity: 1 - p / cardExit}, stroke.draw(1))
      : null,
    markAt: (p: number) => p < cardExit ? stroke.mark : undefined,
  })) : [];
  const {x, y, color} = nodes.marie;
  const alias = merging ? names.alias : '（' + names.alias + '）';
  const aliasLabel = merging
    ? movingTag('marie-alias', alias, origins.get(names.alias)!, x, y + nameOffset, color, 'marie')
    : label('marie-alias', alias, x, y + nameOffset, nameSize, color, ['marie']);
  return [...departingCards, ...result, aliasLabel];
}

const [chapter] = story.chapters;
const [construction, search, stages, methods] = chapter.scenes;
const read = documents('read');
const highlighted = documents('highlight');
const merge = graphNodes(true);
const graph = graphNodes(false);
const connections = [
  {from: 'marie', to: 'prize', side: 'top', text: relations.prize, color: violet},
  {from: 'marie', to: 'radioactivity', side: 'right', text: relations.radioactivity, color: colors.teal},
  {from: 'marie', to: 'university', side: 'bottom', text: relations.university, color: colors.teal},
  {from: 'pierre', to: 'radium', side: 'right', text: relations.radium, color: colors.teal},
] as const;
const arrows = connections.flatMap(({from, to, side, text, color}) => {
  const id = 'to-' + to;
  const arrow = side === 'right'
    ? portedEdge(id, from, side, .5, to, 'left', .5, color)
    : portedElbowEdge(id, from, side, .84, to, 'left', .5, 'vertical-first', color);
  const size = 36;
  const mid = (arrow.route!.ports.from.point.x + arrow.route!.ports.to.point.x) / 2;
  const x = Math.min(mid, topicLeft - writingWidth(text, size) / 2 - 28);
  const labelOffset = to === 'university' ? 37 : 53;
  return [arrow, label(id + '-relation', text, x, nodes[to].y - labelOffset, size, color, [], undefined, undefined, 'annotation')];
});

const marks = (strokes: readonly Stroke[]) => strokes.flatMap(({mark}) => mark ? [mark] : []);
const constructionView = fitBoardCamera([...marks(read), ...marks(graph), ...marks(arrows)], 100, 77);

const constructionSteps: BoardSlide['steps'][] = [
  [{type: 'replace', ids: ['read'], seconds: 1 / FPS}, {type: 'hold', seconds: 3.4}],
  [{type: 'replace', ids: ['highlighted'], seconds: 1 / FPS}, {type: 'hold', seconds: 3.4}],
  [{type: 'replace', ids: ['merge'], seconds: 1.3, animate: true}, {type: 'hold', seconds: 2.5}],
  [{type: 'replace', ids: ['graph'], seconds: 1 / FPS}, {type: 'draw', ids: ['arrows'], seconds: 1.3},
    {type: 'hold', seconds: 2.6}],
];
function opacity(stroke: Stroke, amount: number): Stroke {
  return {...stroke, draw: p => createElement('g', {opacity: amount}, stroke.draw(p))};
}

function filledFrame(stroke: Stroke, color: string, opacity = .12): Stroke {
  const {x, y, w, h} = stroke.mark!;
  return {...stroke, draw: p => createElement(Fragment, null,
    createElement('rect', {x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 14, fill: color, opacity: opacity * p}),
    stroke.draw(p))};
}

const questionY = 185;
const questionHeight = 176;
const resultX = documentX + 54;
const resultHeight = 154;
const resultGap = 48;
const firstResultY = questionY + questionHeight / 2 + resultGap + resultHeight / 2;
const questionLines = ['1903年に受賞した人は、', 'どこで研究した？'];
const questionSize = 56;
const searchSize = 82;
const questionCard = iconBoxLayout(questionLines, documentX, questionSize, searchSize);
const question = [
  enclosure('question', documentX, questionY, questionCard.w, questionHeight, violet),
  icon('question-icon', 'search', questionCard.iconX, questionY, searchSize, violet, ['question']),
  ...questionLines.map((text, row) => label('question-line-' + row, text, questionCard.lineX,
    questionY + (row - .5) * 62, questionSize, violet, ['question'])),
];
const resultSeries = boxSeries('search-results', 'column', documentWidths, resultX);
const resultCard = iconBoxLayout(documentLines[0], resultX, textSize, paperSize, resultSeries.width);
const resultLeft = resultX - resultCard.w / 2;

function searchResults(state: 'question' | 'match' | 'blocked'): Stroke[] {
  return [...question, ...documentLines.flatMap((lines, i) => {
    const id = 'search-document-' + (i + 1);
    const y = firstResultY + i * (resultHeight + resultGap);
    const matched = i === 1 && state !== 'question';
    const blocked = i === 0 && state === 'blocked';
    const color = matched ? violet : blocked ? colors.teal : documentColor;
    const {w, iconX, lineX} = resultCard;
    const frame = resultSeries.frame(i, id, y, resultHeight, color);
    const highlights = matched ? [{text: '1903年', color}, {text: 'ノーベル物理学賞を受けた', color}]
      : [{text: names.university, color}];
    return [
      matched || blocked ? filledFrame(frame, color, .065) : frame,
      label(id + '-name', '文書' + (i + 1), resultLeft - 94, y, 44, color),
      icon(id + '-paper', 'paper', iconX, y, paperSize, color, [id]),
      ...lines.map((text, row) =>
        sourceLine(id + '-line-' + row, text, y + (row ? 28 : -28), id, matched || blocked, lineX, highlights)),
      ...(blocked ? [icon('keyword-stop', 'cross', resultX + w / 2 + 52, y, 64, colors.vermilion)] : []),
    ];
  })];
}

const queryNodes = ['prize', 'marie', 'university'] as const;
const queryEdges = ['to-prize', 'to-university'] as const;
const queryGraph = [...graph, ...arrows].map(stroke =>
  [...queryNodes, ...queryEdges].some(id => stroke.id === id || stroke.id.startsWith(id + '-'))
    ? stroke : opacity(stroke, .46));

function nodeHighlight(id: typeof queryNodes[number]) {
  const node = nodes[id];
  return {
    id: id + '-highlight', weight: 1,
    markAt: () => undefined,
    draw(p: number) {
      return createElement('rect', {x: node.x - node.w / 2 + 5, y: node.y - node.h / 2 + 5,
        width: node.w - 10, height: node.h - 10, rx: 10, fill: node.color, opacity: p * .15});
    }};
}

function traceRelation(id: typeof queryEdges[number], color: string, reverse = false): Stroke {
  const {centerline} = arrows.find(stroke => stroke.id === id)!.route!.arrow;
  const points = reverse ? [...centerline].reverse() : centerline;
  const d = 'M' + points.map(({x, y}) => x + ' ' + y).join(' L');
  const length = getLength(d);
  const stroke = pen(id + '-trace', d, color, 25, .38);
  return {...stroke, draw(p) {
    const point = p > 0 && p < .99 ? getPointAtLength(d, length * p) : null;
    return createElement(Fragment, null, stroke.draw(p),
      point && createElement('circle', {cx: point.x, cy: point.y, r: 14,
        fill: color, stroke: '#fffffc', strokeWidth: 3}));
  }};
}

const graphFocus = fitBoardCamera(marks([...graph, ...arrows]), 100, 93);
const keywordQuestion = searchResults('question');
const keywordMatch = searchResults('match');
const keywordBlocked = searchResults('blocked');
const keywordView = fitBoardCamera(marks(keywordBlocked), 100, 104);
const cut = (ids: string[]): BoardSlide['steps'][number] => ({type: 'replace', ids, seconds: 1 / FPS});
const draw = (id: string, seconds: number): BoardSlide['steps'][number] => ({type: 'draw', ids: [id], seconds});
const hold = (seconds = 3.2): BoardSlide['steps'][number] => ({type: 'hold', seconds});
const camera = (to: CameraRect, seconds: number): BoardSlide['steps'][number] => ({type: 'camera', to, seconds});
const erase = (...ids: string[]): BoardSlide['steps'][number] => ({type: 'erase', ids, seconds: .38});
const searchSteps: BoardSlide['steps'][] = [
  [erase('graph', 'arrows'), camera(keywordView, 1 / FPS), cut(['keywordQuestion']), hold()],
  [cut(['keywordMatch']), hold()],
  [cut(['keywordBlocked']), hold()],
  [erase('keywordBlocked'), camera(graphFocus, .65), cut(['queryGraph', 'awardStart']), draw('awardTrace', .9), hold(2.8)],
  [draw('researchTrace', .9), hold(3)],
  [hold(3.6)],
];

const stageSpecs = [
  {id: 'extract', name: '抜き出す', icon: 'scissors', width: 630, color: documentColor},
  {id: 'schema', name: '型に合わせる', icon: 'table', width: 650, color: violet},
  {id: 'merge-names', name: '名寄せ', icon: 'tag', width: boxWidth([names.marie], 70) + 52, color: people},
  {id: 'search-graph', name: '検索に使う', icon: 'search', width: 620, color: colors.teal},
] as const;
const stageWidths = stageSpecs.map(({width}) => width);
const stageSeries = boxSeries('stages', 'row', stageWidths, 1920, compactGap(Math.max(...stageWidths), .09));
const stageCards = stageSpecs.map((card, index) => ({...card, x: stageSeries.positions[index]}));
const [extractX, schemaX, namesX, searchX] = stageSeries.positions;
const stageFrames = stageCards.map(({id, name, icon: symbol, color, x}, index) => [
  stageSeries.frame(index, id, 960, 682, color),
  label(id + '-heading', name, x, 543, 94, color),
  icon(id + '-icon', symbol, x, 734, 138, color, [id]),
]);

const extractionPicture = [
  enclosure('mini-source', extractX, 934, 510, 154, documentColor, ['extract']),
  pen('mini-source-lines', `M${extractX - 216} 907h81 m150 0h197 M${extractX - 216} 961h173 m55 0h200`,
    documentColor, 17, .65),
  pen('mini-source-highlight', `M${extractX - 111} 907h103`, colors.teal, 29, .5),
  pen('mini-extract-trail', `M${extractX} 1035v54 m-18 -18 18 18 18 -18`, colors.teal, 11),
  filledFrame(enclosure('mini-paris', extractX, 1185, boxWidth([names.university], 67), 124,
    colors.teal, ['extract']), colors.teal),
  label('mini-paris-name', names.university, extractX, 1185, 67, colors.teal, ['mini-paris', 'extract']),
];

const schemaPicture: Stroke[] = [
  {text: '人', x: schemaX - 194, color: people},
  {text: '物', x: schemaX, color: colors.teal},
  {text: '賞', x: schemaX + 194, color: violet},
].flatMap(({text, x, color}, index) => {
  const id = 'mini-slot-' + index;
  const chip = filledFrame(enclosure(id + '-chip', x, 1053, 123, 84, color, ['schema', id]), color, .28);
  return [
    enclosure(id, x, 1073, boxWidth([text], 68) + 24, 304, color, ['schema']),
    pen(id + '-guide', 'M' + x + ' 857v52 m-15 -16 15 16 15 -16', color, 9, .7),
    {...chip, draw(p: number) {
      return createElement('g', {transform: 'translate(0 ' + (-116 * (1 - p)) + ')'},
        chip.draw(1));
    }},
    label(id + '-label', text, x, 1161, 68, color, ['schema', id]),
  ];
});

const miniNames = [{id: 'mini-name-marie', text: names.marie, y: 930}, {id: 'mini-name-alias', text: names.alias, y: 1166}];
const miniNameSeries = boxSeries('mini-names', 'column', miniNames.map(({text}) => boxWidth([text], 70)), namesX);
const namesPicture = [
  ...miniNames.flatMap(({id, text, y}, index) => [
      filledFrame(miniNameSeries.frame(index, id, y, 129, people, ['merge-names']), people),
      label(id + '-text', text, namesX, y, 70, people, [id, 'merge-names']),
    ]),
  pen('mini-equals', `M${namesX - 33} 1036h66 M${namesX - 33} 1064h66`, people, 12),
];

const prizeX = searchX + 128;
const personX = searchX - 128;
const pathPicture = [
  filledFrame(enclosure('mini-path-prize', prizeX, 890, 196, 128, violet, ['search-graph']), violet),
  filledFrame(enclosure('mini-path-marie', personX, 1038, 196, 128, people, ['search-graph']), people),
  filledFrame(enclosure('mini-path-paris', prizeX, 1186, 196, 128, colors.teal, ['search-graph']), colors.teal),
  portedElbowEdge('mini-path-award', 'mini-path-marie', 'top', .55, 'mini-path-prize', 'left', .5, 'vertical-first', violet),
  portedElbowEdge('mini-path-university', 'mini-path-marie', 'bottom', .55, 'mini-path-paris', 'left', .5, 'vertical-first', colors.teal),
  icon('mini-path-trophy', 'trophy', prizeX, 890, 96, violet, ['mini-path-prize']),
  icon('mini-path-person-icon', 'person', personX, 1038, 76, people, ['mini-path-marie']),
  icon('mini-path-check', 'check', prizeX, 1186, 94, colors.teal, ['mini-path-paris']),
];

const stagePictures = [extractionPicture, schemaPicture, namesPicture, pathPicture];
const stageRow = stageFrames.flat();
const stageInk = Object.fromEntries(stagePictures.map((picture, i) => ['picture-' + i, picture]));
const stageView = fitBoardCamera(marks(stageRow));
const stageSteps: BoardSlide['steps'][] = [
  [erase('queryGraph', 'awardStart', 'awardTrace', 'researchTrace'), camera(stageView, .48),
    cut(['stageRow']), draw('picture-0', .85), hold(3)],
  [draw('picture-1', 1.2), hold(3)],
  [draw('picture-2', .85), hold(3)],
  [draw('picture-3', .95), hold(3)],
];

const methodNames = [
  [['規則', 'Open IE'], ['学習モデル', 'LLM']],
  [['型を先に決める'], ['決めない']],
  [['Fellegi–Sunter'], ['Ditto']],
  [['GraphRAG'], ['HippoRAG']],
];

const methodInk = Object.fromEntries(stageCards.map(({color, x}, stage) => {
  const tags = methodNames[stage].flatMap((names, row) => {
    const size = 65;
    const y = 1418 + row * 138;
    const gap = 50;
    const widths = names.map(name => writingWidth(name, size) + 36);
    let left = x - (widths.reduce((total, w) => total + w, 0) + gap * (names.length - 1)) / 2;
    return names.map((name, index) => {
      const w = widths[index];
      const stroke = label('method-' + stage + '-tag-' + row + '-' + index, name, left + w / 2, y, size, color);
      const box = {x: left, y: y - 43, width: w, height: 86, rx: 30};
      left += w + gap;
      return {...stroke, mark: {...stroke.mark!, w, h: box.height}, draw: (p: number) =>
        createElement(Fragment, null,
          createElement('rect', {...box, fill: color, opacity: p * .13}), stroke.draw(p))};
    });
  });
  return ['method-tags-' + stage, tags];
}));
const methodsView = fitBoardCamera(marks([...stageRow, ...Object.values(methodInk).flat()]));

const methodSteps: BoardSlide['steps'][] = stageCards.map((_, i) => [
  // Reframe at the scene boundary to make room for both rows of tags.
  ...(i === 0 ? [camera(methodsView, 1 / FPS)] : []),
  draw('method-tags-' + i, .65), hold(3.4),
]);
methodSteps.push([hold(4)]);

const sceneSteps = [
  [construction, constructionSteps],
  [search, searchSteps],
  [stages, stageSteps],
  [methods, methodSteps],
] as const;
const sceneSlides = sceneSteps.map(([scene, steps]) => ({
  id: scene.id,
  slides: scene.captions.map(({text}, i) => ({
    id: scene.id + '-caption-' + (i + 1), caption: text,
    steps: steps[i],
  })),
}));

export const boards = [{
  id: chapter.id,
  title: chapter.title,
  ink: {
    read, highlighted, merge, graph, arrows,
    keywordQuestion, keywordMatch, keywordBlocked,
    queryGraph,
    awardStart: [nodeHighlight('prize')],
    awardTrace: [traceRelation('to-prize', violet, true), nodeHighlight('marie')],
    researchTrace: [traceRelation('to-university', colors.teal), nodeHighlight('university'),
      pen('answer-check', `M${nodes.university.x + nodes.university.w / 2 + 25} 573l15 15 31 -34`, colors.teal, 8)],
    stageRow, ...stageInk, ...methodInk,
  },
  byScene: Object.fromEntries(sceneSlides.map(({id, slides}) => [id, slides.map(slide => slide.id)])),
  timeline: createBoardTimeline(sceneSlides.flatMap(({slides}) => slides), FPS, constructionView),
}];
