import {Easing, interpolate} from 'remotion';

export type CameraRect = {x: number; y: number; width: number; height: number};

export type CameraStep = {type: 'camera'; to: CameraRect; seconds: number};
export type DrawStep = {type: 'draw'; ids: readonly string[]; seconds: number};
export type ReplaceStep = {type: 'replace'; ids: readonly string[]; seconds: number; animate?: boolean};
export type HoldStep = {type: 'hold'; seconds: number};
export type EraseStep = {type: 'erase'; seconds: number; ids?: readonly string[]};
export type TurnStep = {type: 'turn'; to: CameraRect; seconds: number};
export type BoardStep = CameraStep | DrawStep | ReplaceStep | HoldStep | EraseStep | TurnStep;

export type BoardSlide = {
  id: string;
  caption: string;
  steps: readonly BoardStep[];
  keepFinalHold?: boolean;
  headingFor?: string;
  narrateAfterDrawing?: boolean;
};

type TimedStep = BoardStep & {
  slideId: string;
  caption: string;
  start: number;
  end: number;
  captionFrom?: number;
  cameraFrom: CameraRect;
  cameraTo: CameraRect;
};

export type BoardTimeline = {
  duration: number;
  steps: readonly TimedStep[];
  slides: readonly (BoardSlide & {start: number; end: number})[];
};

export type NarrationTiming = Readonly<Record<string, {text: string; caption?: string; seconds: number; gap: number}>>;

export function timeNarration(timeline: BoardTimeline, narration: NarrationTiming, fps: number) {
  const cues: {id: string; start: number; end: number}[] = [];
  if (!Object.keys(narration).length) return {timeline, cues};
  let cursor = 0;
  const steps: TimedStep[] = [];
  const stepsBySlide = new Map<string, TimedStep[]>();
  for (const step of timeline.steps) {
    if (!stepsBySlide.has(step.slideId)) stepsBySlide.set(step.slideId, []);
    stepsBySlide.get(step.slideId)!.push(step);
  }
  const prepared = timeline.slides.flatMap((slide, i) => {
    if (slide.headingFor && narration[slide.headingFor]) return [];
    const line = narration[slide.id];
    const previous = timeline.slides[i - 1];
    const heading = line && previous?.headingFor === slide.id ? previous : undefined;
    const headingSteps = heading ? stepsBySlide.get(heading.id)! : [];
    const original = [...headingSteps, ...stepsBySlide.get(slide.id)!];
    const durations = original.map((step, index) =>
      index < headingSteps.length && step.type === 'hold' ? Math.ceil(.18 * fps) : step.end - step.start);
    const finalHold = original.map(step => step.type).lastIndexOf('hold');
    const draw = original.findIndex(step => step.type === 'draw');
    const speakWhileDrawing = draw >= 0 && (heading || !slide.narrateAfterDrawing);
    const firstSpoken = speakWhileDrawing ? draw : finalHold;
    const lead = speakWhileDrawing ? 1 : 0;
    const before = durations.slice(0, firstSpoken).reduce((sum, frames) => sum + frames, 0);
    return {slide, heading, headingSteps, line, original, durations, finalHold, firstSpoken, lead, before};
  });
  const slides = prepared.flatMap(({slide, heading, headingSteps, line, original, durations, finalHold, firstSpoken, lead, before}, i) => {
    const start = cursor;
    const voiceStart = start + before + lead;
    if (line) {
      const soundFrames = Math.ceil(line.seconds * fps);
      const gapFrames = Math.ceil(line.gap * fps);
      const throughDrawing = durations.slice(firstSpoken, finalHold).reduce((sum, frames) => sum + frames, 0);
      const trailing = durations.slice(finalHold + 1).reduce((sum, frames) => sum + frames, 0);
      const next = prepared[i + 1];
      const nextLead = next?.line ? next.before + next.lead : 0;
      const minimumHold = slide.keepFinalHold ? durations[finalHold] : 1;
      durations[finalHold] = Math.max(minimumHold, soundFrames + lead - throughDrawing,
        soundFrames + lead + gapFrames - throughDrawing - trailing - nextLead);
      cues.push({id: slide.id, start: voiceStart, end: voiceStart + soundFrames});
    }
    const caption = line?.caption ?? line?.text ?? slide.caption;
    let bodyStart = start;
    for (const [i, step] of original.entries()) {
      const end = cursor + durations[i];
      steps.push({...step, slideId: slide.id, caption: line && end <= voiceStart ? '' : caption,
        captionFrom: line ? voiceStart : undefined, start: cursor, end});
      cursor = end;
      if (i + 1 === headingSteps.length) bodyStart = end;
    }
    const body = {...slide, caption, start: bodyStart, end: cursor};
    return heading ? [{...heading, start, end: bodyStart}, body] : [body];
  });
  return {timeline: {steps, slides, duration: cursor}, cues};
}

export type DrawProgress = {id: string; progress: number; together?: boolean; frames?: number};
export type PartialEraseProgress = {ids: readonly string[]; progress: number};

const clamp = (value: number) => Math.max(0, Math.min(value, 1));

function assertCamera(camera: CameraRect) {
  if (Math.abs(camera.width / camera.height - 16 / 9) > 0.0001) {
    throw new Error(`Board camera must be 16:9: ${camera.width}x${camera.height}`);
  }
}

export function createBoardTimeline(
  slides: readonly BoardSlide[],
  fps: number,
  initialCamera: CameraRect,
): BoardTimeline {
  assertCamera(initialCamera);
  let cursor = 0;
  let camera = initialCamera;
  const timedSteps: TimedStep[] = [];
  const timedSlides: (BoardSlide & {start: number; end: number})[] = [];

  for (const slide of slides) {
    const start = cursor;
    const finalStep = slide.steps.at(-1);
    const precedingStep = slide.steps.at(-2);
    const endsWithReadTime = finalStep?.type === 'hold' && finalStep.seconds >= 2.5;
    const endsWithErase = finalStep?.type === 'erase'
      && precedingStep?.type === 'hold' && precedingStep.seconds >= 2.5;
    if (!endsWithReadTime && !endsWithErase) {
      throw new Error(`Board slide ${slide.id} must end with a hold of at least 2.5 seconds, or erase after one`);
    }
    for (const step of slide.steps) {
      const frames = Math.max(1, Math.min(
        Math.round(step.seconds * fps),
        step.type === 'erase' ? Math.floor(.5 * fps) : Infinity,
      ));
      const cameraTo = step.type === 'camera' || step.type === 'turn' ? step.to : camera;
      assertCamera(cameraTo);
      timedSteps.push({
        ...step,
        slideId: slide.id,
        caption: slide.caption,
        start: cursor,
        end: cursor + frames,
        cameraFrom: camera,
        cameraTo,
      });
      cursor += frames;
      camera = cameraTo;
    }
    timedSlides.push({...slide, start, end: cursor});
  }
  return {duration: cursor, steps: timedSteps, slides: timedSlides};
}

export function boardTimelineState(timeline: BoardTimeline, frame: number) {
  const active = timeline.steps.find(step => frame < step.end) ?? timeline.steps.at(-1)!;
  const activeProgress = clamp((frame - active.start) / Math.max(1, active.end - active.start - 1));
  const cameraProgress = active.type === 'camera'
    ? interpolate(activeProgress, [0, 1], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.inOut(Easing.cubic),
    })
    : 1;
  const camera = {
    x: interpolate(cameraProgress, [0, 1], [active.cameraFrom.x, active.cameraTo.x]),
    y: interpolate(cameraProgress, [0, 1], [active.cameraFrom.y, active.cameraTo.y]),
    width: interpolate(cameraProgress, [0, 1], [active.cameraFrom.width, active.cameraTo.width]),
    height: interpolate(cameraProgress, [0, 1], [active.cameraFrom.height, active.cameraTo.height]),
  };
  const drawings = new Map<string, DrawProgress>();
  let eraseProgress = 0;
  let partialErase: PartialEraseProgress | undefined;
  for (const step of timeline.steps) {
    if (step.start > frame) break;
    if (step.type === 'turn') {
      drawings.clear();
      continue;
    }
    if (step.type === 'replace') {
      drawings.clear();
      const progress = step.animate
        ? Easing.inOut(Easing.cubic)(clamp((frame - step.start) / Math.max(1, step.end - step.start - 1)))
        : 1;
      for (const id of step.ids) drawings.set(id, {id, progress, together: true});
      continue;
    }
    if (step.type === 'erase') {
      const progress = clamp((frame - step.start) / Math.max(1, step.end - step.start - 1));
      if (step.ids?.length) {
        if (frame >= step.end) {
          for (const id of step.ids) drawings.delete(id);
        } else {
          partialErase = {ids: step.ids, progress};
        }
      } else if (frame >= step.end) {
        drawings.clear();
        eraseProgress = 0;
      } else {
        eraseProgress = progress;
      }
      continue;
    }
    if (step.type !== 'draw') continue;
    const each = (step.end - step.start) / step.ids.length;
    for (const [index, id] of step.ids.entries()) {
      const begin = step.start + Math.round(each * index);
      const end = step.start + Math.round(each * (index + 1));
      const frames = end - begin;
      if (frames < 2 && frame >= end - 1) drawings.set(id, {id, progress: 1, frames});
      if (frames < 2) continue;
      const progress = clamp((frame - begin) / (frames - 1));
      if (progress > 0) drawings.set(id, {id, progress, frames});
    }
  }
  return {
    active,
    camera,
    caption: frame < (active.captionFrom ?? 0) || active.type === 'turn' || active.type === 'erase' || isPan(active) ? '' : active.caption,
    turn: active.type === 'turn' ? {from: active.start - 1, progress: activeProgress} : undefined,
    drawings: [...drawings.values()],
    eraseProgress,
    partialErase,
  };
}

// A camera can reframe the current drawing or travel to another part of the sheet.
export function isPan(step: TimedStep) {
  if (step.type !== 'camera') return false;
  const {cameraFrom: from, cameraTo: to} = step;
  return from.x + from.width <= to.x || to.x + to.width <= from.x
    || from.y + from.height <= to.y || to.y + to.height <= from.y;
}

export function stepEndFrame(timeline: BoardTimeline, slideId: string, occurrence = 0) {
  const steps = timeline.steps.filter(step => step.slideId === slideId && step.type === 'draw');
  const step = steps[occurrence];
  if (!step) throw new Error(`Missing draw step ${slideId} occurrence ${occurrence}`);
  return step.end - 1;
}

export function stepTypeEndFrame(
  timeline: BoardTimeline,
  slideId: string,
  type: BoardStep['type'],
  occurrence = 0,
) {
  const steps = timeline.steps.filter(step => step.slideId === slideId && step.type === type);
  const step = steps[occurrence];
  if (!step) throw new Error(`Missing ${type} step ${slideId} occurrence ${occurrence}`);
  return step.end - 1;
}
