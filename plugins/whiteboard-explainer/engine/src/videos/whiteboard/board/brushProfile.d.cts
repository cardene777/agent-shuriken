type Point = {x: number; y: number};
type Sample = {normal: number; width: number; distance: number};
type Statistic = 'deviationPer100' | 'widthVariance';
export function brushSides(points: Point[], width: number, phase?: number): Point[][];
export function brushSeries(points: Point[], sides: Point[][]): Sample[];
export function brushStatistics(series: Sample[], start?: number, count?: number): Record<Statistic, number>;
export function compareBrush(series: Sample[], boxes: Sample[][]): {
  measurement: Record<Statistic, number>;
  range: Record<Statistic, [number, number]>;
  problems: string[];
};
