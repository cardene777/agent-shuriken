import type {Stroke} from '../part1/chapterCore';
import {PresentationMarker, writingWidth} from '../kit';
import {boardHeading} from './boardParts';
import {drawTitle, headingText, titleBoards} from './videoTitles';
import layout from './presentation-layout.json';

export const headingBandBottom = layout.headingBottom;
export type Heading = {id: string; text: string};

export function chapterTitleCard(chapter: Parameters<typeof titleBoards>[0], number: number, lang?: string) {
  const {opening} = titleBoards(chapter, number, lang);
  return {opening, strokes: drawTitle(opening, 960)};
}

export function sectionHeading({id, text}: Heading) {
  const size = 50;
  return boardHeading(id + '-chapter-heading', headingText(text),
    104 + writingWidth(headingText(text), size) * .535, 76, size, '#7655a3', 8);
}

// Zero progress means no ink. At an exact boundary move the pen to the
// next stroke on the next sample, while preserving every completed stroke.
export function PresentationInk({strokes, progress}: {strokes: readonly Stroke[]; progress: number}) {
  const weight = (stroke: Stroke) => Math.max(.75, stroke.weight);
  const end = progress * strokes.reduce((total, stroke) => total + weight(stroke), 0);
  let position = 0;
  return <PresentationMarker.Provider value>
    {strokes.map(stroke => {
      const length = weight(stroke);
      const amount = progress === 1 ? 1 : Math.max(0, Math.min(1, (end - position) / length));
      position += length;
      return amount > 0 ? <g key={stroke.id}>{stroke.draw(amount)}</g> : null;
    })}
  </PresentationMarker.Provider>;
}
