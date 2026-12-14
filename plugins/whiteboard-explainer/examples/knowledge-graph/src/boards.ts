import story from '../story.json';
import {bigHeading, box, SMALL, wholeSlide} from './videos/whiteboard/board/boardParts';
import {colors} from './videos/whiteboard/board/boardKit';
import {createBoardTimeline, type BoardSlide} from './videos/whiteboard/board/timeline';
import {enclosure, icon, label, pen, portedEdge, type Stroke} from './videos/whiteboard/part1/chapterCore';
import {writingWidth, type IconName} from './videos/whiteboard/kit';
import {FPS, type Scene} from './videos/whiteboard/board/WholeSample';

export {FPS};

const violet = '#5b52e0';
const palette = {teal: colors.teal, violet, red: colors.vermilion, gold: colors.gold};
type Tone = keyof typeof palette;
type Block = {
  at: [x: number, y: number, width: number, height: number];
  lines: string[];
  tone?: Tone;
  symbol?: IconName;
  grid?: boolean;
  spacing?: number;
};
type Arrow = {
  from: number;
  to: number;
  y: number;
  text?: string;
  labelGap?: number;
};
type Drawing = {blocks: Block[]; arrows?: Arrow[]};
type Part = Scene & {drawing: Drawing};

const views = [{x: 0, y: 0}, {x: 1920, y: 0}, {x: 1920, y: 980}, {x: 0, y: 980}];
const bodySize = 56;
const lineSpacing = 70;

function drawBlock(id: string, block: Block, dx: number, dy: number): Stroke[] {
  const [x, y, width, height] = block.at;
  const color = palette[block.tone ?? 'teal'];
  const spacing = block.spacing ?? lineSpacing;
  const lines = block.lines.map((text, index) => [text, index === 0 ? color : colors.ink] as const);
  if (!block.symbol) {
    const frame = box(id, dx + x, dy + y, width, height, color, lines, {size: bodySize, gap: spacing / bodySize});
    if (!block.grid) return frame;
    const left = dx + x - width / 2;
    const firstDivider = dy + y - (lines.length - 2) * spacing / 2;
    return [frame[0], ...lines.slice(1).map((_, i) =>
      pen(id + '-grid-' + i, `M${left} ${firstDivider + i * spacing}h${width}`, colors.pale, 3)),
    ...frame.slice(1)];
  }
  const center = dx + x;
  const top = dy + y - (lines.length - 1) * spacing / 2;
  const titleWidth = writingWidth(lines[0][0], bodySize);
  const symbolId = id + '-symbol';
  return [
    enclosure(id, center, dy + y, width, height, color),
    icon(symbolId, block.symbol, center - titleWidth / 2 - 32, top, 48, color, [id]),
    ...lines.map(([text, ink], index) =>
      label(id + '-line-' + index, text, center + (index === 0 ? 36 : 0), top + index * spacing,
        bodySize, ink, [id, symbolId])),
  ];
}

function drawLinks(id: string, drawing: Drawing, dx: number, dy: number): Stroke[] {
  return (drawing.arrows ?? []).flatMap(({from, to, y, text, labelGap = 57}, index) => {
    const [leftX, leftY, leftWidth, leftHeight] = drawing.blocks[from].at;
    const [rightX, rightY, rightWidth, rightHeight] = drawing.blocks[to].at;
    const start = (y - leftY) / leftHeight + .5;
    const end = (y - rightY) / rightHeight + .5;
    const route = id + '-arrow-' + index;
    const middle = (leftX + leftWidth / 2 + rightX - rightWidth / 2) / 2;
    return [
      portedEdge(route, id + '-block-' + from, 'right', start, id + '-block-' + to, 'left', end, violet),
      ...(text ? [label(route + '-label', text, dx + middle, dy + y - labelGap, bodySize, violet)] : []),
    ];
  });
}

function chapterSheet(id: string, title: string, scenes: Part[]) {
  const ink: Record<string, Stroke[]> = {};
  const slides: BoardSlide[] = [];
  const byScene: Record<string, string[]> = {};
  for (const [index, scene] of scenes.entries()) {
    const {x, y} = views[index];
    const panel = scene.id + '-panel';
    const links = scene.id + '-links';
    ink[panel] = [
      bigHeading(panel + '-heading', scene.title, x + 960, y + 170),
      ...scene.drawing.blocks.flatMap((block, i) => drawBlock(scene.id + '-block-' + i, block, x, y)),
    ];
    ink[links] = drawLinks(scene.id, scene.drawing, x, y);
    byScene[scene.id] = scene.captions.map((caption, i) => {
      const frameId = scene.id + '-caption-' + (i + 1);
      if (caption.view === 'whole') {
        const strip = id + '-overview';
        ink[strip] = [
          enclosure(strip, 1920, 925, 3264, 126, colors.gold),
          label(strip + '-label', scenes.map(part => part.summary).join('　／　'),
            1920, 925, 64, colors.ink, [strip]),
        ];
        const overview = wholeSlide(frameId, caption.text, 0, 0);
        slides.push({...overview, steps: [
          overview.steps[0], {type: 'draw', ids: [strip], seconds: 1.6}, overview.steps[1],
        ]});
      } else if (i === 0) {
        const detail = {...SMALL, x, y};
        const connection = {x: x - 40, y: y - 22.5, width: 2000, height: 1125};
        slides.push({id: frameId, caption: caption.text, steps: [
          {type: 'camera', to: detail, seconds: 1.3},
          {type: 'draw', ids: [panel], seconds: 3.2},
          ...(ink[links].length ? [
            {type: 'camera', to: connection, seconds: .8},
            {type: 'draw', ids: [links], seconds: 1.5},
          ] as const : []),
          {type: 'hold', seconds: 4.5},
        ]});
      } else {
        slides.push({id: frameId, caption: caption.text, steps: [{type: 'hold', seconds: 3.5}]});
      }
      return frameId;
    });
  }
  return {id, title, ink, byScene, timeline: createBoardTimeline(slides, FPS, SMALL)};
}

export const boards = story.chapters.map(chapter =>
  chapterSheet(chapter.id, chapter.title, chapter.scenes as Part[]));
