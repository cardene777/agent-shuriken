import {memo} from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {
  circle, icon, label, leftLabel, pen, type Stroke,
} from '../part1/chapterCore';
import {SmoothMarkerPath, type IconName} from '../kit';
import {BoardStage} from './BoardStage';
import {BoardWipe} from './BoardWipe';
import {PageTurn} from './PageTurn';
import {boardTimelineState, type BoardTimeline} from './timeline';
import {boardInkFrame, type DrawStroke} from './boardInk';
import {entityPalette} from './entityPalette';

export const BOARD = {width: 3840, height: 2160} as const;
export const colors = {
  ink: '#24343a',
  teal: entityPalette.place,
  gold: '#b8892a',
  vermilion: '#c8553d',
  quiet: '#555663',
  pale: '#9aa0a6',
} as const;

export const source = (
  id: string,
  name: IconName,
  text: string,
  x: number,
  y: number,
): Stroke[] => [
  icon(`${id}-icon`, name, x, y, 120, colors.teal),
  label(`${id}-text`, text, x, y + 105, 44, colors.ink, [`${id}-icon`]),
];

export const doc = (
  id: string,
  name: IconName,
  text: string,
  date: string,
  x: number,
  y: number,
  color: string = colors.ink,
): Stroke[] => [
  icon(`${id}-icon`, name, x, y, 120, color),
  label(`${id}-text`, text, x, y + 105, 44, colors.ink, [`${id}-icon`]),
  label(`${id}-date`, date, x, y + 158, 30, colors.quiet, [`${id}-icon`], undefined, undefined, 'annotation'),
];

export function dottedVertical(x: number, from: number, to: number) {
  const strokes: string[] = [];
  for (let y = from; y < to; y += 38) strokes.push(`M${x} ${y} v18`);
  return strokes.join(' ');
}

export const chapterTag = (
  id: string,
  chapter: string,
  title: string,
  circleX: number,
  _textX: number,
  y: number,
  lineX: number,
  lineFrom: number,
  lineTo: number,
): Stroke[] => [
  circle(`${id}-circle`, circleX, y, 116, colors.teal),
  label(`${id}-number`, chapter, circleX, y, 60, colors.teal, [`${id}-circle`]),
  leftLabel(`${id}-title`, title, circleX + 78, y, 44, colors.ink, [`${id}-circle`]),
  pen(`${id}-line`, dottedVertical(lineX, lineFrom, lineTo), colors.quiet, 6, .65, 1.2),
];

const DrawMark = memo(function DrawMark({id, draw, progress, opacity}: DrawStroke) {
  return <g data-ink={id} opacity={opacity}>{draw(progress)}</g>;
});

type BoardProps = {
  timeline: BoardTimeline;
  inkById: Readonly<Record<string, readonly Stroke[]>>;
  showWholeCaption?: boolean;
  speechWindows?: readonly {start: number; end: number}[];
};

export function BoardAt({timeline, inkById, showWholeCaption, speechWindows, frame, sketchedWipe, part = 'all'}: BoardProps & {frame: number; sketchedWipe?: boolean; part?: 'all' | 'sheet'}) {
  const state = boardInkFrame(timeline, inkById, frame);
  const speaking = !speechWindows?.length || speechWindows.some(({start, end}) => start <= frame && frame < end);
  const draw = ({id, strokes}: typeof state.drawings[number]) =>
    <g key={id}>{strokes.map(stroke => <DrawMark key={stroke.id} {...stroke}/>)}</g>;
  return (
    <BoardStage
      board={BOARD}
      camera={state.camera}
      caption={speaking ? state.caption : ''}
      showWholeCaption={showWholeCaption}
      part={part}
    >
      {state.drawings.filter(item => !item.erased || !state.wipe).map(draw)}
      {state.wipe && <BoardWipe area={state.wipe.area} p={state.wipe.progress}
        camera={state.camera} sketched={sketchedWipe}>{state.drawings.filter(item => item.erased).map(draw)}</BoardWipe>}
    </BoardStage>
  );
}

export function BoardPlayer(props: BoardProps) {
  return <SmoothMarkerPath.Provider value><LegacyBoardPlayer {...props}/></SmoothMarkerPath.Provider>;
}

function LegacyBoardPlayer({timeline, inkById, showWholeCaption, speechWindows}: BoardProps) {
  const frame = useCurrentFrame();
  const {turn, camera} = boardTimelineState(timeline, frame);
  if (!turn) return <BoardAt timeline={timeline} inkById={inkById} frame={frame}
    showWholeCaption={showWholeCaption} speechWindows={speechWindows}/>;
  return <AbsoluteFill>
    <AbsoluteFill><BoardAt timeline={timeline} inkById={inkById} frame={frame} part="sheet"/></AbsoluteFill>
    <PageTurn p={turn.progress}>
      <AbsoluteFill><BoardAt timeline={timeline} inkById={inkById} frame={turn.from} part="sheet"/></AbsoluteFill>
    </PageTurn>
    <AbsoluteFill><BoardStage board={BOARD} camera={camera} caption="" part="frame">{null}</BoardStage></AbsoluteFill>
  </AbsoluteFill>;
}
