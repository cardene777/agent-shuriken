import type {Stroke} from '../part1/chapterCore';
import {inkBounds, inFocus, teachingViewport} from './boardInk';
import type {BoardRect, BoardSlide, CameraRect} from './timeline';

/** Keep the requested magnification and fit the selected page ink above the captions. */
function centeredCamera(view: CameraRect, ink: readonly Stroke[]): CameraRect {
  const boxes = ink.flatMap(stroke => inkBounds(stroke, 1) ?? []).filter(box => inFocus(box, view.focus));
  if (!boxes.length) return view;
  const left = Math.min(...boxes.map(box => box.x));
  const right = Math.max(...boxes.map(box => box.x + box.width));
  const top = Math.min(...boxes.map(box => box.y));
  const bottom = Math.max(...boxes.map(box => box.y + box.height));
  const visibleHeight = view.width * teachingViewport.height / teachingViewport.width;
  return {...view, x: (left + right - view.width) / 2, y: (top + bottom - visibleHeight) / 2};
}

export function teachingView(focus: BoardRect, width: number): CameraRect {
  return {x: focus.x + (focus.width - width) / 2, y: focus.y, width, height: width * 9 / 16, focus};
}

export function frameTeachingSlides(
  slides: readonly BoardSlide[], ink: Readonly<Record<string, readonly Stroke[]>>,
  initial: CameraRect, openingInk: readonly string[] = [],
) {
  const active = new Set(openingInk);
  const inkOnSheet = () => [...active].flatMap(id => ink[id] ?? []);
  const initialCamera = centeredCamera(initial, inkOnSheet());
  let view = initialCamera;
  const framed = slides.map(slide => {
    const steps: BoardSlide['steps'][number][] = [];
    let cameraIndex = -1;
    let segmentStart = 0;
    const reframe = () => {
      const target = centeredCamera(view, inkOnSheet());
      if (cameraIndex >= 0) {
        const previous = steps[cameraIndex];
        if (previous.type === 'camera') steps[cameraIndex] = {...previous, to: target};
        cameraIndex = -1;
      } else if (Math.abs(view.x - target.x) > view.width * .035 ||
          Math.abs(view.y - target.y) > view.width * teachingViewport.height / teachingViewport.width * .025) {
        const firstDraw = steps.findIndex((step, index) => index >= segmentStart && step.type === 'draw');
        steps.splice(firstDraw < 0 ? steps.length : firstDraw, 0, {type: 'camera', to: target, seconds: 1});
      } else {
        return;
      }
      view = target;
    };
    for (const [index, step] of slide.steps.entries()) {
      if (step.type === 'camera') {
        if (steps.length > segmentStart) reframe();
        cameraIndex = steps.length;
        segmentStart = cameraIndex;
        view = step.to;
      }
      if (step.type === 'draw') for (const id of step.ids) active.add(id);
      if (step.type === 'erase') for (const id of step.ids ?? [...active]) active.delete(id);
      if (step.type === 'hold' && index === slide.steps.length - 1) reframe();
      steps.push(step);
    }
    return {...slide, steps};
  });
  return {slides: framed, initialCamera};
}
