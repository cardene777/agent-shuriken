import {createElement, Fragment} from 'react';
import {
  enclosure, icon, label, leftLabel, pen, portedEdge, type Mark, type Stroke,
} from '../part1/chapterCore';
import {Writing, writingWidth, type Area, type IconName} from '../kit';
import {colors} from './boardKit';
import type {BoardSlide, BoardStep} from './timeline';

export const SMALL = {x: 0, y: 0, width: 1920, height: 1080};
export const heading = (id: string, text: string): Stroke[] => [label(`${id}-text`, text, 960, 120, 68, colors.gold)];
export const bigHeading = (id: string, text: string, x: number, y: number) => label(id, text, x, y, 84, colors.gold);

export function boardHeading(id: string, text: string, x: number, y: number, size: number, color: string,
  underlineGap = 17) {
  const title = label(id, text, x, y, size, color, [], undefined, undefined, 'heading');
  const half = writingWidth(text, size) * .535;
  const baseline = y + size * .54 + underlineGap;
  const underline = pen(id + '-underline',
    `M${x - half} ${baseline}q${half / 2} -8 ${half} 0t${half} 0`, color, 6);
  return [title, {...underline, after: title.id}];
}

type Line = string | readonly [text: string, color: string, size?: number];
const boxPadding = 32;

export function boxWidth(lines: readonly string[], size: number, accessoryWidth = 0) {
  return Math.max(...lines.map(line => writingWidth(line, size))) + 2 * boxPadding + accessoryWidth;
}

export function iconBoxLayout(lines: readonly string[], x: number, size: number, iconSize: number, width?: number) {
  const textClearance = 50;
  const w = width ?? boxWidth(lines, size, iconSize + 2 * textClearance - boxPadding);
  const left = x - w / 2 + boxPadding;
  const right = x + w / 2;
  const textLeft = left + iconSize;
  return {w, iconX: left + iconSize / 2, lineX: (textLeft + right) / 2};
}

export function sourceDocumentLayout(sentence: string, x: number, size: number, iconSize: number, width: number) {
  const pad = 32;
  const iconGap = 32;
  const usableWidth = width - 2 * pad - iconSize - iconGap;
  if (usableWidth < size + 4) throw new Error('Source document has no room for a line of text');
  const segmenter = new Intl.Segmenter(undefined, {granularity: 'word'});
  const lines: string[] = [];
  let rest = sentence;
  while (writingWidth(rest, size) + 4 > usableWidth) {
    const characters = Array.from(rest);
    let fit = 0;
    while (fit < characters.length && writingWidth(characters.slice(0, fit + 1).join(''), size) + 4 <= usableWidth) fit++;
    const end = characters.slice(0, fit).join('').length;
    const preferred = [...segmenter.segment(rest)].filter(({index}) => index >= end / 2 && index <= end).at(-1)?.index;
    const cut = preferred ?? end;
    lines.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  lines.push(rest);
  return {lines, usableWidth, w: width, iconX: x - width / 2 + pad + iconSize / 2,
    lineX: x + (iconSize + iconGap) / 2};
}

export function compactGap(boxWidth: number, ratio = .42) {
  return Math.max(48, Math.min(220, boxWidth * ratio));
}

export function rowCenters(widths: readonly number[], center: number, gap = compactGap(Math.min(...widths))) {
  const rowWidth = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);
  let left = center - rowWidth / 2;
  return widths.map(width => {
    const x = left + width / 2;
    left += width + gap;
    return x;
  });
}

export function boxSeries(id: string, axis: 'row' | 'column', widths: readonly number[], center: number, gap?: number) {
  const width = Math.max(...widths);
  const positions = axis === 'row'
    ? rowCenters(widths.map(() => width), center, gap)
    : widths.map(() => center);
  return {
    width, positions,
    frame(index: number, boxId: string, y: number, h: number, color: string, parents: string[] = [], bubble = false, custom?: string) {
      const stroke = enclosure(boxId, positions[index], y, width, h, color, parents, bubble, custom);
      if (stroke.mark) stroke.mark.boxSeries = {id, axis};
      return stroke;
    },
  };
}

// Use a separate ink group so a box can be drawn before its category is spoken.
export function kindTag(id: string, box: Area, symbol: IconName, word: string, color: string, size: number,
  backingFill = '#fcfdfa'): Stroke[] {
  const iconSize = size * .56;
  const gap = size * .22;
  const inset = size * .25;
  const w = writingWidth(word, size) + iconSize + gap + inset * 2;
  const right = box.x + box.w / 2 - 24;
  const x = right - w;
  const y = box.y - box.h / 2;
  const glyph = icon(id + '-kind-icon', symbol, x + inset + iconSize / 2, y, iconSize, color, [id], id);
  const name = label(id + '-kind-word', word, right - inset - writingWidth(word, size) / 2, y,
    size, color, [id], id, undefined, 'annotation');
  glyph.mark!.kindTag = {box: id, part: 'icon'};
  name.mark!.kindTag = {box: id, part: 'word'};
  const drawIcon = glyph.draw;
  const backing = {x: x + w / 2, y, w, h: size * 1.04};
  glyph.tagBacking = backing;
  glyph.draw = progress => createElement(Fragment, null,
    createElement('rect', {x, y: y - size * .52, width: backing.w, height: backing.h, rx: inset, fill: backingFill}),
    drawIcon(progress));
  return [glyph, name];
}

// A highlighted word leaves a copy of the original ink in its sentence.
export function liftLabel(stroke: Stroke, source: Mark, color: string): Stroke {
  const mark = stroke.mark!;
  const word = mark.text!;
  const size = source.textSize!;
  const prefix = source.text!.slice(0, source.text!.indexOf(word));
  const x = source.x - writingWidth(source.text!, size) / 2
    + writingWidth(prefix, size) + writingWidth(word, size) / 2;
  const y = source.y;
  const distance = Math.hypot(mark.x - x, mark.y - y);
  return {
    ...stroke,
    writeOn: false,
    liftedFrom: source.id,
    inkLength: Math.min(980, distance * .30),
    markAt: p => p >= 1 ? mark : undefined,
    draw(p) {
      const eased = p * p * (3 - 2 * p);
      const cx = x + (mark.x - x) * eased;
      const cy = y + (mark.y - y) * eased - Math.sin(Math.PI * p) * 92;
      const fontSize = size + (mark.textSize! - size) * p;
      const width = writingWidth(word, fontSize);
      return createElement(Fragment, null, p < 1 && createElement('rect', {
        x: cx - width / 2 - 10, y: cy - fontSize / 2, width: width + 20, height: fontSize,
        rx: 12, fill: '#fffffc', stroke: color, strokeWidth: 3, opacity: Math.min(1, (1 - p) * 8),
      }), createElement(Writing, {x: cx, y: cy, size: fontSize, color, children: word}));
    },
  };
}

export function sideAttachment(stroke: Stroke): Stroke {
  if (stroke.mark) stroke.mark.sideAttachment = true;
  return stroke;
}

export function sideLabel(
  id: string, text: string, card: Area, gap: number, size: number, color: string,
) {
  const x = card.x - card.w / 2 - gap - writingWidth(text, size) / 2;
  return sideAttachment(label(id, text, x, card.y, size, color, [], undefined, undefined, 'annotation'));
}

// Register one logical row, which can be a single card or several marks side by side.
export function stackRow(column: string, strokes: Stroke[], first: string, ...rest: string[]) {
  const members = new Set([first, ...rest]);
  for (const {mark} of strokes) {
    if (mark && members.has(mark.id)) mark.stackRow = {column, row: first};
  }
  return strokes;
}

export function fitBoardCamera(marks: readonly (Area & Pick<Mark, 'sideAttachment'>)[], side = 100, inset = 88) {
  const main = marks.filter(mark => !mark.sideAttachment);
  const left = Math.min(...(main.length ? main : marks).map(mark => mark.x - mark.w / 2));
  const right = Math.max(...(main.length ? main : marks).map(mark => mark.x + mark.w / 2));
  const center = (left + right) / 2;
  const attachments = marks.filter(mark => mark.sideAttachment);
  const attachmentReach = Math.max(0, ...attachments.map(mark => Math.abs(mark.x - center) + mark.w / 2));
  const top = Math.min(...marks.map(mark => mark.y - mark.h / 2));
  const bottom = Math.max(...marks.map(mark => mark.y + mark.h / 2));
  const width = Math.max(
    (right - left) * SMALL.width / (SMALL.width - 2 * side),
    (bottom - top) * SMALL.width / (976 - 2 * inset),
    attachmentReach * SMALL.width / (SMALL.width / 2 - side),
  );
  return {x: center - width / 2, y: (top + bottom) / 2 - 488 * width / SMALL.width,
    width, height: width * SMALL.height / SMALL.width};
}

export function box(
  id: string, x: number, y: number, w: number | undefined, h: number, color: string, lines: readonly Line[],
  {size = 48, parents = [], bubble = false, gap = 1.5}: {size?: number; parents?: string[]; bubble?: boolean; gap?: number} = {},
): Stroke[] {
  const rows = lines.map(line => typeof line === 'string'
    ? {text: line, color: colors.ink as string, size} : {text: line[0], color: line[1], size: line[2] ?? size});
  const total = rows.reduce((sum, row) => sum + row.size * gap, 0);
  let top = y - total / 2;
  const width = w ?? Math.max(...rows.map(row => boxWidth([row.text], row.size)));
  return [
    enclosure(id, x, y, width, h, color, parents, bubble),
    ...rows.map((row, index) => {
      const center = top + row.size * gap / 2;
      top += row.size * gap;
      return label(`${id}-text-${index}`, row.text, x, center, row.size, row.color, [id, ...parents]);
    }),
  ];
}
export const item = (
  id: string, name: IconName, text: string, x: number, y: number, width?: number,
  color: string = colors.teal, size = 56, parents: string[] = [],
): Stroke[] => {
  const iconSize = size * 1.5;
  const {w, iconX, lineX} = iconBoxLayout([text], x, size, iconSize, width);
  return [
    enclosure(id, x, y, w, size * 2.6, color, parents),
    icon(`${id}-icon`, name, iconX, y, iconSize, color, [id, ...parents]),
    label(`${id}-text`, text, lineX, y, size, colors.ink, [id, `${id}-icon`, ...parents]),
  ];
};
export const listRow = (
  id: string, name: IconName, text: string, value: string, x: number, y: number, color: string,
): Stroke[] => [
  enclosure(id, x, y, 1000, 150, color),
  icon(`${id}-icon`, name, x - 400, y, 90, color, [id]),
  leftLabel(`${id}-text`, text, x - 330, y, 56, colors.ink, [id, `${id}-icon`]),
  label(`${id}-value`, value, x + 330, y, 56, color, [id]),
];
export const judgeRow = (
  id: string, lines: readonly Line[], name: IconName, found: string, result: string, y: number, color: string,
): Stroke[] => [
  ...box(id, 480, y, 760, 240, color, lines, {size: 50, gap: 1.75}),
  icon(`${id}-mark`, name, 1160, y - 10, 120, color),
  label(`${id}-found`, found, 1160, y + 92, 46, color, [`${id}-mark`]),
  portedEdge(`${id}-look`, id, 'right', 110 / 240, `${id}-mark`, 'left', .5, color),
  ...box(`${id}-result`, 1620, y - 10, 400, 160, color, [[result, color, 54]]),
  portedEdge(`${id}-decide`, `${id}-mark`, 'right', .5, `${id}-result`, 'left', .5, color),
];
export const barPath = (x: number, y: number, length: number) =>
  [-18, -9, 0, 9, 18].map(dy => `M${x} ${y + dy} H${x + length}`).join(' ');
export const columnPath = (x: number, top: number, bottom: number) =>
  [-30, -20, -10, 0, 10, 20, 30].map(dx => `M${x + dx} ${bottom} V${top}`).join(' ');
export const columns = (
  id: string, values: readonly {name?: string; value?: string; height: number; color: string}[],
  left: number, step: number, bottom: number,
): Stroke[] => values.flatMap(({name, value, height, color}, index) => {
  const x = left + index * step;
  return [
    pen(`${id}-${index}`, columnPath(x, bottom - height, bottom), color, 18, 1, 1.4),
    ...(value ? [label(`${id}-${index}-value`, value, x, bottom - height - 52, 48, color)] : []),
    ...(name ? [label(`${id}-${index}-name`, name, x, bottom + 58, 44, colors.ink)] : []),
  ];
});

const draw = (ids: readonly string[], seconds: number): BoardStep => ({type: 'draw', ids, seconds});
export const smallSlide = (
  id: string, caption: string, title: string, ids: readonly (readonly [readonly string[], number])[],
  {turn = false, keep = false, hold = 3}: {turn?: boolean; keep?: boolean; hold?: number} = {},
): BoardSlide => ({
  id, caption,
  steps: [
    ...(turn ? [{type: 'turn', to: SMALL, seconds: 1.4} as const] : []),
    draw([title], 1.6),
    ...ids.map(([names, seconds]) => draw(names, seconds)),
    {type: 'hold', seconds: hold},
    ...(keep ? [] : [{type: 'erase', seconds: .5} as const]),
  ],
});
export const stayWith = (
  id: string, caption: string, ids: readonly string[] = [], seconds = 4, hold = 5.5, keep = false,
): BoardSlide => ({
  id, caption,
  steps: [
    ...(ids.length ? [draw(ids, seconds)] : []), {type: 'hold', seconds: hold},
    ...(keep ? [] : [{type: 'erase', seconds: .5} as const]),
  ],
});
const view = (x: number, y: number, width: number) => ({x, y, width, height: width * 9 / 16});
export const partSlide = (
  id: string, caption: string, ids: readonly string[], seconds: number,
  part: readonly [number, number, number], link: readonly [number, number, number], linkId: string,
): BoardSlide => ({
  id, caption,
  steps: [
    {type: 'camera', to: view(...part), seconds: 1.4}, draw(ids, seconds),
    {type: 'camera', to: view(...link), seconds: 1.3}, draw([linkId], 1.8), {type: 'hold', seconds: 3},
  ],
});
export const wholeSlide = (id: string, caption: string, x: number, y: number): BoardSlide => ({
  id, caption,
  steps: [{type: 'camera', to: view(x, y, 3840), seconds: 1.8}, {type: 'hold', seconds: 5.5}],
});
