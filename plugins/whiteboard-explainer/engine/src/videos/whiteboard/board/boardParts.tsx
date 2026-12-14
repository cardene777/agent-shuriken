import {
  enclosure, icon, label, leftLabel, pen, portedEdge, type Stroke,
} from '../part1/chapterCore';
import type {IconName} from '../kit';
import {colors} from './boardKit';
import type {BoardSlide, BoardStep} from './timeline';

export const SMALL = {x: 0, y: 0, width: 1920, height: 1080};
export const heading = (id: string, text: string): Stroke[] => [label(`${id}-text`, text, 960, 120, 68, colors.gold)];
export const bigHeading = (id: string, text: string, x: number, y: number) => label(id, text, x, y, 84, colors.gold);

type Line = string | readonly [text: string, color: string, size?: number];
export function box(
  id: string, x: number, y: number, w: number, h: number, color: string, lines: readonly Line[],
  {size = 48, parents = [], bubble = false, gap = 1.5}: {size?: number; parents?: string[]; bubble?: boolean; gap?: number} = {},
): Stroke[] {
  const rows = lines.map(line => typeof line === 'string'
    ? {text: line, color: colors.ink as string, size} : {text: line[0], color: line[1], size: line[2] ?? size});
  const total = rows.reduce((sum, row) => sum + row.size * gap, 0);
  let top = y - total / 2;
  return [
    enclosure(id, x, y, w, h, color, parents, bubble),
    ...rows.map((row, index) => {
      const center = top + row.size * gap / 2;
      top += row.size * gap;
      return label(`${id}-text-${index}`, row.text, x, center, row.size, row.color, [id, ...parents]);
    }),
  ];
}
export const item = (
  id: string, name: IconName, text: string, x: number, y: number, w: number,
  color: string = colors.teal, size = 56, parents: string[] = [],
): Stroke[] => [
  enclosure(id, x, y, w, size * 2.6, color, parents),
  icon(`${id}-icon`, name, x - w / 2 + size * 1.4, y, size * 1.5, color, [id, ...parents]),
  label(`${id}-text`, text, x + size * .9, y, size, colors.ink, [id, `${id}-icon`, ...parents]),
];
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
    ...(keep ? [] : [{type: 'erase', seconds: 2.8} as const]),
  ],
});
export const stayWith = (
  id: string, caption: string, ids: readonly string[] = [], seconds = 4, hold = 5.5, keep = false,
): BoardSlide => ({
  id, caption,
  steps: [
    ...(ids.length ? [draw(ids, seconds)] : []), {type: 'hold', seconds: hold},
    ...(keep ? [] : [{type: 'erase', seconds: 2.8} as const]),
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
