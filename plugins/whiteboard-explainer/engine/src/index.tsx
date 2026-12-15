import {Composition, registerRoot} from 'remotion';
import {boards, FPS} from './boards';
import {videoBoards} from './videoBoards';
import {BoardPlayer} from './videos/whiteboard/board/boardKit';
import {WholeSample, wholeSampleDuration} from './videos/whiteboard/board/WholeSample';
import {timeNarration, type NarrationTiming} from './videos/whiteboard/board/timeline';

type NarrationProps = {narration: NarrationTiming};

function Whiteboard() {
  return <>
    <Composition id="whole-whiteboard" width={1920} height={1080} fps={FPS}
      durationInFrames={wholeSampleDuration(boards)} component={() => <WholeSample sheets={boards}/>}/>
    {videoBoards.map(({id, ink, timeline}) =>
    <Composition key={id} id={id} width={1920} height={1080} fps={FPS}
      durationInFrames={timeline.duration}
      defaultProps={{narration: {} as NarrationTiming}}
      calculateMetadata={({props}) => ({durationInFrames: timeNarration(timeline, props.narration, FPS).timeline.duration})}
      component={({narration}: NarrationProps) => <BoardPlayer inkById={ink}
        timeline={timeNarration(timeline, narration, FPS).timeline} showWholeCaption />} />
  )}</>;
}

registerRoot(Whiteboard);
