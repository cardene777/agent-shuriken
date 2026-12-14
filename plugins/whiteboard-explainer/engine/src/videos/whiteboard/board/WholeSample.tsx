import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {colors, drawInOrder, DrawStroke} from './boardKit';
import {BoardStage} from './BoardStage';
import {PageTurn} from './PageTurn';
import {bigHeading, partSlide, SMALL, wholeSlide} from './boardParts';
import {iconStrokes} from './icons';
import {boardTimelineState, createBoardTimeline, type BoardSlide} from './timeline';
import {enclosure, icon, label, leftLabel, pen, portedEdge, type Stroke} from '../part1/chapterCore';

type IconName = keyof typeof iconStrokes;
export type Card = {
  icon: string;
  title: string;
  lines: string[];
  style?: 'question' | 'document' | 'yes' | 'no';
};
export type Scene = {
  id: string;
  title: string;
  summary?: string;
  cards?: Card[];
  captions: {text: string; label: string; icon: string; view?: 'whole'}[];
};

export const SHEET = {width: 3840, height: 2160};
export const FPS = 30;
const violet = '#5b52e0';
const panels = [
  {x: 0, y: 0},
  {x: 1920, y: 0},
  {x: 1920, y: 980},
  {x: 0, y: 980},
];
const captionId = (scene: Scene, i: number) => scene.id + '-caption-' + (i + 1);
const cardId = (scene: Scene, side: number) => scene.id + '-card-' + side;

function card(id: string, x: number, y: number, {icon: name, title, lines, style}: Card, index: number): Stroke[] {
  if (!Object.hasOwn(iconStrokes, name)) throw new Error('Unknown board icon: ' + name);
  const color = style === 'no' ? colors.vermilion : index === 0 ? colors.teal : violet;
  const strokes = [
    enclosure(id, x, y, 648, 450, color, [], style === 'question'),
    icon(id + '-icon', name as IconName, x - 219, y - 106, 90, color, [id]),
    leftLabel(id + '-title', title, x - 150, y - 106, 58, colors.ink, [id, id + '-icon']),
    pen(id + '-divider', 'M' + (x - 265) + ' ' + (y - 43) + 'h530', colors.pale, 5),
    ...lines.map((line, lineIndex) =>
      label(id + '-line-' + lineIndex, line, x, y + 64 + (lineIndex - (lines.length - 1) / 2) * 80,
        56, lineIndex === 0 ? color : colors.ink, [id, id + '-result'])),
  ];
  if (style === 'yes' || style === 'no') {
    strokes.push(icon(id + '-result', style === 'yes' ? 'check' : 'cross', x + 235, y + 173, 68, color, [id]));
  }
  if (style === 'document') {
    const d = 'M' + (x + 252) + ' ' + (y - 224) + 'l70 68h-70z';
    strokes.push(pen(id + '-fold', d, color, 6));
  }
  return strokes;
}

export function createWholeSheet(id: string, title: string, scenes: Scene[]) {
  const ink: Record<string, Stroke[]> = {};
  const slides: BoardSlide[] = [];
  const byScene: Record<string, string[]> = {};
  for (const [index, scene] of scenes.entries()) {
    const {x, y} = panels[index];
    const cards: Card[] = scene.cards ?? [
      {icon: 'person', title: 'Question', lines: [scene.title], style: 'question'},
      {icon: scene.captions[0].icon, title: 'On the board', lines: [scene.captions[0].label]},
    ];
    const drawingId = scene.id + '-panel';
    const linkId = scene.id + '-link';
    const bodyY = y + 538;
    const reverse = index >= 2;
    const [fromX, toX] = reverse ? [1420, 500] : [500, 1420];
    ink[drawingId] = [bigHeading(drawingId + '-heading', scene.title, x + 960, y + 170),
      ...card(cardId(scene, 0), x + fromX, bodyY, cards[0], 0),
      ...card(cardId(scene, 1), x + toX, bodyY, cards[1], 1)];
    ink[linkId] = [portedEdge(linkId + '-arrow', cardId(scene, 0), reverse ? 'left' : 'right', .5,
      cardId(scene, 1), reverse ? 'right' : 'left', .5, colors.teal)];
    byScene[scene.id] = [];
    for (const [i, caption] of scene.captions.entries()) {
      const frameId = captionId(scene, i);
      byScene[scene.id].push(frameId);
      if (caption.view === 'whole') {
        const strip = id + '-overview';
        ink[strip] = [
          enclosure(strip + '-frame', 1920, 1000, 1840, 143, violet),
          ...scenes.map((step, stepIndex) => label(
            strip + '-step-' + stepIndex, (stepIndex + 1) + '  ' + (step.summary ?? step.title.split(' ')[0]),
            1250 + stepIndex * 450, 1000, 56, colors.ink, [strip + '-frame'],
          )),
        ];
        if (scenes.length === 4) {
          ink[strip].push(
            portedEdge(strip + '-across', cardId(scenes[0], 1), 'right', .5, cardId(scenes[1], 0), 'left', .5, violet),
            portedEdge(strip + '-down', cardId(scenes[1], 1), 'bottom', .5, cardId(scenes[2], 0), 'top', .5, violet),
            portedEdge(strip + '-back', cardId(scenes[2], 1), 'left', .5, cardId(scenes[3], 0), 'right', .5, violet),
          );
        }
        const overview = wholeSlide(frameId, caption.text, 0, 0);
        slides.push({...overview, steps: [overview.steps[0], {type: 'draw', ids: [strip], seconds: 1.9}, overview.steps[1]]});
      } else if (i === 0) {
        slides.push(partSlide(frameId, caption.text, [drawingId], 2.8, [x, y, 1920],
          [x - 28, y - 15.75, 1976], linkId));
      } else {
        slides.push({id: frameId, caption: caption.text, steps: [{type: 'hold', seconds: 2.5}]});
      }
    }
  }
  return {id, title, ink, byScene, timeline: createBoardTimeline(slides, FPS, SMALL)};
}

type Sheet = ReturnType<typeof createWholeSheet>;
const TURN = 42;

export function wholeSampleDuration(sheets: readonly Sheet[]) {
  return sheets.reduce((sum, sheet) => sum + sheet.timeline.duration, 0) + (sheets.length - 1) * TURN;
}

function SheetDrawing({sheet, frame}: {sheet: Sheet; frame: number}) {
  const state = boardTimelineState(sheet.timeline, frame);
  return <AbsoluteFill><BoardStage board={SHEET} camera={state.camera} caption={state.caption} part="sheet">
    {state.drawings.map(({id, progress}) => <g key={id}>{drawInOrder(sheet.ink[id] ?? [], progress)
      .map(stroke => <DrawStroke key={stroke.id} {...stroke}/>)}</g>)}
  </BoardStage></AbsoluteFill>;
}

export function WholeSample({sheets}: {sheets: readonly Sheet[]}) {
  const frame = useCurrentFrame();
  let index = 0;
  let local = frame;
  while (index + 1 < sheets.length && local >= sheets[index].timeline.duration) {
    local -= sheets[index].timeline.duration + TURN;
    index += 1;
  }
  const sheet = sheets[index];
  const previous = local < 0 ? sheets[index - 1] : undefined;
  const sheetFrame = Math.max(0, local);
  const state = boardTimelineState(sheet.timeline, sheetFrame);
  return <AbsoluteFill>
    <SheetDrawing sheet={sheet} frame={sheetFrame}/>
    {previous && <PageTurn p={(TURN + local + 1) / TURN}>
      <SheetDrawing sheet={previous} frame={previous.timeline.duration - 1}/>
    </PageTurn>}
    <AbsoluteFill><BoardStage board={SHEET} camera={state.camera} caption={previous ? '' : state.caption} part="frame">
      {null}
    </BoardStage></AbsoluteFill>
  </AbsoluteFill>;
}
