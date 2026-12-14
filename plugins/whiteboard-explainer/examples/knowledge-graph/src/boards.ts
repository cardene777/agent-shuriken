import {createElement, Fragment} from 'react';
import story from '../story.json';
import {Label} from './videos/styles-v2/frame';
import {SMALL} from './videos/whiteboard/board/boardParts';
import {colors} from './videos/whiteboard/board/boardKit';
import {FPS} from './videos/whiteboard/board/WholeSample';
import {createBoardTimeline, type BoardSlide} from './videos/whiteboard/board/timeline';
import {Writing, writingWidth} from './videos/whiteboard/kit';
import {enclosure, icon, label, portedEdge, portedElbowEdge, type Stroke} from './videos/whiteboard/part1/chapterCore';

export {FPS};

const violet = '#5147ba';
const documentY = [266, 488, 710];
const textSize = 46;
const lineGap = 63;
const lineX = 1000;
const {documentLines: firstPages, documentThreeContinuation: thirdContinuation,
  documentThreeOverlap: overlap, terms: names, relations} = story.example;
const nodes = {
  marie: {text: names.marie, color: colors.teal, x: 440, y: 389, w: 500, h: 186},
  prize: {text: names.prize, color: violet, x: 1480, y: 254, w: 500, h: 110},
  radioactivity: {text: names.radioactivity, color: colors.teal, x: 1480, y: 389, w: 466, h: 110},
  university: {text: names.university, color: colors.teal, x: 1480, y: 524, w: 466, h: 110},
  researchers: {text: names.researchers, color: colors.gold, x: 440, y: 716, w: 438, h: 110},
  radium: {text: names.radium, color: colors.gold, x: 1480, y: 716, w: 466, h: 110},
};
const terms = [
  ...Object.values(nodes).map(({text, color}) => ({text, color})),
  {text: names.alias, color: nodes.marie.color},
];
export const sourceSentences = [
  ...firstPages.slice(0, 2).map(lines => lines.join('')),
  firstPages[2].join('') + thirdContinuation.join('').slice(overlap.length),
];

function sourceLine(id: string, text: string, y: number, parent: string, highlighted: boolean): Stroke {
  const stroke = label(id, text, lineX, y, textSize, colors.ink, [parent]);
  if (!highlighted) return stroke;
  stroke.draw = () => {
    const pieces = text.split(new RegExp('(' + terms.map(term => term.text).join('|') + ')', 'u'));
    let x = lineX - writingWidth(text, textSize) / 2;
    return createElement(Fragment, null, ...pieces.filter(Boolean).map((piece, index) => {
      const w = writingWidth(piece, textSize);
      const term = terms.find(item => item.text === piece);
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
  return firstPages.flatMap((first, i) => {
    const highlighted = stage === 'highlight';
    const lines = highlighted && i === 2 ? thirdContinuation : first;
    const id = stage + '-document-' + (i + 1);
    const y = documentY[i];
    return [
      enclosure(id, 960, y, 1020, 170, colors.teal),
      icon(id + '-paper', 'paper', 560, y, 62, colors.teal, [id]),
      ...lines.map((text, row) =>
        sourceLine(id + '-line-' + row, text, y + (row - .5) * lineGap, id, highlighted)),
    ];
  });
}

function termOrigins() {
  const origins = new Map<string, {x: number; y: number}>();
  [...firstPages.slice(0, 2), thirdContinuation].forEach((lines, document) => {
    lines.forEach((line, row) => {
      for (const {text} of terms) {
        const offset = line.indexOf(text);
        if (offset === -1) continue;
        const prefix = line.slice(0, offset);
        const x = lineX - writingWidth(line, textSize) / 2 + writingWidth(prefix, textSize)
          + writingWidth(text, textSize) / 2;
        origins.set(text, {x, y: documentY[document] + (row - .5) * lineGap});
      }
    });
  });
  return origins;
}

function movingTerm(id: string, text: string, from: {x: number; y: number}, x: number, y: number,
  color: string, parent: string): Stroke {
  const stroke = label(id, text, x, y, 54, color, [parent]);
  const position = (p: number) => ({
    x: from.x + (x - from.x) * p,
    y: from.y + (y - from.y) * p,
    size: textSize + (54 - textSize) * p,
  });
  stroke.draw = p => createElement(Writing, {...position(p), color, children: text});
  stroke.markAt = p => {
    const {x, y, size} = position(p);
    return {...stroke.mark!, x, y, w: writingWidth(text, size) + 4, h: size * 1.08};
  };
  return stroke;
}

function graphNodes(): Stroke[] {
  const origins = termOrigins();
  const result = Object.entries(nodes).flatMap(([id, node]) => {
    const {x, y, w, h, color, text} = node;
    const frame = enclosure(id, x, y, w, h, color);
    const outline = frame.draw;
    frame.draw = p => createElement('g', {opacity: Math.max(0, (p - .55) / .45)}, outline(1));
    frame.markAt = p => p > .55 ? frame.mark : undefined;
    return [
      frame,
      movingTerm(id + '-name', text, origins.get(text)!, x, id === 'marie' ? y - 32 : y, color, id),
    ];
  });
  const alias = names.alias;
  const previousFrames = documentY.map((y, i) => {
    const frame = enclosure('departing-document-' + i, 960, y, 1020, 170, colors.teal);
    const outline = frame.draw;
    frame.draw = p => p >= .75 ? null : createElement('g', {opacity: 1 - p / .75}, outline(1));
    frame.markAt = p => p < .75 ? frame.mark : undefined;
    return frame;
  });
  return [...previousFrames, ...result, movingTerm('marie-alias', alias, origins.get(alias)!,
    nodes.marie.x, nodes.marie.y + 32, nodes.marie.color, 'marie')];
}

const [chapter] = story.chapters;
const [scene] = chapter.scenes;
const read = documents('read');
const highlighted = documents('highlight');
const graph = graphNodes();
const connections = [
  {from: 'marie', to: 'prize', side: 'top', text: relations.prize, color: violet},
  {from: 'marie', to: 'radioactivity', side: 'right', text: relations.radioactivity, color: colors.teal},
  {from: 'marie', to: 'university', side: 'bottom', text: relations.university, color: colors.teal},
  {from: 'researchers', to: 'radium', side: 'right', text: relations.radium, color: colors.gold},
] as const;
const arrows = connections.flatMap(({from, to, side, text, color}) => {
  const id = 'to-' + to;
  const arrow = side === 'right'
    ? portedEdge(id, from, side, .5, to, 'left', .5, color)
    : portedElbowEdge(id, from, side, .5, to, 'left', .5, 'vertical-first', color);
  return [arrow, label(id + '-relation', text, 935, nodes[to].y - 44, 44, color, [], undefined, undefined, 'annotation')];
});

const stages: BoardSlide['steps'][] = [
  [{type: 'replace', ids: ['read'], seconds: 1 / FPS}, {type: 'hold', seconds: 3.4}],
  [{type: 'replace', ids: ['highlighted'], seconds: 1 / FPS}, {type: 'hold', seconds: 3.4}],
  [{type: 'replace', ids: ['graph'], seconds: 1.15, animate: true}, {type: 'hold', seconds: 2.5}],
  [{type: 'draw', ids: ['arrows'], seconds: 1.7}, {type: 'hold', seconds: 4}],
];
const slides = scene.captions.map(({text}, index) => ({
  id: scene.id + '-caption-' + (index + 1),
  caption: text,
  steps: stages[index],
}));

export const boards = [{
  id: chapter.id,
  title: chapter.title,
  ink: {read, highlighted, graph, arrows},
  byScene: {[scene.id]: slides.map(slide => slide.id)},
  timeline: createBoardTimeline(slides, FPS, SMALL),
}];
