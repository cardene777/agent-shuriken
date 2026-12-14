import {createElement, Fragment} from 'react';
import {getLength, getPointAtLength} from '@remotion/paths';
import story from '../story.json';
import {Label} from './videos/styles-v2/frame';
import {
  box, boxSeries, boxWidth, compactGap, fitBoardCamera, iconBoxLayout, rowCenters, sideAttachment, sideLabel, stackRow,
} from './videos/whiteboard/board/boardParts';
import {colors} from './videos/whiteboard/board/boardKit';
import {pinnedSources, sourceCards, sourceTimeline, sourceView, type Source} from './videos/whiteboard/board/sourceCards';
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
const nodeArrival = .72;
const cardExit = .32;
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
  center: number, highlights = terms, size = textSize): Stroke {
  const stroke = label(id, text, center, y, size, colors.ink, [parent]);
  if (!highlighted) return stroke;
  stroke.writeOn = false;
  stroke.draw = () => {
    const pieces = text.split(new RegExp('(' + highlights.map(term => term.text).join('|') + ')', 'u'));
    let x = center - writingWidth(text, size) / 2;
    return createElement(Fragment, null, ...pieces.filter(Boolean).map((piece, index) => {
      const w = writingWidth(piece, size);
      const term = highlights.find(item => item.text === piece);
      const left = x;
      x += w;
      return createElement(Fragment, {key: index},
        term && createElement('rect', {x: left, y: y - 25 * size / textSize, width: w, height: 53 * size / textSize, rx: 9,
          fill: term.color, opacity: .15}),
        createElement(Label, {x: left + w / 2, y, fontSize: size, fontWeight: 690,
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
  stroke.writeOn = false;
  stroke.opacityAt = p => Math.min(1, Math.max(0, (p - cardExit) / .08));
  const position = (p: number) => {
    const travel = Math.max(0, (p - cardExit) / (1 - cardExit));
    return {
      x: from.x + (x - from.x) * travel,
      y: from.y + (y - from.y) * travel,
      size: textSize + (nameSize - textSize) * travel,
    };
  };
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
      frame.opacityAt = opacity;
      frame.draw = p => createElement(Fragment, null, outline(1),
        id === 'marie' && p >= .82 && createElement('path', {
          d: `M${x - 10} ${y - 5}h20 M${x - 10} ${y + 5}h20`,
          stroke: color, strokeWidth: 4, strokeLinecap: 'round',
        }));
      frame.markAt = p => p > nodeArrival ? frame.mark : undefined;
      if (id !== 'marie') {
        name.opacityAt = opacity;
        name.progressAt = () => 1;
        name.markAt = p => p > nodeArrival ? name.mark : undefined;
      }
    }
    return [frame, name];
  });
  const departingCards = merging ? documents('highlight').map(stroke => ({
    ...stroke,
    opacityAt: (p: number) => Math.max(0, 1 - p / cardExit),
    progressAt: () => 1,
    markAt: (p: number) => p < cardExit ? stroke.mark : undefined,
  })) : [];
  const {x, y, color} = nodes.marie;
  const alias = merging ? names.alias : '（' + names.alias + '）';
  const aliasLabel = merging
    ? movingTag('marie-alias', alias, origins.get(names.alias)!, x, y + nameOffset, color, 'marie')
    : label('marie-alias', alias, x, y + nameOffset, nameSize, color, ['marie']);
  return [...departingCards, ...result, aliasLabel];
}

const [chapter, ruleChapter] = story.chapters;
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
function filledFrame(stroke: Stroke, color: string, opacity = .12): Stroke {
  const {x, y, w, h} = stroke.mark!;
  return {...stroke, draw: p => createElement(Fragment, null,
    createElement('rect', {x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 14, fill: color, opacity: opacity * p}),
    stroke.draw(p))};
}

const questionY = 185;
const questionHeight = 176;
const resultX = documentX;
const resultHeight = 154;
const resultGap = 48;
const firstResultY = questionY + questionHeight / 2 + resultGap + resultHeight / 2;
const questionLines = ['1903年に受賞した人は、', 'どこで研究した？'];
const questionSize = 56;
const searchSize = 82;
const questionCard = iconBoxLayout(questionLines, documentX, questionSize, searchSize);
const question = stackRow('search-results', [
  enclosure('question', documentX, questionY, questionCard.w, questionHeight, violet),
  icon('question-icon', 'search', questionCard.iconX, questionY, searchSize, violet, ['question']),
  ...questionLines.map((text, row) => label('question-line-' + row, text, questionCard.lineX,
    questionY + (row - .5) * 62, questionSize, violet, ['question'])),
], 'question');
const resultSeries = boxSeries('search-results', 'column', documentWidths, resultX);
const resultCard = iconBoxLayout(documentLines[0], resultX, textSize, paperSize, resultSeries.width);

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
      sideLabel(id + '-name', '文書' + (i + 1), frame.mark!, 38, 44, color),
      icon(id + '-paper', 'paper', iconX, y, paperSize, color, [id]),
      ...lines.map((text, row) =>
        sourceLine(id + '-line-' + row, text, y + (row ? 28 : -28), id, matched || blocked, lineX, highlights)),
      ...(blocked ? [sideAttachment(icon('keyword-stop', 'cross',
        resultX + w / 2 + 52, y, 64, colors.vermilion))] : []),
    ];
  })];
}

const queryNodes = ['prize', 'marie', 'university'] as const;
const queryEdges = ['to-prize', 'to-university'] as const;
const queryGraph = [...graph, ...arrows].map(stroke =>
  [...queryNodes, ...queryEdges].some(id => stroke.id === id || stroke.id.startsWith(id + '-'))
    ? stroke : {...stroke, opacityAt: () => .46});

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

const graphChapter = {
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
};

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

function slideRule(strokes: Stroke[], distance = -138) {
  const offset = (p: number) => (1 - p) * distance;
  return strokes.map(stroke => ({
    ...stroke,
    writeOn: false,
    draw: (p: number) => createElement('g', {transform: 'translate(' + offset(p) + ' 0)'}, stroke.draw(1)),
    markAt: (p: number) => ({...stroke.mark!, x: stroke.mark!.x + offset(p)}),
  }));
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

function compareDocument(id: string, index: number, y: number, highlights: typeof terms,
  status?: 'check' | 'cross') {
  const plain = ruleDocument(id + '-before', index, y);
  return ruleDocument(id, index, y, highlights, status)
    .map((stroke, i) => ({
      ...stroke, writeOn: false,
      opacityAt: (p: number) => p < .8 && !plain[i] ? 0 : 1,
      draw: (p: number) => p < .8 ? plain[i]?.draw(1) : stroke.draw(1),
    }));
}

const researchScan = slideRule(singleRule('scan-research-rule', 0, ruleY));
const researchDocument = compareDocument('test-research', 0, testedDocumentY, researchMatch, 'check');
const rejectedScan = slideRule(singleRule('rejected-rule', 0, ruleY, true));
const rejectedDocument = compareDocument('test-discovery', 2, testedDocumentY,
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
const discoveryRule = slideRule(pairedRule('result-discovery-rule', 1, resultRuleY,
  'prior-research-rule', 'result-discovery-rule'), 60);
const discoveryResult = compareDocument('result-discovery-document', 2, resultDocumentY, discoveryMatch);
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
const scan = (ids: string[], seconds = .65): BoardSlide['steps'][number] =>
  ({type: 'replace', ids, seconds, animate: true});
const keepInk = (strokes: Stroke[]) => strokes.map(stroke => ({...stroke, progressAt: () => 1}));
const afterScan = (strokes: Stroke[]) => strokes.map(stroke => ({
  ...stroke, progressAt: (p: number) => Math.max(0, p * 2 - 1),
}));
const ruleSteps: BoardSlide['steps'][] = [
  [cut(['introduction']), hold()],
  [scan(['researchScan', 'researchDocument']), hold(3)],
  [scan(['researchResult', 'researchEdge']), hold(3)],
  [scan(['rejectedScan', 'rejectedDocument']), hold(2.95)],
  [scan(['priorRule', 'discoveryRule', 'discoveryResult', 'discoveryEdge'], 1.15), hold(2.8)],
  [cut(['recap']), hold(3.9)],
];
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

const turnSheet = (to: CameraRect): BoardSlide['steps'][number] => ({type: 'turn', to, seconds: .36});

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
const hearstSteps: BoardSlide['steps'][] = [
  [turnSheet(chapterView(1110)), cut(['hearstOpening']), hold(3.4)],
  [cut(['hearstMatch']), hold(3.7)],
  [turnSheet(chapterView(1250)), scan(['hearstResult', 'typeLink']), hold(2.95)],
];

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
const bootstrapSteps: BoardSlide['steps'][] = [
  [turnSheet(fitBoardCamera(marks(seedStart), 175)), cut(['seedStart']), hold(3.4)],
  [turnSheet(chapterView(1400)), cut(['seedDocument']), hold(3.45)],
  [scan(['sourceWords', 'learnedRule']), hold(3.25)],
  [scan(['appliedRule', 'newPair']), hold(3.25)],
  [scan(['loopCards', 'loopArrows']), hold(2.95)],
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
const missesSteps: BoardSlide['steps'][] = [
  [turnSheet(fitBoardCamera(marks(missedAward), 120, 104)), cut(['missedAward']), hold(3.4)],
  [turnSheet(chapterView(1375)), cut(['separateNames']), hold(3.4)],
  [turnSheet(fitBoardCamera(marks(ruleSummary), 220)), cut(['ruleSummary']), hold(3.4)],
];

const ruleScenes = [
  [ruleScene, ruleSteps, 3],
  [hearstScene, hearstSteps, 2],
  [bootstrapScene, bootstrapSteps, 4],
  [missesScene, missesSteps, 1],
] as const;
const ruleSources = ruleChapter.sources! as Source[];
const sourceInk: Record<string, Stroke[]> = {};
const ruleSceneSlides = ruleScenes.map(([scene, steps, revealAt]) => {
  if (!('sources' in scene) || !scene.sources?.length) throw new Error('Missing sources for ' + scene.id);
  const sources = scene.sources.map(id => ruleSources.find(source => source.id === id)!);
  const card = scene.id + '-sources';
  sourceInk[card] = sourceCards(card, sources, 'ja');
  let view = ruleView;
  const captionSteps = steps.flatMap((sequence, index) => {
    const move = sequence.find(step => step.type === 'turn');
    if (move) view = move.to;
    if (index < revealAt) return [index === 0 && !move ? [turnSheet(view), ...sequence] : sequence];

    const pin = scene.id + '-credit-' + index;
    sourceInk[pin] = pinnedSources(pin, sources, view);
    const credited = sequence.map(step => step.type === 'replace' ? {...step, ids: [...step.ids, pin]} : step);
    if (index > revealAt) return [credited];

    return [
      [turnSheet(sourceView(sourceInk[card])), cut([card]), hold(3.4)],
      move ? credited : [turnSheet(view), ...credited],
    ];
  });
  return {
    id: scene.id,
    slides: scene.captions.map(({text}, index) => ({
      id: scene.id + '-caption-' + (index + 1), caption: text, steps: captionSteps[index],
    })),
  };
});
const timelineId = sourcesScene.id + '-timeline';
sourceInk[timelineId] = sourceTimeline(timelineId, ruleSources, 'ja', undefined, undefined, sourcesScene.title);
ruleSceneSlides.push({
  id: sourcesScene.id,
  slides: [{
    id: sourcesScene.id + '-caption-1', caption: sourcesScene.captions[0].text,
    steps: [turnSheet(sourceView(sourceInk[timelineId])), cut([timelineId]), hold(3.6)],
  }],
});

export const boards = [graphChapter, {
  id: ruleChapter.id,
  title: ruleChapter.title,
  ink: {
    ...sourceInk,
    introduction, researchScan, researchDocument, researchResult: keepInk(researchResult), researchEdge,
    rejectedScan, rejectedDocument, priorRule: keepInk(priorRule), discoveryRule, discoveryResult,
    discoveryEdge: afterScan(discoveryEdge), recap,
    hearstOpening, hearstMatch, hearstResult: keepInk(hearstResult), typeLink: afterScan(typeLink),
    seedStart, seedDocument, sourceWords: keepInk(sourceWords), learnedRule: afterScan(learnedRule),
    appliedRule: keepInk(appliedRule), newPair: afterScan(newPair),
    loopCards: keepInk(loopCards), loopArrows: afterScan(loopArrows), missedAward, separateNames, ruleSummary,
  },
  byScene: Object.fromEntries(ruleSceneSlides.map(({id, slides}) => [id, slides.map(slide => slide.id)])),
  timeline: createBoardTimeline(ruleSceneSlides.flatMap(({slides}) => slides), FPS, ruleView),
}];
