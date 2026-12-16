import {Easing, interpolate} from 'remotion';

export type BoardRect = {x: number; y: number; width: number; height: number};
export type CameraRect = BoardRect & {focus?: BoardRect; overview?: true; limitedZoom?: true; minInkHeight?: number};

export type CameraStep = {type: 'camera'; to: CameraRect; seconds: number; cut?: true};
export type DrawStep = {
  type: 'draw';
  ids: readonly string[];
  seconds: number;
  at?: string | readonly string[];
  fixedPace?: boolean;
  leadSeconds?: number;
};
export type ReplaceStep = {type: 'replace'; ids: readonly string[]; seconds: number; animate?: boolean};
export type HoldStep = {type: 'hold'; seconds: number; minimum?: true | 'fill'};
export type EraseStep = {type: 'erase'; seconds: number; ids?: readonly string[]};
export type TurnStep = {type: 'turn'; to: CameraRect; seconds: number};
export type BoardStep = CameraStep | DrawStep | ReplaceStep | HoldStep | EraseStep | TurnStep;

export type BoardSlide = {
  id: string;
  caption: string;
  captionParts?: readonly string[];
  steps: readonly BoardStep[];
  keepFinalHold?: boolean;
  voiceLeadFrames?: number;
};

type TimedStep = BoardStep & {
  slideId: string;
  caption: string;
  start: number;
  end: number;
  captionFrom?: number;
  captionChanges?: readonly {text: string; frame: number}[];
  cameraFrom: CameraRect;
  cameraTo: CameraRect;
};

export type BoardTimeline = {
  duration: number;
  steps: readonly TimedStep[];
  slides: readonly (BoardSlide & {start: number; end: number})[];
};

export type NarrationTiming = Readonly<Record<string, {text: string; caption?: string; seconds: number; gap: number; pointing?: Readonly<Record<string, number>>}>>;

export const captionLimit = 48;
const captionWords = new Intl.Segmenter('ja', {granularity: 'word'});

export function splitCaption(text: string): string[] {
  const parts: string[] = [];
  let rest = text;
  while (Array.from(rest).length > captionLimit) {
    const prefix = Array.from(rest).slice(0, captionLimit).join('');
    const breaks = [...prefix.matchAll(/[。！？、，,.!?]|\s/gu)];
    const end = breaks.filter(match => /[。！？.!?]/u.test(match[0])).at(-1) ?? breaks.at(-1);
    const cut = end ? end.index + end[0].length : [...captionWords.segment(rest)]
      .filter(word => word.index <= prefix.length).at(-1)?.index;
    if (!cut) throw new Error('Caption needs a natural break within 48 characters: ' + rest);
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return [...parts, rest];
}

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
  const voiceLead = (slide: BoardSlide) => {
    if (slide.voiceLeadFrames !== undefined) return slide.voiceLeadFrames;
    const first = stepsBySlide.get(slide.id)![0];
    const reframe = first.type === 'camera' && first.cameraFrom.focus &&
      first.cameraFrom.focus === first.cameraTo.focus;
    return first.type === 'turn' || (first.type === 'camera' && !reframe) ? 2 : 1;
  };
  const slides = timeline.slides.map((slide, index) => {
    const start = cursor;
    const line = narration[slide.id];
    const caption = line?.caption ?? line?.text ?? slide.caption;
    const original = stepsBySlide.get(slide.id)!;
    const voiceStart = start + voiceLead(slide);
    const next = timeline.slides[index + 1];
    const nextLead = next && narration[next.id] ? voiceLead(next) : 0;
    const voiceEnd = voiceStart + (line ? Math.ceil(line.seconds * fps) : 0);
    let lastCaptionFrame = voiceStart;
    const captionChanges = line && slide.captionParts?.map((text, index) => {
      if (!index) return {text, frame: voiceStart};
      const onset = line.pointing?.['caption:' + index];
      const frame = voiceStart + Math.round((onset ?? NaN) * fps);
      if (!(frame > lastCaptionFrame && frame < voiceEnd)) {
        throw new Error(`${slide.id}: missing phoneme alignment for caption "${text}"`);
      }
      lastCaptionFrame = frame;
      return {text, frame};
    });
    const finalHold = original.map(step => step.type).lastIndexOf('hold');
    const trailing = original.slice(finalHold + 1).reduce((sum, step) => sum + step.end - step.start, 0);
    if (line) cues.push({id: slide.id, start: voiceStart, end: voiceEnd});
    let previousDraw = false;
    for (const [i, step] of original.entries()) {
      const append = (entry: TimedStep, frames: number) => {
        if (frames <= 0) return;
        steps.push({...entry, start: cursor, end: cursor + frames, caption, captionChanges,
          captionFrom: line ? voiceStart : undefined});
        cursor += frames;
      };
      const wait = {...step, type: 'hold' as const, cameraTo: step.cameraFrom};
      const following = original[i + 1];
      const transition = step.type === 'erase' || step.type === 'camera';
      const cue = step.type === 'draw' ? step.at
        : transition && following?.type === 'draw' ? following.at : undefined;
      if (line && typeof cue === 'string') {
        const onset = line.pointing?.[cue];
        if (onset === undefined || !Number.isFinite(onset) || onset < 0 || voiceStart + onset * fps >= voiceEnd) {
          throw new Error(`${slide.id}: missing phoneme alignment for "${cue}"`);
        }
        // Keep the earlier drawing visible until the new drawing is about to start.
        const drawing = step.type === 'draw' ? step : following?.type === 'draw' ? following : undefined;
        const lead = (transition ? step.end - step.start : 0) + Math.round((drawing?.leadSeconds ?? 0) * fps);
        append(wait, Math.max(0, voiceStart + Math.round(onset * fps) - lead - cursor));
      }
      if (line && step.type === 'draw' && previousDraw && steps.at(-1)?.type === 'draw') append(wait, 1);
      let frames = step.end - step.start;
      if (line && step.type === 'hold') {
        const desiredEnd = voiceEnd + Math.max(trailing, Math.ceil(line.gap * fps) - nextLead);
        if (i === finalHold) {
          if (original.some(item => item.type === 'draw' && item.fixedPace) && cursor > desiredEnd - trailing) {
            throw new Error(`${slide.id}: drawing exceeds the speech window by ${((cursor - desiredEnd + trailing) / fps).toFixed(2)}s`);
          }
          frames = Math.max(slide.keepFinalHold ? frames : 0, desiredEnd - trailing - cursor);
        } else if (step.minimum === 'fill') {
          // Keep the title up through the available time before its erase and the next drawing.
          const followingSteps = original.slice(i + 1, finalHold);
          const remaining = followingSteps.reduce((sum, next, index) => sum + next.end - next.start +
            Number(next.type === 'draw' && followingSteps[index - 1]?.type === 'draw'), 0);
          const available = desiredEnd - trailing - cursor - remaining;
          // Give a longer opening drawing up to a quarter second of the title hold.
          frames = Math.max(frames - Math.floor(fps / 4), available);
        } else if (!step.minimum) {
          frames = 0;
        }
      }
      append(step, frames);
      previousDraw = step.type === 'draw';
    }
    return {...slide, caption, start, end: cursor};
  });
  return {timeline: {steps, slides, duration: cursor}, cues};
}

export type DrawProgress = {id: string; progress: number; together?: boolean; frames?: number; fixedPace?: boolean};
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
        step.type === 'erase' && !step.ids?.length ? Math.floor(.5 * fps) : Infinity,
      ));
      const cameraTo = step.type === 'camera' || step.type === 'turn' ? step.to : camera;
      assertCamera(cameraTo);
      timedSteps.push({
        ...step,
        slideId: slide.id,
        caption: slide.caption,
        captionChanges: slide.captionParts && [{text: slide.captionParts[0], frame: 0}],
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
  const cameraProgress = active.type === 'camera' && !active.cut
    ? interpolate(activeProgress, [0, 1], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.inOut(Easing.cubic),
    })
    : 1;
  const camera: CameraRect = {
    x: interpolate(cameraProgress, [0, 1], [active.cameraFrom.x, active.cameraTo.x]),
    y: interpolate(cameraProgress, [0, 1], [active.cameraFrom.y, active.cameraTo.y]),
    width: interpolate(cameraProgress, [0, 1], [active.cameraFrom.width, active.cameraTo.width]),
    height: interpolate(cameraProgress, [0, 1], [active.cameraFrom.height, active.cameraTo.height]),
    focus: cameraProgress === 0 ? active.cameraFrom.focus : cameraProgress === 1 ? active.cameraTo.focus : undefined,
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
      if (frames < 2 && frame >= end - 1) drawings.set(id, {id, progress: 1, frames, fixedPace: step.fixedPace});
      if (frames < 2) continue;
      const progress = clamp((frame - begin) / (frames - 1));
      if (progress > 0) drawings.set(id, {id, progress, frames, fixedPace: step.fixedPace});
    }
  }
  return {
    active,
    camera,
    cameraProgress,
    caption: frame < (active.captionFrom ?? 0) || active.type === 'turn' || active.type === 'erase' || isPan(active)
      ? '' : active.captionChanges?.filter(change => change.frame <= frame).at(-1)?.text ?? active.caption,
    turn: active.type === 'turn' ? {from: active.start - 1, progress: activeProgress} : undefined,
    drawings: [...drawings.values()],
    eraseProgress,
    partialErase,
  };
}

// A camera can reframe the current drawing or travel to another part of the sheet.
export function isPan(step: TimedStep) {
  if (step.type !== 'camera' || step.cut) return false;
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
