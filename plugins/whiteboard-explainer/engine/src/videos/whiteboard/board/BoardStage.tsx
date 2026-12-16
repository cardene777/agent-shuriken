import {useId, type ReactNode} from 'react';
import {Label, Stage} from '../../styles-v2/frame';
import {writingWidth} from '../kit';
import {videoFrame} from './pageFrame';
import type {CameraRect} from './timeline';
import layout from './presentation-layout.json';

type BoardStageProps = {
  board: {width: number; height: number};
  camera: CameraRect;
  caption: string;
  showWholeCaption?: boolean;
  part?: 'all' | 'sheet' | 'frame';
  children: ReactNode;
};

function BoardFrame() {
  const id = useId();
  return <>
    <defs>
      <linearGradient id={`${id}-metal`} x2="0%" y2="100%">
        <stop stopColor="#647579"/>
        <stop offset=".22" stopColor="#e1e9e5"/>
        <stop offset=".45" stopColor="#93a6a2"/>
        <stop offset="1" stopColor="#44595b"/>
      </linearGradient>
    </defs>
    <rect x="9" y="9" width="1902" height="1062" rx="24" fill="none" stroke="#42565a" strokeWidth="18" opacity=".22"/>
    <rect x="12" y="10" width="1896" height="1056" rx="22" fill="none" stroke={`url(#${id}-metal)`} strokeWidth="14"/>
  </>;
}

export const captionBandTop = layout.captionTop;

export function CaptionBand({caption}: {caption: string}) {
  const width = layout.captionWidth;
  const x = videoFrame.width / 2;
  const fontSize = Math.min(38, (width - 96) / writingWidth(caption, 1));
  return <g>
    <rect x={x - width / 2} y={captionBandTop} width={width} height={layout.captionHeight} rx="20" fill="#273940" opacity=".78"/>
    <Label x={x} y={captionBandTop + layout.captionHeight / 2} fontSize={fontSize}
      fontWeight={650} fill="#fffff9">{caption}</Label>
  </g>;
}

export function BoardStage({board, camera, caption, showWholeCaption, part = 'all', children}: BoardStageProps) {
  const id = useId();
  const scale = videoFrame.width / camera.width;
  const matrix = `matrix(${scale} 0 0 ${scale} ${-camera.x * scale} ${-camera.y * scale})`;
  const left = Math.min(-board.width, camera.x);
  const top = Math.min(-board.height, camera.y);
  const surface = {x: left, y: top, width: Math.max(board.width * 2, camera.x + camera.width) - left,
    height: Math.max(board.height * 2, camera.y + camera.height) - top};
  if (part === 'frame') return <Stage background="transparent">
    <BoardFrame/>
    {caption && <CaptionBand caption={caption}/>}
  </Stage>;
  return <Stage background="#d6ddd8">
    <defs>
      <linearGradient id={`${id}-surface`} x2="0%" y2="100%">
        <stop stopColor="#fffffc"/>
        <stop offset="1" stopColor="#e9efeb"/>
      </linearGradient>
      <pattern id={`${id}-grid`} width="43" height="43" patternUnits="userSpaceOnUse">
        <circle cx="8" cy="8" r="1.4" fill="#829b95" opacity=".38"/>
      </pattern>
      <clipPath id={`${id}-viewport`}><rect {...videoFrame}/></clipPath>
    </defs>
    <g clipPath={`url(#${id}-viewport)`}>
      <g transform={matrix}>
        <rect {...surface} fill={`url(#${id}-surface)`}/>
        <rect {...surface} fill={`url(#${id}-grid)`}/>
        <path d={`M0 0H${board.width}L${board.width * .86} ${board.height / 3}H0Z`} fill="#fff" opacity=".2"/>
        {children}
      </g>
    </g>
    {part === 'all' && <BoardFrame/>}
    {part === 'all' && (showWholeCaption || camera.width < board.width) && caption && <CaptionBand caption={caption}/>}
  </Stage>;
}
