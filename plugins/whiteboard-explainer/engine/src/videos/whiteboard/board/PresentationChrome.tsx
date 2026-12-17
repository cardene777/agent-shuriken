import type {Stroke} from '../part1/chapterCore';
import {ActiveDrawingTool, PresentationMarker} from '../kit';
import {drawSchedule} from './boardInk';
import {teachingHeading} from './teachingParts';
import {drawTitle, headingText, titleBoards} from './videoTitles';
import layout from './presentation-layout.json';

// As in the legacy writer, sample at the midpoint of each active video frame.
export const writingProgress = (frame: number, start: number, end: number) =>
  frame <= start ? 0 : frame >= end ? 1 : (frame - start - .5) / Math.max(1, end - start);

export const headingBandBottom = layout.headingBottom;
export type Heading = {id: string; text: string};

export function chapterTitleCard(chapter: Parameters<typeof titleBoards>[0], number: number, lang?: string) {
  const {opening} = titleBoards(chapter, number, lang);
  return {opening, strokes: drawTitle(opening, 960)};
}

export function sectionHeading({id, text}: Heading) {
  // Chapter 1 frame 330 uses this teaching heading and camera.
  const strokes = teachingHeading(id + '-chapter-heading', headingText(text), {x: 1020, y: 370});
  return strokes.map(stroke => ({...stroke,
    // Recover the optical centre of the reference glyphs after projection.
    draw: (progress: number) => <g transform="translate(3 0) scale(0.8571428571428571) translate(100 -180)">
      {stroke.draw(progress)}
    </g>,
  }));
}

// Zero progress means no ink. At an exact boundary move the pen to the
// next stroke on the next sample, while preserving every completed stroke.
export function PresentationInk({strokes, progress, legacyPace, paceFps = 30}: {
  strokes: readonly Stroke[]; progress: number; legacyPace?: boolean; paceFps?: number;
}) {
  const draw = (stroke: Stroke, amount: number) =>
    <ActiveDrawingTool.Provider key={stroke.id} value={stroke.tool ?? 'fine-ink'}>
      {stroke.draw(stroke.progressAt?.(amount) ?? amount)}
    </ActiveDrawingTool.Provider>;
  if (legacyPace && progress > 0 && progress < 1) {
    const schedule = drawSchedule(strokes, 0, paceFps);
    const end = progress * (schedule.at(-1)?.end ?? 0);
    const active = schedule.findIndex(({end: stop}) => end <= stop);
    return <PresentationMarker.Provider value>{schedule.map(({stroke, start, end: stop}, index) => {
      if (index > active) return null;
      const amount = index < active ? 1 : Math.max(.001, Math.min(.999, (end - start) / (stop - start)));
      return draw(stroke, amount);
    })}</PresentationMarker.Provider>;
  }
  const weight = (stroke: Stroke) => Math.max(.75, stroke.weight);
  const end = progress * strokes.reduce((total, stroke) => total + weight(stroke), 0);
  let position = 0;
  return <PresentationMarker.Provider value>
    {strokes.map(stroke => {
      const length = weight(stroke);
      const atNextStroke = progress > 0 && progress < 1 && Math.abs(end - position) < 1e-8;
      // Keep the marker on the next stroke's first point at an exact boundary.
      const amount = atNextStroke ? .001 :
        progress === 1 ? 1 : Math.max(0, Math.min(1, (end - position) / length));
      position += length;
      return amount > 0 ? draw(stroke, amount) : null;
    })}
  </PresentationMarker.Provider>;
}
