import {writingWidth, type Point} from '../kit';
import {label} from '../part1/chapterCore';
import {teachingArrow} from './teachingParts';
import {gridPage, type ReviewPage} from './pageLayout';
import type {BoardRect} from './timeline';

export type PageRelation = {from: string; to: string; label: string; line: string; phrase: string};
type Segment = readonly [Point, Point];
const textSize = 53;
const mid = (a: number, b: number) => (a + b) / 2;
const right = (r: BoardRect) => r.x + r.width;
const bottom = (r: BoardRect) => r.y + r.height;

function route(from: BoardRect, to: BoardRect): Point[] {
  if (from.y === to.y) {
    const y = from.y + from.height / 2;
    return from.x < to.x ? [{x: right(from), y}, {x: to.x, y}] : [{x: from.x, y}, {x: right(to), y}];
  }
  const down = from.y < to.y;
  const startY = down ? bottom(from) : from.y;
  const endY = down ? to.y : bottom(to);
  const railY = mid(startY, endY) + 16;
  const [startX, endX] = from.x === to.x ? [from.x + 640, to.x + 1000]
    : from.x < to.x ? [right(from) - 146, to.x + 146] : [from.x + 146, right(to) - 146];
  return [{x: startX, y: startY}, {x: startX, y: railY}, {x: endX, y: railY}, {x: endX, y: endY}];
}

function intersects([a, b]: Segment, [c, d]: Segment) {
  // Routes use only horizontal and vertical segments, so their bounds are exact.
  return Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x)) <= Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) &&
    Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y)) <= Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y));
}

function cutsInterior([a, b]: Segment, r: BoardRect) {
  return Math.max(a.x, b.x) > r.x && Math.min(a.x, b.x) < right(r) &&
    Math.max(a.y, b.y) > r.y && Math.min(a.y, b.y) < bottom(r);
}

const touches = ({x, y}: Point, r: BoardRect) =>
  ((x === r.x || x === right(r)) && y > r.y && y < bottom(r)) ||
  ((y === r.y || y === bottom(r)) && x > r.x && x < right(r));

export function planPageRelations(pages: readonly ReviewPage[], relations: readonly PageRelation[],
  narration: ReadonlyMap<string, string>,
  frames: ReadonlyMap<string, BoardRect> = new Map(pages.map(({id}, index) => [id, gridPage(index, 'connected')]))) {
  const laid: Segment[] = [];
  const labels: BoardRect[] = [];
  return relations.map(relation => {
    const {from, to, line, phrase, label: word} = relation;
    if (!word?.trim() || !phrase?.trim() || !narration.get(line)?.includes(phrase)) {
      throw new Error('A page relation needs a label and a phrase from its narration line');
    }
    const source = frames.get(from);
    const target = frames.get(to);
    if (!source || !target || from === to) throw new Error('A page relation must connect two different frames');
    const points = route(source, target);
    const segments = points.slice(1).map((point, i): Segment => [points[i], point]);
    if (!touches(points[0], source) || !touches(points.at(-1)!, target) ||
        segments.some(segment => [...frames.values()].some(frame => cutsInterior(segment, frame)))) {
      throw new Error('A page relation must meet the outside edges of its frames');
    }
    if (segments.some(a => laid.some(b => intersects(a, b)))) throw new Error('Page relations cross');
    const [start, end] = segments.find(([a, b]) => a.y === b.y)!;
    const width = writingWidth(word, textSize) + 8;
    const height = textSize * 1.08;
    const x = mid(start.x, end.x);
    const y = start.y - height / 2 - 16;
    const bounds = {x: x - width / 2, y: y - height / 2, width, height};
    const rules = [...laid, ...segments];
    if (width + 24 > Math.abs(end.x - start.x) ||
        rules.some(segment => cutsInterior(segment, bounds)) ||
        segments.some(segment => labels.some(box => cutsInterior(segment, box))) ||
        [...frames.values(), ...labels].some(box =>
          bounds.x < right(box) && right(bounds) > box.x && bounds.y < bottom(box) && bottom(bounds) > box.y)) {
      throw new Error('A page relation label needs clear space above its arrow');
    }
    laid.push(...segments);
    labels.push(bounds);
    const id = from + '-to-' + to;
    const path = points.map((point, i) => `${i ? 'L' : 'M'}${point.x} ${point.y}`).join(' ');
    const strokes = [teachingArrow(id, path, '#356d71', [from, to]), label(id + '-label', word, x, y, textSize, '#294e52')];
    return {...relation, strokes};
  });
}
