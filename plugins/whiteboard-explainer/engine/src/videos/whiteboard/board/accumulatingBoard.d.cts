type Point = {x: number; y: number};
export type Camera = Point & {width: number; height: number};
type BoardCue = {
  id: string; text: string; area: string; mode: string; add: string[];
  focus?: Point; reuse?: string[]; erase?: string[]; compare?: string[]; evidence?: string; extent?: Camera;
};
type BoardStop<T extends BoardCue> = T & {camera: Camera; before: string[]; active: string[]};

export type PreviewFrame = {i: number; camera: Camera; progress: number; moving?: boolean; erase?: number};

export function planBoard<T extends BoardCue>(
  areas: Record<string, Point>, ink: Record<string, {anchor: Point; discardable?: boolean; frame?: boolean}>,
  cues: T[],
): BoardStop<T>[];

export function previewFrames<T extends BoardCue>(
  stops: BoardStop<T>[], penFrames: (stop: BoardStop<T>, width: number) => number, limit: number,
): PreviewFrame[];
