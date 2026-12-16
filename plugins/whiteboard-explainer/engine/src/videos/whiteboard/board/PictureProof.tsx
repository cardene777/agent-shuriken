import {useCurrentFrame} from 'remotion';
import {BoardStage} from './BoardStage';
import type {PictureInk, PicturePlan} from './pictureStoryboard';
import {pen} from '../part1/chapterCore';
import {pageInkBounds} from './pageLayout';

const board = {width: 3840, height: 2160};
const whole = {x: 0, y: 0, ...board};

function pictureCamera(ink: PictureInk[]) {
  const box = pageInkBounds(ink);
  const width = Math.max(1460, box.width / .84, box.height * 1920 / 860);
  const height = width * 9 / 16;
  return {x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height};
}

function Ink({strokes}: {strokes: PictureInk[]}) {
  return <>{strokes.map(stroke => <g key={stroke.id}>{stroke.draw(1)}</g>)}</>;
}

export function PictureProof({plan}: {plan: PicturePlan}) {
  const frame = useCurrentFrame();
  const beat = plan.beats[frame];
  const rules = pen('page-rules', 'M1920 150V2000 M110 1050H3730', '#708f89', 6);
  return <BoardStage board={board} camera={beat ? pictureCamera(beat.ink) : whole} caption="">
    {beat ? <Ink strokes={beat.ink}/> : <>
      {rules.draw(1)}
      {plan.whole.map((id, n) => <g key={id} transform={`translate(${n % 2 * 1920} ${Math.floor(n / 2) * 1020})`}>
        <Ink strokes={plan.beats.find(beat => beat.id === id)!.ink}/>
      </g>)}
    </>}
  </BoardStage>;
}
