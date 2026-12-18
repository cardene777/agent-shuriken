import {brushSides} from './board/brushProfile.cjs';
import {iconStrokes} from './board/icons';
import {getLength, getPointAtLength, getTangentAtLength} from '@remotion/paths';
import {createContext, useContext, useId, type ReactNode} from 'react';
import {Label, Stage} from '../styles-v2/frame';
import {kinds, type DrawingTool} from './board/drawingTools.cjs';

export const ink = '#273940';
export const teal = '#137e92';
export const vermilion = '#bd5335';
export const gold = '#dbb751';

export type Point = {x: number; y: number};
export type Area = Point & {w: number; h: number};
export const boardInterior: Area = {x: 960, y: 473.5, w: 1718, h: 797};
type Timed = {p?: number; color?: string};
type Pen = Timed & {width?: number; inkPhase?: number; tip?: boolean; tipAngle?: number; tipInward?: boolean; opacity?: number};

const clamp = (value: number) => Math.max(0, Math.min(value, 1));
const sampleCache = new Map<string, Point[]>();

export function pathSamples(d: string) {
  const existing = sampleCache.get(d);
  if (existing) return existing;
  const length = getLength(d);
  const count = Math.max(1, Math.ceil(length / 3));
  const samples = Array.from({length: count + 1}, (_, i) =>
    getPointAtLength(d, Math.min(length * (i / count), Math.max(0, length - 1e-6))))
    .filter((sample): sample is Point => sample !== null);
  sampleCache.set(d, samples);
  return samples;
}

export const PresentationMarker = createContext(false);
export const SmoothMarkerPath = createContext(false);
export const ActiveDrawingTool = createContext<DrawingTool>('fine-ink');
export const BoardBrushScale = createContext(1);
export const UprightWritingTool = createContext(false);

export function MarkerTip({x, y, color, angle = -48, tool: requestedTool}: Point &
  {color: string; angle?: number; tool?: DrawingTool}) {
  const presentation = useContext(PresentationMarker);
  const inheritedTool = useContext(ActiveDrawingTool);
  const tool = requestedTool ?? inheritedTool;
  const transform = `translate(${x} ${y}) rotate(${angle})${presentation ? ' scale(1.6)' : ''}`;
  if (tool === kinds.reference) return <g data-marker-tip="" data-drawing-tool={tool} transform={transform}>
    <path d="M0 0 4-8H14V8H4Z" fill="#edbd27" stroke={ink} strokeWidth="1.3"/>
    <rect x="13" y="-11" width="52" height="22" rx="4" fill="#fff1ab" stroke={ink} strokeWidth="1.5"/>
    <path d="M22-10H30V10H22Z M55-10H60V10H55Z" fill="#d5a928"/>
  </g>;
  if (tool === kinds.judgment) return <g data-marker-tip="" data-drawing-tool={tool} transform={transform}>
    <path d="M0 0 8-3 16-4V4L8 3Z" fill="#a63f23"/>
    <path d="M15-4H21V4H15Z" fill={ink}/>
    <rect x="20" y="-6" width="36" height="12" rx="5" fill="#bd5335" stroke={ink} strokeWidth="1.4"/>
    <path d="M23-4H34" stroke="#f9e1d7" strokeWidth="1.5" strokeLinecap="round"/>
  </g>;
  return <g data-marker-tip="" data-drawing-tool={tool} transform={transform}>
    <path d="M0 0 7 -4 11 -5V5L7 4Z" fill={color}/>
    <path d="M10 -5H17V5H10Z" fill={ink}/>
    <rect x="16" y="-7" width="36" height="14" rx="4" fill="#fcfcf7" stroke={ink} strokeWidth="1.4"/>
    <path d="M37 -5H48V5H37Z" fill={presentation ? '#348d83' : color}/>
  </g>;
}

function Brush({
  samples, curve, p = 1, color = ink, width = 7, inkPhase, tip = false, tipAngle, tipInward = false, opacity = 1,
}: Pen & {samples: Point[]; curve?: string}) {
  const smoothPath = useContext(SmoothMarkerPath);
  const smooth = useContext(PresentationMarker) || smoothPath;
  width *= useContext(BoardBrushScale);
  if (p <= 0) return null;
  const distance = (samples.length - 1) * clamp(p);
  const index = Math.floor(distance);
  const a = samples[index];
  const b = samples[index + 1] ?? a;
  const exact = smooth && curve && p < 1 ? curveTip(curve, p) : null;
  const end = exact?.point ?? {x: a.x + (b.x - a.x) * (distance - index), y: a.y + (b.y - a.y) * (distance - index)};
  const visible = samples.slice(0, Number.isInteger(distance) && distance > 0 ? index : index + 1);
  visible.push(end);
  const [left, right] = brushSides(visible, width, inkPhase);
  const previous = visible.at(-2) ?? a;
  const angle = tipInward ? Math.atan2(-end.y, -end.x) * 180 / Math.PI
    : tipAngle ?? exact?.angle ?? Math.atan2(previous.y - end.y, previous.x - end.x) * 180 / Math.PI;
  return <g>
    <g fill={color} opacity={opacity}>
      <path d={`M${left.concat(right.reverse()).map(point => `${point.x},${point.y}`).join('L')}Z`}/>
      <circle cx={end.x} cy={end.y} r={width * .4}/>
    </g>
    {tip && p < 1 && <MarkerTip {...end} color={color} angle={angle}/>}
  </g>;
}

export function curveTip(d: string, progress: number) {
  const length = getLength(d);
  const at = Math.min(Math.max(0, length - 1e-6), length * clamp(progress));
  const point = getPointAtLength(d, at);
  const tangent = getTangentAtLength(d, at);
  return point && tangent ? {point, angle: Math.atan2(-tangent.y, -tangent.x) * 180 / Math.PI} : null;
}

export function weightedTrace(paths: readonly string[], progress: number) {
  if (progress >= 1) return paths.map(() => 1);
  if (progress <= 0) return paths.map(() => 0);
  const lengths = paths.map(d => getLength(d));
  const traveled = clamp(progress) * lengths.reduce((total, length) => total + length, 0);
  let offset = 0;
  return lengths.map(length => {
    const current = traveled - offset;
    offset += length;
    if (!length || current < -1e-8) return 0;
    if (length - current < 1e-8) return 1;
    return Math.max(1e-6, clamp(current / length));
  });
}

export function Trace({d, p = 1, ...pen}: Pen & {d: string}) {
  const smooth = useContext(PresentationMarker);
  if (p <= 0) return null;
  const strokes = d.match(/M[^M]*/g) ?? [];
  const amounts = smooth && strokes.length > 1 ? weightedTrace(strokes, p) : undefined;
  return <>{strokes.map((stroke, i) => {
    const progress = amounts?.[i] ?? clamp(p * strokes.length - i);
    if (progress === 0) return null;
    const samples = pathSamples(stroke);
    return samples.length > 1 ? <Brush key={i} samples={samples} curve={stroke} {...pen} p={progress}/> : null;
  })}</>;
}

export function Connector({from, to, ...pen}: Pen & {from: Point; to: Point}) {
  const count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 5));
  const samples = Array.from({length: count + 1}, (_, i) => ({
    x: from.x + (to.x - from.x) * i / count,
    y: from.y + (to.y - from.y) * i / count,
  }));
  return <Brush samples={samples} {...pen}/>;
}

type Boundary = (point: Point) => number;
const pointGap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mixPoint = (a: Point, b: Point, p: number) => ({x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p});

export function distanceToSegment(point: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const fraction = dx || dy ? clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy)) : 0;
  return pointGap(point, mixPoint(a, b, fraction));
}

export function boxBoundary({x, y, w, h}: Area): Boundary {
  return point => Math.hypot(Math.max(0, Math.abs(point.x - x) - w / 2), Math.max(0, Math.abs(point.y - y) - h / 2));
}

export type BoxSide = 'left' | 'right' | 'top' | 'bottom';

// Returns a stable connection point on a box edge. Using fractions such as
// 1 / 3 and 2 / 3 keeps multiple connections symmetric without changing the
// existing center-to-center arrow helpers.
export function boxSidePort({x, y, w, h}: Area, side: BoxSide, position = .5): Point {
  const p = Math.max(0, Math.min(position, 1));
  if (side === 'left') return {x: x - w / 2, y: y - h / 2 + h * p};
  if (side === 'right') return {x: x + w / 2, y: y - h / 2 + h * p};
  if (side === 'top') return {x: x - w / 2 + w * p, y: y - h / 2};
  return {x: x - w / 2 + w * p, y: y + h / 2};
}

export function penBoundary(d: string, origin: Point, width: number, scale = 1): Boundary {
  const strokes = (d.match(/M[^M]*/g) ?? []).map(stroke => {
    const points = pathSamples(stroke);
    const [left, right] = brushSides(points, width);
    return {outline: left.concat(right.reverse()), end: points.at(-1)!};
  });
  return point => {
    const local = {x: (point.x - origin.x) / scale, y: (point.y - origin.y) / scale};
    let gap = Infinity;
    for (const {outline, end} of strokes) {
      let inside = false;
      for (let i = 0; i < outline.length; i++) {
        const a = outline[i];
        const b = outline[(i + 1) % outline.length];
        if ((a.y > local.y) !== (b.y > local.y) && local.x < a.x + (b.x - a.x) * (local.y - a.y) / (b.y - a.y)) {
          inside = !inside;
        }
        gap = Math.min(gap, distanceToSegment(local, a, b));
      }
      if (inside) return 0;
      gap = Math.min(gap, pointGap(local, end) - width * .4);
    }
    return Math.max(0, gap) * scale;
  };
}

const headSide = 28;
const headDepth = headSide * Math.sqrt(3) / 2;

// The first and last points of d are ports on the objects. Trim toward the
// middle of the route so both gaps are measured against the visible ink.
function trimToGap(points: Point[], boundary: Boundary, gap: number) {
  const index = points.findIndex(point => boundary(point) >= gap);
  if (index < 1) return points;
  const near = points[index - 1];
  const far = points[index];
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    if (boundary(mixPoint(near, far, mid)) < gap) lo = mid;
    else hi = mid;
  }
  return [mixPoint(near, far, hi), ...points.slice(index)];
}

function backAlong(points: Point[], distance: number) {
  for (let i = points.length - 1; i > 0; i--) {
    const end = points[i];
    const before = points[i - 1];
    const length = pointGap(end, before);
    if (length >= distance) return {point: mixPoint(end, before, distance / length), index: i};
    distance -= length;
  }
  return {point: points[0], index: 1};
}

export function arrowGeometry(d: string, from: Boundary, to: Boundary, gap?: 0) {
  const samples = pathSamples(d);
  const fromStart = gap === 0 ? samples : trimToGap(samples, from, 16);
  const centerline = gap === 0 ? fromStart : trimToGap([...fromStart].reverse(), to, 13).reverse();
  const tip = centerline.at(-1)!;
  const tangent = getTangentAtLength(d, getLength(d) - 1e-6);
  const direction = Math.atan2(tangent?.y ?? 0, tangent?.x ?? 1);
  const cos = Math.cos(direction);
  const sin = Math.sin(direction);
  const base = {x: tip.x - headDepth * cos, y: tip.y - headDepth * sin};
  const left = {x: base.x + headSide / 2 * sin, y: base.y - headSide / 2 * cos};
  const right = {x: base.x - headSide / 2 * sin, y: base.y + headSide / 2 * cos};
  const join = backAlong(centerline, headDepth - 3);
  return {centerline, shaft: [...centerline.slice(0, join.index), join.point], tip, left, right, direction};
}

export function arrowStrokePath(shaft: string, {tip, left, right}: Pick<ReturnType<typeof arrowGeometry>, 'tip' | 'left' | 'right'>) {
  // Return to the tip along the first wing before drawing the second.
  return `${shaft} L${left.x} ${left.y} L${tip.x} ${tip.y} L${right.x} ${right.y}`;
}

export function PathArrow({d, p = 1, color = ink, width = 7, opacity = 1}: Pen & {d: string}) {
  if (p <= 0) return null;
  const length = getLength(d);
  const distance = length * clamp(p);
  const point = p < 1 ? getPointAtLength(d, distance) : null;
  const tangent = point && getTangentAtLength(d, distance);
  return <>
    <path data-arrow-ink="" d={d} fill="none" stroke={color} strokeWidth={width} opacity={opacity}
      strokeLinecap="round" strokeLinejoin="round"
      strokeDasharray={p < 1 ? `${distance} ${length}` : undefined}/>
    {point && tangent && <MarkerTip {...point} color={color}
      angle={Math.atan2(-tangent.y, -tangent.x) * 180 / Math.PI}/>}
  </>;
}

export function writingWidth(text: string, size: number) {
  return Array.from(text).reduce((width, char) => width + (/^[\x20-\x7e]$/.test(char) ? .57 : 1), 0) * size;
}

export function Writing({x, y, size = 52, children, p = 1, color = ink, weight = 690, naturalWidth = false}: Timed & Point & {
  size?: number; children: string; weight?: number; naturalWidth?: boolean;
}) {
  const clip = useId();
  const uprightTool = useContext(UprightWritingTool);
  if (p <= 0) return null;
  const width = writingWidth(children, size);
  const left = x - width / 2 - 3;
  const cursor = left + (width + 6) * p;
  return <>
    {p < 1 && <defs><clipPath id={clip}>
      <rect x={left} y={y - size} width={cursor - left} height={size * 2}/>
    </clipPath></defs>}
    <Label x={x} y={y} fontSize={size} fontWeight={weight} fill={color}
      textLength={naturalWidth ? undefined : width} lengthAdjust={naturalWidth ? undefined : 'spacingAndGlyphs'}
      clipPath={p < 1 ? `url(#${clip})` : undefined}>
      {children}
    </Label>
    {p < 1 && <MarkerTip x={cursor} y={y + Math.sin(p * width / 7) * size * .19} color={color} angle={uprightTool ? -37 : 37}/>}
  </>;
}

// The bounds describe the straight edges. Slight curvature is confined to the corners and outline.
export function outline(w: number, h: number) {
  const l = -w / 2;
  const r = w / 2;
  const t = -h / 2;
  const b = h / 2;
  return `M${l} 0 C${l + 1} ${t * .38} ${l - 4} ${t * .75} ${l} ${t + 16}
    Q${l} ${t + 2} ${l + 13} ${t + 2} C${l * .56} ${t - 5} ${r * .46} ${t + 5} ${r - 13} ${t}
    Q${r} ${t} ${r - 1} ${t + 15} C${r - 7} ${t * .66} ${r + 4} ${b * .64} ${r - 2} ${b - 14}
    Q${r - 2} ${b} ${r - 16} ${b} C${r * .57} ${b - 6} ${l * .53} ${b + 3} ${l + 12} ${b}
    Q${l - 1} ${b} ${l} ${b - 16} C${l + 5} ${b * .67} ${l - 1} ${b * .24} ${l} 0Z`;
}

export function Slip({w, h, p = 1, color = ink, children}: Timed & {
  w: number; h: number; children?: ReactNode;
}) {
  const d = outline(w, h);
  return <>
    {p >= 1 && <path d={d} fill={`${color}09`}/>}
    <Trace d={d} p={p} color={color} tip tipInward width={7}/>
    {children}
  </>;
}

export function StickyNote({w, h, p = 1, color = teal, children}: Timed & {
  w: number; h: number; children?: ReactNode;
}) {
  const d = `M${-w / 2} ${-h / 2} Q0 ${-h / 2 - 3} ${w / 2} ${-h / 2 + 1}
    L${w / 2 - 1} ${h / 2 - 23} l-25 23 H${-w / 2 + 2}Z`;
  return <>
    {p >= 1 && <path d={d} fill={`${color}16`}/>}
    <Trace d={d} p={p} color={color} tip tipInward width={6}/>
    <Trace d={`M${w / 2 - 26} ${h / 2} v-22 h25`} p={p >= 1 ? 1 : 0} color={color} width={4}/>
    {children}
  </>;
}

const ring = 'M0 -49 C29 -51 49 -25 49 0 C51 29 26 49 0 49 C-29 50 -48 26 -49 0 C-48 -27 -28 -48 0 -49Z';

export function Ring({diameter, p = 1, color = ink, width = 6, tip = false}: Timed & {
  diameter: number; width?: number; inkPhase?: number; tip?: boolean;
}) {
  return <g transform={`scale(${diameter / 104})`}><Trace d={ring} p={p} color={color} width={width} tip={tip} tipInward/></g>;
}

export function Dot({diameter, p = 1, color = teal}: Timed & {diameter: number}) {
  return <g transform={`scale(${diameter / 104})`}>
    {p >= .7 && <path d={ring} fill={`${color}26`}/>}
    <Trace d={ring} p={clamp(p / .7)} color={color} width={7}/>
    <Trace d="M-13 1 Q-10 -11 2 -10 Q15 -8 13 4 Q9 15 -3 12 Q-13 10 -13 1Z"
      p={p} color={color} width={10} tip/>
  </g>;
}

export type IconName = keyof typeof iconStrokes;
export const iconNames = Object.keys(iconStrokes) as IconName[];

export function iconBoundary(name: IconName, origin: Point, size: number) {
  return penBoundary(iconStrokes[name].join(' '), origin, 6, size / 110);
}

export function PenIcon({name, size, p = 1, color = ink}: Timed & {name: IconName; size: number}) {
  const strokes = iconStrokes[name];
  return <g transform={`scale(${size / 110})`}>
    {strokes.map((d, i) => {
      const progress = clamp(p * strokes.length - i);
      return progress > 0 && <Trace key={d} d={d} p={progress} color={color} width={6} tip/>;
    })}
  </g>;
}

export function speechOutline(w: number, h: number) {
  const x = w / 2;
  const y = h / 2;
  return `M${x} ${y - 21} Q${x} ${y - 3} ${x - 18} ${y - 3} H${-x + 107}
    L${-x + 50} ${y + 28} L${-x + 62} ${y - 3} H${-x + 16} Q${-x} ${y - 3} ${-x} ${y - 21}
    V${-y + 16} Q${-x} ${-y} ${-x + 16} ${-y}
    Q0 ${-y - 3} ${x - 16} ${-y} Q${x} ${-y} ${x} ${-y + 16} V${y - 21}Z`;
}

export function SpeechBubble({w, h, p = 1, color = ink, children}: Timed & {
  w: number; h: number; children: ReactNode;
}) {
  const d = speechOutline(w, h);
  return <>
    {p >= 1 && <path d={d} fill={`${color}0b`}/>}
    <Trace d={d} p={p} color={color} tip tipInward width={6}/>
    <g transform="translate(0 -5)">{children}</g>
  </>;
}

export function BoardSweep({area, p, children}: {area: Area; p: number; children: ReactNode}) {
  const id = useId();
  if (p <= 0) return <>{children}</>;
  if (p >= 1) return null;
  const {x, y, w, h} = area;
  const left = x - w / 2;
  const top = y - h / 2;
  const rows = 3;
  const rowHeight = h / rows;
  const pass = Math.floor(p * rows);
  const progress = p * rows - pass;
  const across = clamp(progress / .84);
  const down = pass < rows - 1 ? clamp((progress - .84) / .16) : 0;
  const reverse = pass % 2 === 1;
  const edge = left + w * (reverse ? 1 - across : across);
  const remaining = reverse ? edge - left : left + w - edge;
  return <>
    <defs><clipPath id={id}>
      <rect x={reverse ? left : edge} y={top + pass * rowHeight} width={remaining} height={rowHeight}/>
      <rect x={left} y={top + (pass + 1) * rowHeight} width={w} height={(rows - pass - 1) * rowHeight}/>
    </clipPath></defs>
    <g clipPath={`url(#${id})`}>{children}</g>
    <Eraser x={edge} y={top + (pass + .5 + down) * rowHeight + Math.sin(across * Math.PI * 2) * 12}
      w={88} h={rowHeight + 24}/>
  </>;
}

export function EraseDown({area: {x, y, w, h}, p, children}: {
  area: Area; p: number; children: ReactNode;
}) {
  const id = useId();
  if (p <= 0) return <>{children}</>;
  if (p >= 1) return null;
  const edge = y - h / 2 + h * p;
  return <>
    <defs><clipPath id={id}><rect x={x - w / 2} y={edge} width={w} height={h * (1 - p)}/></clipPath></defs>
    <g clipPath={`url(#${id})`}>{children}</g>
    <Eraser x={x} y={edge} w={82} h={34}/>
  </>;
}

export function Underline({x = 0, y, w, p = 1, color = teal}: Timed & {x?: number; y: number; w: number}) {
  return <g transform={`translate(${x} ${y})`}>
    <Trace d={`M${-w / 2} 2 Q0 -6 ${w / 2} 0`} width={16} p={p} color={color} opacity={.32} tip tipAngle={24}/>
  </g>;
}

export function Eraser({x, y, h, w = 64}: Point & {h: number; w?: number}) {
  return <g transform={`translate(${x} ${y})`}>
    <rect x={-w / 2 + 4} y={-h / 2 + 5} width={w} height={h} rx="11" fill="#263a4030"/>
    <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="11" fill={ink}/>
    <rect x={-w / 2 + 3} y={-h / 2 + 4} width={w - 15} height={h - 8} rx="8" fill="#bac7bf"/>
    <path d={`M${-w / 2 + 13} ${-h / 2 + 12}v${h - 24}`} stroke="#e7ede5" strokeWidth="4" strokeLinecap="round"/>
  </g>;
}

export function Wipe({area: {x, y, w, h}, p, children, tool = true}: {
  area: Area; p: number; children: ReactNode; tool?: boolean;
}) {
  const id = useId();
  if (p <= 0) return <>{children}</>;
  if (p >= 1) return null;
  const edge = x - w / 2 + w * p;
  return <>
    <defs><clipPath id={id}><rect x={edge} y={y - h / 2} width={w * (1 - p)} height={h}/></clipPath></defs>
    <g clipPath={`url(#${id})`}>{children}</g>
    {tool && <Eraser x={edge} y={y} h={h + 8}/>}
  </>;
}

export function Board({caption, children}: {caption: string; children: ReactNode}) {
  const id = useId();
  const {x, y, w, h} = boardInterior;
  const inside = {x: x - w / 2, y: y - h / 2, width: w, height: h};
  return <Stage background="#d6ddd8">
    <defs>
      <linearGradient id={`${id}-surface`} x2="0%" y2="100%">
        <stop stopColor="#fffffc"/><stop offset="1" stopColor="#e9efeb"/>
      </linearGradient>
      <linearGradient id={`${id}-metal`} x2="0%" y2="100%">
        <stop stopColor="#647579"/><stop offset=".22" stopColor="#e1e9e5"/>
        <stop offset=".45" stopColor="#93a6a2"/><stop offset="1" stopColor="#44595b"/>
      </linearGradient>
      <pattern id={`${id}-grid`} width="43" height="43" patternUnits="userSpaceOnUse">
        <circle cx="8" cy="8" r="1.4" fill="#829b95" opacity=".38"/>
      </pattern>
      <clipPath id={`${id}-rim`}><rect {...inside} rx="18"/></clipPath>
    </defs>
    <rect x="73" y="69" width="1774" height="853" rx="30" fill="#42565a" opacity=".20"/>
    <rect x="83" y="57" width="1754" height="836" rx="27" fill={`url(#${id}-metal)`} stroke="#405759" strokeWidth="2"/>
    <g clipPath={`url(#${id}-rim)`}>
      <rect {...inside} fill={`url(#${id}-surface)`}/>
      <rect {...inside} fill={`url(#${id}-grid)`}/>
      <path d="M120 100H1774L1556 460H120Z" fill="#fff" opacity=".26"/>
      {children}
    </g>
    <rect x="254" y="891" width="1412" height="13" rx="5" fill={`url(#${id}-metal)`}/>
    <rect x="88" y="938" width="1744" height="96" rx="22" fill={ink}/>
    <Label x={960} y={986} fontSize={Math.min(44, 1630 / writingWidth(caption, 1))}
      fontWeight={650} fill="#fffff9">{caption}</Label>
  </Stage>;
}
