export type DrawingTool = 'fine-ink' | 'highlighter' | 'red-pen';
export type DrawingKind = 'ink' | 'reference' | 'judgment';
type Bounds = {x: number; y: number; width: number; height: number};
export const kinds: Record<DrawingKind, DrawingTool>;
export const highlighter: {color: string; opacity: number; height: number};
export function markerBand(target: Bounds): Bounds;
export function markerPlacementProblems(mark: Bounds, target: Bounds | undefined, otherText: Bounds[],
  routePoints: {x: number; y: number}[]): string[];
export function markerContrast(ink: string, paper?: string): number;
export function toolProblems(mark: {kind: DrawingKind; tool: DrawingTool; mark?: Bounds; target?: Bounds;
  textColor?: string; scale?: number}): string[];
