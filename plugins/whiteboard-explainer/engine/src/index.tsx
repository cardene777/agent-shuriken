import {Composition, registerRoot} from 'remotion';
import {boards, FPS} from './boards';
import {videoBoards} from './videoBoards';
import {BoardPlayer} from './videos/whiteboard/board/boardKit';
import {PageLook} from './videos/whiteboard/board/PageLook';
import {PictureProof} from './videos/whiteboard/board/PictureProof';
import type {CreditLook, PageLook as Look} from './videos/whiteboard/board/pageLayout';
import type {PageRelation} from './videos/whiteboard/board/pageRelations';
import type {SourcePageLook} from './videos/whiteboard/board/sourcePages';
import {WholeSample, wholeSampleDuration} from './videos/whiteboard/board/WholeSample';
import {timeNarration, type NarrationTiming} from './videos/whiteboard/board/timeline';

type NarrationProps = {narration: NarrationTiming};
type LookProps = NarrationProps & {style: Look; page: string; relations: PageRelation[]; creditLook?: CreditLook;
  sourceLook?: SourcePageLook};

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
    )}
    {videoBoards.flatMap(({id, ink, timeline, reviewPages}) => reviewPages ? [
      <Composition key={id} id={id + '-look'} width={1920} height={1080} fps={FPS}
        durationInFrames={timeline.duration}
        defaultProps={{narration: {} as NarrationTiming, style: 'current' as Look, page: '', relations: [] as PageRelation[]}}
        calculateMetadata={({props}) => ({durationInFrames: timeNarration(timeline, props.narration, FPS).timeline.duration})}
        component={({narration, style, page, relations, creditLook, sourceLook}: LookProps) => <PageLook inkById={ink}
          pages={reviewPages} relations={relations} creditLook={creditLook} sourceLook={sourceLook}
          timeline={timeNarration(timeline, narration, FPS).timeline} style={style} page={page}/>} />,
    ] : []
  )}
    {videoBoards.flatMap(({id, picturePlan}) => picturePlan ? [
      <Composition key={id} id={id + '-picture-proof'} width={1920} height={1080} fps={FPS}
        durationInFrames={picturePlan.beats.length + 1} component={() => <PictureProof plan={picturePlan}/>} />,
    ] : [])}
  </>;
}

registerRoot(Whiteboard);
