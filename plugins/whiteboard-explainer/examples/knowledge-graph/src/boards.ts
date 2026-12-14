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
const graphSourceY = 842;
const graphPaperX = 685;
const nameSize = 48;
const mergeOffset = 57;
const {documentLines, terms: names, relations} = story.example;
const nodes = {
  marie: {text: names.marie, color: people, x: 535, y: 329, w: 510, h: 218},
  prize: {text: names.prize, color: violet, x: 1385, y: 159, w: 500, h: 110},
  radioactivity: {text: names.radioactivity, color: colors.teal, x: 1385, y: 329, w: 460, h: 110},
  university: {text: names.university, color: colors.teal, x: 1385, y: 499, w: 460, h: 110},
  pierre: {text: names.pierre, color: people, x: 535, y: 670, w: 530, h: 110},
  radium: {text: names.radium, color: colors.teal, x: 1385, y: 670, w: 460, h: 110},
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
    return {...stroke.mark!, x, y, w: writingWidth(text, size) + 4, h: size * 1.08};
  };
  return stroke;
}

function retainedDocument(): Stroke[] {
  const id = 'source-document-3';
  const y = documentY[2];
  const travel = graphSourceY - y;
  const strokes = [
    icon(id + '-paper', 'paper', paperX, y, 62, documentColor, [id]),
    ...documentLines[2].map((text, row) =>
      sourceLine(id + '-line-' + row, text, lineY(y, row), id, true)),
  ];
  return strokes.map(stroke => {
    const mark = stroke.mark!;
    const shift = mark.kind === 'icon' ? graphPaperX - paperX : 0;
    return {
      ...stroke,
      mark: {...mark, x: mark.x + shift, y: mark.y + travel},
      markAt: p => ({...mark, x: mark.x + shift * p, y: mark.y + travel * p}),
      draw: p => createElement('g', {
        transform: `translate(${shift * p} ${travel * p})`,
      }, stroke.draw(1)),
    };
  });
}

function graphNodes(merging: boolean): Stroke[] {
  const origins = termOrigins();
  const nameOffset = merging ? mergeOffset : 34;
  const arrival = .65;
  const result = Object.entries(nodes).flatMap(([id, node]) => {
    const {x, y, w, h, color, text} = node;
    const frame = enclosure(id, x, y, w, h, color);
    const name = merging && id === 'marie'
      ? movingTag(id + '-name', text, origins.get(text)!, x, y - nameOffset, color, id)
      : label(id + '-name', text, x, id === 'marie' ? y - nameOffset : y, nameSize, color, [id]);
    if (merging) {
      const outline = frame.draw;
      const opacity = (p: number) => Math.max(0, (p - arrival) / (1 - arrival));
      frame.draw = p => createElement('g', {opacity: opacity(p)}, outline(1),
        id === 'marie' && p >= .82 && createElement('path', {
          d: `M${x - 10} ${y - 5}h20 M${x - 10} ${y + 5}h20`,
          stroke: color, strokeWidth: 4, strokeLinecap: 'round',
        }));
      frame.markAt = p => p > arrival ? frame.mark : undefined;
      if (id !== 'marie') {
        const writing = name.draw;
        name.draw = p => createElement('g', {opacity: opacity(p)}, writing(1));
        name.markAt = p => p > arrival ? name.mark : undefined;
      }
    }
    return [frame, name];
  });
  const previousFrames = merging ? documentY.map((y, i) => {
    const frame = documentFrame('departing-document-' + i, y);
    const outline = frame.draw;
    frame.draw = p => p >= .75 ? null : createElement('g', {opacity: 1 - p / .75}, outline(1));
    frame.markAt = p => p < .75 ? frame.mark : undefined;
    return frame;
  }) : [];
  const {x, y, color} = nodes.marie;
  const alias = merging ? names.alias : '（' + names.alias + '）';
  const aliasLabel = merging
    ? movingTag('marie-alias', alias, origins.get(names.alias)!, x, y + nameOffset, color, 'marie')
    : label('marie-alias', alias, x, y + nameOffset, nameSize, color, ['marie']);
  return [...previousFrames, ...retainedDocument(), ...result, aliasLabel];
}

const [chapter] = story.chapters;
const [scene] = chapter.scenes;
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

const stages: BoardSlide['steps'][] = [
  [{type: 'replace', ids: ['read'], seconds: 1 / FPS}, {type: 'hold', seconds: 3.4}],
  [{type: 'replace', ids: ['highlighted'], seconds: 1 / FPS}, {type: 'hold', seconds: 3.4}],
  [{type: 'replace', ids: ['merge'], seconds: 1.3, animate: true}, {type: 'hold', seconds: 2.5}],
  [{type: 'replace', ids: ['graph'], seconds: 1 / FPS}, {type: 'draw', ids: ['arrows'], seconds: 1.3},
    {type: 'hold', seconds: 2.6}],
];
const slides = scene.captions.map(({text}, index) => ({
  id: scene.id + '-caption-' + (index + 1),
  caption: text,
  steps: stages[index],
}));

export const boards = [{
  id: chapter.id,
  title: chapter.title,
  ink: {read, highlighted, merge, graph, arrows},
  byScene: {[scene.id]: slides.map(slide => slide.id)},
  timeline: createBoardTimeline(slides, FPS, SMALL),
}];
