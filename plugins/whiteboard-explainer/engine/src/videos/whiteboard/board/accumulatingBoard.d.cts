type Point = {x: number; y: number};
export type Camera = Point & {width: number; height: number};
type BoardCue = {
  id: string; text: string; area: string; mode: string; add: string[];
  duringPan?: string[]; focus?: Point; reuse?: string[]; erase?: string[]; compare?: string[]; evidence?: string; extent?: Camera;
};
type BoardStop<T extends BoardCue> = T & {camera: Camera; before: string[]; active: string[]};

export type PreviewFrame = {i: number; camera: Camera; progress: number; moving?: boolean; transition?: number; erase?: number; sourceWipe?: boolean; readingFrame?: number};

export function planBoard<T extends BoardCue>(
  areas: Record<string, Point>, ink: Record<string, {anchor: Point; discardable?: boolean; frame?: boolean; arrow?: {kind: string}; requires?: string[]}>,
  cues: T[],
): BoardStop<T>[];

export function previewFrames<T extends BoardCue>(
  stops: BoardStop<T>[], penFrames: (stop: BoardStop<T>, width: number) => number, limit: number, cueFrames?: Record<string, number>,
): PreviewFrame[];

export type Relation = 'relation' | 'table' | 'flow' | 'branching' | 'repetition' | 'merging' | 'continuation';
export type ArrowKind = 'curve' | 'elbow' | 'fan' | 'return' | 'converge' | 'sweep';
export type ArrowProof = {shaft: string; relation: Relation; kind: ArrowKind; style: string; sourceGap: number; targetGap: number;
  head: {tip: Point; left: Point; right: Point}};
export const relationArrows: Record<Relation, ArrowKind>;
export function relationPath(kind: ArrowKind, from: Point, to: Point): string;
export function eraserForFrame(stop: {erase?: string[]}, frame: PreviewFrame, ink: Record<string, {bounds?: Camera}>):
  {asset: string; area: Point & {w: number; h: number}} | null;

export function narratedPreview(cues: {id: string; start: number; end: number}[], fps: number, ids: string[], targetFps: number):
  Record<string, number>;

export function readingAreas(names: readonly string[], columns: number, gutter?: Point): Record<string, Point>;
export function boardLayoutProblems(areas: Record<string, Point>, order: readonly string[],
  ink: Record<string, {anchor: Point; area?: string; role?: string; bounds?: Camera}>, cues: BoardCue[], titleCenter?: number): string[];
export function drawingClearanceProblems(
  ink: Record<string, {bounds?: Camera; text: {bounds: Camera}[]}>,
  active: string[],
  groups: {labels: string[]; drawings: string[]}[],
): {ids: string[]; clearance: string; gap: number; required: number}[];
export function boxSpacingProblems(
  ink: Record<string, {bounds?: Camera}>,
  active: string[],
  groups: string[][],
): {ids: string[]; gap: number; required: number}[];
export function labelSpacingProblems(
  ink: Record<string, {text: {text: string; bounds: Camera}[]}>, active: string[], groups: string[][],
): {labels: string[]; ids: string[]; gap: number; required: number}[];

export function readingHeadingY(anchor: number, bounds: Camera[], camera: Camera, titleGap?: number): number;
