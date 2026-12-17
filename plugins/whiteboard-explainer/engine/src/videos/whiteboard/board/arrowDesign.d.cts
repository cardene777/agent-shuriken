type Point = {x: number; y: number};
export type ArrowBox = Point & {id: string; w: number; h: number};
export type ArrowRoute = {
  id: string; width: number; length: number; kind: string; source?: string; target?: string;
  samples: Point[]; wings: Point[];
};
export const arrowWidth: number;
export const targetGap: number;
export function arrowWings(tip: Point, tangent: Point, width?: number): Point[];
export function arrowDesignProblems(routes: ArrowRoute[], boxes: ArrowBox[], labels: ArrowBox[], junctions?: Point[]): string[];
