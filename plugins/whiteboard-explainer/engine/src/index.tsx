import {Composition, registerRoot} from 'remotion';
import {boards, FPS} from './boards';
import {BoardPlayer} from './videos/whiteboard/board/boardKit';
import {WholeSample, wholeSampleDuration} from './videos/whiteboard/board/WholeSample';

function Whiteboard() {
  return <>
    <Composition id="whole-whiteboard" width={1920} height={1080} fps={FPS}
      durationInFrames={wholeSampleDuration(boards)} component={() => <WholeSample sheets={boards}/>}/>
    {boards.map(({id, ink, timeline}) =>
    <Composition key={id} id={id} width={1920} height={1080} fps={FPS}
      durationInFrames={timeline.duration}
      component={() => <BoardPlayer inkById={ink} timeline={timeline} showWholeCaption />} />
  )}</>;
}

registerRoot(Whiteboard);
