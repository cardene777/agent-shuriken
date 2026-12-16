import {useId, useMemo, type ReactNode} from 'react';
import {Label, Stage} from '../../styles-v2/frame';
import {videoFrame} from './pageFrame';
import type {CameraRect} from './timeline';
import layout from './presentation-layout.json';
import {captionLayout, captionRegion} from './captionLayout.cjs';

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

export const captionBandTop = captionRegion.y;

export function CaptionBand({caption}: {caption: string}) {
  const style = layout.caption;
  const fontSize = style.fontSize;
  const band = useMemo(() => {
    if (!caption.trim()) return null;
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = `${style.weight} ${fontSize}px system-ui, sans-serif`;
    return captionLayout(caption, text => {
      const m = ctx.measureText(text);
      return {left: m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight,
        ascent: m.actualBoundingBoxAscent, descent: m.actualBoundingBoxDescent};
    });
  }, [caption, style, fontSize]);
  if (!band) return null;
  return <g>
    <rect x={band.x} y={band.y} width={band.width} height={band.height} rx={style.radius} fill={style.background}/>
    {band.lines.map(line => {
      const inkHeight = (line.ascent + line.descent) * line.scale;
      // Keep the shared scale. A long descender needs one pixel of optical correction.
      const y = band.y + band.height / 2 + (line.ascent - line.descent) * line.scale / 2 +
        (inkHeight > style.glyphHeight + 2 ? 1 : 0);
      const x = videoFrame.width / 2 + (line.left - line.right) * line.scale / 2;
      return <text key={line.text} xmlSpace="preserve" fontSize={fontSize}
        fontWeight={style.weight} fill="white" style={{fontFamily: 'system-ui, sans-serif'}}
        transform={`translate(${x} ${y}) scale(${line.scale})`}>{line.text}</text>;
    })}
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
