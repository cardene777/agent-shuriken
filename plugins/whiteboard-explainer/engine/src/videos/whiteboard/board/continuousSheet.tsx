import {getLength, getPointAtLength} from '@remotion/paths';
import {Stage} from '../../styles-v2/frame';
import {pen, type Stroke} from '../part1/chapterCore';
import {inkBounds, teachingViewport} from './boardInk';
import {pageFrameProblems, pageSize, videoFrame} from './pageFrame';
import type {PictureInk} from './pictureStoryboard';
import type {BoardRect} from './timeline';
import {connector, drawingClearance, type ConnectorStroke} from './teachingDrawingParts';
import {CaptionBand} from './BoardStage';

export type SheetArt = {id: string; x: number; y: number; scale: number; strokes: readonly Stroke[];
  introductions?: Readonly<Record<string, readonly PictureInk[]>>};
export type SheetWindow = {id: string; title: string; lines: readonly string[]; focus: string; include?: readonly string[]; camera: BoardRect};
export type GroupingLook = 'open-enclosures' | 'dividers';
type Anchor = {art: string; stroke: string};
export type Overview = {
  art: readonly SheetArt[];
  clusters: readonly {id: string; parts: readonly string[]}[];
  links: readonly {from: Anchor; to: Anchor; stroke: ConnectorStroke}[];
  labels: readonly {label: Anchor; own: Anchor; above?: boolean}[];
};
export type ChapterBeat = {line: string; window: string; show?: readonly string[]; draw?: readonly string[]; erase?: string;
  requires?: readonly string[]; overview?: true; offset?: number; afterTitle?: true};
export type ContinuousProof = {animation?: {beats: readonly ChapterBeat[]; temporary: readonly SheetArt[];
  windows: Readonly<Record<string, BoardRect>>;
  enclosures: readonly string[]; stages?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>}; art: readonly SheetArt[]; screens: readonly SheetWindow[]; overview?: Overview;
  links: readonly {showIn: string; reason: string; from: Anchor; to: Anchor; stroke: ConnectorStroke}[]};
export const sheetInk = '#283330';
export const sheetAccent = '#a63f23';

export function worldBounds(art: SheetArt, stroke: Stroke) {
  const box = inkBounds(stroke, 1);
  if (!box) return [];
  const {x, y, scale} = art;
  return [{x: x + box.x * scale, y: y + box.y * scale, width: box.width * scale, height: box.height * scale}];
}

function fits(frame: BoardRect, box: BoardRect, inset = 0) {
  return box.x >= frame.x + frame.width * inset && box.x + box.width <= frame.x + frame.width * (1 - inset) &&
    box.y >= frame.y + frame.height * inset && box.y + box.height <= frame.y + frame.height * (1 - inset);
}

export function joinBounds(bounds: readonly BoardRect[]): BoardRect {
  const x = Math.min(...bounds.map(box => box.x));
  const y = Math.min(...bounds.map(box => box.y));
  return {x, y, width: Math.max(...bounds.map(box => box.x + box.width)) - x,
    height: Math.max(...bounds.map(box => box.y + box.height)) - y};
}

export function restingArtworkProblems(art: readonly SheetArt[], camera: BoardRect) {
  const issues: string[] = [];
  const scale = videoFrame.width / camera.width;
  if (!Number.isFinite(scale) || scale <= 0 || Math.abs(scale - videoFrame.height / camera.height) > scale * 1e-6) {
    issues.push('The camera must use the same scale on both axes');
  }
  const safeArea = {
    x: camera.x + camera.width * .05, y: camera.y + camera.height * .05,
    width: camera.width * .90, height: (teachingViewport.height - 14) / scale - camera.height * .05,
  };
  const endpoints = art.flatMap(part => part.strokes.flatMap(stroke => {
    if (!('connector' in stroke)) return [];
    const {from, to} = (stroke as ConnectorStroke).connector;
    return [from, to].map(point => ({x: part.x + point.x * part.scale, y: part.y + point.y * part.scale}));
  }));
  for (const part of art) {
    if (!Number.isFinite(part.scale) || part.scale <= 0) issues.push(part.id + ': use one positive scale for both axes');
    const strokes = part.strokes.flatMap(stroke => worldBounds(part, stroke).map(bounds => ({stroke, bounds})));
    for (const {stroke, bounds} of strokes) {
      if (!fits(safeArea, bounds)) issues.push(part.id + '/' + stroke.id + ': resting window cuts into a part or the caption margin');
      if (stroke.mark?.kind !== 'text' || stroke.mark.material) continue;
      const anchors = strokes.filter(candidate => candidate.stroke.mark?.kind !== 'text');
      const limit = Math.max(66, (stroke.mark.textSize ?? 48) * 1.65) * part.scale;
      const linked = 'connectorAnchor' in stroke && endpoints.some(point => distance(point, bounds) <= 37 * part.scale);
      const relation = /^[×✓＝？]+$/u.test(stroke.mark.text ?? '') && strokes.some(other =>
        other.stroke !== stroke && rectangleGap(bounds, other.bounds) < limit * 1.5 &&
        (other.stroke.mark?.kind !== 'text' || other.stroke.mark.material ||
          anchors.some(anchor => rectangleGap(other.bounds, anchor.bounds) <= limit)));
      if (!linked && !relation && !anchors.some(anchor => rectangleGap(bounds, anchor.bounds) <= limit)) {
        issues.push(part.id + '/' + stroke.id + ': text needs an adjacent drawing or connector');
      }
    }
  }
  return issues;
}

export function wholeCamera(proof: Pick<ContinuousProof, 'art'> & {links: readonly {stroke: Stroke}[]}) {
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

export function screenArtwork(proof: ContinuousProof, screen: SheetWindow): SheetArt[] {
  return [
    ...proof.links.filter(link => screen.id === link.showIn).map(({stroke}) =>
      ({id: stroke.id, x: 0, y: 0, scale: 1, strokes: [stroke]})),
    ...proof.art.filter(art => included(screen, art.id)),
  ];
}

function collectMarks(art: readonly SheetArt[], links: readonly {stroke: Stroke}[]) {
  return art.flatMap(art => art.strokes.map(stroke => ({
    id: art.id + '/' + stroke.id, stroke, box: worldBounds(art, stroke)[0], art,
  }))).concat(links.map(({stroke}) => ({
    id: stroke.id, stroke, box: inkBounds(stroke, 1)!, art: {id: '', x: 0, y: 0, scale: 1, strokes: []},
  })));
}

const distance = (point: {x: number; y: number}, box: BoardRect) =>
  Math.hypot(Math.max(0, box.x - point.x, point.x - box.x - box.width),
      Math.max(0, box.y - point.y, point.y - box.y - box.height));

function connectorProblems(marks: ReturnType<typeof collectMarks>) {
  const issues: string[] = [];
  const samples = ({stroke, art}: typeof marks[number], step: number) => {
    if (!stroke.path) return [];
    const length = getLength(stroke.path.d);
    const segments = Math.max(1, Math.ceil(length * art.scale / step));
    return Array.from({length: segments + 1}, (_, i) => getPointAtLength(stroke.path!.d, length * i / segments))
      .filter(point => point !== null).map(point => ({x: art.x + point.x * art.scale, y: art.y + point.y * art.scale}));
  };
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
  return issues;
}

export function continuousProblems(proof: ContinuousProof): string[] {
  if (!proof.art?.length || !proof.screens.length) return ['Place the illustration on the canvas before adding camera windows'];
  const issues: string[] = [];
  const artById = new Map(proof.art.map(art => [art.id, art]));
  const marks = collectMarks(proof.art, proof.links);
  issues.push(...connectorProblems(marks));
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
  if (proof.overview) issues.push(...overviewProblems(proof.overview, proof.screens.map(screen => screen.id)));
  else {
    const whole = wholeCamera(proof);
    const ink = joinBounds(proof.art.flatMap(art => art.strokes.flatMap(stroke => worldBounds(art, stroke))));
    if (ink.width / whole.width < .70 || ink.height / whole.height < .77) issues.push('The whole illustration leaves a blank band across the screen');
  }
  return issues;
}

const rectangleGap = (a: BoardRect, b: BoardRect) => Math.hypot(
  Math.max(0, a.x - b.x - b.width, b.x - a.x - a.width),
  Math.max(0, a.y - b.y - b.height, b.y - a.y - a.height),
);

export function overviewProblems(overview: Overview, viewIds: readonly string[]) {
  const issues = connectorProblems(collectMarks(overview.art, overview.links));
  const parts = new Map(overview.art.map(art =>
    [art.id, joinBounds(art.strokes.flatMap(stroke => worldBounds(art, stroke)))]));
  const entries = overview.clusters.flatMap(({id, parts: ids}) => {
    const boxes = ids.flatMap(part => parts.get(part) ?? []);
    if (!boxes.length || boxes.length !== ids.length) {
      issues.push(id + ': whole-view cluster needs known drawing parts');
      return [];
    }
    const internal = boxes.length < 2 ? 0 : Math.max(...boxes.map(box =>
      Math.min(...boxes.filter(other => other !== box).map(other => rectangleGap(box, other)))));
    return [{id, box: joinBounds(boxes), internal}];
  });
  const assigned = overview.clusters.flatMap(cluster => cluster.parts);
  if (overview.clusters.length !== viewIds.length || viewIds.some(id => !entries.some(entry => entry.id === id)) ||
      assigned.length !== parts.size || new Set(assigned).size !== parts.size) {
    issues.push('The whole view needs one cluster per scene, with each drawing part assigned once');
  }
  for (const [i, a] of entries.entries()) {
    for (const b of entries.slice(i + 1)) {
      const gap = rectangleGap(a.box, b.box);
      const minimum = Math.max(96, 1.5 * Math.max(a.internal, b.internal));
      if (gap < minimum) issues.push(`Whole view ${a.id}/${b.id}: gap ${Math.round(gap)}px is under ${Math.round(minimum)}px`);
    }
  }
  const mark = ({art, stroke}: Anchor) => {
    const item = overview.art.find(part => part.id === art);
    const part = item?.strokes.find(mark => mark.id === stroke);
    const bounds = item && part && worldBounds(item, part)[0];
    return item && part && bounds ? {item, part, bounds} : undefined;
  };
  const onArt = (anchor: Anchor) => mark(anchor)?.bounds;
  const edgePoint = (target: ReturnType<typeof mark>, x: number) => {
    if (!target?.part.path) return undefined;
    const {item, part} = target;
    const path = part.path!.d;
    const length = getLength(path);
    const points = Array.from({length: Math.ceil(length / 5) + 1}, (_, i) => getPointAtLength(path, Math.min(length, i * 5)))
      .flatMap(pt => pt ? [{x: item.x + pt.x * item.scale, y: item.y + pt.y * item.scale}] : []);
    return points.reduce<(typeof points)[number] | undefined>((best, pt) =>
      !best || Math.abs(x - pt.x) < Math.abs(x - best.x) ? pt : best, undefined);
  };
  for (const {label, own, above} of overview.labels) {
    const text = onArt(label), target = mark(own);
    if (!text || !target) {
      issues.push(label.stroke + ': missing whole-view label or its drawing');
      continue;
    }
    const x = text.x + text.width / 2, y = text.y + text.height / 2;
    const attachment = edgePoint(target, x);
    const distanceTo = (other: ReturnType<typeof mark>) => {
      const point = edgePoint(other, x);
      return point ? Math.hypot(x - point.x, y - point.y)
        : other ? rectangleGap({x, y, width: 0, height: 0}, other.bounds) : Infinity;
    };
    const competing = overview.labels.filter(other => other.own.art === own.art && other.own.stroke !== own.stroke);
    if (distanceTo(target) > 100 || (above && (!attachment || text.y + text.height + 12 > attachment.y)) ||
        competing.some(other => distanceTo(mark(other.own)) < distanceTo(target))) {
      issues.push(label.stroke + ': keep the whole-view label close to its own drawing above the arrow');
    }
  }
  for (const {from, to, stroke} of overview.links) {
    const start = onArt(from), end = onArt(to);
    const {from: a, to: b} = stroke.connector;
    if (!start || !end || rectangleGap(start, {...a, width: 0, height: 0}) > 40 ||
        rectangleGap(end, {...b, width: 0, height: 0}) > 40) issues.push(stroke.id + ': whole-view link needs visible endpoints');
  }
  const camera = wholeCamera(overview);
  const ink = joinBounds([...parts.values()]);
  if (ink.width / camera.width < .86 || ink.height / camera.height < .86) {
    issues.push('The whole view needs ink within 7% of each edge');
  }
  return issues;
}

type Group = Overview['clusters'][number];
type Link = Overview['links'][number];
const quietInk = '#8e9387';

export function clusterBounds(art: readonly SheetArt[], parts: readonly string[]) {
  return joinBounds(art.filter(item => parts.includes(item.id))
    .flatMap(item => item.strokes.flatMap(stroke => worldBounds(item, stroke))));
}

function compactGroups(art: readonly SheetArt[], clusters: readonly Group[], links: readonly Link[]) {
  const scene = clusterBounds(art, art.map(item => item.id));
  const moves = new Map(clusters.flatMap(group => {
    const box = clusterBounds(art, group.parts);
    const x = (scene.x + scene.width / 2 - box.x - box.width / 2) * .09;
    const y = (scene.y + scene.height / 2 - box.y - box.height / 2) * .085;
    return group.parts.map(id => [id, {x, y}] as const);
  }));
  return {
    art: art.map(item => {
      const offset = moves.get(item.id) ?? {x: 0, y: 0};
      return {...item, x: item.x + offset.x, y: item.y + offset.y};
    }),
    links: links.map(link => {
      const from = moves.get(link.from.art) ?? {x: 0, y: 0};
      const to = moves.get(link.to.art) ?? {x: 0, y: 0};
      const {from: a, to: b} = link.stroke.connector;
      return {...link, stroke: connector(link.stroke.id, {x: a.x + from.x, y: a.y + from.y},
        {x: b.x + to.x, y: b.y + to.y}, {accent: true})};
    }),
  };
}

export function openEnclosure(id: string, {x, y, width, height}: BoardRect, i = 0) {
      const top = y - 38, bottom = y + height + 31;
      const left = x - 27, right = x + width + 28;
      const midX = x + width / 2, midY = y + height / 2;
      const shoulder = Math.min(140, width * .22, height * .24);
      const lift = i % 2 ? 15 : -14;
      const start = midX - width * (i % 2 ? .20 : .07);
      const gap = Math.min(150, width * .28);
  return pen(id, `M${start} ${top + 4}
        C${left + shoulder * 1.6} ${top - 12} ${left + shoulder * .6} ${top - 17} ${left + 9} ${top + shoulder * .5}
        C${left - 24} ${top + shoulder * 1.1} ${left - 16} ${midY - 34} ${left - 4} ${midY + 19}
        Q${left + 4} ${bottom + 3} ${left + shoulder} ${bottom - 2}
        C${midX - width * .28} ${bottom + 9} ${midX - width * .13} ${bottom + lift} ${midX + width * .17} ${bottom + 3}
        Q${right - shoulder * .55} ${bottom + 16} ${right - 3} ${bottom - shoulder * .39}
        M${right + 3} ${midY + height * .18}
        C${right + 19} ${midY - 4} ${right + 11} ${top + shoulder * .51} ${right - shoulder * .55} ${top + 7}
        C${right - shoulder} ${top - 12} ${midX + width * .20} ${top + lift} ${start + gap} ${top - 5}`, quietInk, 6);
}

function groupingStrokes(look: GroupingLook, art: readonly SheetArt[], clusters: readonly Group[]) {
  const boxes = clusters.map(group => ({id: group.id, ...clusterBounds(art, group.parts)}));
  if (look === 'open-enclosures') return boxes.map((box, i) => openEnclosure(box.id, box, i));
  return boxes.slice(1).flatMap((b, i) => {
    const a = boxes[i];
    const dx = b.x + b.width / 2 - (a.x + a.width / 2);
    const dy = b.y + b.height / 2 - (a.y + a.height / 2);
    const aFirst = Math.abs(dx) >= Math.abs(dy) ? dx >= 0 : dy >= 0;
    const [first, second] = aFirst ? [a, b] : [b, a];
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const start = horizontal ? first.x + first.width : first.y + first.height;
    const end = horizontal ? second.x : second.y;
    if (end - start < 30) return [];
    const s = (start + end) / 2;
    const lo = horizontal ? Math.max(a.y, b.y) : Math.max(a.x, b.x);
    const hi = horizontal ? Math.min(a.y + a.height, b.y + b.height) : Math.min(a.x + a.width, b.x + b.width);
    const c = (lo + hi) / 2;
    const h = Math.min(146, Math.max(84, (hi - lo) * .38));
    const d = horizontal ? `M${s - 7} ${c - h} Q${s + 13} ${c - h * .38} ${s + 3} ${c + 7}
      Q${s - 13} ${c + h * .58} ${s + 6} ${c + h}`
      : `M${c - h} ${s + 6} Q${c - h * .38} ${s - 11} ${c + 6} ${s + 1}
      Q${c + h * .58} ${s + 12} ${c + h} ${s - 7}`;
    return [pen(a.id + '-' + b.id, d, quietInk, 8)];
  });
}

export function ContinuousSheet({proof, screenId, grouping}: {proof: ContinuousProof; screenId: string; grouping?: GroupingLook}) {
  const screen = screenId ? proof.screens.find(view => view.id === screenId) : undefined;
  if (screenId && !screen) throw new Error('Unknown screen ' + screenId);
  if (screen && !grouping) return <SheetStill camera={screen.camera} art={screenArtwork(proof, screen)}/>;
  const overview = !screen && proof.overview;
  const links = overview ? overview.links : proof.links.filter(link => !screen || screen.id === link.showIn);
  const art = overview ? overview.art : proof.art.filter(art => !screen || included(screen, art.id));
  const entering = screen && links.find(link => link.to.art === screen.focus && link.from.art !== screen.focus)?.from.art;
  const clusters = overview ? overview.clusters : entering ? [
    {id: entering, parts: [entering]},
    {id: screen!.id, parts: art.filter(item => item.id !== entering).map(item => item.id)},
  ] : [];
  const arranged = grouping && clusters.length ? compactGroups(art, clusters, links) : {art, links};
  const marks = grouping ? groupingStrokes(grouping, arranged.art, clusters) : [];
  const camera = screen?.camera ?? wholeCamera({art: arranged.art, links: [...arranged.links, ...marks.map(stroke => ({stroke}))]});
  const zoom = videoFrame.width / camera.width;
  return <Stage background="#fffef8">
    <g transform={`scale(${zoom}) translate(${-camera.x} ${-camera.y})`}>
      {marks.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
      {arranged.links.map(({stroke}) => <g key={stroke.id}>{stroke.draw(1)}</g>)}
      {arranged.art.map(art => <g key={art.id} transform={`translate(${art.x} ${art.y}) scale(${art.scale})`}>
        {art.strokes.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
      </g>)}
    </g>
  </Stage>;
}

export function SheetStill({camera, art, caption}: {camera: BoardRect; art: readonly SheetArt[]; caption?: string}) {
  const zoom = videoFrame.width / camera.width;
  return <Stage background="#fffef8">
    <g transform={`scale(${zoom}) translate(${-camera.x} ${-camera.y})`}>
      {art.map(item => <g key={item.id} transform={`translate(${item.x} ${item.y}) scale(${item.scale})`}>
        {item.strokes.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}
      </g>)}
    </g>
    {caption && <CaptionBand caption={caption}/>}
  </Stage>;
}
