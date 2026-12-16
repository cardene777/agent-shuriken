import type {Point} from '../kit';
export function eraseEvents(views: readonly {id: string; end: number; rest: number}[], fps: number):
  {id: string; start: number; end: number; sample: number}[];
export function penPathProblems(samples: readonly Point[], reference: readonly Point[]):
  {frame: number; reason: string; turn?: number; sourceTurn?: number}[];
export function eraserPixels(data: Uint8Array): number;
