import {Composition, registerRoot} from 'remotion';
import {boards, FPS} from './boards';
import {BoardPlayer} from './videos/whiteboard/board/boardKit';

function Whiteboard() {
  return <>{boards.map(({id, ink, timeline}) =>
    <Composition key={id} id={id} width={1920} height={1080} fps={FPS}
      durationInFrames={timeline.duration}
      component={() => <BoardPlayer inkById={ink} timeline={timeline} showWholeCaption />} />
  )}</>;
}

registerRoot(Whiteboard);
