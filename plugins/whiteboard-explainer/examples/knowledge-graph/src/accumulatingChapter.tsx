import {getLength, getPointAtLength} from '@remotion/paths';
import {Composition, useCurrentFrame} from 'remotion';
import {Stage} from './videos/styles-v2/frame';
import {CaptionBand} from './videos/whiteboard/board/BoardStage';
import {PresentationInk, sectionHeading} from './videos/whiteboard/board/PresentationChrome';
import {splitCaption} from './videos/whiteboard/board/timeline';
import {drawSchedule, inkBounds} from './videos/whiteboard/board/boardInk';
import {BoardWipe, sketchedEraserAsset} from './videos/whiteboard/board/BoardWipe';
import {openEnclosure} from './videos/whiteboard/board/continuousSheet';
import {letter, boardAccent, boardInk} from './videos/whiteboard/board/teachingDrawingParts';
import {DrawingToolSheet, pointingMarker} from './videos/whiteboard/board/DrawingTools';
import {kinds, markerBand, type DrawingKind} from './videos/whiteboard/board/drawingTools.cjs';
import {type Stroke} from './videos/whiteboard/part1/chapterCore';
import {boardLayoutProblems, labelSpacingProblems, boxSpacingProblems, drawingClearanceProblems, eraserForFrame, relationPath, planBoard, previewFrames, type Camera, type PreviewFrame, type Relation} from './videos/whiteboard/board/accumulatingBoard.cjs';
import {Trace, writingWidth} from './videos/whiteboard/kit';
import {boardParts} from './chapterThreeStoryboard';

import {ArrowPart, designArrow, traceBrushSeries} from './videos/whiteboard/board/ArrowPart';
import {arrowWidth, targetGap, type ArrowBox} from './videos/whiteboard/board/arrowDesign.cjs';
import {compareBrush} from './videos/whiteboard/board/brushProfile.cjs';
import {enclosure, pen} from './videos/whiteboard/part1/chapterCore';
import {readingHeadingY, relationArrows} from './videos/whiteboard/board/accumulatingBoard.cjs';

const {boxed} = boardParts;
type Part = ReturnType<typeof boxed>;
export type Point = {x: number; y: number};
type InkTrace = {points: Point[]; width: number};
type Ink = {anchor: Point; routeOrigin?: Point; area: string; role?: 'title' | 'teaser' | 'enclosure'; strokes: Stroke[]; discardable?: boolean; bounds?: Camera; arrow?: ReturnType<typeof designArrow>; ports?: ArrowBox[]; obstacles?: string[]; requires?: string[];
  kind?: DrawingKind; artwork?: Camera[]; traces?: InkTrace[]; untraced?: Camera[];
  leader?: boolean; relationLabel?: boolean; headingNote?: boolean; cardKind?: Part['role']; heading?: {width: number; color: number[]; titleGap?: number}; pointedText?: {bounds: Camera; color: string}; portBounds?: Camera;
  arrowArea?: string; relation?: Relation | 'straight'; text: {bounds: Camera; text: string; color: string}[]};
export type Cue = {id: string; text: string; area: string; mode: string; add: string[]; reuse?: string[]; erase?: string[]; focus?: Point;
  duringPan?: string[]; addAt?: Record<string, string[]>; eraseAt?: Record<string, string[]>; compare?: string[]; evidence?: string; extent?: Camera;
  eraseBeforePan?: boolean; revisit?: boolean; pointsTo?: {phrase: string; target: string; markIds: string[]}[];
  onDemand?: {phrase: string; ids: string[]}[]};
type ChapterScript = {id: string; title: string; openingNarration?: string; openingCaptions?: string[]; scenes: {id: string; title: string; captions: {id?: string; text: string}[]}[]};
export function makeAccumulatingChapter(script: ChapterScript, areas: Record<string, Point>, order: string[], titleCenter?: number,
    wholeCamera?: Camera) {
  const ink: Record<string, Ink> = {};
  const cues: Cue[] = [];
  const labelGroups: string[][] = [];
  const boxGroups: string[][] = [];
  const pageGroups: Record<string, string[]> = {};
  const cardRows: (readonly [string, string])[][] = [];
  function paintedTraces(stroke: Stroke, anchor: Point, scale: number): InkTrace[] {
    const d = stroke.path?.d ?? stroke.outlinePath;
    if (!d) return [];
    const offset = stroke.outlinePath && stroke.mark ? stroke.mark : {x: 0, y: 0};
    return d.split(/(?=[Mm])/u).filter(path => path.trim()).flatMap(path => {
      const length = getLength(path);
      if (!length) return [];
      const intervals = Math.ceil(length / 6);
      return [{width: (stroke.path?.width ?? 7) * scale,
        points: Array.from({length: intervals + 1}, (_, i) => {
          const p = getPointAtLength(path, i / intervals * length);
          if (!p) throw new Error('Cannot sample painted stroke: ' + stroke.id);
          return {x: anchor.x + (p.x + offset.x) * scale, y: anchor.y + (p.y + offset.y) * scale};
        })}];
    });
  }
  const drawingGaps: {labels: string[]; drawings: string[]}[] = [];
  const scaleStroke = (stroke: Stroke, x: number, y: number, scale: number) => ({
    ...stroke, draw: (progress: number) => <g transform={`translate(${x} ${y}) scale(${scale})`}>{stroke.draw(progress)}</g>,
  });
  function addStrokes(key: string, area: string, x: number, y: number, strokes: Stroke[], scale = 1) {
    const origin = areas[area];
    const anchor = {x: origin.x + x, y: origin.y + y};
    const text = strokes.flatMap(stroke => {
      const mark = stroke.mark;
      return mark?.kind === 'text' && mark.text ? [{text: mark.text, color: stroke.textColor ?? boardInk, bounds: {
        x: anchor.x + (mark.x - mark.w / 2) * scale, y: anchor.y + (mark.y - mark.h / 2) * scale,
        width: mark.w * scale, height: mark.h * scale,
      }}] : [];
    });
    ink[key] = {anchor, area, text, strokes: strokes.map(stroke => scaleStroke(stroke, anchor.x, anchor.y, scale))};
    if (wholeCamera) {
      ink[key].traces = strokes.flatMap(stroke => paintedTraces(stroke, anchor, scale));
      ink[key].untraced = strokes.flatMap(stroke => {
        if (stroke.path || stroke.outlinePath || stroke.mark?.kind === 'text') return [];
        const bounds = inkBounds(stroke, 1);
        return bounds ? [{x: anchor.x + bounds.x * scale, y: anchor.y + bounds.y * scale,
          width: bounds.width * scale, height: bounds.height * scale}] : [];
      });
    }
    return key;
  }
  function place(key: string, area: string, item: Part, x: number, y: number, scale = .87) {
    const b = item.bounds;
    const dx = x - (b.x + b.width / 2) * scale, dy = y - (b.y + b.height / 2) * scale;
    addStrokes(key, area, dx, dy, item.strokes.map(stroke => ({
      ...stroke,
      draw: (p: number) => <>
        {item.highlights.filter(highlight => highlight.word === stroke.id)
          .map(highlight => <g key={highlight.id}>{highlight.draw(p)}</g>)}
        {stroke.draw(p)}
      </>,
    })), scale);
    ink[key].anchor = {x: areas[area].x + x, y: areas[area].y + y};
    ink[key].cardKind = item.role;
    if (item.role === 'symbol' && item.strokes.some(stroke => stroke.tool === kinds.judgment)) ink[key].kind = 'judgment';
    ink[key].bounds = {x: ink[key].anchor.x - b.width * scale / 2, y: ink[key].anchor.y - b.height * scale / 2,
      width: b.width * scale, height: b.height * scale};
    ink[key].artwork = item.strokes.flatMap(stroke => {
      const b = stroke.mark?.kind === 'text' ? undefined : inkBounds(stroke, 1);
      return b ? [{x: areas[area].x + dx + b.x * scale, y: areas[area].y + dy + b.y * scale,
        width: b.width * scale, height: b.height * scale}] : [];
    });
    if (wholeCamera && item.port) {
      const port = item.port;
      ink[key].portBounds = {x: areas[area].x + dx + (port.x - port.width / 2) * scale,
        y: areas[area].y + dy + (port.y - port.height / 2) * scale,
        width: port.width * scale, height: port.height * scale};
    }
    return key;
  }
  function words(key: string, area: string, text: string, x: number, y: number, size = 54, color = boardInk,
      kind: DrawingKind = 'ink') {
    addStrokes(key, area, x, y, [{...letter(key, text, 0, 0, size, color), tool: kinds[kind]}]);
    ink[key].kind = kind;
    const w = writingWidth(text, size), h = size * 1.25;
    ink[key].bounds = {x: ink[key].anchor.x - w / 2, y: ink[key].anchor.y - h / 2, width: w, height: h};
    return key;
  }
  type Side = 'left' | 'right' | 'top' | 'bottom';
  type Port = [id: string, side: Side, offset?: number] | Point;
  function edge(key: string, area: string, relation: Relation | 'straight', source: Port, target: Port, caption?: string,
      color = boardInk, labelLift = 70, custom?: (from: Point, to: Point) => string, judgment = false) {
    const origin = areas[area];
    const local = ({x, y}: Point) => ({x: x - origin.x, y: y - origin.y});
    function port(endpoint: Port, clearance: number) {
      if (!Array.isArray(endpoint)) return {point: endpoint, box: undefined};
      const [id, side, offset = 0] = endpoint;
      const b = ink[id].portBounds ?? ink[id].bounds!;
      const center = local({x: b.x + b.width / 2, y: b.y + b.height / 2});
      const w = b.width, h = b.height;
      const vertical = side === 'top' || side === 'bottom';
      const point = {
        x: center.x + (vertical ? offset : (side === 'left' ? -1 : 1) * (w / 2 + clearance)),
        y: center.y + (vertical ? (side === 'top' ? -1 : 1) * (h / 2 + clearance) : offset),
      };
      return {point, box: {id, ...center, w, h}};
    }
    const from = port(source, 13), to = port(target, targetGap);
    const kind = relation === 'straight' ? 'straight' : relationArrows[relation];
    const branch = `M${from.point.x} ${from.point.y} C${from.point.x + (to.point.x - from.point.x) * .42} ${from.point.y + (to.point.y - from.point.y) * .10} ${to.point.x} ${from.point.y + (to.point.y - from.point.y) * .22} ${to.point.x} ${to.point.y}`;
    const sweeping = `M${from.point.x} ${from.point.y} Q${(from.point.x + to.point.x) / 2} ${from.point.y + 30} ${to.point.x} ${to.point.y}`;
    const straight = `M${from.point.x} ${from.point.y} L${to.point.x} ${to.point.y}`;
    const design = designArrow({id: key, kind, d: custom?.(from.point, to.point) ?? (kind === 'straight' ? straight : kind === 'sweep' ? sweeping : kind === 'fan' ? branch : relationPath(kind, from.point, to.point)),
      source: from.box?.id, target: to.box?.id ?? 'open-target'});
    const x = (from.point.x + to.point.x) / 2, y = (from.point.y + to.point.y) / 2;
    const tool = judgment ? kinds.judgment : kinds.ink;
    const stroke: Stroke = {id: key, weight: 1, tool, inkLength: design.proof.length,
      draw: p => <ArrowPart design={design} progress={p} color={color}/>};
    addStrokes(key, area, 0, 0, [stroke, ...(caption ? [{...letter(key + '-label', caption, x, y - labelLift, 49, color), tool}] : [])]);
    if (judgment) ink[key].kind = 'judgment';
    ink[key].anchor = {x: origin.x + x, y: origin.y + y};
    ink[key].arrow = design;
    if (wholeCamera) ink[key].traces = design.traces.flatMap(({d}) =>
      paintedTraces(pen(key, d, boardInk, arrowWidth), areas[area], 1));
    ink[key].arrowArea = area;
    ink[key].routeOrigin = areas[area];
    ink[key].relation = relation;
    const painted = [...design.proof.samples, ...design.proof.wings];
    const minX = Math.min(...painted.map(p => p.x), ...(caption ? [x - writingWidth(caption, 49) / 2] : []));
    const maxX = Math.max(...painted.map(p => p.x), ...(caption ? [x + writingWidth(caption, 49) / 2] : []));
    const minY = Math.min(...painted.map(p => p.y), ...(caption ? [y - labelLift - 28] : []));
    const maxY = Math.max(...painted.map(p => p.y), ...(caption ? [y - labelLift + 28] : []));
    ink[key].bounds = {x: origin.x + minX - 4, y: origin.y + minY - 4, width: maxX - minX + 8, height: maxY - minY + 8};
    ink[key].ports = [from.box, to.box].filter((b): b is ArrowBox => !!b);
    if (titleCenter !== undefined || wholeCamera) ink[key].requires = ink[key].ports.map(box => box.id);
    return key;
  }
  function shaft(key: string, area: string, kind: string, d: string, anchor: Point) {
    const design = designArrow({id: key, kind, d});
    addStrokes(key, area, 0, 0, [{id: key, weight: 1, inkLength: design.proof.length,
      draw: p => <ArrowPart design={design} progress={p}/>}]);
    ink[key].anchor = {x: areas[area].x + anchor.x, y: areas[area].y + anchor.y};
    ink[key].arrow = design;
    if (wholeCamera) ink[key].traces = design.traces.flatMap(({d}) =>
      paintedTraces(pen(key, d, boardInk, arrowWidth), areas[area], 1));
    ink[key].arrowArea = area;
    ink[key].routeOrigin = areas[area];
    const points = design.shaft;
    const left = Math.min(...points.map(point => point.x)), right = Math.max(...points.map(point => point.x));
    const top = Math.min(...points.map(point => point.y)), bottom = Math.max(...points.map(point => point.y));
    ink[key].bounds = {x: areas[area].x + left - 5, y: areas[area].y + top - 5,
      width: right - left + 10, height: bottom - top + 10};
    return key;
  }
  function fan(key: string, area: string, root: string, children: string[], y: number) {
    const rootInk = ink[root];
    const x = rootInk.anchor.x - areas[area].x;
    const startY = rootInk.bounds!.y + rootInk.bounds!.height - areas[area].y + 16;
    const trunk = shaft(key + '-trunk', area, 'fan', `M${x} ${startY} V${y}`, {x, y});
    const junction = addStrokes(key + '-joint', area, x, y, [{
      id: key + '-joint', weight: .2, draw: p => <Trace p={p} d="M-2 -2l4 4" color={boardInk} width={arrowWidth * 1.7}/>,
    }]);
    const branches = children.map((child, i) => edge(key + '-' + i, area, 'branching', {x, y}, [child, 'top']));
    if (titleCenter !== undefined || wholeCamera) {
      ink[trunk].requires = [root];
      ink[junction].requires = [trunk];
      ink[junction].bounds = {x: ink[junction].anchor.x - 8, y: ink[junction].anchor.y - 8, width: 16, height: 16};
      branches.forEach((id, i) => { ink[id].requires = [junction, children[i]]; });
    }
    return [trunk, junction, ...branches];
  }
  function head(n: number, area: string, part = '', offset = 0, shiftX = 0, text = script.scenes[n].title, titleGap?: number) {
    const strokes = sectionHeading({id: script.scenes[n].id + part, text});
    const key = addStrokes('heading-' + n + part, area, shiftX, offset, strokes);
    ink[key].anchor = {x: areas[area].x + 960 + shiftX, y: areas[area].y + 165 + offset};
    const color = strokes[0].textColor ?? '#5147ba';
    ink[key].heading = {titleGap, width: strokes[0].mark!.w * .8571428571428571,
      color: [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16))};
    return key;
  }
  function cue(scene: number, index: number, area: string, mode: string, add: string[], options: Partial<Cue> = {}) {
    const caption = script.scenes[scene].captions[index];
    cues.push({id: (caption.id ?? script.scenes[scene].id + '-caption-' + (index + 1)), text: caption.text, area, mode, add, ...options});
  }

  function titleCard(strokes: Stroke[], y: number, scale: number, localCenter: Point, focusY: number, text: string) {
    const area = order[0];
    const x = titleCenter ?? (Math.max(...Object.values(areas).map(p => p.x)) + 1810) / 2;
    const id = addStrokes('title', area, x - localCenter.x * scale, y - localCenter.y * scale, strokes, scale);
    ink[id].anchor = {x, y};
    ink[id].role = 'title';
    cues.push({id, text, area, mode: 'read', add: [id], focus: {x: x - 960, y: focusY}});
  }
  function teaser(area: string, id: string, text: string, y: number, scale: number) {
    const key = place(id, area, boxed(id, text, 840, true), 960, y, scale);
    ink[key].role = 'teaser';
    return key;
  }
  function overview(text: string, area: string, extent: Camera, enclosureBottom = 962,
      options?: {groups: {area: string; bounds: Camera}[]; erase: string[]}) {
    const groups = options?.groups ?? order.map(place => ({area: place, bounds: {x: 112, y: 89, width: 1630, height: enclosureBottom - 89}}));
    cues.push({id: 'overview', text, area, mode: 'overview', extent, erase: options?.erase, eraseBeforePan: !!options,
      add: groups.map(({area: place, bounds}, i) => {
      const key = addStrokes('outline-' + place, place, 0, 0,
        [openEnclosure('overview-' + place, bounds, i)]);
      ink[key].role = 'enclosure';
      if (options) ink[key].bounds = {...bounds, x: areas[place].x + bounds.x, y: areas[place].y + bounds.y};
      return key;
    })});
  }
  function pointAt(target: string, phrase: string, labels: string[]) {
    const item = ink[target], area = areas[item.area];
    const markIds = labels.map((name, i) => {
      const text = item.text.filter(mark => mark.text === name);
      if (text.length !== 1) throw new Error('Point to one exact board label: ' + name);
      const band = markerBand(text[0].bounds);
      const key = [target, phrase, i].join('-');
      addStrokes(key, item.area, band.x - area.x, band.y + band.height / 2 - area.y,
        [pointingMarker(key, band.width, band.height)]);
      ink[key].discardable = true;
      ink[key].requires = [target];
      ink[key].bounds = band;
      ink[key].kind = 'reference';
      ink[key].pointedText = text[0];
      return key;
    });
    return {target, phrase, markIds};
  }
  function discard(...ids: string[]) {
    ids.forEach(id => {
      ink[id].discardable = true;
      ink[id].bounds ??= {x: ink[id].anchor.x - 330, y: ink[id].anchor.y - 56, width: 660, height: 110};
    });
    return ids;
  }
  function spaceLabels(...ids: string[]) {
    labelGroups.push(ids);
  }
  function spaceBoxes(...ids: string[]) {
    boxGroups.push(ids);
  }
  function separateLabelsAndDrawings(labels: string[], drawings: string[]) {
    drawingGaps.push({labels, drawings});
  }
  function keepArrowClear(key: string, ...obstacles: string[]) {
    ink[key].obstacles = obstacles;
  }
  function labelEdge(key: string, arrow: string, text: string, lift: number, shift = 0) {
    const target = ink[arrow];
    if (!target.arrow) throw new Error('Expected an arrow for label: ' + key);
    const origin = areas[target.area];
    words(key, target.area, text, target.anchor.x - origin.x + shift, target.anchor.y - origin.y - lift, 49);
    ink[key].requires = [arrow];
    ink[key].relationLabel = true;
    return key;
  }
  function bindLabel(key: string, area: string, parent: string, child: string, side: 'bottom' | 'left' = 'bottom') {
    const a = ink[parent].portBounds ?? ink[parent].bounds!, b = ink[child].portBounds ?? ink[child].bounds!;
    const x = side === 'left' ? b.x + b.width : b.x + b.width / 2;
    const y = side === 'left' ? b.y + b.height / 2 : a.y + a.height;
    const width = side === 'left' ? a.x - x : 0;
    const height = side === 'bottom' ? b.y - y : 0;
    const aligned = side === 'left'
      ? width > 0 && y >= a.y && y <= a.y + a.height
      : height > 0 && x >= a.x && x <= a.x + a.width;
    if (ink[parent].area !== area || ink[child].area !== area || !aligned) {
      throw new Error(key + ': expected an aligned label beside its drawing in the same area');
    }
    const origin = areas[area];
    addStrokes(key, area, x - origin.x, y - origin.y,
      [pen(key, `M0 0 L${width} ${height}`, boardInk, 5)]);
    ink[key].leader = true;
    ink[key].bounds = {x: x - 4, y: y - 4, width: width + 8, height: height + 8};
    if (titleCenter !== undefined || wholeCamera) ink[key].requires = side === 'left' ? [child, parent] : [parent, child];
    return key;
  }
  function groupPage(area: string, ...members: string[]) {
    pageGroups[area] = members;
  }
  function ownInk(key: string, owner: string) {
    ink[key].requires = [owner];
    return key;
  }
  function headingNote(key: string) {
    ink[key].headingNote = true;
    return key;
  }
  function sameCardRow(...cards: (readonly [string, string])[]) {
    cardRows.push(cards);
  }
  function initialize() {
    const captionParts = (text: string) => script.id === 'extract-without-patterns' ? [text] : splitCaption(text);
    const restCues = cues.flatMap(cue => {
      const parts = captionParts(cue.text);
      const placements = (entries: Record<string, string[]> = {}) => Object.entries(entries).map(([phrase, ids]) => {
        const part = parts.findIndex(text => text.includes(phrase));
        if (part < 0) throw new Error(cue.id + ': caption does not contain ' + phrase);
        return {part, ids};
      });
      const adds = placements(cue.addAt), erases = placements(cue.eraseAt);
      return parts.map((text, i) => ({
        ...cue, id: cue.id + (i ? '-part-' + (i + 1) : ''), text, mode: i ? 'read' : cue.mode,
        add: [...(i ? [] : cue.add), ...adds.filter(item => item.part === i).flatMap(item => item.ids)],
        erase: [...(i ? [] : cue.erase ?? []), ...erases.filter(item => item.part === i).flatMap(item => item.ids)],
        duringPan: i ? [] : cue.duringPan, reuse: i ? [] : cue.reuse,
      }));
    });
    const layoutProblems = boardLayoutProblems(areas, order, ink, restCues, titleCenter);
    if (layoutProblems.length) throw new Error(layoutProblems.join('\n'));
    const stops = planBoard(areas, ink, restCues);
    const fps = 24;
    const endSceneTwo = Math.max(1, cues.findIndex(stop => stop.mode === 'compare') + 1);
    const timeline = (cameras?: Camera[]) => stops.map((stop, i) => ({...stop, camera: cameras?.[i] ?? stop.camera}));
    const cueStrokes = (stop: Cue) => stop.add.filter(id => !stop.duringPan?.includes(id) &&
      !stop.pointsTo?.some(point => point.markIds.includes(id))).flatMap(id => ink[id].strokes);
    const animate = (plan: typeof stops, cueFrames?: BoardProps['cueFrames']) => previewFrames(plan, stop =>
      cueFrames ? Math.max(1, drawSchedule(cueStrokes(stop), 0, fps).at(-1)?.end ?? 0) :
        Math.max(22, stop.add.reduce((count, key) => count + ink[key].strokes.length * 4, 0)), endSceneTwo, cueFrames);
    const motion = animate(stops);
    const deliveryFps = 30;
    const paceFrames = stops.map(stop => Math.max(1, drawSchedule(cueStrokes(stop), 0, deliveryFps).at(-1)?.end ?? 0));
    const deliveryPlan = (cameras?: Camera[], cueFrames?: Record<string, number>) => {
      const plan = timeline(cameras);
      const budgets = cueFrames ?? Object.fromEntries(plan.map(stop => [stop.id, 0]));
      return [{i: 0, camera: plan[0].camera, progress: 0},
        ...previewFrames(plan, stop => paceFrames[plan.findIndex(item => item.id === stop.id)], plan.length, budgets)];
    };
    const boxProfile = traceBrushSeries(enclosure('brush-reference', 0, 0, 1180, 236).outlinePath!, 7);
    const openingLines = script.openingCaptions ?? (script.openingNarration ? [script.openingNarration] : []);
    const lines = [
      ...openingLines.map((text, i) => ({id: i ? 'opening' : 'title', text})),
      ...script.scenes.flatMap(scene => scene.captions.map((c, i) => ({id: c.id ?? scene.id + '-caption-' + (i + 1), text: c.text}))),
    ];
    const spacingProblems = stops.flatMap(stop => [
      ...labelSpacingProblems(ink, stop.active, labelGroups),
      ...boxSpacingProblems(ink, stop.active, boxGroups),
      ...drawingClearanceProblems(ink, stop.active, drawingGaps),
    ]
      .map(problem => ({cue: stop.id, ...problem})));
    const routeLabels = Object.values(ink).reduce<Record<string, Ink['text']>>((labels, mark) => {
      const [route] = mark.requires ?? [];
      if (!mark.arrow && ink[route]?.arrow && mark.requires?.length === 1 && mark.text.length) {
        (labels[route] ??= []).push(...mark.text);
      }
      return labels;
    }, {});
    const evidence = {areas, stops, order, layoutProblems, spacingProblems, chapter: script.id, title: script.title, expectedCaptions:
      lines.flatMap(({id, text}) => captionParts(text).map((part, i) => ({
        id: id + (i ? '-part-' + (i + 1) : ''), text: part,
      }))),
       ink: Object.fromEntries(Object.entries(ink).map(([id, item]) =>
      [id, {anchor: item.anchor, area: item.area, role: item.role, bounds: item.bounds, discardable: item.discardable, text: item.text, arrow: item.arrow?.proof, ports: item.ports, relation: item.relation,
        artwork: item.artwork, heading: item.heading, headingNote: item.headingNote,
        traces: item.traces, untraced: item.untraced, leader: item.leader,
        relationLabel: item.relationLabel, cardKind: item.cardKind,
        arrowArea: item.arrowArea, shaft: item.arrow?.shaft, routeOrigin: item.routeOrigin, obstacles: item.obstacles, requires: item.requires,
        kind: item.kind ?? 'ink', tools: item.strokes.map(stroke => stroke.tool ?? kinds.ink), pointedText: item.pointedText,
        arrowLabels: item.arrowArea ? [...item.text, ...(routeLabels[id] ?? [])].map(({bounds: b, text}) => ({
          id: text, x: b.x + b.width / 2 - areas[item.arrowArea!].x,
          y: b.y + b.height / 2 - areas[item.arrowArea!].y, w: b.width, h: b.height,
        })) : [],
        brush: item.arrow?.traces.map(({d, phase}) => compareBrush(traceBrushSeries(d, arrowWidth, phase), [boxProfile]))}])),
      eraserAsset: sketchedEraserAsset, previewCues: stops.slice(0, endSceneTwo).map(stop => stop.id), paceFrames, deliveryFps, wholeCamera, pageGroups, cardRows};

    const sharedViewLinks = new Set(stops.filter(stop => stop.mode === 'compare').flatMap(stop => stop.duringPan ?? []));
    const readingStrokes = (id: string, camera?: Camera, content: Camera[] = []) => {
      const item = ink[id];
      if (!camera || !item.heading) return item.strokes;
      const shift = camera.x + camera.width / 2 - item.anchor.x - 3;
      const y = readingHeadingY(item.anchor.y, content, camera, item.heading.titleGap);
      return item.strokes.map(stroke => scaleStroke(stroke, shift, y - item.anchor.y, 1));
    };
    const draw = (ids: string[], camera?: Camera, headingArea?: string, content?: Camera[]) => ids.flatMap(id =>
      readingStrokes(id, ink[id].area === headingArea ? camera : undefined, content).map((stroke, i) => <g key={id + i}>{stroke.draw(1)}</g>));
    type DeliveryFrame = PreviewFrame & {recapAreas?: string[]};
    type BoardProps = {deliveryFrames?: DeliveryFrame[]; view: 'stops' | 'page' | 'motion' | 'whole' | 'recap' | 'delivery'; cameras?: Camera[]; cueFrames?: Record<string, number>;
      recap?: {areas: string[]; camera: Camera};
      pointing?: Record<string, {start: number; frames: number}>; auditErase?: boolean};
    function Board({view, cameras, cueFrames, pointing, auditErase, recap: reviewRecap, deliveryFrames}: BoardProps) {
      const frame = useCurrentFrame();
      const plan = cameras ? timeline(cameras) : stops;
      const index = view === 'whole' ? plan.length - 1 : frame;
      const shot: DeliveryFrame = view === 'delivery' ? deliveryFrames?.[frame] ?? deliveryPlan(cameras, cueFrames)[frame] : view === 'motion' ? (cameras || cueFrames ? animate(plan, cueFrames) : motion)[index]
        : {i: index, camera: reviewRecap?.camera ?? ((view === 'whole' && wholeCamera) || plan[index].camera), progress: 1};
      const recap = shot.recapAreas ? {areas: shot.recapAreas, camera: shot.camera} : reviewRecap;
      const stop = plan[shot.i];
      const pending = !shot.recapAreas && (shot.progress < 1 || shot.moving);
      const erased: string[] = stop.erase ?? [];
      const erase = shot.erase;
      const wipe = eraserForFrame(stop, shot, ink);
      const livePoints = view === 'delivery' && !shot.recapAreas ? stop.pointsTo?.flatMap(point => point.markIds) ?? [] : [];
      const visible = (pending ? stop.before.filter(id => shot.moving && !shot.sourceWipe || !erased.includes(id)) : stop.active)
        .filter(id => !livePoints.includes(id));
      if (pending && !shot.moving) visible.push(...(stop.duringPan ?? []));
      const page = shot.sourceWipe && !shot.moving ? plan[shot.i - 1].area : stop.area;
      const settledPage = wholeCamera && !recap && view !== 'whole' &&
        (!shot.moving || shot.transition === 1) && stop.mode !== 'overview' && stop.mode !== 'compare';
      const stable = visible.filter(id => (!recap || recap.areas.includes(ink[id].area)) &&
        (!settledPage || ink[id].area === page) &&
        (!sharedViewLinks.has(id) || shot.moving || stop.mode === 'compare' || stop.mode === 'overview'));
      const {x, y, width} = shot.camera;
      const scale = 1920 / width;
      const area = areas[shot.sourceWipe && !shot.moving ? plan[shot.i - 1].area : stop.area];
      const window = recap || view === 'whole' && wholeCamera || shot.moving && !settledPage || stop.mode === 'overview' || stop.id.startsWith('title') ? undefined
        : stop.mode === 'compare' ? stop.extent : {...area, width: 1810, height: 1100};
      const headingCamera = wholeCamera && window && stop.mode !== 'compare' ? shot.camera : undefined;
      const pageStop = wholeCamera ? [...plan].reverse().find(item => item.area === stop.area) ?? stop : stop;
      const content = pageStop.active.flatMap(id => {
        const item = ink[id];
        return item.area === stop.area && !item.heading && !item.headingNote && item.bounds ? [item.bounds] : [];
      });
      const expectedSurvivors = auditErase
        ? stop.active.filter(id => stop.before.includes(id) && !sharedViewLinks.has(id)) : undefined;
      const visibleInk = expectedSurvivors ?? stable;
      const projectedHeadings = headingCamera ? visibleInk.filter(id => ink[id].area === stop.area && ink[id].heading) : [];
      const boardMarks = visibleInk.filter(id => !projectedHeadings.includes(id));
      const clipPath = window ? 'url(#active-board-window)' : undefined;
      return <Stage background="#fffef8">
        {window && <defs><clipPath id="active-board-window">
          <rect x={window.x} y={window.y} width={window.width} height={window.height}/>
        </clipPath></defs>}
        <g transform={`scale(${scale}) translate(${-x} ${-y})`}>
          <g clipPath={clipPath}>
            {draw(boardMarks)}
            {wipe && <BoardWipe area={wipe.area} camera={shot.camera} p={erase!} sketched wholeGroup={titleCenter !== undefined}>{draw(erased)}</BoardWipe>}
          </g>
          {draw(projectedHeadings, headingCamera, stop.area, content)}
          <g clipPath={headingCamera ? undefined : clipPath}>
          {shot.moving && stop.duringPan?.map(id => <g key={id}>{ink[id].strokes[0].draw(shot.transition ?? 0)}</g>)}
          {pending && !shot.moving && <PresentationInk strokes={headingCamera
            ? stop.add.filter(id => !stop.duringPan?.includes(id) && !livePoints.includes(id) &&
                !stop.pointsTo?.some(point => point.markIds.includes(id))).flatMap(id => readingStrokes(id, headingCamera, content))
            : cueStrokes(stop)} progress={view === 'delivery' && shot.progress > 0 && shot.progress < 1
              ? Math.max(.001, shot.progress - .5 / paceFrames[shot.i]) : shot.progress}
            legacyPace paceFps={view === 'delivery' || !cueFrames ? deliveryFps : fps}/>}
          {shot.readingFrame !== undefined && livePoints.map(id => {
            const timing = pointing?.[id];
            const elapsed = timing && shot.readingFrame !== undefined ? shot.readingFrame - timing.start + 1 : 0;
            return timing && elapsed! > 0 && <g key={id}>
              <PresentationInk strokes={ink[id].strokes} progress={Math.min(1, elapsed! / timing.frames)}/>
            </g>;
          })}
          </g>
        </g>
        {!shot.moving && view !== 'whole' && view !== 'page' && (view !== 'delivery' || frame > 0 && !shot.recapAreas && shot.erase === undefined) &&
          <CaptionBand caption={stop.text}/>}
      </Stage>;
    }

    function ContinuousRoot() {
      return <>
        <Composition id="continuous-plan" width={1920} height={1080} fps={fps} durationInFrames={1}
          component={Plan} defaultProps={{data: evidence}}/>
        <Composition id="drawing-tool-sheet" width={1920} height={1080} fps={fps} durationInFrames={1}
          component={DrawingToolSheet}/>
        <Composition id="continuous-stops" width={1920} height={1080} fps={fps} durationInFrames={stops.length}
          component={Board} defaultProps={{view: 'stops' as const}}/>
        <Composition id="continuous-motion" width={1920} height={1080} fps={fps} durationInFrames={motion.length}
          component={Board} defaultProps={{view: 'motion' as const}}
          calculateMetadata={({props}) => ({durationInFrames: props.cameras || props.cueFrames ? animate(timeline(props.cameras), props.cueFrames).length : motion.length})}/>
        <Composition id="continuous-whole" width={1920} height={1080} fps={fps} durationInFrames={1}
          component={Board} defaultProps={{view: 'whole' as const}}/>
        <Composition id="continuous-delivery" width={1920} height={1080} fps={deliveryFps} durationInFrames={1}
          component={Board} defaultProps={{view: 'delivery' as const}}
          calculateMetadata={({props}) => ({durationInFrames: props.deliveryFrames?.length ?? deliveryPlan(props.cameras, props.cueFrames).length})}/>
      </>;
    }

    function Plan(_props: {data: typeof evidence}) {
      return null;
    }

    return {ContinuousRoot};
  }
  return {ink, cues, addStrokes, place, words, edge, fan, shaft, head, cue, titleCard, teaser, overview,
    bindLabel, labelEdge, spaceLabels, spaceBoxes, separateLabelsAndDrawings, keepArrowClear, pointAt, discard, groupPage, ownInk, headingNote, sameCardRow, initialize};
}
