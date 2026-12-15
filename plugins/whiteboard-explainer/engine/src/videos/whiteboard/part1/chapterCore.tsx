import {getLength} from '@remotion/paths';
import {iconStrokes} from '../board/icons';
import {type ReactNode} from 'react';
import {
  PathArrow, PenIcon, SpeechBubble, Trace, Writing,
  arrowGeometry, boxBoundary, boxSidePort, iconBoundary, outline, speechOutline, writingWidth,
  gold, ink, teal, type Area, type BoxSide, type IconName, type Point,
} from '../kit';

export type Mark = Area & {
  id: string;
  kind: 'text' | 'icon' | 'enclosure' | 'bar';
  parents: string[];
  group?: string;
  row?: string;
  column?: string;
  boxSeries?: {id: string; axis: 'row' | 'column'};
  sourceCard?: boolean;
  documentTextWidth?: number;
  kindBox?: true;
  nameOf?: string;
  kindTag?: {box: string; part: 'icon' | 'word'};
  spokenAs?: string;
  sourceTimeline?: 'paper' | 'implementation';
  stackRow?: {column: string; row: string};
  sideAttachment?: true;
  frameNote?: true;
  iconName?: IconName;
  text?: string;
  material?: true;
  textSize?: number;
  textRole?: 'body' | 'annotation' | 'heading';
  textRotation?: number;
  textLeft?: number;
  routeLabel?: {routeId: string; axis: 'horizontal' | 'vertical'; lineGap: number; targetSegment?: boolean};
  boundary?: ReturnType<typeof boxBoundary>;
  virtual?: boolean;
  metric?: number;
};

export type Route = {
  id: string;
  d: string;
  from: string;
  to: string;
  arrow: ReturnType<typeof arrowGeometry>;
  ports: {
    from: {point: Point; side: BoxSide; position: number};
    to: {point: Point; side: BoxSide; position: number};
  };
};

export type Stroke = {
  id: string;
  weight: number;
  inkLength?: number;
  outlinePath?: string;
  draw: (p: number) => ReactNode;
  mark?: Mark;
  markAt?: (p: number) => Mark | undefined;
  opacityAt?: (p: number) => number;
  progressAt?: (p: number) => number;
  writeOn?: boolean;
  route?: Route;
  path?: {d: string; width: number; arrow?: boolean};
};

const marks = new Map<string, Mark>();

function marked(stroke: Stroke & {mark: Mark}): Stroke {
  marks.set(stroke.mark.id, stroke.mark);
  return stroke;
}

export function hiddenMark(id: string, x: number, y: number, w: number, h: number): Stroke {
  return marked({
    id,
    weight: 0,
    mark: {id, x, y, w, h, kind: 'enclosure', parents: [], boundary: boxBoundary({x, y, w, h}), virtual: true},
    draw: () => null,
  });
}

export function label(
  id: string,
  text: string,
  x: number,
  y: number,
  size = 40,
  color = ink,
  parents: string[] = [],
  group?: string,
  row?: string,
  textRole: Mark['textRole'] = 'body',
): Stroke {
  return marked({
    id,
    weight: 1 + Array.from(text).length / 9,
    writeOn: true,
    mark: {
      id,
      text,
      x,
      y,
      w: writingWidth(text, size) + 4,
      h: size * 1.08,
      kind: 'text',
      parents,
      group,
      row,
      textSize: size,
      textRole,
      textRotation: 0,
    },
    draw: p => <Writing x={x} y={y} size={size} color={color} p={p}>{text}</Writing>,
  });
}

export function leftLabel(
  id: string,
  text: string,
  left: number,
  y: number,
  size = 40,
  color = ink,
  parents: string[] = [],
  group?: string,
  row?: string,
  column?: string,
  textRole: 'body' | 'annotation' = 'body',
): Stroke {
  const width = writingWidth(text, size) + 4;
  const stroke = label(id, text, left + width / 2, y, size, color, parents, group, row, textRole);
  stroke.mark!.textLeft = left;
  stroke.mark!.column = column;
  return stroke;
}

export function icon(
  id: string,
  name: IconName,
  x: number,
  y: number,
  size: number,
  color = teal,
  parents: string[] = [],
  group?: string,
): Stroke {
  return marked({
    id,
    weight: 1.6,
    inkLength: iconStrokes[name].reduce((sum, path) => sum + getLength(path), 0) * size / 110,
    mark: {
      id,
      x,
      y,
      w: size * .96,
      h: size * .94,
      kind: 'icon',
      parents,
      group,
      iconName: name,
      boundary: iconBoundary(name, {x, y}, size),
    },
    draw: p => <g transform={`translate(${x} ${y})`}><PenIcon name={name} size={size} color={color} p={p}/></g>,
  });
}

export function enclosure(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color = teal,
  parents: string[] = [],
  bubble = false,
  custom?: string,
): Stroke {
  const d = custom ?? (bubble ? speechOutline(w, h) : outline(w, h));
  return marked({
    id,
    weight: Math.max(1.2, (w + h) / 460),
    inkLength: getLength(d),
    outlinePath: d,
    mark: {id, x, y, w, h, kind: 'enclosure', parents, boundary: boxBoundary({x, y, w, h})},
    draw: p => <g transform={`translate(${x} ${y})`}>
      {bubble ? <SpeechBubble w={w} h={h} p={p} color={color}>{null}</SpeechBubble>
        : <Trace d={d} p={p} color={color} width={7} tip/>}
    </g>,
  });
}

export function pen(id: string, d: string, color = teal, width = 7, opacity = 1, weight = 1): Stroke {
  return {id, weight, path: {d, width},
    draw: p => <Trace d={d} p={p} color={color} width={width} opacity={opacity} tip/>};
}

export function panel(
  id: string,
  name: IconName,
  text: string,
  x: number,
  y: number,
  w: number,
  color = teal,
  parents: string[] = [],
  textColor = ink,
): Stroke[] {
  const inside = [...parents, id];
  const textWidth = writingWidth(text, 40);
  const actualWidth = Math.max(w, textWidth + 116);
  const center = x - (textWidth + 88) / 2;
  return [
    enclosure(id, x, y, actualWidth, 95, color, parents),
    icon(id + '-icon', name, center + 30, y, 62, color, inside, id),
    label(id + '-label', text, center + 88 + textWidth / 2, y, 40, textColor, inside, id),
  ];
}

export function bubble(
  id: string,
  text: string,
  x: number,
  y: number,
  w: number,
  color = teal,
  iconName?: IconName,
  parents: string[] = [],
): Stroke[] {
  const inside = [...parents, id];
  const frame = enclosure(id, x, y, w, 120, color, parents, true);
  if (!iconName) return [frame, label(id + '-label', text, x, y - 8, 40, ink, inside)];
  const textWidth = writingWidth(text, 40);
  const left = x - (textWidth + 92) / 2;
  return [
    frame,
    icon(id + '-icon', iconName, left + 30, y - 7, 60, color, inside, id),
    label(id + '-label', text, left + 92 + textWidth / 2, y - 7, 40, ink, inside, id),
  ];
}

export function circle(
  id: string,
  x: number,
  y: number,
  diameter: number,
  color = teal,
  parents: string[] = [],
): Stroke {
  const radius = diameter / 2;
  const stroke = enclosure(id, x, y, diameter, diameter, color, parents, false,
    `M0 ${-radius} A${radius} ${radius} 0 1 1 0 ${radius} A${radius} ${radius} 0 1 1 0 ${-radius}`);
  stroke.mark!.boundary = point => Math.max(0, Math.hypot(point.x - x, point.y - y) - radius);
  return stroke;
}

export function bar(
  id: string,
  value: number,
  x: number,
  y: number,
  length: number,
  color = teal,
  parents: string[] = [],
): Stroke {
  return marked({
    id,
    weight: Math.max(1, length / 220),
    inkLength: length,
    mark: {
      id,
      x: x + length / 2,
      y,
      w: length,
      h: 30,
      kind: 'bar',
      parents,
      metric: value,
      boundary: boxBoundary({x: x + length / 2, y, w: length, h: 30}),
    },
    draw: p => <Trace d={`M${x} ${y} H${x + length}`} p={p} color={color} width={24} tip/>,
  });
}

export function verticalBar(
  id: string,
  value: number,
  x: number,
  y: number,
  length: number,
  color = teal,
  parents: string[] = [],
): Stroke {
  return marked({
    id,
    weight: Math.max(1, length / 220),
    inkLength: length,
    mark: {
      id,
      x,
      y: y + length / 2,
      w: 30,
      h: length,
      kind: 'bar',
      parents,
      metric: value,
      boundary: boxBoundary({x, y: y + length / 2, w: 30, h: length}),
    },
    draw: p => <Trace d={`M${x} ${y} V${y + length}`} p={p} color={color} width={24} tip/>,
  });
}

function markBoundary(id: string) {
  const mark = marks.get(id);
  if (!mark) throw new Error('Missing arrow endpoint ' + id);
  return mark.boundary ?? boxBoundary(mark);
}

export function portedEdge(
  id: string,
  from: string,
  fromSide: BoxSide,
  fromPosition: number,
  to: string,
  toSide: BoxSide,
  toPosition: number,
  color = teal,
): Stroke {
  const fromMark = marks.get(from);
  const toMark = marks.get(to);
  if (!fromMark || !toMark) throw new Error('Missing ported arrow endpoint ' + id);
  const fromPoint = boxSidePort(fromMark, fromSide, fromPosition);
  const toPoint = boxSidePort(toMark, toSide, toPosition);
  if (fromPoint.x !== toPoint.x && fromPoint.y !== toPoint.y) {
    throw new Error('Arrow must be horizontal or vertical ' + id);
  }
  const d = `M${fromPoint.x} ${fromPoint.y} L${toPoint.x} ${toPoint.y}`;
  const arrow = arrowGeometry(d, markBoundary(from), markBoundary(to), 0);
  return {
    id,
    weight: 1.45,
    route: {
      id,
      d,
      from,
      to,
      arrow,
      ports: {
        from: {point: fromPoint, side: fromSide, position: fromPosition},
        to: {point: toPoint, side: toSide, position: toPosition},
      },
    },
    draw: p => <PathArrow geometry={arrow} p={p} color={color}/>,
  };
}

export function portedElbowEdge(
  id: string,
  from: string,
  fromSide: BoxSide,
  fromPosition: number,
  to: string,
  toSide: BoxSide,
  toPosition: number,
  bend: 'horizontal-first' | 'vertical-first' | 'horizontal-middle',
  color = teal,
  bendFraction = .5,
): Stroke {
  const fromMark = marks.get(from);
  const toMark = marks.get(to);
  if (!fromMark || !toMark) throw new Error('Missing elbow arrow endpoint ' + id);
  const fromPoint = boxSidePort(fromMark, fromSide, fromPosition);
  const toPoint = boxSidePort(toMark, toSide, toPosition);
  const corner = bend === 'horizontal-first'
    ? {x: toPoint.x, y: fromPoint.y}
    : {x: fromPoint.x, y: toPoint.y};
  const midX = fromPoint.x + (toPoint.x - fromPoint.x) * bendFraction;
  const middle = bend === 'horizontal-middle' ? `H${midX} V${toPoint.y}` : `L${corner.x} ${corner.y}`;
  const d = `M${fromPoint.x} ${fromPoint.y} ${middle} L${toPoint.x} ${toPoint.y}`;
  const arrow = arrowGeometry(d, markBoundary(from), markBoundary(to), 0);
  return {
    id,
    weight: 1.65,
    route: {
      id,
      d,
      from,
      to,
      arrow,
      ports: {
        from: {point: fromPoint, side: fromSide, position: fromPosition},
        to: {point: toPoint, side: toSide, position: toPosition},
      },
    },
    draw: p => <PathArrow geometry={arrow} p={p} color={color}/>,
  };
}

export function routeLabel(
  id: string,
  text: string,
  route: Stroke,
  color = teal,
  size = 30,
  parents: string[] = [],
): Stroke {
  const arrow = route.route?.arrow;
  if (!arrow) throw new Error('Missing arrow for relationship label ' + id);
  const start = arrow.centerline[0];
  const end = arrow.centerline.at(-1)!;
  const axis = start.y === end.y ? 'horizontal' : 'vertical';
  const w = writingWidth(text, size) + 4;
  const h = size * 1.08;
  const x = (start.x + end.x) / 2 + (axis === 'vertical' ? 16 + w / 2 : 0);
  const y = (start.y + end.y) / 2 - (axis === 'horizontal' ? 16 + h / 2 : 0);
  const stroke = label(id, text, x, y, size, color, parents, undefined, undefined, 'annotation');
  stroke.mark!.routeLabel = {routeId: route.id, axis, lineGap: 16};
  return stroke;
}
