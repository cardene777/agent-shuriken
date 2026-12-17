import {createElement} from 'react';
import {getLength, getTangentAtLength} from '@remotion/paths';
import {enclosure, icon, label, leftLabel, pen, type Stroke} from '../part1/chapterCore';
import {kinds} from './drawingTools.cjs';
import {MarkerTip, PathArrow, Trace, arrowGeometry, arrowStrokePath, boxBoundary, writingWidth, type IconName, type Point} from '../kit';
import {researcherCharacter, type PictureInk} from './pictureStoryboard';
import {sourceHighlightColor, SourceHighlight, type EntityKind} from './entityPalette';

import {relationArrows, relationPath, type Relation} from './accumulatingBoard.cjs';

export const bodySize = 48;
export const drawingClearance = 12;
export const boardInk = '#283330';
export const boardAccent = '#a63f23';
export type Pose = 'pointing' | 'holding' | 'thinking' | 'waving';
export type Hair = 'arc' | 'wave' | 'round' | 'side';
export type Kind = '人' | '場所' | '物' | '年';
export type ConnectorAnchor = Stroke & {connectorAnchor: true};
export function connectorLabel(id: string, text: string, x: number, y: number, size = bodySize): ConnectorAnchor {
  return {...letter(id, text, x, y, size), connectorAnchor: true as const};
}

export type ConnectorStroke = Stroke & {connector: {from: Point; to: Point}; headless?: true;
  head?: {tip: Point; left: Point; right: Point}};

export function letter(id: string, text: string, x: number, y: number, size = bodySize, color = boardInk) {
  return label(id, text, x, y, size, color);
}

export function boardTextMetrics(text: string, size: number) {
  return {capHeight: size * .8, firstCharacterWidth: writingWidth(Array.from(text)[0] ?? '', size)};
}

export function listBullet(firstWord: Stroke): Stroke & {bulletFor: string} {
  const {textLeft, textSize, text, y} = firstWord.mark!;
  if (textLeft === undefined || !textSize || !text) throw new Error('A list item needs a left-aligned first word');
  const {capHeight, firstCharacterWidth} = boardTextMetrics(text, textSize);
  const r = capHeight * .45 / 2;
  const x = textLeft - firstCharacterWidth / 2 - r;
  const color = firstWord.textColor ?? boardInk;
  const d = [
    'M', x + r, y,
    'C', x + r, y + .56 * r, x + .52 * r, y + r, x, y + r,
    'C', x - .56 * r, y + r, x - r, y + .51 * r, x - r, y,
    'C', x - r, y - .57 * r, x - .54 * r, y - r, x, y - r,
    'C', x + .58 * r, y - r, x + r, y - .52 * r, x + r, y, 'Z',
  ].join(' ');
  return {
    id: firstWord.id + '-bullet', bulletFor: firstWord.id, weight: 1,
    path: {d, width: 0}, inkLength: 2 * r,
    draw: progress => {
      if (progress <= 0) return null;
      const scale = Math.sqrt(Math.min(progress, 1));
      const dot = createElement('path', {d, fill: color, 'data-list-bullet': '',
        transform: progress < 1 ? 'translate(' + x * (1 - scale) + ' ' + y * (1 - scale) + ') scale(' + scale + ')' : undefined});
      return progress < 1
        ? createElement('g', null, dot, createElement(MarkerTip, {x, y, color}))
        : dot;
    },
  };
}

export function extractedValue(id: string, text: string, at: Point, from: Point, size = bodySize) {
  const width = writingWidth(text, size) + 32;
  const box = enclosure(id + '-box', at.x, at.y, width, size * 1.6, boardAccent);
  const arrow = connector(id + '-arrow', from, {x: at.x, y: at.y - size * .8 - 9}, {accent: true});
  return [arrow, box, label(id + '-value', text, at.x, at.y, size, boardAccent, [box.id])];
}

export function symbol(id: string, name: IconName, x: number, y: number, size = bodySize * 1.6,
  color = boardInk) {
  return icon(id, name, x, y, size, color);
}

export function researcher(id: string, source: string, name: string, x: number, y: number,
  pose: Pose, hair: Hair, scale = .84): PictureInk[] {
  const point = (dx: number, dy: number) => `${x + dx * scale} ${y + dy * scale}`;
  const arm = (segments: Array<['M' | 'L' | 'Q', ...number[]]>) => segments.map(([command, ...coords]) => {
    const points = [];
    for (let i = 0; i < coords.length; i += 2) points.push(point(coords[i], coords[i + 1]));
    return command + points.join(' ');
  }).join(' ');
  const gestures: Record<Pose, Array<['M' | 'L' | 'Q', ...number[]]>> = {
    pointing: [['M',78,66],['L',152,21],['Q',162,15,173,18],['L',185,14],['Q',198,10,198,17],
      ['L',176,29],['Q',175,39,162,38],['L',158,34],['L',96,82]],
    holding: [['M',82,65],['L',131,90],['L',173,76],['Q',181,69,189,74],['L',193,89],
      ['Q',191,98,183,97],['L',136,109],['Q',130,110,124,106],['L',90,88]],
    thinking: [['M',70,62],['Q',95,81,78,99],['Q',60,108,48,89],['L',25,50],
      ['Q',20,41,28,35],['L',41,30],['Q',46,29,48,35],['L',40,42],['L',67,76]],
    waving: [['M',-76,67],['L',-121,35],['L',-145,-14],['L',-159,-25],['Q',-164,-32,-159,-36],
      ['L',-151,-30],['L',-160,-55],['Q',-160,-63,-154,-60],['L',-143,-38],['L',-147,-64],
      ['Q',-145,-72,-139,-67],['L',-134,-41],['L',-130,-62],['Q',-126,-68,-122,-62],
      ['L',-122,-34],['Q',-117,-23,-129,-14],['L',-106,21],['L',-86,44]],
  };
  return [...researcherCharacter(id, source, name, x, y, scale, boardInk, hair, bodySize * .89),
    pen(id + '-gesture', arm(gestures[pose]), boardInk, 5.5 * scale)];
}

export function bubble(id: string, words: string, x: number, y: number, size = bodySize * .75, tail?: Point) {
  const w = writingWidth(words, size) / 2 + 26;
  const height = Math.max(30, size * (tail ? .98 : .74));
  const top = y - height, bottom = y + height;
  if (tail) return [pen(id + '-outline', `M${x-w} ${top+24} Q${x-w} ${top} ${x-w+24} ${top}
    H${x+12} L${tail.x} ${tail.y} L${x+50} ${top} H${x+w-24}
    Q${x+w} ${top} ${x+w} ${top+24} V${bottom-24}
    Q${x+w} ${bottom} ${x+w-24} ${bottom} H${x-w+24}
    Q${x-w} ${bottom} ${x-w} ${bottom-24} Z`, boardInk, 5), letter(id + '-words', words, x, y, size)];
  return [pen(id + '-outline', `M${x-w} ${y} Q${x-w} ${top} ${x} ${top} Q${x+w} ${top} ${x+w} ${y}
    Q${x+w} ${bottom} ${x+18} ${bottom} l-20 16 3 -16 Q${x-w} ${bottom} ${x-w} ${y}Z`, boardInk, 5),
    letter(id + '-words', words, x, y, size)];
}

export function paperSheet(id: string, title: string, year: number, x: number, y: number,
  width = Math.max(220, writingWidth(title, 38) + 44), height = 200, textSize = 38,
  titleColor = boardAccent, textLayout?: {titleOffset?: number; lineSpacing?: number; yearColor?: string}): PictureInk[] {
  const left = x - width / 2, right = x + width / 2;
  const top = y - height / 2, bottom = y + height / 2;
  const titleY = y + (textLayout?.titleOffset ?? -height * .12);
  return [
    {...pen(id + '-sheet', `M${left} ${top} H${right-36} L${right} ${top+36} V${bottom} H${left} Z`, boardInk, 7), paperFor: id},
    pen(id + '-fold', `M${right-36} ${top} v36 h36`, boardInk, 5),
    letter(id + '-title', title, x, titleY, textSize, titleColor),
    letter(id + '-year', year + '年', x, textLayout?.lineSpacing === undefined ? y + height * .24 : titleY + textLayout.lineSpacing, textSize, textLayout?.yearColor),
  ];
}

export function documentStack(id: string, x: number, y: number, count = '', scale = 1, sheets = 4) {
  const point = (dx: number, dy: number) => `${x + dx * scale} ${y + dy * scale}`;
  return [
    pen(id + '-top', `M${point(-150,-92)} L${point(100,-94)} L${point(149,7)} L${point(-100,12)} Z`, boardInk, 8 * scale),
    ...Array.from({length: sheets}, (_, i) => {
      const offset = (i + 1) * 16;
      return pen(id + '-sheet-' + i, `M${point(-150,-92 + offset)} L${point(-100,12 + offset)} L${point(149,7 + offset)} L${point(141,-9 + offset)}`, boardInk, 7 * scale);
    }),
    pen(id + '-writing', `M${point(-97,-68)} L${point(67,-68)} M${point(-86,-40)} L${point(78,-40)} M${point(-72,-16)} L${point(38,-16)}`, boardInk, 5 * scale),
    ...(count ? [letter(id + '-count', count, x, y + (99 + sheets * 5) * scale, bodySize * scale, boardAccent)] : []),
  ];
}

export function computer(id: string, x: number, y: number, expression: 'question' | 'ready' = 'question', scale = 1) {
  const point = (dx: number, dy: number) => `${x + dx * scale} ${y + dy * scale}`;
  return [
    pen(id + '-screen', `M${point(-132,-95)} Q${point(0,-104)} ${point(131,-95)} Q${point(150,-93)} ${point(149,-75)}
      L${point(149,65)} Q${point(149,81)} ${point(131,82)} H${x-134*scale}
      Q${point(-150,81)} ${point(-149,65)} L${point(-149,-75)} Q${point(-150,-93)} ${point(-132,-95)}Z`, boardInk, 9 * scale),
    pen(id + '-stand', `M${point(-32,84)} L${point(-43,133)} H${x+43*scale} L${point(32,84)} M${point(-64,134)} H${x+64*scale}`, boardInk, 8 * scale),
    pen(id + '-face', `M${point(-65,-34)} L${point(-65,-24)} M${point(65,-34)} L${point(65,-24)}
      M${point(-20,25)} Q${point(0,expression === 'question' ? 5 : 45)} ${point(20,25)}`, boardInk, 9 * scale),
    ...(expression === 'question' ? [letter(id + '-question', '？', x + 127 * scale, y - 154 * scale, bodySize * 1.4 * scale, boardAccent)] : []),
  ];
}

export function highlightedSentence(id: string, words: readonly string[], x: number, y: number,
  highlighted: readonly string[] = [], size = bodySize, alignment: 'left' | 'center' = 'center') {
  let left = alignment === 'left' ? x : x - writingWidth(words.join(''), size) / 2;
  return words.map((word, i) => {
    const stroke = leftLabel(id + '-' + i, word, left, y, size, highlighted.includes(word) ? boardAccent : boardInk);
    stroke.mark!.material = true;
    left += writingWidth(word, size);
    return highlighted.includes(word) ? {...stroke, connectorAnchor: true as const} : stroke;
  });
}

export function sentenceTypeHighlights(words: readonly Stroke[], kinds: ReadonlyMap<string, EntityKind>, showTip = false) {
  return words.flatMap(word => {
    const {text = '', textSize: size, textLeft: left, y} = word.mark!;
    if (size === undefined || left === undefined) return [];
    return [...kinds].flatMap(([term, kind]) => {
      const index = text.indexOf(term);
      if (index < 0) return [];
      const offset = writingWidth(text.slice(0, index), size);
      const width = writingWidth(term, size);
      const ratio = writingWidth(text, size) / width;
      return [{
        id: word.id + '-type-highlight-' + index,
        word: word.id, kind, weight: 1,
        draw: (progress: number) => createElement(SourceHighlight, {
          left: left + offset, y, width, size, color: sourceHighlightColor(kind),
          progress: Math.max(0, Math.min(1, progress * ratio - offset / width)),
          showTip,
        }),
      }];
    });
  });
}

export function patternSlot(id: string, kind: Kind | '型', x: number, y: number, width = kind === '場所' ? 150 : 112) {
  const left = x - width / 2, right = x + width / 2;
  return [{...pen(id + '-outline', `M${left+9} ${y-38} Q${x} ${y-41} ${right-9} ${y-38} Q${right} ${y-37} ${right} ${y-28}
    V${y+29} Q${right} ${y+38} ${right-9} ${y+38} H${left+9} Q${left} ${y+38} ${left} ${y+29} V${y-28} Q${left} ${y-37} ${left+9} ${y-38}Z`, boardAccent, 5), connectorAnchor: true as const},
    letter(id + '-kind', kind, x, y, bodySize * .76, boardAccent)];
}

export function graphNode(id: string, name: string, kind: Kind, x: number, y: number,
  width = Math.max(220, writingWidth(name, bodySize) + 52)) {
  const left = x - width / 2, right = x + width / 2;
  return [
    {...pen(id + '-outline', `M${left+12} ${y-38} Q${x} ${y-39} ${right-12} ${y-38} Q${right} ${y-37} ${right} ${y-24}
      V${y+24} Q${right} ${y+38} ${right-12} ${y+38} H${left+12} Q${left} ${y+38} ${left} ${y+24} V${y-24} Q${left} ${y-37} ${left+12} ${y-38}Z`, boardInk, 6), connectorAnchor: true as const},
    letter(id + '-name', name, x, y), letter(id + '-kind', kind, right - 33, y - 68, 28, boardAccent),
  ];
}

function directedConnector(id: string, from: Point, to: Point, shaft: string, color: string): ConnectorStroke {
  const length = getLength(shaft);
  const tangent = getTangentAtLength(shaft, length - 1e-6);
  if (!tangent || length < 10) throw new Error(id + ': arrow needs a terminal direction');
  const direction = Math.atan2(tangent.y, tangent.x);
  const dx = Math.cos(direction), dy = Math.sin(direction);
  const tip = {x: to.x - 5 * dx, y: to.y - 5 * dy};
  const left = {x: tip.x - 26 * dx - 15 * dy, y: tip.y - 26 * dy + 15 * dx};
  const right = {x: tip.x - 26 * dx + 15 * dy, y: tip.y - 26 * dy - 15 * dx};
  const end = `${to.x} ${to.y}`;
  const head = {tip, left, right};
  const d = arrowStrokePath(shaft.slice(0, -end.length) + `${tip.x} ${tip.y}`, head);
  return {...pen(id, d, color), arrowShaft: shaft, head, connector: {from, to},
    draw: p => createElement(PathArrow, {d, p, color})};
}

export function connector(id: string, from: Point, to: Point,
  options: {bend?: Point; arrow?: boolean; accent?: boolean; color?: string} = {}): ConnectorStroke {
  const end = `${to.x} ${to.y}`;
  const shaft = `M${from.x} ${from.y} ${options.bend ? `Q${options.bend.x} ${options.bend.y} ${end}` : `L${end}`}`;
  const color = options.color ?? (options.accent ? boardAccent : boardInk);
  return options.arrow === false ? {...pen(id, shaft, color, 7), connector: {from, to}, arrowShaft: shaft, headless: true}
    : directedConnector(id, from, to, shaft, color);
}

type ArrowPort = {point: Point; boundary: ReturnType<typeof boxBoundary>};

export function relationArrow(id: string, relation: Relation, from: ArrowPort, to: ArrowPort, color = boardInk) {
  const kind = relationArrows[relation];
  const shaft = relationPath(kind, from.point, to.point);
  const geometry = arrowGeometry(shaft, from.boundary, to.boundary);
  const centerline = geometry.centerline.map(({x, y}, i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
  const d = arrowStrokePath(centerline, geometry);
  return {stroke: pen(id, d, color), proof: {shaft, relation, kind, style: 'pen',
    sourceGap: from.boundary(geometry.centerline[0]), targetGap: to.boundary(geometry.tip),
    head: {tip: geometry.tip, left: geometry.left, right: geometry.right}}};
}

export function signpostBanner(id: string, x: number, y: number, width: number, height: number) {
  const w = width / 2, h = height / 2, notch = width * .065;
  const path = `M${-w} ${h} V${-h} H${w} L${w - notch} 0 L${w} ${h} Z`;
  return {...enclosure(id, x, y, width, height, boardInk, [], false, path), closedOutline: true,
    draw: (p: number) => createElement('g', {transform: `translate(${x} ${y})`},
      createElement(Trace, {d: path, p, color: boardInk, width: 4.5, tip: true}))};
}

type PortPart = {id: string; x: number; y: number; width: number; height: number};
export function facingConnector(id: string, parent: PortPart, child: PortPart,
  direction: 'down' | 'right' | 'left', bend?: Point) {
  const vertical = direction === 'down', sign = direction === 'left' ? -1 : 1;
  const from = {x: parent.x + (vertical ? 0 : sign * parent.width / 2),
    y: parent.y + (vertical ? parent.height / 2 : 0)};
  const to = {x: child.x - (vertical ? 0 : sign * child.width / 2),
    y: child.y - (vertical ? child.height / 2 : 0)};
  if (!vertical || from.x === to.x && !bend) {
    return {...connector(id, from, to, {bend}), arrowTargets: [parent.id, child.id], facing: direction,
      arrowShaft: `M${from.x} ${from.y} ${bend ? `Q${bend.x} ${bend.y}` : 'L'} ${to.x} ${to.y}`};
  }
  const approach = (to.y - from.y) * .65;
  const first = bend?.x ?? from.x, last = bend?.x ?? to.x;
  const shaft = `M${from.x} ${from.y} C${first} ${from.y + approach} ${last} ${to.y - approach} ${to.x} ${to.y}`;
  return {...directedConnector(id, from, to, shaft, boardInk), arrowTargets: [parent.id, child.id],
    facing: direction, arrowShaft: shaft};
}

export function graphEdge(id: string, from: Point, to: Point, words: string, labelAt: Point) {
  return [connector(id, from, to, {accent: true}), letter(id + '-label', words, labelAt.x, labelAt.y, 36)];
}

export function pairMark(id: string, x: number, y: number, scale = 1) {
  return [symbol(id + '-person', 'person', x - 104 * scale, y, 75 * scale),
    connector(id + '-link', {x: x - 43 * scale, y}, {x: x + 43 * scale, y}, {arrow: false}),
    {...symbol(id + '-tag', 'tag', x + 104 * scale, y, 75 * scale), connectorAnchor: true as const}];
}

export function resultMark(id: string, mark: '×' | '✓' | '＝？', x: number, y: number, size = bodySize * 1.5) {
  return {...letter(id, mark, x, y, size, boardAccent), tool: kinds.judgment, connectorAnchor: true as const};
}

export function judgmentStroke(id: string, d: string, width = 10): Stroke {
  return {...pen(id, d, boardAccent, width), tool: kinds.judgment};
}

export function toolPart(id: string, name: string, x: number, y: number): PictureInk[] {
  return [{...symbol(id + '-tool', 'tool', x - 84, y, 90), toolFor: id},
    letter(id + '-name', name, x + 43, y, bodySize, boardAccent)];
}

export function blackboardEraser(id: string, x: number, y: number, width = 92, height = 190): Stroke[] {
  const l = x - width / 2, r = x + width / 2, t = y - height / 2, b = y + height / 2;
  const outline = `M${l + 8} ${t + 1} Q${x} ${t - 6} ${r - 10} ${t + 2}
    Q${r + 2} ${t + 5} ${r} ${t + 21} L${r - 2} ${b - 12}
    Q${r - 2} ${b + 4} ${r - 14} ${b - 1} H${l + 8} Q${l - 2} ${b} ${l} ${b - 12}
    L${l - 1} ${t + 17} Q${l - 2} ${t + 3} ${l + 8} ${t + 1}Z`;
  return [
    {id: id + '-face', weight: 0, draw: () => createElement('path', {d: outline, fill: '#fffef8', 'data-eraser-face': ''})},
    pen(id + '-rim', outline, boardInk, 7),
    pen(id + '-felt', `M${l + 21} ${t + 12} Q${l + 15} ${y} ${l + 23} ${b - 11}`, '#477d92', 7),
    pen(id + '-grain', `M${r - 15} ${t + 32} v${height * .49}`, boardInk, 4),
  ];
}
