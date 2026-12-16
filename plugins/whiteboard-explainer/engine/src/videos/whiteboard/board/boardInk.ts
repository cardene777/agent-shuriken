import {getBoundingBox, getLength} from '@remotion/paths';
import type {Area} from '../kit';
import type {Stroke} from '../part1/chapterCore';
import {boardTimelineState, type BoardTimeline, type CameraRect, type BoardRect, type BoardSlide} from './timeline';
import layout from './presentation-layout.json';

export type DrawStroke = Stroke & {progress: number; scheduled: number; opacity: number};
type Rect = BoardRect;
// Preserve the approved camera geometry of the legacy teaching board.
export const teachingViewport = {width: layout.width, height: 976};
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

export const drawRate = {
  characters: {target: 24, min: 19, max: 29},
  pixels: {target: 2100, min: 1680, max: 2520},
};
const strokeSeconds = (stroke: Stroke) => {
  const {characters, pixels} = drawWork(stroke);
  return Math.max(characters / drawRate.characters.target, pixels / drawRate.pixels.target);
};
const strokeFrames = (stroke: Stroke, fps: number) => Math.max(1, Math.round(strokeSeconds(stroke) * fps));
const drawPause = 1;

export function paceSlides(slides: readonly BoardSlide[], ink: Ink, fps: number): BoardSlide[] {
  return slides.map(slide => ({...slide, steps: slide.steps.flatMap<BoardSlide['steps'][number]>(step =>
    step.type !== 'draw' ? [step] : step.ids.map((id, index) => {
      const drawing = (ink[id] ?? []).filter(stroke => stroke.weight > 0);
      const frames = drawing.reduce((sum, stroke) => sum + strokeFrames(stroke, fps), 2)
        + Math.max(0, drawing.length - 1) * drawPause;
      const at = typeof step.at === 'string' ? index === 0 ? step.at : undefined : step.at?.[index];
      return {...step, ids: [id], at, seconds: frames / fps, fixedPace: true};
    }))}));
}
const drawWorkCache = new WeakMap<Stroke, {characters: number; pixels: number}>();

export function drawWork(stroke: Stroke) {
  const cached = drawWorkCache.get(stroke);
  if (cached) return cached;
  const path = stroke.path?.d;
  const work = {
    characters: Array.from(stroke.writeOn ? stroke.mark?.text ?? '' : '').length,
    pixels: stroke.inkLength ?? (path || stroke.route ? getLength(path ?? stroke.route!.inkPath) : 0),
  };
  drawWorkCache.set(stroke, work);
  return work;
}

export function drawSchedule(strokes: readonly Stroke[], frames: number, fps = 30, fixedPace = true) {
  const drawing = strokes.filter(stroke => stroke.weight > 0);
  const total = drawing.reduce((sum, stroke) => sum + stroke.weight, 0);
  const extra = Math.max(0, frames - 2 - drawing.length);
  let weight = 0;
  let cursor = 0;
  return drawing.map(stroke => {
    const before = weight;
    weight += stroke.weight;
    const weightedFrames = 1 + Math.round(extra * weight / total) - Math.round(extra * before / total);
    const start = cursor;
    cursor += fixedPace ? strokeFrames(stroke, fps) : weightedFrames;
    const end = cursor;
    if (fixedPace) cursor += drawPause;
    return {stroke, start, end};
  });
}

export function drawInOrder(strokes: readonly Stroke[], progress: number, together = false, frames = 0, fixedPace = false): DrawStroke[] {
  const sample = Math.round(progress * (frames - 1)) - 1;
  const schedule = together || !frames || progress >= 1 ? strokes.map(stroke => ({stroke, start: 0, end: 0}))
    : drawSchedule(strokes, frames, 30, fixedPace);
  return schedule.flatMap(({stroke, start, end}) => {
    if (!together && stroke.weight <= 0) return [];
    const scheduled = together || !frames || progress >= 1 ? progress
      : clamp((sample - start + .5) / (end - start));
    if (!together && scheduled === 0) return [];
    const opacity = stroke.opacityAt?.(scheduled) ?? 1;
    const paint = stroke.progressAt?.(scheduled) ?? scheduled;
    return opacity > 0 && paint > 0 ? [{...stroke, opacity, progress: paint, scheduled}] : [];
  });
}

const pathBoxes = new WeakMap<object, Rect>();
export function inkBounds(stroke: Stroke, progress?: number, includeVirtual = false): Rect | undefined {
  const moving = progress !== undefined && stroke.markAt;
  const mark = moving ? moving(progress!) : stroke.mark;
  if (mark || moving) return mark && (includeVirtual || !mark.virtual) ? rectangle(mark) : undefined;
  const path = stroke.path ?? stroke.route;
  if (!path) return undefined;
  if (!pathBoxes.has(path)) {
    const {x1, y1, x2, y2} = getBoundingBox(path.d);
    const width = 'width' in path ? path.width : 8;
    pathBoxes.set(path, {x: x1 - width / 2, y: y1 - width / 2, width: x2 - x1 + width, height: y2 - y1 + width});
  }
  return pathBoxes.get(path);
}

export function inFocus(box: Rect, focus?: Rect) {
  if (!focus) return true;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  return x >= focus.x && x < focus.x + focus.width && y >= focus.y && y < focus.y + focus.height;
}

function wipeArea(strokes: readonly DrawStroke[], camera: CameraRect): Area | undefined {
  const boxes = strokes.flatMap(stroke => inkBounds(stroke) ?? []);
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
  const box = mark ? rectangle(mark) : inkBounds(stroke);
  if (!box) return [];
  if (stroke.writeOn) box.width *= stroke.progress;
  const onBoard = intersect(box, camera);
  if (!onBoard) return [];
  const visible = clips.flatMap(clip => intersect(onBoard, clip) ?? []);
  if (!visible.length) return [];
  const complete = stroke.progress >= 1 && visible.some(part =>
    Math.abs(part.width - box.width) < 1e-6 && Math.abs(part.height - box.height) < 1e-6);
  return [{id: stroke.id, kind: mark?.kind, text: mark?.text, material: mark?.material, spokenAs: mark?.spokenAs, parents: mark?.parents,
    textSize: mark?.textSize, textRole: mark?.textRole, opacity: stroke.opacity, complete, boxes: visible}];
}

export function boardInkFrame(timeline: BoardTimeline, ink: Ink, frame: number) {
  const state = boardTimelineState(timeline, frame);
  const {active, camera, cameraProgress, eraseProgress, partialErase} = state;
  const {focus: from} = active.cameraFrom;
  const {focus: to} = active.cameraTo;
  const focusStrokes = (strokes: DrawStroke[]) => !from && !to ? strokes : strokes.flatMap(stroke => {
    const box = inkBounds(stroke, stroke.scheduled, true);
    if (!box) return [stroke];
    const opacity = Number(inFocus(box, from)) * (1 - cameraProgress) + Number(inFocus(box, to)) * cameraProgress;
    return opacity > 0 ? [{...stroke, opacity: stroke.opacity * opacity}] : [];
  });
  const drawings = state.drawings.map(({id, progress, together, frames, fixedPace}) => ({
    id,
    strokes: focusStrokes(drawInOrder(ink[id] ?? [], progress, together, frames, fixedPace)),
    erased: eraseProgress > 0 || (partialErase?.ids.includes(id) ?? false),
  }));
  const progress = eraseProgress || partialErase?.progress || 0;
  const area = progress > 0 ? wipeArea(drawings.filter(item => item.erased).flatMap(item => item.strokes), camera) : undefined;
  const clips = !area || progress >= 1 ? [] : wipeSweep(area, progress, camera).clips;
  const visible = drawings.flatMap(({id, strokes, erased}) =>
    strokes.flatMap(stroke => visibleStroke(stroke, camera, erased && progress > 0 ? clips : [camera])
      .map(mark => ({...mark, groupId: id}))));
  return {...state, drawings, wipe: area ? {area, progress} : undefined, visible,
    caption: visible.length ? state.caption : ''};
}
