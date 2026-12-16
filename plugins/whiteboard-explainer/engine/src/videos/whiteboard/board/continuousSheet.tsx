import {getLength, getPointAtLength} from '@remotion/paths';
import {Stage} from '../../styles-v2/frame';
import type {Stroke} from '../part1/chapterCore';
import {inkBounds} from './boardInk';
import {pageFrameProblems, pageSize, videoFrame} from './pageFrame';
import type {PictureInk} from './pictureStoryboard';
import type {BoardRect} from './timeline';
import {drawingClearance, type ConnectorStroke} from './teachingDrawingParts';

export type SheetArt = {id: string; x: number; y: number; scale: number; strokes: readonly Stroke[];
  introductions?: Readonly<Record<string, readonly PictureInk[]>>};
export type SheetWindow = {id: string; title: string; lines: readonly string[]; focus: string; include?: readonly string[]; camera: BoardRect};
type Anchor = {art: string; stroke: string};
export type ContinuousProof = {art: readonly SheetArt[]; screens: readonly SheetWindow[];
  links: readonly {showIn: string; reason: string; from: Anchor; to: Anchor; stroke: ConnectorStroke}[]};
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

function included(screen: SheetWindow, id: string) {
  return screen.focus === id || screen.include?.includes(id);
}

export function continuousProblems(proof: ContinuousProof): string[] {
  if (!proof.art?.length || !proof.screens.length) return ['Place the illustration on the canvas before adding camera windows'];
  const issues: string[] = [];
  const artById = new Map(proof.art.map(art => [art.id, art]));
  const marks = proof.art.flatMap(art => art.strokes.map(stroke => ({
    id: art.id + '/' + stroke.id, stroke, box: worldBounds(art, stroke)[0], art,
  }))).concat(proof.links.map(({stroke}) => ({
    id: stroke.id, stroke, box: inkBounds(stroke, 1)!, art: {id: '', x: 0, y: 0, scale: 1, strokes: []},
  })));
  const samples = ({stroke, art}: typeof marks[number], step: number) => {
    if (!stroke.path) return [];
    const length = getLength(stroke.path.d);
    const segments = Math.max(1, Math.ceil(length * art.scale / step));
    return Array.from({length: segments + 1}, (_, i) => getPointAtLength(stroke.path!.d, length * i / segments))
      .filter(point => point !== null).map(point => ({x: art.x + point.x * art.scale, y: art.y + point.y * art.scale}));
  };
  const distance = (point: {x: number; y: number}, box: BoardRect) =>
    Math.hypot(Math.max(0, box.x - point.x, point.x - box.x - box.width),
      Math.max(0, box.y - point.y, point.y - box.y - box.height));
  for (const line of marks.filter(mark => 'connector' in mark.stroke && mark.box)) {
    const points = samples(line, 5);
    const radius = (line.stroke.path?.width ?? 0) * line.art.scale / 2;
    for (const other of marks.filter(mark => mark !== line && mark.box)) {
      if (!points.some(point => distance(point, other.box) < drawingClearance + radius)) continue;
      const outline = other.stroke.mark ? [] : samples(other, 5);
      const clearance = drawingClearance + radius + (other.stroke.path?.width ?? 0) * other.art.scale / 2;
      if (!outline.length || points.some(point => outline.some(q => Math.hypot(point.x - q.x, point.y - q.y) < clearance))) {
        issues.push(line.id + ': line is too close to ' + other.id);
      }
    }
  }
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
    for (const id of screen.include ?? []) if (!artById.has(id)) issues.push(screen.id + ': unknown shared drawing ' + id);
    const visible = marks.filter(mark => included(screen, mark.art.id) ||
      proof.links.some(link => link.showIn === id && link.stroke === mark.stroke));
    const bounds = visible.flatMap(({stroke, box}) => {
      if (!box) return [];
      if (!fits(camera, box)) issues.push(id + ': resting view clips ' + stroke.id);
      if (!fits(camera, box, .05)) issues.push(id + ': ' + stroke.id + ' exceeds the 5% safe area');
      if (stroke.id === 'heading' || stroke.mark?.textRole === 'heading') {
        headings.push({x: (box.x - camera.x) / camera.width * videoFrame.width,
          y: (box.y - camera.y) / camera.height * videoFrame.height});
      }
      return [box];
    });
    if (!bounds.length || !screen.lines.length) issues.push(id + ': a screen needs visible ink and a caption');
    else {
      const used = joinBounds(bounds);
      if (used.width < camera.width * .5 || used.height < camera.height * .4) issues.push(id + ': main drawing is too small for the screen');
    }
    if (index) {
      const shared = overlap(camera, proof.screens[index - 1].camera);
      if (shared.width <= 0 || shared.height <= 0) issues.push(id + ': consecutive camera windows must overlap');
    }
  }
  for (const {showIn, from, to, stroke, reason} of proof.links) {
    const screen = proof.screens.find(view => view.id === showIn);
    const anchor = ({art, stroke}: Anchor) => marks.find(mark => mark.id === art + '/' + stroke);
    const a = anchor(from), b = anchor(to);
    const {from: start, to: end} = stroke.connector;
    const length = stroke.path ? getLength(stroke.path.d) : 0;
    if (!screen || !reason.trim() || !a?.box || !b?.box || a === b ||
        !('connectorAnchor' in a.stroke) || !('connectorAnchor' in b.stroke) ||
        !included(screen, from.art) || !included(screen, to.art) ||
        length > 315 || distance(start, a.box) > 37 || distance(end, b.box) > 37) {
      issues.push(stroke.id + ': attach both ends to real drawing parts in the same resting view');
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
  if (ink.width / whole.width < .70 || ink.height / whole.height < .77) issues.push('The whole illustration leaves a blank band across the screen');
  return issues;
}

export function ContinuousSheet({proof, screenId}: {proof: ContinuousProof; screenId: string}) {
  const screen = screenId ? proof.screens.find(view => view.id === screenId) : undefined;
  if (screenId && !screen) throw new Error('Unknown screen ' + screenId);
  const camera = screen?.camera ?? wholeCamera(proof);
  const zoom = videoFrame.width / camera.width;
  return <Stage background="#fffef8">
    <g transform={`scale(${zoom}) translate(${-camera.x} ${-camera.y})`}>
      {proof.links.filter(link => !screen || screen.id === link.showIn).map(({stroke}) => <g key={stroke.id}>{stroke.draw(1)}</g>)}
      {proof.art.filter(art => !screen || included(screen, art.id)).map(art => <g key={art.id} transform={`translate(${art.x} ${art.y}) scale(${art.scale})`}>
        {art.strokes.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
      </g>)}
    </g>
  </Stage>;
}
