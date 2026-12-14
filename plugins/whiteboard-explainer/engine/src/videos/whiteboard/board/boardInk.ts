import {getBoundingBox} from '@remotion/paths';
import type {Area} from '../kit';
import type {Stroke} from '../part1/chapterCore';
import {boardTimelineState, type BoardTimeline, type CameraRect} from './timeline';

export type DrawStroke = Stroke & {progress: number; scheduled: number; opacity: number};
type Rect = {x: number; y: number; width: number; height: number};
type Ink = Readonly<Record<string, readonly Stroke[]>>;
const clamp = (value: number) => Math.max(0, Math.min(value, 1));
const rectangle = ({x, y, w, h}: Area): Rect => ({x: x - w / 2, y: y - h / 2, width: w, height: h});

function intersect(a: Rect, b: Rect): Rect | undefined {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  if (width > 0 && height > 0) return {x, y, width, height};
}

export function drawInOrder(strokes: readonly Stroke[], progress: number, together = false, frames = 0): DrawStroke[] {
  const total = strokes.reduce((sum, stroke) => sum + stroke.weight, 0);
  const count = strokes.filter(stroke => stroke.weight > 0).length;
  // Reserve an in-progress frame for each stroke between the blank and completed frames.
  const extra = frames - 2 - count;
  const sample = Math.round(progress * (frames - 1)) - 1;
  let used = 0;
  let cursor = 0;
  return strokes.flatMap(stroke => {
    const before = cursor;
    cursor += stroke.weight;
    let scheduled = progress;
    if (!together) {
      if (stroke.weight <= 0) return [];
      if (extra >= 0) {
        const start = used + Math.round(extra * before / total);
        const end = ++used + Math.round(extra * cursor / total);
        scheduled = clamp((sample - start + .5) / (end - start));
      } else {
        scheduled = clamp((progress * total - before) / stroke.weight);
      }
    }
    if (!together && scheduled === 0) return [];
    const opacity = stroke.opacityAt?.(scheduled) ?? 1;
    const paint = stroke.progressAt?.(scheduled) ?? scheduled;
    return opacity > 0 && paint > 0 ? [{...stroke, opacity, progress: paint, scheduled}] : [];
  });
}

const pathBoxes = new WeakMap<object, Rect>();
function staticBox(stroke: Stroke): Rect | undefined {
  if (stroke.mark) return stroke.mark.virtual ? undefined : rectangle(stroke.mark);
  const path = stroke.path ?? stroke.route;
  if (!path) return undefined;
  if (!pathBoxes.has(path)) {
    const {x1, y1, x2, y2} = getBoundingBox(path.d);
    const width = 'width' in path ? path.width : 8;
    pathBoxes.set(path, {x: x1 - width / 2, y: y1 - width / 2, width: x2 - x1 + width, height: y2 - y1 + width});
  }
  return pathBoxes.get(path);
}

function wipeArea(strokes: readonly DrawStroke[], camera: CameraRect): Area | undefined {
  const boxes = strokes.flatMap(stroke => staticBox(stroke) ?? []);
  if (!boxes.length) return undefined;
  const x = Math.min(...boxes.map(box => box.x)) - 44;
  const y = Math.min(...boxes.map(box => box.y)) - 44;
  const rect = {x, y, width: Math.max(...boxes.map(box => box.x + box.width)) + 44 - x,
    height: Math.max(...boxes.map(box => box.y + box.height)) + 44 - y};
  const visible = intersect(rect, camera) ?? rect;
  return {x: visible.x + visible.width / 2, y: visible.y + visible.height / 2, w: visible.width, h: visible.height};
}

export function wipeSweep({x, y, w, h}: Area, progress: number, camera: CameraRect) {
  const scale = camera.width / 1920;
  const rows = Math.max(1, Math.ceil(h / (160 * scale) - .15));
  const rowHeight = h / rows;
  const sweep = clamp(progress / .9) * rows;
  const pass = Math.min(rows - 1, Math.floor(sweep));
  const local = sweep - pass;
  const lastPass = pass === rows - 1;
  const across = lastPass ? local : clamp(local / .88);
  const down = lastPass ? 0 : clamp((local - .88) / .12);
  const reverse = pass % 2 === 1;
  const left = x - w / 2;
  const top = y - h / 2 + pass * rowHeight;
  const edge = left + w * (reverse ? 1 - across : across);
  const clips = [
    {x: reverse ? left : edge, y: top, width: reverse ? edge - left : left + w - edge, height: rowHeight},
    {x: left, y: top + rowHeight, width: w, height: (rows - pass - 1) * rowHeight},
  ];
  return {clips, edge, reverse, eraserY: top + (.5 + down) * rowHeight};
}

function visibleStroke(stroke: DrawStroke, camera: CameraRect, clips: readonly Rect[]) {
  const mark = stroke.markAt ? stroke.markAt(stroke.scheduled) : stroke.mark;
  if (mark?.virtual || (stroke.markAt && !mark)) return [];
  const box = mark ? rectangle(mark) : staticBox(stroke);
  if (!box) return [];
  if (stroke.writeOn) box.width *= stroke.progress;
  const onBoard = intersect(box, camera);
  if (!onBoard) return [];
  const visible = clips.flatMap(clip => intersect(onBoard, clip) ?? []);
  if (!visible.length) return [];
  return [{id: stroke.id, kind: mark?.kind, opacity: stroke.opacity, boxes: visible}];
}

export function boardInkFrame(timeline: BoardTimeline, ink: Ink, frame: number) {
  const state = boardTimelineState(timeline, frame);
  const {camera, eraseProgress, partialErase} = state;
  const drawings = state.drawings.map(({id, progress, together, frames}) => ({
    id,
    strokes: drawInOrder(ink[id] ?? [], progress, together, frames),
    erased: eraseProgress > 0 || (partialErase?.ids.includes(id) ?? false),
  }));
  const progress = eraseProgress || partialErase?.progress || 0;
  const area = progress > 0 ? wipeArea(drawings.filter(item => item.erased).flatMap(item => item.strokes), camera) : undefined;
  const clips = !area || progress >= 1 ? [] : wipeSweep(area, progress, camera).clips;
  const visible = drawings.flatMap(({strokes, erased}) =>
    strokes.flatMap(stroke => visibleStroke(stroke, camera, erased && progress > 0 ? clips : [camera])));
  return {...state, drawings, wipe: area ? {area, progress} : undefined, visible,
    caption: visible.length ? state.caption : ''};
}
