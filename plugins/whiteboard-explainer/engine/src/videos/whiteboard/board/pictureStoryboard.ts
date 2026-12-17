import {icon, label, pen, type Stroke} from '../part1/chapterCore';
import {writingWidth} from '../kit';
import {inkBounds} from './boardInk';
import {pageSize, videoFrame} from './pageFrame';
import type {ReviewPage} from './pageLayout';
import {sourceCamera} from './sourcePages';
import type {BoardRect} from './timeline';

export type PictureInk = Stroke & {paperFor?: string; personFor?: string; toolFor?: string};
export type MethodCue = {
  page: string; line: string; source: string; phrase: string; label: string; people: string[];
  year?: number; start: number; end: number; caption: string;
};

export function researcherCharacter(id: string, source: string, name: string, x: number, y: number,
  scale: number, accent: string, hair: 'arc' | 'wave' | 'round' | 'side', nameSize = 45 * scale) {
  const point = (a: number, b: number) => `${x + a * scale} ${y + b * scale}`;
  const hairline = {
    arc: `M${point(-69,-49)} Q${point(-30,-119)} ${point(70,-59)} Q${point(20,-50)} ${point(-5,-73)} Q${point(-35,-43)} ${point(-69,-49)}`,
    wave: `M${point(-69,-49)} Q${point(-60,-118)} ${point(-5,-83)} Q${point(45,-123)} ${point(70,-49)} Q${point(20,-72)} ${point(-69,-49)}`,
    side: `M${point(-69,-49)} Q${point(-53,-108)} ${point(9,-85)} Q${point(58,-109)} ${point(70,-49)} Q${point(23,-55)} ${point(5,-73)} Q${point(-21,-48)} ${point(-69,-49)}`,
    round: `M${point(-69,-49)} C${point(-88,-115)} ${point(69,-124)} ${point(70,-49)} Q${point(-13,-78)} ${point(-69,-49)}`,
  }[hair];
  return [
    {...pen(id + '-head', `M${point(-68,-48)} C${point(-77,75)} ${point(77,75)} ${point(70,-49)}`, accent, 7 * scale), personFor: source},
    pen(id + '-hair', hairline, accent, 7 * scale),
    pen(id + '-shoulders', `M${point(-105,110)} Q${point(-95,62)} ${point(-40,54)} Q${point(0,83)} ${point(40,54)} Q${point(95,62)} ${point(105,110)}`, accent, 7 * scale),
    pen(id + '-eyes', `M${point(-25,-12)} h${4 * scale} M${point(22,-12)} h${4 * scale}`, accent, 9 * scale),
    pen(id + '-mouth', `M${point(-13,19)} Q${point(0,29)} ${point(13,19)}`, accent, 5 * scale),
    label(id + '-name', name, x, y + 110 * scale + nameSize * .76, nameSize, accent),
  ];
}

export function researcherWithPaper(source: string, names: readonly string[], title: string, year: number,
  x: number, y: number, color: string, accent: string, leadHair: 'arc' | 'wave' | 'round',
  gesture: 'point' | 'hold' | 'present'): PictureInk[] {
  const spacing = 310;
  const speaker = x + (names.length - 1) * spacing;
  const paperX = speaker + 176;
  const paperY = y - 150;
  const right = paperX + 265;
  const reach = gesture === 'hold'
    ? `M${speaker + 91} ${y + 82} q42 38 84 14 l12 -10 m-14 11 13 3`
    : gesture === 'present'
      ? `M${speaker + 91} ${y + 75} q44 10 72 -17 l13 -4 m-13 4 8 9`
      : `M${speaker + 87} ${y + 74} Q${speaker + 122} ${y + 80} ${paperX - 33} ${y + 22} l29 -12 m-22 9 l7 9`;
  return [
    ...names.flatMap((name, i) => researcherCharacter(source + '-' + i, source, name,
      x + i * spacing, y, 1.14, color, i ? 'round' : leadHair, 46)),
    // The last speaker gestures toward the sheet while the group stays together.
    ...(names.length > 1 ? [pen(source + '-raised-hand',
      `M${x - 89} ${y + 81} Q${x - 136} ${y + 75} ${x - 148} ${y + 16} l-7 -15 m4 11 -14 -9`, color, 7)] : []),
    pen(source + '-gesture', reach, color, 8),
    {...pen(source + '-sheet', `M${paperX} ${paperY} H${right - 46} L${right} ${paperY + 46} V${y + 103} H${paperX} Z`, color, 8), paperFor: source},
    pen(source + '-fold', `M${right - 46} ${paperY} v46 h46`, color, 5),
    label(source + '-title', title, paperX + 132, y - 48, 49, accent),
    label(source + '-year', year + '年', paperX + 132, y + 35, 47, color),
  ];
}

function paperIllustration(source: string, shortTitle: string, year: number, x: number, y: number,
  width: number, color: string) {
  const right = x + width;
  const center = x + width / 2;
  return [
    {...pen(source + '-sheet', `M${x} ${y}H${right - 72}L${right} ${y + 72}V${y + 390}H${x}Z`, color, 8), paperFor: source},
    pen(source + '-fold', `M${right - 72} ${y}V${y + 72}H${right}`, color, 6),
    label(source + '-title', shortTitle, center, y + 161, 82, color),
    pen(source + '-rule', `M${x + 65} ${y + 226}H${right - 65}`, color, 5),
    label(source + '-year', year + '年', center, y + 306, 76, color),
  ];
}

export type PeopleLook = {cues: MethodCue[]; rows: string[][]; heading: string; arrowLabel: string};

export const peopleId = (page: string) => page + '-people';
export const peoplePageIds = (look: PeopleLook) => [...new Set(look.cues.map(({page}) => page))];

export function peopleFrames(pages: readonly ReviewPage[], look: PeopleLook) {
  const introductions = peoplePageIds(look);
  const ids = [...pages.map(({id}) => id), ...introductions.map(peopleId)];
  const cells = look.rows.flat();
  if (cells.length !== ids.length || new Set(cells).size !== cells.length || !ids.every(id => cells.includes(id))) {
    throw new Error('Assign each teaching and people page to exactly one frame');
  }
  const size = pageSize(1540 / videoFrame.height);
  const stepX = size.width + 380;
  const frames = new Map(look.rows.flatMap((row, y) => row.map((id, x): [string, BoardRect] => [
    id, {x: 80 + stepX * x, y: 38 + (size.height + 210) * y, ...size},
  ])));
  for (const page of introductions) {
    const method = frames.get(page);
    const people = frames.get(peopleId(page))!;
    if (!method || method.y !== people.y || Math.abs(Math.abs(method.x - people.x) - stepX) > .01) {
      throw new Error(page + ': place the people page directly beside its method');
    }
  }
  return frames;
}

export function planPeopleCamera(frames: ReadonlyMap<string, BoardRect>, page: string) {
  return {from: sourceCamera(frames, [page]), to: sourceCamera(frames, [page, peopleId(page)])};
}

export function methodInk(cues: readonly MethodCue[], frame: BoardRect): {cue: MethodCue; strokes: PictureInk[]}[] {
  if (!cues.length || cues.length > 2 || frame.height < 1300) throw new Error('A people page needs one or two illustration rows');
  return cues.map((cue, index) => {
    const color = index % 2 === 0 ? '#5147ba' : '#167f8c';
    const y = frame.y + (cues.length === 1 ? 780 : 470 + 650 * index);
    const nameSize = cue.people.length > 1 ? 68 : 88;
    const scale = cue.people.length > 1 ? 1.02 : 1.17;
    const spacing = cue.people.length > 1 ? 80 : 144;
    const strokes: PictureInk[] = [];
    if (cue.year) {
      const columns = cue.people.map(name => Math.max(290, writingWidth(name, nameSize) + 28));
      const paper = Math.max(440, writingWidth(cue.label, 82) + 112);
      const width = columns.reduce((sum, value) => sum + value, paper) + spacing * columns.length;
      let x = frame.x + (frame.width - width) / 2;
      for (const [person, name] of cue.people.entries()) {
        strokes.push(...researcherCharacter(cue.source + '-' + person, cue.source, name,
          x + columns[person] / 2, y, scale, color, person % 2 ? 'arc' : index % 2 ? 'round' : 'wave', nameSize));
        x += columns[person] + spacing;
      }
      strokes.push(...paperIllustration(cue.source, cue.label, cue.year, x, y - 195, paper, color));
    } else {
      const x = frame.x + frame.width / 2;
      strokes.push({...icon(cue.source + '-tool', 'tool', x, y - 50, 304, color), toolFor: cue.source},
        label(cue.source + '-name', cue.label, x, y + 165, nameSize, color));
    }
    for (const stroke of strokes) {
      const box = inkBounds(stroke);
      if (box && (box.x < frame.x + 46 || box.x + box.width > frame.x + frame.width - 46 ||
          box.y < frame.y + 124 || box.y + box.height > frame.y + frame.height - 44)) {
        throw new Error(cue.source + ': illustrations or labels exceed the people page grid');
      }
    }
    const bounds = (id: string) => inkBounds(strokes.find(stroke => stroke.id === id)!)!;
    if (cue.year) {
      const paper = bounds(cue.source + '-sheet');
      const fold = bounds(cue.source + '-fold');
      for (const suffix of ['-title', '-year']) {
        const text = bounds(cue.source + suffix);
        if (text.x < paper.x + 18 || text.x + text.width > paper.x + paper.width - 18 ||
            text.y < fold.y + fold.height + 12 || text.y + text.height > paper.y + paper.height - 18) {
          throw new Error(cue.source + ': paper text touches its border or fold');
        }
      }
      for (const [i] of cue.people.entries()) {
        const shoulders = bounds(cue.source + '-' + i + '-shoulders');
        const name = bounds(cue.source + '-' + i + '-name');
        if (name.y < shoulders.y + shoulders.height + 8) throw new Error(cue.source + ': name touches the researcher');
      }
    }
    return {cue, strokes};
  });
}
