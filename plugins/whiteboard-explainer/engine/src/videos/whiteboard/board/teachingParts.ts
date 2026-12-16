import {getLength, getPointAtLength} from '@remotion/paths';
import {box, boxSeries, boardHeading, kindTag, liftLabel, rowCenters, sourceDocumentLayout} from './boardParts';
import {colors} from './boardKit';
import {enclosure, icon, label, pen, portedEdge, type Mark, type Stroke} from '../part1/chapterCore';
import {writingWidth, type IconName, type Point} from '../kit';
import type {CameraRect} from './timeline';
import {entityPalette} from './entityPalette';

const body = 56;
const heading = 75;
const annotation = 49;
export const teachingColors: {violet: string; people: string; document: string} = {
  violet: entityPalette.award, people: entityPalette.person, document: entityPalette.thing,
};

export function teachingHeading(id: string, text: string, at: Point, color = teachingColors.violet) {
  return boardHeading(id, text, at.x, at.y, heading, color);
}

export function sourceDocumentPage(id: string, title: string, sentences: readonly string[], at: Point,
  headingColor = teachingColors.violet, documentColor = teachingColors.document, firstNumber = 1,
  placement: {first: number; spacing: number; width?: number; textSize?: number} = {first: 285, spacing: 225},
) {
  const width = placement.width ?? 1584;
  const textSize = placement.textSize ?? body;
  const iconSize = 62;
  const lineGap = 72;
  const titleInk = teachingHeading(id, title, at, headingColor);
  const series = boxSeries('chapter-documents', 'column', [width], at.x);
  const documents = sentences.map((sentence, i) => {
    const documentId = 'read-document-' + (i + firstNumber);
    const y = at.y + placement.first + i * placement.spacing;
    const {lines, iconX, lineX} = sourceDocumentLayout(sentence, at.x, textSize, iconSize, width);
    const frame = series.frame(0, documentId, y, 124 + (lines.length - 1) * lineGap, documentColor);
    frame.mark!.sourceCard = true;
    const paper = icon(documentId + '-paper', 'paper', iconX, y, iconSize, documentColor, [documentId]);
    const words = lines.map((text, row) => {
      const stroke = label(documentId + '-line-' + row, text, lineX,
        y + (row - (lines.length - 1) / 2) * lineGap, textSize, colors.ink, [documentId]);
      stroke.mark!.material = true;
      return stroke;
    });
    return {outline: [frame, paper], words, y};
  });
  return {title: titleInk, documents};
}

const sizes = {person: 564, award: 536, subject: 306, place: 378, thing: 390, year: 240};
type BoxSize = keyof typeof sizes;
type Kind = {symbol: IconName; word: string};
export function graphBoxSize(type: BoxSize) {
  return sizes[type];
}

export function graphBox(id: string, at: Point, type: BoxSize, color: string, kind: Kind,
  text: string, options: {alias?: string; source?: Mark; includeTag?: boolean; column?: string} = {}) {
  const {x, y} = at;
  const frame = enclosure(id, x, y, sizes[type], options.alias ? 204 : 142, color);
  frame.mark!.kindBox = true;
  if (options.column) frame.mark!.boxSeries = {id: options.column, axis: 'column'};
  const name = label(id + '-name', text, x, y + (options.alias ? 36 : 0), body, color, [id]);
  name.mark!.nameOf = id;
  const names = options.alias ? [label(id + '-alias', options.alias, x, y - 36, body, color, [id]), name]
    : [options.source ? liftLabel(name, options.source, color) : name];
  for (const stroke of names) stroke.mark!.nameOf = id;
  const tag = kindTag(id, frame.mark!, kind.symbol, kind.word, color, annotation);
  return {frame, names, tag, ink: [frame, ...names, ...(options.includeTag ? tag : [])]};
}

export function graphArrow(id: string, source: Mark, target: Mark, word: string, color: string,
  options: {labelAt?: Point; spokenAs?: string} = {}) {
  const start = target.y === source.y ? .5 : target.y < source.y ? .17 : .92;
  const edge = portedEdge(id, source.id, 'right', start, target.id, 'left', .5, color);
  const x = options.labelAt?.x ?? (source.x + source.w / 2 + (target.x - target.w / 2)) / 2 + 15;
  const width = writingWidth(word, annotation) + 4;
  const gap = 18;
  const above = Math.min(...edge.route!.arrow.centerline.filter(point => Math.abs(point.x - x) <= width / 2 + 4)
    .map(point => point.y));
  const wordInk = label(id + '-relation', word, x, above - annotation * 1.08 / 2 - gap,
    annotation, color, [], undefined, undefined, 'annotation');
  wordInk.mark!.routeLabel = {routeId: id, axis: 'horizontal', lineGap: gap, abovePath: true};
  if (options.spokenAs) wordInk.mark!.spokenAs = options.spokenAs;
  return [edge, wordInk];
}

export function jobLabel(id: string, index: number, word: string, spokenAs: string, at: Point): Stroke[] {
  const text = label(id, word, at.x, at.y, body, teachingColors.violet);
  const number = label(id + '-number', String(index), at.x - text.mark!.w / 2 - 70, at.y, body, teachingColors.violet);
  text.mark!.spokenAs = spokenAs;
  return [number, text];
}

export const phraseSlot = {
  person: {type: 'person', symbol: 'person', word: '\u4eba', color: teachingColors.people},
  place: {type: 'place', symbol: 'globe', word: '\u5834\u6240', color: colors.teal},
  thing: {type: 'thing', symbol: 'topic', word: '\u7269', color: teachingColors.document},
  subject: {type: 'subject', symbol: 'topic', word: '\u7269', color: teachingColors.document},
  year: {type: 'year', symbol: 'calendar', word: '\u5e74', color: teachingColors.violet},
  award: {type: 'award', symbol: 'trophy', word: '\u7269', color: teachingColors.violet},
} as const satisfies Record<string, {type: BoxSize; symbol: IconName; word: string; color: string}>;

export type PhraseSlot = typeof phraseSlot[keyof typeof phraseSlot];
export function phraseRow(id: string, parts: readonly (string | PhraseSlot)[], at: Point,
  style: 'normal' | 'incorrect' = 'normal') {
  const widths = parts.map(part => typeof part === 'string' ? writingWidth(part, body) + 4 : sizes[part.type]);
  const centers = rowCenters(widths, at.x, 15);
  const slots: Stroke[] = [];
  const ink = parts.flatMap((part, i) => {
    const x = centers[i];
    const y = at.y;
    const color = style === 'incorrect' ? colors.vermilion
      : typeof part === 'string' ? teachingColors.violet : part.color;
    if (typeof part === 'string') return [label(id + '-fixed-' + i, part, x, y, body, color, [], id)];
    const frame = enclosure(id + '-slot-' + slots.length, x, y, sizes[part.type], 142, color);
    slots.push(frame);
    return [frame, ...kindTag(frame.id, frame.mark!, part.symbol, part.word, color, annotation)];
  });
  for (const stroke of ink) stroke.mark!.group = id;
  return {slots, ink};
}

export function liftedWord(id: string, word: string, slot: Mark, source: Mark, color = colors.ink) {
  const stroke = label(id, word, slot.x, slot.y, body, color, [slot.id], slot.group);
  return liftLabel(stroke, source, color);
}

export function teachingLabel(id: string, word: string, at: Point, color: string, parents?: string[]) {
  return label(id, word, at.x, at.y, body, color, parents);
}

export function teachingCard(id: string, lines: readonly string[], at: Point, color: string) {
  return box(id, at.x, at.y, undefined, lines.length === 1 ? 116 : 176, color, lines, {size: body, gap: 1.16});
}

export function teachingArrow(id: string, shaft: string, color: string, endpoints: readonly [string, string]) {
  const length = getLength(shaft);
  const tip = getPointAtLength(shaft, length);
  const trail = getPointAtLength(shaft, length - 18);
  if (!tip || !trail) throw new Error('Invalid arrow shaft: ' + id);
  const angle = Math.atan2(tip.y - trail.y, tip.x - trail.x);
  const wing = (offset: number) => ({
    x: tip.x - 31 * Math.cos(angle + offset), y: tip.y - 31 * Math.sin(angle + offset),
  });
  const a = wing(-.45);
  const b = wing(.45);
  return {...pen(id, `${shaft} L${a.x} ${a.y} L${tip.x} ${tip.y} L${b.x} ${b.y}`, color),
    arrowTargets: endpoints, arrowShaft: shaft};
}

export const pageCell = (col: number, row: number): CameraRect =>
  ({x: col * 1920, y: row * 1080, width: 1920, height: 1080});
export const closeView = ({x, y}: Point): CameraRect => ({x, y, width: 2240, height: 1260});
export const pageView = (cell: CameraRect): CameraRect => closeView({x: cell.x - 160, y: cell.y - 45});
export const sheetView = ({x, y}: Point): CameraRect => ({x, y, width: 3840, height: 2160});
