import {MarkerTip, Trace, Writing, ink} from '../kit';
import type {Stroke} from '../part1/chapterCore';
import {highlighter, kinds, type DrawingTool} from './drawingTools.cjs';
import {Stage} from '../../styles-v2/frame';

export function MarkerStroke({width, height, progress: p}: {
  width: number; height: number; progress: number;
}) {
  if (p <= 0) return null;
  const right = width * Math.min(1, p), half = height / 2;
  return <>
    <path data-drawing-stroke={kinds.reference}
      d={`M0 ${-half * .94}Q${right * .53} ${-half * 1.07} ${right} ${-half * .93}
        V${half * .91}Q${right * .49} ${half * 1.06} 0 ${half * .94}Z`}
      fill={highlighter.color} opacity={highlighter.opacity} style={{mixBlendMode: 'multiply'}}/>
    {p < 1 && <MarkerTip x={right} y={0} angle={-133} color={highlighter.color} tool={kinds.reference}/>}
  </>;
}

export function pointingMarker(id: string, width: number, height: number): Stroke {
  return {id, tool: kinds.reference, weight: 1, inkLength: width,
    draw: p => <MarkerStroke width={width} height={height} progress={p}/>};
}

const rows: {tool: DrawingTool; name: string; subject: string}[] = [
  {tool: kinds.ink, name: '細字ペン', subject: '文字・枠・矢印'},
  {tool: kinds.reference, name: 'マーカー', subject: 'ピエール・キュリー'},
  {tool: kinds.judgment, name: '赤ペン', subject: '要確認'},
];

export function DrawingToolSheet() {
  return <Stage background="#fffef8">
    {rows.map(({tool, name, subject}, i) => {
      const y = 240 + 285 * i;
      return <g key={tool}>
        <Writing x={433} y={y} size={58} color={ink}>{name}</Writing>
        <Writing x={972} y={y} size={60} color={ink}>{subject}</Writing>
        {tool === kinds.reference
          ? <g transform={`translate(676 ${y})`}><MarkerStroke width={592} height={58} progress={.98}/></g>
          : tool === kinds.judgment
            ? <g transform={`translate(1280 ${y})`}>
              <Trace color="#a63f23" d="M-29 -32Q-12 -20 34 34 M33 -27Q5 -2 -31 37" width={9}/>
              <MarkerTip x={-31} y={37} tool={tool} color="#a63f23"/>
            </g>
            : <g transform={`translate(672 ${y + 56})`}>
              <Trace color={ink} d="M0 2Q142 -2 304 0H579" width={7}/>
              <MarkerTip x={579} y={0} tool={tool} color={ink}/>
            </g>}
      </g>;
    })}
  </Stage>;
}
