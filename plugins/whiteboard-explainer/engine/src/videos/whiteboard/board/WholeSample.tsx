import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {colors, drawInOrder, DrawStroke} from './boardKit';
import {BoardStage} from './BoardStage';
import {PageTurn} from './PageTurn';
import {bigHeading, boxSeries, boxWidth, compactGap, fitBoardCamera, SMALL, wholeSlide} from './boardParts';
import {iconStrokes} from './icons';
import {sourceTimeline, sourceView, type Source} from './sourceCards';
import {boardTimelineState, createBoardTimeline, type BoardSlide} from './timeline';
import {enclosure, icon, label, pen, portedEdge, type Stroke} from '../part1/chapterCore';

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
  links?: string[];
  table?: {heading: string; rows: string[]}[];
  sourceSummary?: boolean;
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

function card(id: string, y: number, {icon: name, title, lines, style}: Card,
  index: number, series: ReturnType<typeof boxSeries>, position: number): Stroke[] {
  if (!Object.hasOwn(iconStrokes, name)) throw new Error('Unknown board icon: ' + name);
  const color = style === 'no' ? colors.vermilion : index === 0 ? colors.teal : violet;
  const {width, positions} = series;
  const x = positions[position];
  const strokes = [
    series.frame(position, id, y, 432, color, [], style === 'question'),
    icon(id + '-icon', name as IconName, x, y - 156, 72, color, [id]),
    label(id + '-title', title, x, y - 70, 56, colors.ink, [id, id + '-icon']),
    pen(id + '-divider', `M${x - width / 2 + 32} ${y - 34}h${width - 64}`, colors.pale, 5),
    ...lines.map((line, lineIndex) =>
      label(id + '-line-' + lineIndex, line, x, y + 71 + (lineIndex - (lines.length - 1) / 2) * 66,
        56, lineIndex === 0 ? color : colors.ink, [id, id + '-result'])),
  ];
  if (style === 'yes' || style === 'no') {
    strokes.push(icon(id + '-result', style === 'yes' ? 'check' : 'cross', x + width / 2 - 50,
      y + 164, 62, color, [id]));
  }
  if (style === 'document') {
    const d = 'M' + (x + width / 2 - 72) + ' ' + (y - 216) + 'l70 68h-70z';
    strokes.push(pen(id + '-fold', d, color, 6));
  }
  return strokes;
}

function comparisonTable(id: string, x: number, y: number, columns: NonNullable<Scene['table']>): Stroke[] {
  const tableId = id + '-table';
  const left = x + 160;
  const top = y + 274;
  const width = 1600;
  const rowHeight = 100;
  const height = rowHeight * (columns[0].rows.length + 1);
  const columnWidth = width / columns.length;
  const strokes = [enclosure(tableId, left + width / 2, top + height / 2, width, height, violet)];
  for (const [column, {heading, rows}] of columns.entries()) {
    const start = left + column * columnWidth;
    if (column) strokes.push(pen(`${id}-column-${column}`, `M${start} ${top}v${height}`, colors.pale, 5));
    for (const [row, value] of [heading, ...rows].entries()) {
      if (row && column === 0) {
        strokes.push(pen(`${id}-row-${row}`, `M${left} ${top + row * rowHeight}h${width}`, colors.pale, 5));
      }
      const inset = row === 0 ? 8 : row === rows.length ? -8 : 0;
      if (value) strokes.push(label(`${id}-cell-${column}-${row}`, value, start + columnWidth / 2,
        top + (row + .5) * rowHeight + inset, 56, row === 0 || column === 0 ? colors.teal : colors.ink, [tableId]));
    }
  }
  return strokes;
}

export function createWholeSheet(id: string, title: string, scenes: Scene[], sources: Source[] = [], lang: 'en' | 'ja' = 'en') {
  const ink: Record<string, Stroke[]> = {};
  const slides: BoardSlide[] = [];
  const byScene: Record<string, string[]> = {};
  const details = scenes.filter(scene => !scene.sourceSummary);
  for (const [index, scene] of details.entries()) {
    const {x, y} = panels[index];
    const cards: Card[] = scene.cards ?? [
      {icon: 'person', title: 'Question', lines: [scene.title], style: 'question'},
      {icon: scene.captions[0].icon, title: 'On the board', lines: [scene.captions[0].label]},
    ];
    const drawingId = scene.id + '-panel';
    const linkId = scene.id + '-link';
    const bodyY = y + 538;
    const compact = cards.length === 3;
    const reverse = index >= 2 && scene.links === undefined && !compact;
    const widths = cards.map(({title, lines}) => boxWidth([title, ...lines], 56));
    const links = scene.table ? [] : scene.links ?? (compact ? [] : ['']);
    const gap = Math.max(links.length ? 154 : 0, compactGap(Math.max(...widths)));
    const series = boxSeries(drawingId, 'row', widths, x + 960, gap);
    const slot = (index: number) => reverse ? cards.length - 1 - index : index;
    ink[drawingId] = [
      bigHeading(drawingId + '-heading', scene.title, x + 960, y + 210),
      ...(scene.table ? comparisonTable(drawingId, x, y, scene.table) : cards.flatMap(
        (entry, cardIndex) => card(cardId(scene, cardIndex), bodyY, entry, cardIndex, series, slot(cardIndex)),
      )),
    ];
    ink[linkId] = links.flatMap((text, linkIndex) => [
      portedEdge(linkId + '-arrow-' + linkIndex, cardId(scene, linkIndex), reverse ? 'left' : 'right', .5,
        cardId(scene, linkIndex + 1), reverse ? 'right' : 'left', .5, colors.teal),
      ...(text ? [label(linkId + '-text-' + linkIndex, text,
        (series.positions[slot(linkIndex)] + series.positions[slot(linkIndex + 1)]) / 2, bodyY - 96, 56, colors.teal)] : []),
    ]);
    byScene[scene.id] = [];
    for (const [i, caption] of scene.captions.entries()) {
      const frameId = captionId(scene, i);
      byScene[scene.id].push(frameId);
      if (caption.view === 'whole') {
        const strip = id + '-overview';
        ink[strip] = [
          enclosure(strip + '-frame', 1920, 1000, 1840, 143, violet),
          ...details.map((step, stepIndex) => label(
            strip + '-step-' + stepIndex, step.summary ?? step.title.split(' ')[0],
            1250 + stepIndex * 450, 1000, 56, colors.ink, [strip + '-frame'],
          )),
        ];
        if (details.length === 4 && details.every(step => !step.table && step.links === undefined && step.cards?.length !== 3)) {
          ink[strip].push(
            portedEdge(strip + '-across', cardId(scenes[0], 1), 'right', .5, cardId(scenes[1], 0), 'left', .5, violet),
            portedEdge(strip + '-down', cardId(scenes[1], 1), 'bottom', .5, cardId(scenes[2], 0), 'top', .5, violet),
            portedEdge(strip + '-back', cardId(scenes[2], 1), 'left', .5, cardId(scenes[3], 0), 'right', .5, violet),
          );
        }
        const overview = wholeSlide(frameId, caption.text, 0, 0);
        slides.push({...overview, steps: [overview.steps[0], {type: 'draw', ids: [strip], seconds: 1.9}, overview.steps[1]]});
      } else if (i === 0) {
        const marks = [...ink[drawingId], ...ink[linkId]].flatMap(({mark}) => mark ? [mark] : []);
        slides.push({id: frameId, caption: caption.text, steps: [
          {type: 'camera', to: fitBoardCamera(marks), seconds: 1.4},
          {type: 'draw', ids: [drawingId], seconds: 2.8},
          ...(links.length ? [{type: 'draw' as const, ids: [linkId], seconds: 1.35}] : []),
          {type: 'hold', seconds: 3},
        ]});
      } else {
        slides.push({id: frameId, caption: caption.text, steps: [{type: 'hold', seconds: 2.5}]});
      }
    }
  }
  const summary = scenes.at(-1);
  if (summary?.sourceSummary) {
    const drawing = summary.id + '-timeline';
    const strokes = sourceTimeline(drawing, summary.title, sources, lang);
    ink[drawing] = strokes;
    byScene[summary.id] = summary.captions.map((caption, index) => {
      const id = captionId(summary, index);
      const steps: BoardSlide['steps'] = index === 0 ? [
        {type: 'turn', to: sourceView(strokes), seconds: .36},
        {type: 'replace', ids: [drawing], seconds: 1 / FPS},
        {type: 'hold', seconds: 3.4},
      ] : [{type: 'hold', seconds: 3.4}];
      slides.push({id, caption: caption.text, steps});
      return id;
    });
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
    {state.drawings.map(({id, progress, together}) => <g key={id}>{drawInOrder(sheet.ink[id] ?? [], progress, together)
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
