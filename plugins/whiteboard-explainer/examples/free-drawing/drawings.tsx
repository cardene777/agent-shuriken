import {Fragment} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ArrowPart, designArrow} from '../../engine/src/videos/whiteboard/board/ArrowPart';
import {inkBounds} from '../../engine/src/videos/whiteboard/board/boardInk';
import {pointingMarker} from '../../engine/src/videos/whiteboard/board/DrawingTools';
import {highlighter} from '../../engine/src/videos/whiteboard/board/drawingTools.cjs';
import {referenceIllustration} from '../../engine/src/videos/whiteboard/board/referenceIllustrations';
import {boardAccent, boardInk, judgmentStroke, letter, resultMark} from '../../engine/src/videos/whiteboard/board/teachingDrawingParts';
import {enclosure, pen, type Stroke} from '../../engine/src/videos/whiteboard/part1/chapterCore';
import {writingWidth} from '../../engine/src/videos/whiteboard/kit';
import {freeDrawingProblems} from '../../engine/scripts/free-drawing-artwork.cjs';

type Rect = {x: number; y: number; width: number; height: number};
export type Piece = Stroke & {
  extent?: Rect; highlightFor?: string; connector?: true; connectorRoute?: string; item?: string;
  bulletFor?: string; annotation?: true; groupScope?: true; paperFor?: string; preserveFillWhenEmphasized?: true;
  pageHeading?: number; headingInk?: true;
  illustrationKind?: string;
};
export type DrawingPart = {id: string; attachesTo: string[]; ink: Piece[]; list?: string};
type Words = Record<string, string>;

export function part(id: string, attachesTo: string[], ...ink: Piece[]): DrawingPart {
  return {id, attachesTo, ink};
}

export function leader(id: string, path: string, color = boardInk): Piece {
  return {...pen(id, path, color, 4), connector: true, connectorRoute: path};
}

export function groupingBrace(id: string, path: string, color = boardInk): Piece {
  return {...pen(id, path, color, 4), groupScope: true};
}

export function arrow(id: string, d: string, kind = 'straight', color = boardInk): Piece {
  const design = designArrow({id, kind, d, target: id});
  if (design.proof.length < 120) throw new Error(id + ': arrow shaft shorter than 120 px');
  const points = [...design.proof.samples, ...design.proof.wings];
  const x = Math.min(...points.map(point => point.x)) - 6;
  const y = Math.min(...points.map(point => point.y)) - 6;
  return {id, weight: 1, connector: true, connectorRoute: d, inkLength: design.proof.length, extent: {
    x, y, width: Math.max(...points.map(point => point.x)) + 6 - x,
    height: Math.max(...points.map(point => point.y)) + 6 - y,
  }, draw: progress => <ArrowPart design={design} progress={progress} color={color}/>};
}

export function markedWord(id: string, text: string, x: number, y: number, size: number): Piece[] {
  const width = writingWidth(text, size) + 12;
  const height = size * .43;
  const x0 = x - width / 2;
  const baseline = y + size * .19;
  const marker = pointingMarker(id + '-marker', width, height);
  return [
    {...marker, extent: {x: x0, y: baseline - height / 2, width, height},
      draw: p => <g transform={`translate(${x0} ${baseline})`}>{marker.draw(p)}</g>},
    letter(id, text, x, y, size),
  ];
}

function umbrella(id: string, x: number, y: number, scale = 1, star = false): Piece {
  const canopy = 'M-60 4 Q-56 -53 0 -61 Q56 -53 60 4 Q40 -9 20 4 Q0 -9 -20 4 Q-39 -9 -60 4Z';
  const strokes = [
    pen(id + '-canopy', canopy, boardInk, 4.8),
    pen(id + '-rib', 'M-20 3 Q-14 -35 0 -59 Q15 -34 20 3', boardInk, 3.6),
    pen(id + '-handle', 'M0 -64 V49 Q0 65 15 65 Q31 66 31 51', boardInk, 5.2),
    ...(star ? [pen(id + '-star', 'M5 39l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z', boardInk, 2.6)] : []),
  ];
  return {id, weight: 1, extent: {x: x - 63 * scale, y: y - 67 * scale, width: 126 * scale, height: 135 * scale},
    draw: () => <g transform={`translate(${x} ${y}) scale(${scale})` }>
      <path d={canopy} fill={highlighter.color} opacity={highlighter.opacity * .7}/>
      {strokes.map(stroke => <Fragment key={stroke.id}>{stroke.draw(1)}</Fragment>)}
    </g>};
}

function record(id: string, x: number, y: number, width: number, height: number): Piece[] {
  const left = x - width / 2, right = x + width / 2;
  const top = y - height / 2, bottom = y + height / 2;
  const fold = 30;
  return [
    pen(id + '-paper', `M${left} ${top} H${right - fold} L${right} ${top + fold} V${bottom} H${left}Z`, boardInk, 5.6),
    pen(id + '-fold', `M${right - fold} ${top} v${fold} h${fold}`, boardInk, 4),
    pen(id + '-rule', `M${left + 24} ${top + 72} Q${x} ${top + 75} ${right - 24} ${top + 72}`, boardInk, 3.6),
  ];
}

export function drawings(w: Words): DrawingPart[][] {
  const arrival = [
    part('umbrella', [], umbrella('arrived', 180, 145, 1.33)),
    part('name', ['umbrella'], ...markedWord('arrived-name', w.umbrella, 180, 256, 33)),
  ];
  const note = [
    part('umbrella', [], umbrella('found-item', 126, 169, 1.18, true)),
    part('record-link', ['umbrella', 'record'], arrow('record-it', 'M226 165 Q285 157 351 164', 'arc')),
    part('record', [], ...record('item-form', 542, 164, 326, 235),
      letter('form-name', w.record, 542, 81, 35),
      letter('form-place', w.where, 542, 157, 29),
      letter('form-time', w.when, 542, 199, 29),
      letter('form-feature', w.feature, 542, 241, 29)),
  ];
  const compare = [
    part('claimant', [], referenceIllustration('claimant', 'peep-curls', 123, 163, 159)),
    part('claim', ['claimant'], letter('claim-heading', w.spoken, 304, 93, 28),
      enclosure('claim-note', 304, 156, 200, 72, boardInk),
      ...markedWord('said-feature', w.feature, 304, 154, 29),
      pen('claim-tail', 'M205 147 Q194 141 181 142', boardInk, 4)),
    part('match', ['claim', 'record'], letter('match-word', w.match, 470, 209, 24),
      pen('match-sign', 'M445 149q24 -3 50 0 M445 166q24 -2 50 0', boardInk, 5)),
    part('record', [], ...record('match-form', 664, 152, 228, 179),
      letter('match-form-heading', w.record, 664, 97, 30),
      ...markedWord('stored-feature', w.feature, 664, 181, 29)),
  ];
  const flow = [
    part('report', [], referenceIllustration('person-reporting', 'peep-curls', 134, 167, 158),
      letter('intake-action', w.listen, 134, 272, 32)),
    part('compare-reader', ['report', 'decision'], arrow('to-compare', 'M219 177 H350')),
    part('decision', [], pen('comparison-diamond', 'M371 177 L533 91 695 177 533 263Z', boardInk, 6),
      letter('decision-line-one', w.decisionTop, 533, 160, 32),
      letter('decision-line-two', w.decisionBottom, 533, 197, 32)),
    part('matched', ['decision', 'hand-over'], arrow('match-branch', 'M711 177 H892'),
      ...markedWord('yes', w.matched, 799, 139, 29)),
    part('hand-over', [], umbrella('returned-umbrella', 976, 174, .8),
      referenceIllustration('receiving-person', 'peep-bun', 1105, 162, 150),
      letter('handover-action', w.returnItem, 1043, 272, 32)),
    part('unmatched', ['decision', 'hold'], arrow('hold-branch', 'M533 277 V348 Q532 380 564 380 H771', 'elbow'),
      judgmentStroke('insufficient-down', 'M557 324 Q566 333 576 344', 5),
      judgmentStroke('insufficient-up', 'M577 321 Q569 333 556 346', 5),
      letter('not-yet', w.unmatched, 651, 332, 29, boardAccent)),
    part('hold', [], enclosure('shelf', 887, 377, 178, 103, boardInk),
      umbrella('shelved-item', 887, 374, .62),
      letter('hold-action', w.hold, 887, 465, 32)),
    part('recheck', ['hold', 'decision'], letter('renewed-clue', w.newClue, 636, 515, 29),
      arrow('try-again', 'M887 489 V517 Q887 548 851 548 H442 Q400 548 400 507 V339 Q400 286 469 245', 'return')),
  ];
  const close = [
    part('returned-record', [], ...record('returned-form', 184, 145, 272, 180),
      letter('closing-record', w.record, 184, 89, 32),
      resultMark('closing-check', '✓', 121, 174, 52),
      letter('closing-state', w.returned, 206, 174, 36)),
  ];
  return [arrival, note, compare, flow, close];
}

export function board(drawing: DrawingPart[], title: string) {
  const strokes = drawing.flatMap(part => part.ink);
  if (new Set(strokes.map(stroke => stroke.id)).size !== strokes.length) {
    throw new Error('Repeated ink identifier: ' + title);
  }
  const boundsFor = (stroke: Piece) => {
    const rect = stroke.extent ?? inkBounds(stroke, 1);
    if (!rect) throw new Error('Cannot measure ink: ' + stroke.id);
    return rect;
  };
  const measured = drawing.map(({id, attachesTo, ink}) => ({
    id, attachesTo, bounds: ink.map(stroke => ({id: stroke.id, box: boundsFor(stroke)})),
  }));
  const problems = freeDrawingProblems(measured);
  if (problems.length) throw new Error(title + ': ' + problems.join('; '));
  const parts = measured.flatMap(part => part.bounds.map(piece => piece.box));
  const padding = 27;
  const x = Math.floor(Math.min(...parts.map(part => part.x))) - padding;
  const y = Math.floor(Math.min(...parts.map(part => part.y))) - padding;
  const width = Math.ceil(Math.max(...parts.map(part => part.x + part.width))) + padding - x;
  const height = Math.ceil(Math.max(...parts.map(part => part.y + part.height))) + padding - y;
  const svg = renderToStaticMarkup(<svg xmlns="http://www.w3.org/2000/svg" lang="ja" role="img" aria-label={title}
    width={width} height={height} viewBox={[x, y, width, height].join(' ')}
    style={{background: '#fffef8', fontFamily: '"Hiragino Sans", "Noto Sans CJK JP", system-ui, sans-serif'}}>
    {strokes.map(stroke => <Fragment key={stroke.id}>{stroke.draw(1)}</Fragment>)}
  </svg>);
  return {width, height, svg};
}
