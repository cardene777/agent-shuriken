import {memo} from 'react';
import {getBoundingBox} from '@remotion/paths';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {
  circle, icon, label, leftLabel, pen, type Stroke,
} from '../part1/chapterCore';
import {writingWidth, type Area, type IconName} from '../kit';
import {BoardStage} from './BoardStage';
import {BoardWipe} from './BoardWipe';
import {PageTurn} from './PageTurn';
import {boardTimelineState, type BoardSlide, type BoardTimeline} from './timeline';

export const BOARD = {width: 3840, height: 2160} as const;
export const colors = {
  ink: '#24343a',
  teal: '#167f8c',
  gold: '#b8892a',
  vermilion: '#c8553d',
  quiet: '#555663',
  pale: '#9aa0a6',
} as const;

const clamp = (value: number) => Math.max(0, Math.min(value, 1));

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

export type DrawStroke = Stroke & {progress: number};

export function drawInOrder(strokes: readonly Stroke[], progress: number, together = false): DrawStroke[] {
  if (together) return strokes.map(stroke => ({...stroke, progress}));
  const total = strokes.reduce((sum, stroke) => sum + stroke.weight, 0);
  let cursor = 0;
  return strokes.flatMap(stroke => {
    const next = cursor + stroke.weight;
    const strokeProgress = clamp((progress * total - cursor) / Math.max(0.001, next - cursor));
    cursor = next;
    return strokeProgress > 0 ? [{...stroke, progress: strokeProgress}] : [];
  });
}

export const DrawStroke = memo(function DrawStroke({id, draw, progress}: DrawStroke) {
  return <g data-ink={id}>{draw(progress)}</g>;
});

function inCamera(area: Area, camera: {x: number; y: number; width: number; height: number}): Area {
  const left = Math.max(area.x - area.w / 2, camera.x);
  const right = Math.min(area.x + area.w / 2, camera.x + camera.width);
  const top = Math.max(area.y - area.h / 2, camera.y);
  const bottom = Math.min(area.y + area.h / 2, camera.y + camera.height);
  if (right <= left || bottom <= top) return area;
  return {x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top};
}

function eraseArea(strokes: readonly Stroke[]): Area {
  const boxes = strokes.flatMap(stroke => {
    if (stroke.mark && !stroke.mark.virtual) {
      const {x, y, w, h} = stroke.mark;
      return [{x1: x - w / 2, y1: y - h / 2, x2: x + w / 2, y2: y + h / 2}];
    }
    if (stroke.route) {
      const points = stroke.route.arrow.centerline;
      return [{
        x1: Math.min(...points.map(point => point.x)),
        y1: Math.min(...points.map(point => point.y)),
        x2: Math.max(...points.map(point => point.x)),
        y2: Math.max(...points.map(point => point.y)),
      }];
    }
    if (stroke.path) {
      const box = getBoundingBox(stroke.path.d);
      return [{x1: box.x1, y1: box.y1, x2: box.x2, y2: box.y2}];
    }
    return [];
  });
  if (!boxes.length) return {x: BOARD.width / 2, y: BOARD.height / 2, w: BOARD.width, h: BOARD.height};
  const padding = 44;
  const left = Math.min(...boxes.map(box => box.x1)) - padding;
  const top = Math.min(...boxes.map(box => box.y1)) - padding;
  const right = Math.max(...boxes.map(box => box.x2)) + padding;
  const bottom = Math.max(...boxes.map(box => box.y2)) + padding;
  return {x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top};
}

type BoardProps = {
  timeline: BoardTimeline;
  inkById: Readonly<Record<string, readonly Stroke[]>>;
  showWholeCaption?: boolean;
};

function BoardAt({timeline, inkById, showWholeCaption, frame, part = 'all'}: BoardProps & {frame: number; part?: 'all' | 'sheet'}) {
  const state = boardTimelineState(timeline, frame);
  const drawn = state.drawings.map(({id, progress, together}) => ({
    id,
    strokes: inkById[id] ?? [],
    node: <g key={id}>{drawInOrder(inkById[id] ?? [], progress, together)
      .map(stroke => <DrawStroke key={`${id}-${stroke.id}`} {...stroke}/>)}</g>,
  }));
  const eraseAll = state.eraseProgress > 0;
  const erased = ({id}: {id: string}) => eraseAll || (state.partialErase?.ids.includes(id) ?? false);
  const erasing = drawn.filter(erased);
  const area = erasing.length ? inCamera(eraseArea(erasing.flatMap(({strokes}) => strokes)), state.camera) : undefined;
  return (
    <BoardStage
      board={BOARD}
      camera={state.camera}
      caption={state.caption}
      showWholeCaption={showWholeCaption}
      part={part}
    >
      {drawn.filter(item => !erased(item)).map(({node}) => node)}
      {area && <BoardWipe area={area} p={eraseAll ? state.eraseProgress : state.partialErase?.progress ?? 0}
        camera={state.camera}>{erasing.map(({node}) => node)}</BoardWipe>}
    </BoardStage>
  );
}

export function BoardPlayer({timeline, inkById, showWholeCaption}: BoardProps) {
  const frame = useCurrentFrame();
  const {turn, camera} = boardTimelineState(timeline, frame);
  if (!turn) return <BoardAt timeline={timeline} inkById={inkById} frame={frame} showWholeCaption={showWholeCaption}/>;
  return <AbsoluteFill>
    <AbsoluteFill><BoardAt timeline={timeline} inkById={inkById} frame={frame} part="sheet"/></AbsoluteFill>
    <PageTurn p={turn.progress}>
      <AbsoluteFill><BoardAt timeline={timeline} inkById={inkById} frame={turn.from} part="sheet"/></AbsoluteFill>
    </PageTurn>
    <AbsoluteFill><BoardStage board={BOARD} camera={camera} caption="" part="frame">{null}</BoardStage></AbsoluteFill>
  </AbsoluteFill>;
}
