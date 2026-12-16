import {icon, label, pen, type Stroke} from '../part1/chapterCore';
import {writingWidth} from '../kit';
import type {BoardRect} from './timeline';

export type PictureInk = Stroke & {paperFor?: string; personFor?: string; toolFor?: string};
export type MethodCue = {
  page: string; line: string; source: string; phrase: string; label: string; people: string[];
  year?: number; start: number; end: number;
};

export function researcherCharacter(id: string, source: string, name: string, x: number, y: number,
  scale: number, accent: string, hair: 'arc' | 'wave' | 'round', nameSize = 45 * scale) {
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
    label(id + '-name', name, x, y + 151 * scale, nameSize, accent),
  ];
}

function paperIllustration(source: string, shortTitle: string, year: number, x: number, y: number,
  width: number, color: string) {
  const right = x + width;
  const center = x + width / 2;
  return [
    {...pen(source + '-sheet', `M${x} ${y}H${right - 33}L${right} ${y + 33}V${y + 146}H${x}Z`, color, 6), paperFor: source},
    pen(source + '-fold', `M${right - 33} ${y}V${y + 33}H${right}`, color, 5),
    label(source + '-title', shortTitle, center, y + 54, 48, color),
    pen(source + '-rule', `M${x + 38} ${y + 81}H${right - 38}`, color, 4),
    label(source + '-year', year + '年', center, y + 113, 48, color),
  ];
}

const nameSize = 48;
const nameWidth = (word: string) => Math.max(130, writingWidth(word, nameSize) + 34);
const paperWidth = (word: string) => Math.max(194, writingWidth(word, 48) + 56);

export function methodInk(cues: readonly MethodCue[], band: BoardRect): {cue: MethodCue; strokes: PictureInk[]}[] {
  const widths = cues.map(cue => cue.year
    ? cue.people.reduce((width, name) => width + nameWidth(name), 0) + paperWidth(cue.label) + 24
    : nameWidth(cue.label));
  const spacing = 64;
  const total = widths.reduce((sum, w) => sum + w, 0) + spacing * Math.max(0, cues.length - 1);
  if (total > band.width || band.height < 160) throw new Error('Method introduction illustrations do not fit their page grid');
  let x = band.x + (band.width - total) / 2;
  return cues.map((cue, index) => {
    const color = index % 2 === 0 ? '#5147ba' : '#167f8c';
    const y = band.y + 7;
    let cursor = x;
    const strokes: PictureInk[] = cue.people.flatMap((name, person) => {
      const width = nameWidth(name);
      const figure = researcherCharacter(cue.source + '-' + person, cue.source, name,
        cursor + width / 2, y + 57, .48, color, person % 2 ? 'arc' : index % 2 ? 'round' : 'wave', nameSize);
      cursor += width;
      return figure;
    });
    if (cue.year) {
      strokes.push(...paperIllustration(cue.source, cue.label, cue.year, cursor + 24, y, paperWidth(cue.label), color));
    } else {
      const center = x + widths[index] / 2;
      strokes.push({...icon(cue.source + '-tool', 'tool', center, y + 58, 92, color), toolFor: cue.source},
        label(cue.source + '-name', cue.label, center, y + 131, nameSize, color));
    }
    x += widths[index] + spacing;
    return {cue, strokes};
  });
}
