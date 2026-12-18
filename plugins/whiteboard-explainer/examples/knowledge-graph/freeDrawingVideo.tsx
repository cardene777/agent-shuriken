import {getLength, getPointAtLength} from '@remotion/paths';
import {AbsoluteFill, Composition, registerRoot, useCurrentFrame} from 'remotion';
import {useMemo} from 'react';
import {CaptionBand} from '../../engine/src/videos/whiteboard/board/BoardStage';
import {captionRegion} from '../../engine/src/videos/whiteboard/board/captionLayout.cjs';
import {drawSchedule, inkBounds} from '../../engine/src/videos/whiteboard/board/boardInk';
import {ActiveDrawingTool, BoardBrushScale, PresentationMarker, UprightWritingTool, writingWidth} from '../../engine/src/videos/whiteboard/kit';
import {boardTextMetrics, letter} from '../../engine/src/videos/whiteboard/board/teachingDrawingParts';
import {entityPalette} from '../../engine/src/videos/whiteboard/board/entityPalette';
import {pen} from '../../engine/src/videos/whiteboard/part1/chapterCore';
import {drawTitle} from '../../engine/src/videos/whiteboard/board/videoTitles';
import {BoardWipe} from '../../engine/src/videos/whiteboard/board/BoardWipe';
import {pointingMarker} from '../../engine/src/videos/whiteboard/board/DrawingTools';
import {kinds, markerBand, markerContrast} from '../../engine/src/videos/whiteboard/board/drawingTools.cjs';
import {boardContrast, boardFont} from '../../engine/src/videos/styles-v2/board-typography.cjs';
import {part} from '../free-drawing/drawings';
import {drawings} from './freeDrawing';
import {chapterDrawingParts, type Group} from './chapterDrawings';

type Rect = {x: number; y: number; width: number; height: number};
type Action = {part: number; id: string; start: number; end: number};
type Frame = {camera: Rect; part: number; time: number; caption: string;
  wipe?: {area: {x: number; y: number; w: number; h: number}; progress: number}};
type Props = {
  words: Record<string, string>; title: string; chapterLabel: string; headings: string[];
  frames: Frame[]; actions: Action[];
  chapterArt?: Array<Group[] | null>;
  points?: Array<{part: number; id: string; target: string; trace?: "forward" | "reverse"}>;
};

function readingHeading(text: string, x: number, y: number) {
  const half = writingWidth(text, 33) * .51;
  const color = entityPalette.award;
  return [letter('part-heading', text, x, y, 33, color),
    pen('part-heading-line', `M${x - half} ${y + 22} Q${x} ${y + 25} ${x + half} ${y + 21}`, color, 3.5)];
}

function addPointing(drawing: ReturnType<typeof part>[][], points: NonNullable<Props['points']>) {
  for (const {part: page, id, target, trace} of points) {
    const group = drawing[page]?.find(group => group.ink.some(stroke => stroke.id === target));
    const stroke = group?.ink.find(stroke => stroke.id === target);
    if (trace) {
      if (!group || !stroke?.connectorRoute || !/^M[\d.]+ [\d.]+ H[\d.]+$/u.test(stroke.connectorRoute)) {
        throw new Error('A traversal mark needs a straight horizontal connector: ' + target);
      }
      const route = stroke.connectorRoute;
      const ends = [getPointAtLength(route, 0), getPointAtLength(route, getLength(route))];
      const [start, end] = trace === 'reverse' ? ends.reverse() : ends;
      if (!start || !end) throw new Error('Could not measure traversal: ' + target);
      const width = Math.abs(end.x - start.x), height = 24;
      const marker = pointingMarker(id, width, height);
      group.ink.unshift({...marker, highlightFor: target,
        extent: {x: Math.min(start.x, end.x), y: start.y - height / 2, width, height},
        draw: progress => <g transform={`translate(${start.x} ${start.y}) scale(${Math.sign(end.x - start.x)} 1)`}>
          {marker.draw(progress)}
        </g>});
      continue;
    }
    const bounds = stroke?.extent ?? (stroke && inkBounds(stroke, 1));
    if (!group || stroke?.mark?.kind !== 'text' || !bounds ||
        markerContrast(stroke.textColor ?? '#283330') < 4.5) {
      throw new Error('Pointing mark requires readable target lettering: ' + target);
    }
    const band = markerBand(bounds);
    const marker = pointingMarker(id, band.width, band.height);
    const paint = {...marker, extent: band, highlightFor: target,
      draw: (progress: number) => <g transform={`translate(${band.x} ${band.y + band.height / 2})`}>{marker.draw(progress)}</g>};
    group.ink.unshift(paint);
  }
  return drawing;
}

export function videoDrawings(words: Props['words'], title: string, chapterLabel: string, headings: string[],
  chapterArt?: Props['chapterArt'], points: NonNullable<Props['points']> = []) {
  if (chapterArt) {
    return addPointing(chapterArt.map((page, i) => chapterDrawingParts(title, chapterLabel, headings[i], page ?? undefined)), points);
  }
  const art = drawings(words);
  art.unshift([part('chapter-title', [], ...drawTitle({
    id: 'title', number: chapterLabel, title, point: '', caption: '', documentSheet: false,
    narration: undefined, captionParts: undefined,
  }, 960, 488, 1.55))]);
  for (const [i, heading] of headings.entries()) {
    if (i === 4) continue;
    const page = art[i + 1];
    const boxes = page.flatMap(group => group.ink.map(stroke => stroke.extent ?? inkBounds(stroke, 1)!));
    const top = Math.min(...boxes.map(box => box.y));
    const left = Math.min(...boxes.map(box => box.x));
    const right = Math.max(...boxes.map(box => box.x + box.width));
    page.unshift(part('section-heading', [], ...readingHeading(heading, (left + right) / 2, top - 46)));
  }
  return addPointing(art, points);
}

function anchorOutline(stroke: ReturnType<typeof part>['ink'][number]) {
  const route = stroke.path?.d ?? stroke.outlinePath;
  if (!route) return;
  const length = getLength(route);
  const origin = stroke.outlinePath && stroke.mark ? stroke.mark : {x: 0, y: 0};
  return Array.from({length: Math.ceil(length / 3) + 1}, (_, i) => {
    const point = getPointAtLength(route, Math.min(length, 3 * i));
    return {x: point.x + origin.x, y: point.y + origin.y};
  });
}

export function drawingGeometry(words: Props['words'], title: string, chapterLabel: string, headings: string[],
  chapterArt?: Props['chapterArt'], points?: Props['points']) {
  return videoDrawings(words, title, chapterLabel, headings, chapterArt, points).map(parts => parts.map(({id, ink, list, attachesTo}) => ({
    id, list, attachesTo, strokes: drawSchedule(ink, 0).map(({stroke, start, end}) => ({
      id: stroke.id, duration: end - start,
      bounds: stroke.extent ?? inkBounds(stroke, 1),
      marker: stroke.tool === kinds.reference || !!stroke.highlightFor,
      connector: stroke.connector,
      item: stroke.item ?? id,
      route: stroke.connectorRoute && [getPointAtLength(stroke.connectorRoute, 0),
        getPointAtLength(stroke.connectorRoute, getLength(stroke.connectorRoute))],
      arrow: Boolean(stroke.connectorRoute && !stroke.path),
      routeSamples: stroke.connectorRoute && Array.from({length: 33}, (_, i) =>
        getPointAtLength(stroke.connectorRoute!, getLength(stroke.connectorRoute!) * i / 32)),
      judgment: stroke.tool === kinds.judgment,
      judgmentSamples: stroke.tool === kinds.judgment && stroke.path && Array.from({length: 21}, (_, i) =>
        getPointAtLength(stroke.path!.d, getLength(stroke.path!.d) * i / 20)),
      groupScope: stroke.groupScope,
      iconName: stroke.mark?.iconName,
      paperFor: stroke.paperFor,
      sourceText: stroke.mark?.kind === 'text' && stroke.mark.material,
      outlinePoints: anchorOutline(stroke),
      annotation: stroke.annotation,
      bulletFor: stroke.bulletFor,
      highlightFor: stroke.highlightFor ?? (stroke.tool === kinds.reference ? stroke.id.replace(/-marker$/u, '') : undefined),
      text: stroke.mark?.kind === 'text' ? {
        content: stroke.mark.text,
        size: stroke.mark.textSize ?? 0,
        ...boardTextMetrics(stroke.mark.text ?? '', stroke.mark.textSize ?? 0),
        contrast: boardContrast(stroke.textColor ?? '#283330', '#fffef8'),
      } : undefined,
    })),
  })));
}

function Video({words, title, chapterLabel, headings, chapterArt, points, frames, actions}: Props) {
  const scene = frames[useCurrentFrame()];
  const lookup = useMemo(() => new Map(actions.map(action => [action.part + ':' + action.id, action])), [actions]);
  const drawing = useMemo(() => videoDrawings(words, title, chapterLabel, headings, chapterArt, points),
    [words, title, chapterLabel, headings, chapterArt, points]);
  if (!scene) return null;
  const scale = 1920 / scene.camera.width;
  const drawingInk = drawing[scene.part].flatMap(item => item.ink.map(stroke => {
    const action = lookup.get(scene.part + ':' + stroke.id);
    if (!action || action.start > scene.time) return null;
    const amount = scene.time >= action.end ? 1 : (scene.time - action.start + .5) / (action.end - action.start);
    const bounds = stroke.extent ?? inkBounds(stroke, 1);
    const nearCaption = !!bounds && (bounds.y + bounds.height - scene.camera.y) * scale > captionRegion.y - 100;
    return <ActiveDrawingTool.Provider key={stroke.id} value={stroke.tool ?? 'fine-ink'}>
      <UprightWritingTool.Provider value={nearCaption}>
        {stroke.draw(stroke.progressAt?.(amount) ?? amount)}
      </UprightWritingTool.Provider>
    </ActiveDrawingTool.Provider>;
  }));
  return <AbsoluteFill style={{background: '#fffef8', fontFamily: boardFont}}>
    <svg width={1920} height={1080}>
      <g transform={`scale(${scale}) translate(${-scene.camera.x} ${-scene.camera.y})`}>
        <PresentationMarker.Provider value>
          <BoardBrushScale.Provider value={Math.min(1, 1.25 / scale)}>
          {scene.wipe ? <BoardWipe area={scene.wipe.area} p={scene.wipe.progress} camera={scene.camera} sketched>
            {drawingInk}
          </BoardWipe> : drawingInk}
          </BoardBrushScale.Provider>
        </PresentationMarker.Provider>
      </g>
      <CaptionBand caption={scene.caption}/>
    </svg>
  </AbsoluteFill>;
}

function Root() {
  return <Composition id="free-drawing" component={Video} durationInFrames={1} fps={30}
    width={1920} height={1080} defaultProps={{words: {}, title: '', chapterLabel: '', headings: [], frames: [], actions: []}}
    calculateMetadata={({props}) => ({durationInFrames: props.frames.length})}/>;
}

// The renderer bundles the metadata helper for Node as well as this composition for Chromium.
if (typeof window !== 'undefined') registerRoot(Root);
