import {getLength, getPointAtLength} from '@remotion/paths';
import {Stage} from '../../styles-v2/frame';
import type {Stroke} from '../part1/chapterCore';
import {inkBounds} from './boardInk';
import {pageFrameProblems, pageSize, videoFrame} from './pageFrame';
import type {PictureInk} from './pictureStoryboard';
import type {BoardRect} from './timeline';

export type SheetArt = {id: string; x: number; y: number; scale: number; strokes: readonly Stroke[];
  introductions?: Readonly<Record<string, readonly PictureInk[]>>};
export type SheetWindow = {id: string; title: string; lines: readonly string[]; focus: string; camera: BoardRect};
type Anchor = {art: string; stroke: string};
export type ContinuousProof = {art: readonly SheetArt[]; screens: readonly SheetWindow[];
  links: readonly {from: Anchor; to: Anchor; stroke: Stroke}[]};
export const sheetInk = '#283330';
export const sheetAccent = '#a63f23';

function worldBounds(art: SheetArt, stroke: Stroke) {
  const box = inkBounds(stroke, 1);
  if (!box) return [];
  const {x, y, scale} = art;
  return [{x: x + box.x * scale, y: y + box.y * scale, width: box.width * scale, height: box.height * scale}];
}

function fits(frame: BoardRect, box: BoardRect, inset = 0) {
  return box.x >= frame.x + frame.width * inset && box.x + box.width <= frame.x + frame.width * (1 - inset) &&
    box.y >= frame.y + frame.height * inset && box.y + box.height <= frame.y + frame.height * (1 - inset);
}

function joinBounds(bounds: readonly BoardRect[]): BoardRect {
  const x = Math.min(...bounds.map(box => box.x));
  const y = Math.min(...bounds.map(box => box.y));
  return {x, y, width: Math.max(...bounds.map(box => box.x + box.width)) - x,
    height: Math.max(...bounds.map(box => box.y + box.height)) - y};
}

function wholeCamera(proof: ContinuousProof) {
  const bounds = joinBounds([...proof.art.flatMap(art => art.strokes.flatMap(stroke => worldBounds(art, stroke))),
    ...proof.links.flatMap(({stroke}) => inkBounds(stroke, 1) ?? [])]);
  const size = pageSize(Math.max(bounds.width / videoFrame.width, bounds.height / videoFrame.height) / .90);
  return {x: bounds.x + (bounds.width - size.width) / 2, y: bounds.y + (bounds.height - size.height) / 2, ...size};
}

function overlap(a: BoardRect, b: BoardRect) {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return {x, y, width: Math.min(a.x + a.width, b.x + b.width) - x,
    height: Math.min(a.y + a.height, b.y + b.height) - y};
}

export function continuousProblems(proof: ContinuousProof): string[] {
  if (!proof.art?.length || !proof.screens.length) return ['Place the illustration on the canvas before adding camera windows'];
  const issues: string[] = [];
  const artById = new Map(proof.art.map(art => [art.id, art]));
  const near = (a: number, b: number) => Math.abs(a - b) <= 45;
  const ids = new Set<string>();
  const headings: {x: number; y: number}[] = [];
  for (const [index, screen] of proof.screens.entries()) {
    const {id, camera, focus} = screen;
    issues.push(...pageFrameProblems(id, camera, camera));
    if (ids.has(id)) issues.push(id + ': repeated screen ID');
    ids.add(id);
    const art = artById.get(focus);
    if (!art) {
      issues.push(id + ': camera needs a focal drawing');
      continue;
    }
    const bounds = art.strokes.flatMap(stroke => {
      const boxes = worldBounds(art, stroke);
      if (boxes.some(box => !fits(camera, box, .05))) issues.push(id + ': ' + stroke.id + ' exceeds the 5% safe area');
      if (stroke.id === 'heading' || stroke.mark?.textRole === 'heading') {
        const [box] = boxes;
        if (box) headings.push({x: (box.x - camera.x) / camera.width * videoFrame.width,
          y: (box.y - camera.y) / camera.height * videoFrame.height});
      }
      return boxes;
    });
    if (!bounds.length || !screen.lines.length) issues.push(id + ': a screen needs visible ink and a caption');
    else {
      const used = joinBounds(bounds);
      if (used.width < camera.width * .5 || used.height < camera.height * .4) issues.push(id + ': main drawing is too small for the screen');
    }
    for (const neighbour of proof.art.filter(drawing => drawing.id !== focus)) {
      for (const stroke of neighbour.strokes.filter(stroke => stroke.mark?.kind === 'text')) {
        const [box] = worldBounds(neighbour, stroke);
        if (!box) continue;
        const visible = overlap(camera, box);
        if (visible.width > 0 && visible.height > 0 && !fits(camera, box, .05)) {
          issues.push(id + ': neighbouring label ' + stroke.id + ' is cut off or outside the 5% safe area');
        }
      }
    }
    if (!index) continue;
    const previous = proof.screens[index - 1];
    const shared = overlap(camera, previous.camera);
    if (shared.width <= 0 || shared.height <= 0) issues.push(id + ': consecutive camera windows must overlap');
    const links = proof.links.filter(link => link.from.art === previous.focus && link.to.art === focus);
    if (!links.length) issues.push(id + ': continue the previous drawing into this view');
    for (const {from, to, stroke} of links) {
      const path = stroke.path?.d;
      const anchor = ({art, stroke}: Anchor) => {
        const drawing = artById.get(art);
        const target = drawing?.strokes.find(item => item.id === stroke);
        return drawing && target ? worldBounds(drawing, target)[0] : undefined;
      };
      const touches = (point: {x: number; y: number}, box: BoardRect | undefined) => box &&
        point.x >= box.x - 12 && point.x <= box.x + box.width + 12 &&
        point.y >= box.y - 12 && point.y <= box.y + box.height + 12;
      const length = path ? getLength(path) : 0;
      const points = path && length > 0 ? Array.from({length: 65}, (_, i) => getPointAtLength(path, length * i / 64)).filter(point => point !== null) : [];
      if (!points.length || !touches(points[0], anchor(from)) || !touches(points.at(-1)!, anchor(to)) ||
          !points.some(point => fits(shared, {...point, width: 0, height: 0}))) {
        issues.push(id + ': ' + stroke.id + ' is detached or sits in a gap between views');
      }
    }
  }
  for (const {from, to, stroke} of proof.links) {
    if (!proof.screens.some((screen, index) => screen.focus === to.art && proof.screens[index - 1]?.focus === from.art)) {
      issues.push(stroke.id + ': a continuation must join the drawings in two consecutive views');
    }
  }
  const windows = proof.screens.map(screen => screen.camera);
  if (windows.length >= 4 && windows.every(window => near(window.width, windows[0].width)) &&
      windows.every(window => windows.some(other => other !== window && near(other.x, window.x)) &&
        windows.some(other => other !== window && near(other.y, window.y)))) {
    issues.push('Arrange the illustration along a flow instead of equal cells in rows and columns');
  }
  if (headings.some(heading => headings.filter(other => near(other.x, heading.x) && near(other.y, heading.y)).length >= 3)) {
    issues.push('Place labels near their drawing instead of repeating a heading in the same corner');
  }
  const whole = wholeCamera(proof);
  const ink = joinBounds(proof.art.flatMap(art => art.strokes.flatMap(stroke => worldBounds(art, stroke))));
  if (ink.width / whole.width < .70 || ink.height / whole.height < .72) issues.push('The whole illustration leaves a blank band across the screen');
  return issues;
}

export function ContinuousSheet({proof, screenId}: {proof: ContinuousProof; screenId: string}) {
  const screen = screenId ? proof.screens.find(view => view.id === screenId) : undefined;
  if (screenId && !screen) throw new Error('Unknown screen ' + screenId);
  const camera = screen?.camera ?? wholeCamera(proof);
  const zoom = videoFrame.width / camera.width;
  return <Stage background="#fffef8">
    <g transform={`scale(${zoom}) translate(${-camera.x} ${-camera.y})`}>
      {proof.links.map(({stroke}) => <g key={stroke.id}>{stroke.draw(1)}</g>)}
      {proof.art.map(art => <g key={art.id} transform={`translate(${art.x} ${art.y}) scale(${art.scale})`}>
        {art.strokes.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
      </g>)}
    </g>
  </Stage>;
}
