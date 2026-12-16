import {enclosure, icon, label, pen, type Stroke} from '../part1/chapterCore';
import type {IconName} from '../kit';

export type PictureInk = Stroke & {paperFor?: string; personFor?: string; toolFor?: string};
export type PictureBeat = {id: string; lines: string[]; ink: PictureInk[]; sentence?: true};
export type PicturePlan = {beats: PictureBeat[]; whole: string[]};

export function researcherCharacter(id: string, source: string, name: string, x: number, y: number,
  scale: number, accent: string, hair: 'arc' | 'wave' | 'round') {
  const point = (a: number, b: number) => `${x + a * scale} ${y + b * scale}`;
  const hairline = {
    arc: `M${point(-69,-49)} Q${point(-30,-119)} ${point(70,-59)} Q${point(20,-50)} ${point(-5,-73)} Q${point(-35,-43)} ${point(-69,-49)}`,
    wave: `M${point(-69,-49)} Q${point(-60,-118)} ${point(-5,-83)} Q${point(45,-123)} ${point(70,-49)} Q${point(20,-72)} ${point(-69,-49)}`,
    round: `M${point(-69,-49)} C${point(-88,-115)} ${point(69,-124)} ${point(70,-49)} Q${point(-13,-78)} ${point(-69,-49)}`,
  }[hair];
  return [
    {...pen(id + '-head', `M${point(-68,-48)} C${point(-77,75)} ${point(77,75)} ${point(70,-49)}`, accent, 7 * scale), personFor: source},
    pen(id + '-hair', hairline, accent, 7 * scale),
    pen(id + '-shoulders', `M${point(-105,110)} Q${point(-95,62)} ${point(-40,54)} Q${point(0,83)} ${point(40,54)} Q${point(95,62)} ${point(105,110)}`, accent, 7 * scale),
    pen(id + '-eyes', `M${point(-25,-12)} h${4 * scale} M${point(22,-12)} h${4 * scale}`, accent, 9 * scale),
    pen(id + '-mouth', `M${point(-13,19)} Q${point(0,29)} ${point(13,19)}`, accent, 5 * scale),
    label(id + '-name', name, x, y + 151 * scale, 45 * scale, accent),
  ];
}

export function paperIllustration(id: string, source: string, shortTitle: string, year: number, x: number, y: number,
  scale: number, color: string) {
  const p = (a: number, b: number) => `${x + a * scale} ${y + b * scale}`;
  return [
    {...pen(id + '-sheet', `M${p(-132,-143)} H${x+65*scale} L${p(132,-76)} V${y+143*scale} H${x-132*scale} Z`, color, 7 * scale), paperFor: source},
    pen(id + '-fold', `M${p(65,-143)} V${y-76*scale} H${x+132*scale}`, color, 6 * scale),
    pen(id + '-lines', `M${p(-88,21)} h${176*scale} M${p(-88,57)} h${176*scale} M${p(-88,93)} h${122*scale}`, color, 6 * scale),
    label(id + '-title', shortTitle, x, y - 47 * scale, 40 * scale, color),
    label(id + '-year', year + '年', x, y + 182 * scale, 42 * scale, color),
  ];
}

export function picturedItem(id: string, symbol: IconName, x: number, y: number, size: number,
  color: string, word?: string, frame = false): PictureInk[] {
  return [
    ...frame ? [enclosure(id + '-frame', x, y, size * 1.48, size * 1.67, color)] : [],
    icon(id, symbol, x, y - (word ? size * .16 : 0), size, color),
    ...word ? [label(id + '-label', word, x, y + size * .68, 48, color)] : [],
  ];
}
