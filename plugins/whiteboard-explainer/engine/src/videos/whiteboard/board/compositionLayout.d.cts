import type config from './presentation-layout.json';

type Rect = {x: number; y: number; width: number; height: number};
type Item = Pick<Rect, 'width' | 'height'> & {id: string};
export type RelationShape = 'correspondence' | 'tree' | 'comparison' | 'flow' | 'cycle' | 'focus';
export const frame: typeof config;
export function compactGroupScale(ink: Pick<Rect, 'width' | 'height'>, art: Rect): number;
export function frameRegions(options?: {headed?: boolean; headingShift?: number}): {
  safe: Rect; heading: Rect | null; art: Rect; caption: Rect;
};
export function layoutView(shape: RelationShape, rows: Item[][], art: Rect, options?: {
  minScale?: number; compound?: Rect & {id: string}; alignment?: number[];
}): {x: number; y: number; scale: number; items: (Rect & {id: string;
  ports: Record<'top' | 'bottom' | 'left' | 'right', {x: number; y: number}>})[]};
