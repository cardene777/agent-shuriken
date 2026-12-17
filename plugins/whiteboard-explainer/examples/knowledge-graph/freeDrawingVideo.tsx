import {AbsoluteFill, Composition, registerRoot, useCurrentFrame} from 'remotion';
import {useMemo} from 'react';
import {CaptionBand} from '../../engine/src/videos/whiteboard/board/BoardStage';
import {drawSchedule, inkBounds} from '../../engine/src/videos/whiteboard/board/boardInk';
import {boardInk, letter} from '../../engine/src/videos/whiteboard/board/teachingDrawingParts';
import {ActiveDrawingTool, PresentationMarker} from '../../engine/src/videos/whiteboard/kit';
import {kinds} from '../../engine/src/videos/whiteboard/board/drawingTools.cjs';
import {part} from '../free-drawing/drawings';
import {drawings} from './freeDrawing';

type Rect = {x: number; y: number; width: number; height: number};
type Action = {part: number; id: string; start: number; end: number};
type Frame = {camera: Rect; part: number; time: number; caption: string};
type Props = {
  words: Record<string, string>; title: string; chapterLabel: string;
  offsets: number[]; frames: Frame[]; actions: Action[];
};

export function videoDrawings(words: Props['words'], title: string, chapterLabel: string) {
  const art = drawings(words);
  art[0].unshift(part('chapter-title', ['documents'],
    letter('title-number', chapterLabel, 421, -119, 39, boardInk),
    letter('title-text', title, 421, -61, 52, boardInk)));
  return art;
}

export function drawingGeometry(words: Props['words'], title: string, chapterLabel: string) {
  return videoDrawings(words, title, chapterLabel).map(parts => parts.map(({id, ink}) => ({
    id, strokes: drawSchedule(ink, 0).map(({stroke, start, end}) => ({
      id: stroke.id, duration: end - start,
      bounds: stroke.extent ?? inkBounds(stroke, 1),
      marker: stroke.tool === kinds.reference,
    })),
  })));
}

function Video({words, title, chapterLabel, offsets, frames, actions}: Props) {
  const scene = frames[useCurrentFrame()];
  const lookup = useMemo(() => new Map(actions.map(action => [action.part + ':' + action.id, action])), [actions]);
  const drawing = useMemo(() => videoDrawings(words, title, chapterLabel), [words, title, chapterLabel]);
  if (!scene) return null;
  const scale = 1920 / scene.camera.width;
  return <AbsoluteFill style={{background: '#fffef8', fontFamily: 'system-ui, sans-serif'}}>
    <svg width={1920} height={1080}>
      <g transform={`scale(${scale}) translate(${-scene.camera.x} ${-scene.camera.y})`}>
        <PresentationMarker.Provider value>
          {drawing.map((parts, index) => index > scene.part ? null :
            <g key={index} transform={`translate(${offsets[index]} 0)`}>
              {parts.flatMap(item => item.ink.map(stroke => {
                const action = lookup.get(index + ':' + stroke.id);
                if (!action || action.start > scene.time) return null;
                const amount = scene.time >= action.end ? 1 :
                  (scene.time - action.start + .5) / (action.end - action.start);
                return <ActiveDrawingTool.Provider key={stroke.id} value={stroke.tool ?? 'fine-ink'}>
                  {stroke.draw(stroke.progressAt?.(amount) ?? amount)}
                </ActiveDrawingTool.Provider>;
              }))}
            </g>)}
        </PresentationMarker.Provider>
      </g>
      <CaptionBand caption={scene.caption}/>
    </svg>
  </AbsoluteFill>;
}

function Root() {
  return <Composition id="free-drawing" component={Video} durationInFrames={1} fps={30}
    width={1920} height={1080} defaultProps={{words: {}, title: '', chapterLabel: '', offsets: [], frames: [], actions: []}}
    calculateMetadata={({props}) => ({durationInFrames: props.frames.length})}/>;
}

// The renderer bundles the metadata helper for Node as well as this composition for Chromium.
if (typeof window !== 'undefined') registerRoot(Root);
