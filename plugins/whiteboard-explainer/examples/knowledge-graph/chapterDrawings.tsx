import {Fragment} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {getLength, getPointAtLength} from '@remotion/paths';
import {inkBounds} from '../../engine/src/videos/whiteboard/board/boardInk';
import {entityPalette, type EntityKind} from '../../engine/src/videos/whiteboard/board/entityPalette';
import {referenceIllustration} from '../../engine/src/videos/whiteboard/board/referenceIllustrations';
import {boardInk, computer, documentStack, highlightedSentence, judgmentStroke, letter,
  paperSheet, sentenceTypeHighlights, symbol} from '../../engine/src/videos/whiteboard/board/teachingDrawingParts';
import {drawTitle} from '../../engine/src/videos/whiteboard/board/videoTitles';
import {enclosure, leftLabel, pen} from '../../engine/src/videos/whiteboard/part1/chapterCore';
import {writingWidth, type IconName} from '../../engine/src/videos/whiteboard/kit';
import {boardContrast, detachedPunctuation} from '../../engine/src/videos/styles-v2/board-typography.cjs';
import {kinds} from '../../engine/src/videos/whiteboard/board/drawingTools.cjs';
import {freeDrawingProblems} from '../../engine/scripts/free-drawing-artwork.cjs';
import {arrow, part, type Piece} from '../free-drawing/drawings';

type Ink = EntityKind | 'ink';
type Quote = Array<[string, EntityKind?]>;
type Mark =
  | ['text' | 'text-left' | 'introduced-label', string, number, number, number?, Ink?]
  | ['box', string, number, number, number, Ink?, IconName?, {size: number; height: number}]
  | ['quote', Quote, number, number, number]
  | ['doc', string, Quote, number, number, number, string?, number?]
  | ['arrow', string, 'straight' | 'arc' | 'branch' | 'merge' | 'return', Ink?, [string, number, number]?]
  | ['line' | 'dashed-line' | 'underline' | 'scope', string, Ink?]
  | ['icon', IconName, number, number, number, Ink?]
  | ['person', 'peep-bun' | 'peep-curls', string, number, number]
  | ['paper', string, number, number, number, number]
  | ['stack', number, number, number, number]
  | ['robot', number, number, 'question' | 'ready', number]
  | ['cross', number, number, number];
export type Group = [string, string[], ...Mark[]];
type Rect = {x: number; y: number; width: number; height: number};
const color = (kind: Ink = 'ink') => kind === 'ink' ? boardInk : entityPalette[kind];
const path = (...commands: (string | number)[]) => commands.join(' ');

function sentence(id: string, pieces: Quote, x: number, y: number, size: number, start = 0) {
  const words = pieces.map(([word]) => word);
  if (detachedPunctuation(words)) throw new Error(id + ': write Japanese punctuation with the preceding word');
  const text = highlightedSentence(id, words, x, y, [], size)
    .map((stroke, i) => ({...stroke, id: id + '-' + (start + i)}));
  const typed = new Map(pieces.flatMap(([word, kind]) => kind ? [[word, kind] as const] : []));
  const washes = sentenceTypeHighlights(text, typed, true).map(wash => {
    const parent = text.find(stroke => stroke.id === wash.word)!;
    return {...wash, tool: kinds.reference, extent: inkBounds(parent, 1)!, highlightFor: parent.id};
  });
  // The final proof layers the wash below lettering; highlightFor provides its drawing dependency.
  return [...washes, ...text];
}

function makeMark(id: string, mark: Mark): Piece[] {
  switch (mark[0]) {
    case 'text': return [letter(id, mark[1], mark[2], mark[3], mark[4] ?? 40, color(mark[5]))];
    case 'text-left': return [leftLabel(id, mark[1], mark[2], mark[3], mark[4] ?? 40, color(mark[5]))];
    case 'introduced-label': return [{...letter(id, mark[1], mark[2], mark[3], mark[4] ?? 40, color(mark[5])), annotation: true}];
    case 'box': {
      const [, text, x, y, width, kind, icon, {size, height} = {size: 37, height: 74}] = mark;
      const lines = text.split('\n');
      return [...(icon ? [symbol(id + '-icon', icon, x, y - height / 2 - 69, 102, color(kind))] : []),
        enclosure(id + '-rim', x, y, width, height, color(kind)),
        ...lines.map((line, i) => letter(lines.length === 1 ? id : id + '-line-' + i,
          line, x, y + (i - (lines.length - 1) / 2) * size * 1.12, size, color(kind)))];
    }
    case 'quote': return sentence(id, mark[1], mark[2], mark[3], mark[4]);
    case 'doc': {
      const [, label, pieces, x, y, width, note, breakAfter] = mark;
      const half = breakAfter ? 99 : 67;
      const left = x - width / 2, right = x + width / 2, top = y - half;
      const text = breakAfter ? [
        ...sentence(id + '-quote', pieces.slice(0, breakAfter), x, y - 8, 36),
        ...sentence(id + '-quote', pieces.slice(breakAfter), x, y + 44, 36, breakAfter),
      ] : sentence(id + '-quote', pieces, x, y + 23, 36);
      return [pen(id + '-rim', path('M', left, top, 'H', right - 38, 'L', right, top + 38, 'V', y + half, 'H', left, 'Z'), boardInk, 6),
        pen(id + '-fold', path('M', right - 38, top, 'v38h38'), boardInk, 4),
        leftLabel(id + '-name', label, left + 23, top + 33, breakAfter ? 32 : 28, entityPalette.award),
        ...(note ? [{...leftLabel(id + '-note', note, right - 56 - writingWidth(note, 32), y - 34, 32, entityPalette.thing),
          annotation: true as const}] : []),
        ...text];
    }
    case 'arrow': {
      const [, d, kind, ink, label] = mark;
      return [...(label ? [letter(id + '-label', ...label, 36, color(ink))] : []), arrow(id, d, kind, color(ink))];
    }
    case 'dashed-line': {
      const [, route, ink] = mark;
      const length = getLength(route);
      const dashes = [];
      for (let start = 0; start < length; start += 31) {
        const end = Math.min(start + 18, length);
        const a = getPointAtLength(route, start)!;
        const b = getPointAtLength(route, end)!;
        dashes.push({
          start, end,
          stroke: pen(id + '-dash-' + start, path('M', a.x, a.y, 'L', b.x, b.y), color(ink), 5),
        });
      }
      return [{...pen(id, route, color(ink), 5),
        draw: progress => <>{dashes.map(({start, end, stroke}) =>
          <Fragment key={stroke.id}>
            {stroke.draw(Math.max(0, Math.min(1, (length * progress - start) / (end - start))))}
          </Fragment>)}</>}];
    }
    case 'scope': return [{...pen(id, mark[1], color(mark[2]), 4), connectorAnchor: true, groupScope: true}];
    case 'underline':
    case 'line': return [pen(id, mark[1], color(mark[2]), 5)];
    case 'icon': return [symbol(id, mark[1], mark[2], mark[3], mark[4], color(mark[5]))];
    case 'person': {
      const [, variant, name, x, y] = mark;
      return [referenceIllustration(id, variant, x, y, 152, entityPalette.person),
        letter(id + '-name', name, x, y + 109, 37, entityPalette.person)];
    }
    case 'paper': return paperSheet(id, mark[1], mark[2], mark[3], mark[4], mark[5], 145, 37, boardInk);
    case 'stack': return documentStack(id, mark[1], mark[2], '', mark[3], mark[4]);
    case 'robot': return computer(id, mark[1], mark[2], mark[3], mark[4]).map(stroke =>
      stroke.id === id + '-question' ? {...stroke, item: stroke.id} : stroke);
    case 'cross': {
      const [, x, y, r] = mark;
      return [judgmentStroke(id + '-cross-down', path('M', x-r, y-r, 'L', x+r, y+r), 8),
        judgmentStroke(id + '-cross-up', path('M', x+r, y-r, 'L', x-r, y+r), 8)];
    }
  }
}

const bounds = (stroke: Piece): Rect => stroke.extent ?? inkBounds(stroke, 1)!;

function union(boxes: Rect[]): Rect {
  const x = Math.min(...boxes.map(box => box.x)), y = Math.min(...boxes.map(box => box.y));
  return {x, y, width: Math.max(...boxes.map(box => box.x + box.width)) - x,
    height: Math.max(...boxes.map(box => box.y + box.height)) - y};
}

function audit(groups: ReturnType<typeof part>[], source: Group[], name: string) {
  const identifiers = groups.flatMap(group => group.ink.map(stroke => stroke.id));
  if (new Set(identifiers).size !== identifiers.length) throw new Error(name + ': repeated ink ID');
  const problems = freeDrawingProblems(groups.map(group => ({
    id: group.id, attachesTo: group.attachesTo,
    bounds: group.ink.map(stroke => ({id: stroke.id, box: bounds(stroke)})),
  })));
  const texts = groups.flatMap(({ink}) => ink.filter(stroke => stroke.mark?.kind === 'text')
    .map(stroke => ({id: stroke.id, box: bounds(stroke),
      sentence: stroke.mark?.material ? stroke.id.slice(0, stroke.id.lastIndexOf('-')) : undefined})));
  const rims = groups.flatMap(({ink}) => ink.filter(stroke => stroke.id.endsWith('-rim') || stroke.paperFor)
    .map(stroke => ({id: stroke.id, owner: stroke.paperFor ?? stroke.id.slice(0, -4), box: bounds(stroke)})));
  for (const {id, box: a} of texts) {
    for (const {id: rim, owner, box: b} of rims) {
      const clearance = 10;
      const contained = a.x >= b.x + clearance && a.x + a.width <= b.x + b.width - clearance &&
        a.y >= b.y + clearance && a.y + a.height <= b.y + b.height - clearance;
      const outside = a.x >= b.x + b.width + clearance || b.x >= a.x + a.width + clearance ||
        a.y >= b.y + b.height + clearance || b.y >= a.y + a.height + clearance;
      if (!contained && !outside) problems.push(id + ': too close to the outline of ' + rim);
      if (contained && id !== owner && !id.startsWith(owner + '-')) {
        problems.push(id + ': inside unrelated outline ' + rim);
      }
    }
  }
  for (const [i, {id, sentence, box: a}] of texts.entries()) {
    for (const {id: other, sentence: otherSentence, box: b} of texts.slice(i + 1)) {
      if (sentence && sentence === otherSentence) continue;
      if (a.x < b.x + b.width - 2 && b.x < a.x + a.width - 2 &&
          a.y < b.y + b.height - 2 && b.y < a.y + a.height - 2) problems.push(id + ': overlaps ' + other);
    }
  }
  for (const [id,, ...marks] of source) for (const mark of marks) {
    if (mark[0] !== 'arrow' && mark[0] !== 'line' && mark[0] !== 'dashed-line') continue;
    const route = mark[1], length = getLength(route);
    if (mark[0] !== 'arrow' && (length < 42 || (route.match(/m/ig) ?? []).length !== 1)) {
      problems.push(id + ': the leader must be one continuous stroke, at least 42 px long');
    }
    for (let distance = 0; distance < length; distance += 5) {
      const point = getPointAtLength(route, distance);
      if (!point) continue;
      const hit = texts.find(({box: b}) => point.x > b.x + 1 && point.x < b.x + b.width - 1 &&
        point.y > b.y + 1 && point.y < b.y + b.height - 1);
      if (hit) { problems.push(id + ': crosses ' + hit.id); break; }
    }
  }
  if (problems.length) throw new Error(name + ': ' + problems.join('; '));
}

export function chapterDrawingParts(title: string, chapterNumber: string, heading: string, source?: Group[]) {
  if (source) {
    const groups = source.map(([id, attaches, ...marks]) =>
      part(id, attaches, ...marks.flatMap((mark, i) => makeMark(id + '-' + i, mark).map(stroke =>
        ({...stroke, item: stroke.item ?? id + '-' + i,
          ...(mark[0] === 'line' || mark[0] === 'dashed-line'
            ? {connector: true as const, connectorRoute: mark[1]} : {})})))));
    audit(groups, source, heading);
    const art = union(groups.flatMap(group => group.ink.map(bounds)));
    const center = art.x + art.width / 2;
    const titleY = art.y - 67, half = writingWidth(heading, 47) * .51;
    groups.unshift(part('section-heading', [], letter('board-heading', heading, center, titleY, 47, entityPalette.award),
      pen('board-heading-line', path('M', center - half, titleY + 34, 'Q', center,
        titleY + 41, center + half, titleY + 31), entityPalette.award, 5)));
    return groups;
  }
  return [part('chapter-title', [], ...drawTitle({id: 'title', number: chapterNumber, title, point: '', caption: '',
    narration: undefined, captionParts: undefined, documentSheet: false}, 960, 488, 1.55))];
}

export function chapterDrawing(title: string, chapterNumber: string, heading: string, source?: Group[]) {
  const strokes = chapterDrawingParts(title, chapterNumber, heading, source).flatMap(group => group.ink);
  const a = union(strokes.map(bounds));
  const unit = Math.max(a.width / 1690, a.height / 900, source ? 1 / 1.6 : 1);
  const width = 1920 * unit, height = 1080 * unit;
  const coverage = [a.width / width, a.height / height];
  if (source && Math.max(...coverage) < .7) throw new Error(heading + ': drawing uses less than 70% of both frame dimensions');
  const size = Math.min(...strokes.flatMap(stroke => stroke.mark?.textSize ? [stroke.mark.textSize / unit] : []));
  if (size < 32) throw new Error(heading + ': displayed text is only ' + size.toFixed(1) + ' px');
  const lowContrast = strokes.find(stroke => stroke.mark?.kind === 'text' &&
    boardContrast(stroke.textColor ?? boardInk, '#fffef8') < 4.5);
  if (lowContrast) throw new Error(heading + ': low contrast on ' + lowContrast.id);
  const viewBox = [a.x + (a.width - width) / 2, a.y + (a.height - height) / 2, width, height].join(' ');
  const svg = renderToStaticMarkup(<svg xmlns="http://www.w3.org/2000/svg" lang="ja" role="img" aria-label={heading}
    width={1920} height={1080} viewBox={viewBox} style={{background: '#fffef8', fontFamily: 'system-ui, sans-serif'}}>
    {strokes.map(stroke => <Fragment key={stroke.id}>{stroke.draw(1)}</Fragment>)}
  </svg>);
  return {svg, smallestText: size, coverage};
}
