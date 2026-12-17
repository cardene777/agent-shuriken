type Ink = {left: number; right: number; ascent: number; descent: number};
export const captionRegion: {x: number; y: number; width: number; height: number};
export const maxLineWidth: number;
export function captionLayout(text: string, measure: (line: string) => Ink): typeof captionRegion & {
  lines: (Ink & {text: string; scale: number; width: number})[];
};
