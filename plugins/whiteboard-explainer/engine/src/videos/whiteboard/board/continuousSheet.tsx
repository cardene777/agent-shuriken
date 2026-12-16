import {Stage} from '../../styles-v2/frame';
import {PathArrow} from '../kit';
import type {Stroke} from '../part1/chapterCore';
import {inkBounds} from './boardInk';
import {pageFrameProblems, pageSize, videoFrame} from './pageFrame';
import type {PictureInk} from './pictureStoryboard';

export type SheetScreen = {id: string; title: string; lines: readonly string[]; strokes: readonly Stroke[];
  introductions?: Readonly<Record<string, readonly PictureInk[]>>};
export type ContinuousProof = {columns: number; screens: readonly SheetScreen[]};
export const sheetInk = '#283330';
export const sheetAccent = '#a63f23';

function sheetCells({columns, screens}: ContinuousProof) {
  const {width, height} = pageSize();
  return screens.map((screen, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const x = (row % 2 === 0 ? column : columns - 1 - column) * width;
    return {screen, x, y: row * height, width, height};
  });
}

export function continuousProblems(proof: ContinuousProof): string[] {
  if (!Number.isInteger(proof.columns) || proof.columns < 1 || !proof.screens.length) return ['Set a column count and at least one screen'];
  const ids = new Set<string>();
  return sheetCells(proof).flatMap(({screen, x, y, width, height}) => {
    const frame = {x, y, width, height};
    const issues = pageFrameProblems(screen.id, frame, frame);
    if (ids.has(screen.id)) issues.push(screen.id + ': repeated screen ID');
    ids.add(screen.id);
    const bounds = screen.strokes.flatMap(stroke => {
      const box = inkBounds(stroke, 1);
      if (!box) return [];
      if (box.x < width * .05 || box.y < height * .05 ||
          box.x + box.width > width * .95 || box.y + box.height > height * .95) {
        issues.push(screen.id + ': ' + stroke.id + ' exceeds the 5% safe area');
      }
      return [box];
    });
    if (!bounds.length || !screen.lines.length) issues.push(screen.id + ': a screen needs visible ink and a caption');
    else {
      const usedWidth = Math.max(...bounds.map(box => box.x + box.width)) - Math.min(...bounds.map(box => box.x));
      const usedHeight = Math.max(...bounds.map(box => box.y + box.height)) - Math.min(...bounds.map(box => box.y));
      if (usedWidth < width * .5 || usedHeight < height * .4) issues.push(screen.id + ': main drawing is too small for the screen');
    }
    return issues;
  });
}

export function ContinuousSheet({proof, screenId}: {proof: ContinuousProof; screenId: string}) {
  const cells = sheetCells(proof);
  const {width, height} = videoFrame;
  const single = screenId ? cells.find(cell => cell.screen.id === screenId) : undefined;
  if (screenId && !single) throw new Error('Unknown screen ' + screenId);
  const scale = single ? 1 : .9 / Math.max(Math.min(proof.columns, cells.length), Math.ceil(cells.length / proof.columns));
  const right = Math.max(...cells.map(cell => cell.x)) + width;
  const bottom = Math.max(...cells.map(cell => cell.y)) + height;
  const x = single ? -single.x : (width - scale * right) / 2;
  const y = single ? -single.y : (height - scale * bottom) / 2;
  return <Stage background="#fffef8">
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {(single ? [single] : cells).map(cell => <g key={cell.screen.id} transform={`translate(${cell.x} ${cell.y})`}>
        {cell.screen.strokes.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
      </g>)}
      {!single && cells.slice(1).map((to, index) => {
        const from = cells[index];
        const dx = Math.sign(to.x - from.x);
        const dy = Math.sign(to.y - from.y);
        const cx = (from.x + to.x + width) / 2;
        const cy = (from.y + to.y + height) / 2;
        const tipX = cx + 90 * dx;
        const tipY = cy + 90 * dy;
        return <PathArrow key={to.screen.id} color={sheetAccent} width={12}
          d={`M${cx - 90 * dx} ${cy - 90 * dy} Q${cx - 14 * dy} ${cy + 14 * dx} ${tipX} ${tipY}
            l${-34 * dx - 26 * dy} ${-34 * dy + 26 * dx} L${tipX} ${tipY} l${-34 * dx + 26 * dy} ${-34 * dy - 26 * dx}`}/>;
      })}
    </g>
  </Stage>;
}
