import {Composition, registerRoot} from 'remotion';
import {boards, FPS} from './boards';
import {videoBoards} from './videoBoards';
import {BoardPlayer} from './videos/whiteboard/board/boardKit';
import {PageLook} from './videos/whiteboard/board/PageLook';
import {videoFrame} from './videos/whiteboard/board/pageFrame';
import {galleryEntries, galleryFrame, PartsGallery} from './videos/whiteboard/board/partsGallery';
import {ContinuousSheet, type GroupingLook} from './videos/whiteboard/board/continuousSheet';
import type {PeopleLook} from './videos/whiteboard/board/pictureStoryboard';
import type {CreditLook, PageLook as Look} from './videos/whiteboard/board/pageLayout';
import type {PageRelation} from './videos/whiteboard/board/pageRelations';
import type {SourcePageLook} from './videos/whiteboard/board/sourcePages';
import {WholeSample, wholeSampleDuration} from './videos/whiteboard/board/WholeSample';
import {timeNarration, type NarrationTiming} from './videos/whiteboard/board/timeline';

type NarrationProps = {narration: NarrationTiming};
type LookProps = NarrationProps & {style: Look; page: string; relations: PageRelation[]; creditLook?: CreditLook;
  sourceLook?: SourcePageLook; peopleLook?: PeopleLook};

function Whiteboard() {
  return <>
    <Composition id="drawing-part" {...galleryFrame} fps={FPS} durationInFrames={1}
      defaultProps={{partId: galleryEntries[0].id as typeof galleryEntries[number]['id']}} component={PartsGallery}/>
    <Composition id="whole-whiteboard" {...videoFrame} fps={FPS}
      durationInFrames={wholeSampleDuration(boards)} component={() => <WholeSample sheets={boards}/>}/>
    {videoBoards.map(({id, ink, timeline}) =>
    <Composition key={id} id={id} {...videoFrame} fps={FPS}
      durationInFrames={timeline.duration}
      defaultProps={{narration: {} as NarrationTiming}}
      calculateMetadata={({props}) => ({durationInFrames: timeNarration(timeline, props.narration, FPS).timeline.duration})}
      component={({narration}: NarrationProps) => <BoardPlayer inkById={ink}
        timeline={timeNarration(timeline, narration, FPS).timeline} showWholeCaption />} />
    )}
    {videoBoards.flatMap(({id, continuousProof}) => continuousProof ? [
      <Composition key={id} id={id + '-proof'} {...videoFrame} fps={FPS} durationInFrames={1}
        defaultProps={{screenId: '', grouping: undefined as GroupingLook | undefined}}
        component={({screenId, grouping}: {screenId: string; grouping?: GroupingLook}) =>
          <ContinuousSheet proof={continuousProof} screenId={screenId} grouping={grouping}/> }/>,
    ] : [])}
    {videoBoards.flatMap(({id, ink, timeline, reviewPages}) => reviewPages ? [
      <Composition key={id} id={id + '-look'} {...videoFrame} fps={FPS}
        durationInFrames={timeline.duration}
        defaultProps={{narration: {} as NarrationTiming, style: 'current' as Look, page: '', relations: [] as PageRelation[]}}
        calculateMetadata={({props}) => ({durationInFrames: timeNarration(timeline, props.narration, FPS).timeline.duration})}
        component={({narration, style, page, relations, creditLook, sourceLook, peopleLook}: LookProps) => <PageLook inkById={ink}
          pages={reviewPages} relations={relations} creditLook={creditLook} sourceLook={sourceLook} peopleLook={peopleLook}
          timeline={timeNarration(timeline, narration, FPS).timeline} style={style} page={page}/>} />,
    ] : []
  )}</>;
}

registerRoot(Whiteboard);
