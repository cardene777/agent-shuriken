export const boardFont: {
  family: string;
  asset: string;
  weight: number;
  sizeScale: number;
  minimumContrast: number;
  darkestBoard: string;
};
export function boardContrast(foreground: string, background: string): number;
export function boardTextInk(fill?: string): string;
