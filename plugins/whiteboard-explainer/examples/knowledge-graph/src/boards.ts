import {createElement, Fragment} from 'react';
import {getLength, getPointAtLength} from '@remotion/paths';
import story from '../story.json';
import {Label} from './videos/styles-v2/frame';
import {SMALL} from './videos/whiteboard/board/boardParts';
import {colors} from './videos/whiteboard/board/boardKit';
import {FPS, SHEET} from './videos/whiteboard/board/WholeSample';
import {createBoardTimeline, type BoardSlide, type CameraRect} from './videos/whiteboard/board/timeline';
import {Writing, writingWidth} from './videos/whiteboard/kit';
import {enclosure, icon, label, pen, portedEdge, portedElbowEdge, type Stroke} from './videos/whiteboard/part1/chapterCore';

export {FPS};

const violet = '#5147ba';
const people = '#996621';
const documentColor = '#617579';
const documentY = [266, 488, 710];
const documentX = 960;
const paperX = 560;
const documentWidth = 1020;
const documentHeight = 170;
const textSize = 46;
const lineGap = 63;
const lineX = 1000;
const nameSize = 48;
const mergeOffset = 57;
const nodeArrival = .65;
const cardExit = .75;
const {documentLines, terms: names, relations} = story.example;
const nodes = {
  marie: {text: names.marie, color: people, x: 535, y: 402, w: 510, h: 218},
  prize: {text: names.prize, color: violet, x: 1385, y: 232, w: 500, h: 110},
  radioactivity: {text: names.radioactivity, color: colors.teal, x: 1385, y: 402, w: 460, h: 110},
  university: {text: names.university, color: colors.teal, x: 1385, y: 572, w: 460, h: 110},
  pierre: {text: names.pierre, color: people, x: 535, y: 743, w: 530, h: 110},
  radium: {text: names.radium, color: colors.teal, x: 1385, y: 743, w: 460, h: 110},
};
const terms = [
  ...Object.values(nodes).map(({text, color}) => ({text, color})),
  {text: names.alias, color: nodes.marie.color},
];
export const sourceSentences = documentLines.map(lines => lines.join(''));

function lineY(y: number, row: number) {
  return y + (row - .5) * lineGap;
}

function documentFrame(id: string, y: number) {
  return enclosure(id, documentX, y, documentWidth, documentHeight, documentColor);
}

function sourceLine(id: string, text: string, y: number, parent: string, highlighted: boolean,
  highlights = terms, center = lineX): Stroke {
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
    return [
      documentFrame(id, y),
      icon(id + '-paper', 'paper', paperX, y, 62, documentColor, [id]),
      ...lines.map((text, row) =>
        sourceLine(id + '-line-' + row, text, lineY(y, row), id, highlighted)),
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
        const x = lineX - writingWidth(line, textSize) / 2 + writingWidth(prefix, textSize)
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
    const {x, y, w, h, color, text} = node;
    const frame = enclosure(id, x, y, w, h, color);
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
  const x = (arrow.route!.ports.from.point.x + arrow.route!.ports.to.point.x) / 2;
  return [arrow, label(id + '-relation', text, x, nodes[to].y - 44, 39, color, [], undefined, undefined, 'annotation')];
});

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
const resultX = 960;
const resultWidth = 1150;
const resultHeight = 154;
const resultGap = 48;
const firstResultY = questionY + questionHeight / 2 + resultGap + resultHeight / 2;
const question = [
  enclosure('question', resultX, questionY, resultWidth, questionHeight, violet),
  icon('question-icon', 'search', 500, questionY, 82, violet, ['question']),
  label('question-first', '1903年に受賞した人は、', 1000, questionY - 31, 56, violet, ['question']),
  label('question-last', 'どこで研究した？', 1000, questionY + 31, 56, violet, ['question']),
];

function searchResults(state: 'question' | 'match' | 'blocked'): Stroke[] {
  return [...question, ...documentLines.flatMap((lines, i) => {
    const id = 'search-document-' + (i + 1);
    const y = firstResultY + i * (resultHeight + resultGap);
    const matched = i === 1 && state !== 'question';
    const blocked = i === 0 && state === 'blocked';
    const color = matched ? violet : blocked ? colors.teal : documentColor;
    const frame = enclosure(id, resultX, y, resultWidth, resultHeight, color);
    const highlights = matched ? [{text: '1903年', color}, {text: 'ノーベル物理学賞を受けた', color}]
      : [{text: names.university, color}];
    return [
      matched || blocked ? filledFrame(frame, color, .065) : frame,
      label(id + '-name', '文書' + (i + 1), 302, y, 44, color),
      icon(id + '-paper', 'paper', 510, y, 59, color, [id]),
      ...lines.map((text, row) =>
        sourceLine(id + '-line-' + row, text, y + (row ? 28 : -28), id, matched || blocked, highlights, 1010)),
      ...(blocked ? [icon('keyword-stop', 'cross', resultX + resultWidth / 2 + 45, y, 64, colors.vermilion)] : []),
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

const graphFocus = {x: 80, y: 42, width: 1760, height: 990};
const wholeSheet = {x: 0, y: 0, ...SHEET};
const cut = (ids: string[]): BoardSlide['steps'][number] => ({type: 'replace', ids, seconds: 1 / FPS});
const draw = (id: string, seconds: number): BoardSlide['steps'][number] => ({type: 'draw', ids: [id], seconds});
const hold = (seconds = 3.2): BoardSlide['steps'][number] => ({type: 'hold', seconds});
const camera = (to: CameraRect, seconds: number): BoardSlide['steps'][number] => ({type: 'camera', to, seconds});
const erase = (...ids: string[]): BoardSlide['steps'][number] => ({type: 'erase', ids, seconds: .38});
const searchSteps: BoardSlide['steps'][] = [
  [erase('graph', 'arrows'), cut(['keywordQuestion']), hold()],
  [cut(['keywordMatch']), hold()],
  [cut(['keywordBlocked']), hold()],
  [erase('keywordBlocked'), cut(['queryGraph', 'awardStart']), camera(graphFocus, .65), draw('awardTrace', .9), hold(2.8)],
  [draw('researchTrace', .9), hold(3)],
  [hold(3.6)],
];

const stageCards = [
  {id: 'extract', name: '抜き出す', icon: 'scissors', x: 600, color: documentColor},
  {id: 'schema', name: '型に合わせる', icon: 'table', x: 1480, color: violet},
  {id: 'merge-names', name: '名寄せ', icon: 'tag', x: 2360, color: people},
  {id: 'search-graph', name: '検索に使う', icon: 'search', x: 3240, color: colors.teal},
] as const;

const stageFrames = stageCards.map(({id, name, icon: symbol, color, x}) => [
  enclosure(id, x, 960, 770, 720, color),
  label(id + '-heading', name, x, 510, 94, color),
  icon(id + '-icon', symbol, x, 749, 138, color, [id]),
]);

const extractionPicture = [
  enclosure('mini-source', 600, 950, 552, 154, documentColor, ['extract']),
  pen('mini-source-lines', 'M374 922h81 M616 922h195 M374 976h182 M604 976h207', documentColor, 17, .65),
  pen('mini-source-highlight', 'M480 922h108', colors.teal, 29, .5),
  pen('mini-extract-trail', 'M600 1054v60 m-18 -18 18 18 18 -18', colors.teal, 11),
  filledFrame(enclosure('mini-paris', 600, 1203, 340, 124, colors.teal, ['extract']), colors.teal),
  label('mini-paris-name', names.university, 600, 1203, 67, colors.teal, ['mini-paris', 'extract']),
];

const schemaPicture: Stroke[] = [
  {text: '人', x: 1255, color: people},
  {text: '物', x: 1480, color: colors.teal},
  {text: '賞', x: 1705, color: violet},
].flatMap(({text, x, color}, index) => {
  const id = 'mini-slot-' + index;
  const chip = filledFrame(enclosure(id + '-chip', x, 1053, 123, 84, color, ['schema', id]), color, .28);
  return [
    enclosure(id, x, 1084, 184, 316, color, ['schema']),
    pen(id + '-guide', 'M' + x + ' 857v52 m-15 -16 15 16 15 -16', color, 9, .7),
    {...chip, draw(p: number) {
      return createElement('g', {transform: 'translate(0 ' + (-116 * (1 - p)) + ')'},
        chip.draw(1));
    }},
    label(id + '-label', text, x, 1161, 68, color, ['schema', id]),
  ];
});

const namesPicture = [
  filledFrame(enclosure('mini-name-marie', 2360, 931, 665, 129, people, ['merge-names']), people),
  label('mini-name-marie-text', names.marie, 2360, 931, 70, people, ['mini-name-marie', 'merge-names']),
  pen('mini-equals', 'M2327 1036h66 M2327 1064h66', people, 12),
  filledFrame(enclosure('mini-name-alias', 2360, 1166, 665, 129, people, ['merge-names']), people),
  label('mini-name-alias-text', names.alias, 2360, 1166, 70, people, ['mini-name-alias', 'merge-names']),
];

const pathPicture = [
  filledFrame(enclosure('mini-path-prize', 3420, 906, 244, 142, violet, ['search-graph']), violet),
  filledFrame(enclosure('mini-path-marie', 3050, 1054, 244, 142, people, ['search-graph']), people),
  filledFrame(enclosure('mini-path-paris', 3420, 1202, 244, 142, colors.teal, ['search-graph']), colors.teal),
  portedElbowEdge('mini-path-award', 'mini-path-marie', 'top', .55, 'mini-path-prize', 'left', .5, 'vertical-first', violet),
  portedElbowEdge('mini-path-university', 'mini-path-marie', 'bottom', .55, 'mini-path-paris', 'left', .5, 'vertical-first', colors.teal),
  pen('mini-path-medal', 'M3389 870l18 27 M3451 870l-18 27 M3420 896a20 20 0 1 1 0 40a20 20 0 1 1 0 -40', violet, 8),
  icon('mini-path-person-icon', 'person', 3050, 1054, 76, people, ['mini-path-marie']),
  icon('mini-path-check', 'check', 3420, 1202, 94, colors.teal, ['mini-path-paris']),
];

const stagePictures = [extractionPicture, schemaPicture, namesPicture, pathPicture];
const stageRow = stageFrames.flat();
const stageInk = Object.fromEntries(stagePictures.map((picture, i) => ['picture-' + i, picture]));
const stageView = {...wholeSheet, y: -84};
const methodsView = {...wholeSheet, y: 53};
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
    const gap = 56;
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
    keywordQuestion: searchResults('question'),
    keywordMatch: searchResults('match'),
    keywordBlocked: searchResults('blocked'),
    queryGraph,
    awardStart: [nodeHighlight('prize')],
    awardTrace: [traceRelation('to-prize', violet, true), nodeHighlight('marie')],
    researchTrace: [traceRelation('to-university', colors.teal), nodeHighlight('university'),
      pen('answer-check', 'M1525 573l15 15 31 -34', colors.teal, 8)],
    stageRow, ...stageInk, ...methodInk,
  },
  byScene: Object.fromEntries(sceneSlides.map(({id, slides}) => [id, slides.map(slide => slide.id)])),
  timeline: createBoardTimeline(sceneSlides.flatMap(({slides}) => slides), FPS, SMALL),
}];
