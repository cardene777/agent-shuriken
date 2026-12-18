import {getLength, getPointAtLength} from '@remotion/paths';
import {AbsoluteFill, Composition, registerRoot, useCurrentFrame} from 'remotion';
import {useMemo} from 'react';
import {CaptionBand} from '../../engine/src/videos/whiteboard/board/BoardStage';
import {captionRegion} from '../../engine/src/videos/whiteboard/board/captionLayout.cjs';
import {drawSchedule, inkBounds} from '../../engine/src/videos/whiteboard/board/boardInk';
import {ActiveDrawingTool, BoardBrushScale, PresentationMarker, UprightWritingTool} from '../../engine/src/videos/whiteboard/kit';
import {boardTextMetrics} from '../../engine/src/videos/whiteboard/board/teachingDrawingParts';
import {drawTitle} from '../../engine/src/videos/whiteboard/board/videoTitles';
import {BoardWipe} from '../../engine/src/videos/whiteboard/board/BoardWipe';
import {pointingMarker} from '../../engine/src/videos/whiteboard/board/DrawingTools';
import {kinds, markerBand, markerContrast, markerPlacementProblems} from '../../engine/src/videos/whiteboard/board/drawingTools.cjs';
import {boardContrast, boardFont} from '../../engine/src/videos/styles-v2/board-typography.cjs';
import {part} from '../free-drawing/drawings';
import {drawings} from './freeDrawing';
import {addReadingHeading, chapterDrawingParts, type Group} from './chapterDrawings';

type Rect = {x: number; y: number; width: number; height: number};
type Action = {part: number; id: string; start: number; end: number};
type Frame = {camera: Rect; part: number; time: number; caption: string; emphasis?: string[];
  wipe?: {area: {x: number; y: number; w: number; h: number}; progress: number}};
type Props = {
  words: Record<string, string>; title: string; chapterLabel: string; headings: string[];
  frames: Frame[]; actions: Action[];
  chapterArt?: Array<Group[] | null>;
  points?: Array<{part: number; id: string; target: string; emphasis?: 'context'}>;
};

function addPointing(drawing: ReturnType<typeof part>[][], points: NonNullable<Props['points']>) {
  for (const {part: page, id, target, emphasis} of points) {
    const group = drawing[page]?.find(group => group.ink.some(stroke => stroke.id === target));
    const stroke = group?.ink.find(stroke => stroke.id === target);
    if (stroke?.headingInk || group?.id === 'section-heading' || group?.id === 'chapter-title') {
      throw new Error('A narration marker cannot target a heading: ' + target);
    }
    const bounds = stroke?.extent ?? (stroke && inkBounds(stroke, 1));
    if (!group || stroke?.mark?.kind !== 'text' || !bounds ||
        markerContrast(stroke.textColor ?? '#283330') < 4.5) {
      throw new Error('Pointing mark requires readable target lettering: ' + target);
    }
    const band = markerBand(bounds);
    const pageInk = drawing[page].flatMap(({ink}) => ink);
    const otherText = pageInk.flatMap(candidate => {
      if (candidate === stroke || candidate.mark?.kind !== 'text') return [];
      const rect = inkBounds(candidate, 1);
      return rect ? [rect] : [];
    });
    const lines = pageInk.flatMap(candidate => {
      const route = candidate.connectorRoute ?? (candidate.connector ? candidate.path?.d : undefined);
      if (!route) return [];
      const length = getLength(route);
      return Array.from({length: Math.ceil(length / 3) + 1}, (_, i) =>
        getPointAtLength(route, Math.min(length, 3 * i))).filter(point => point !== null);
    });
    const problems = markerPlacementProblems(band, bounds, otherText, lines);
    if (problems.length) throw new Error(target + ': ' + problems.join('; '));
    const marker = pointingMarker(id, band.width, band.height);
    const paint = {...marker, extent: band, highlightFor: target, headingInk: stroke.headingInk,
      draw: (progress: number) => <g opacity={emphasis === 'context' ? .54 : 1}
        transform={`translate(${band.x} ${band.y + band.height / 2})`}>{marker.draw(progress)}</g>};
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
    addReadingHeading(art[i + 1], heading);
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
      pageHeading: stroke.pageHeading,
      headingInk: stroke.headingInk,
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
      illustration: stroke.illustrationKind ?? (stroke.paperFor ? 'research-paper' : undefined),
      boxOutline: Boolean(stroke.outlinePath && stroke.mark?.kind === 'enclosure' && !stroke.paperFor),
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
        {scene.emphasis?.includes(stroke.id)
          ? <g style={{filter:stroke.preserveFillWhenEmphasized ? 'url(#emphasize-outline)' :
            'brightness(.54) drop-shadow(0 0 1.35px rgb(38 44 41 / .72))'}}>
            {stroke.draw(stroke.progressAt?.(amount) ?? amount)}
          </g>
          : stroke.draw(stroke.progressAt?.(amount) ?? amount)}
      </UprightWritingTool.Provider>
    </ActiveDrawingTool.Provider>;
  }));
  return <AbsoluteFill style={{background: '#fffef8', fontFamily: boardFont}}>
    <svg width={1920} height={1080}>
      <defs><filter id="emphasize-outline" colorInterpolationFilters="sRGB">
        <feComponentTransfer>
          <feFuncR type="table" tableValues="0 .13 .32 .75 1"/>
          <feFuncG type="table" tableValues="0 .13 .32 .75 1"/>
          <feFuncB type="table" tableValues="0 .13 .32 .75 1"/>
        </feComponentTransfer>
      </filter></defs>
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
