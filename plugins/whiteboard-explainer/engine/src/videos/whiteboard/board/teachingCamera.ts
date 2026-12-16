import type {Stroke} from '../part1/chapterCore';
import {inkBounds, inFocus, teachingViewport} from './boardInk';
import type {BoardRect, BoardSlide, CameraRect} from './timeline';

/** Fit the selected ink inside the area above the captions. */
function centeredCamera(view: CameraRect, ink: readonly Stroke[], fixed = false): CameraRect {
  const boxes = ink.flatMap(stroke => inkBounds(stroke, 1) ?? []).filter(box => inFocus(box, view.focus));
  if (!boxes.length) return view;
  const left = Math.min(...boxes.map(box => box.x));
  const right = Math.max(...boxes.map(box => box.x + box.width));
  const top = Math.min(...boxes.map(box => box.y));
  const bottom = Math.max(...boxes.map(box => box.y + box.height));
  const fit = Math.max(
    (right - left) * teachingViewport.width / (teachingViewport.width - 64),
    (bottom - top) * teachingViewport.width / (teachingViewport.height - 80),
  );
  const width = fixed || view.overview ? view.width : Math.max(teachingViewport.width, fit);
  const visibleHeight = width * teachingViewport.height / teachingViewport.width;
  const limitedZoom = !fixed && !view.overview && fit < teachingViewport.width ? true : undefined;
  return {...view, width, height: width * 9 / 16, x: (left + right - width) / 2,
    y: (top + bottom - visibleHeight) / 2, limitedZoom};
}

export function teachingView(focus: BoardRect, width: number, overview?: true): CameraRect {
  return {x: focus.x + (focus.width - width) / 2, y: focus.y, width, height: width * 9 / 16, focus, overview};
}

export function frameTeachingSlides(
  slides: readonly BoardSlide[], ink: Readonly<Record<string, readonly Stroke[]>>,
  initial: CameraRect, openingInk: readonly string[] = [],
) {
  const active = new Set(openingInk);
  const written = new Set(openingInk);
  const writingGroups = new Map<string, Set<string>>();
  for (const [id, strokes] of Object.entries(ink)) {
    for (const {writingGroup} of strokes) {
      if (!writingGroup) continue;
      const members = writingGroups.get(writingGroup) ?? new Set<string>();
      members.add(id);
      writingGroups.set(writingGroup, members);
    }
  }
  const started = (members: Set<string>) => [...members].some(id => written.has(id));
  const writing = () => [...writingGroups.values()].some(members =>
    started(members) && [...members].some(id => !written.has(id)));
  const openingGroups = [...writingGroups.values()].filter(started).flatMap(members => [...members]);
  const inkOnSheet = () => [...active].flatMap(id => ink[id] ?? []);
  const initialCamera = centeredCamera(initial, [...new Set([...openingInk, ...openingGroups])]
    .flatMap(id => ink[id] ?? []), true);
  let view = initialCamera;
  const framed = slides.map(slide => {
    const steps: BoardSlide['steps'][number][] = [];
    let cameraIndex = -1;
    let segmentStart = 0;
    let continuesWriting = writing();
    const reframe = () => {
      const target = centeredCamera(view, inkOnSheet());
      if (cameraIndex >= 0) {
        const previous = steps[cameraIndex];
        if (previous.type === 'camera') steps[cameraIndex] = {...previous, to: target};
        cameraIndex = -1;
      } else if (Math.abs(view.x - target.x) > view.width * .03 ||
          Math.abs(view.y - target.y) > view.width * teachingViewport.height / teachingViewport.width * .015 ||
          Math.abs(view.width - target.width) > view.width * .025) {
        const firstDraw = steps.findIndex((step, index) => index >= segmentStart && step.type === 'draw');
        if (continuesWriting && (firstDraw < 0 || writing())) return;
        if (continuesWriting) {
          // An inherited group finishes in this segment. Keep its camera through its last stroke.
          steps.push({type: 'camera', to: target, seconds: 1});
          view = target;
          return;
        }
        steps.splice(firstDraw < 0 ? steps.length : firstDraw, 0, {type: 'camera', to: target, seconds: 1});
      } else {
        return;
      }
      view = target;
    };
    for (const [index, step] of slide.steps.entries()) {
      if (step.type === 'camera') {
        // The authored move can do the reframing as soon as the inherited group finishes.
        if (steps.length > segmentStart && !continuesWriting) reframe();
        cameraIndex = steps.length;
        segmentStart = cameraIndex;
        continuesWriting = writing();
        view = step.to;
      }
      if (step.type === 'draw') for (const id of step.ids) {
        active.add(id);
        written.add(id);
      }
      if (step.type === 'erase') for (const id of step.ids ?? [...active]) active.delete(id);
      if (step.type === 'hold' && index === slide.steps.length - 1) reframe();
      steps.push(step);
    }
    return {...slide, steps};
  });
  return {slides: framed, initialCamera};
}
