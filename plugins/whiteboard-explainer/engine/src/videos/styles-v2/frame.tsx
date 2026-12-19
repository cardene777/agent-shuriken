import {Easing, interpolate} from 'remotion';
import type {ReactNode, SVGProps} from 'react';
import {boardFont} from './board-typography.cjs';

export const progress = (frame: number, start: number, end: number, ease = Easing.linear) =>
  interpolate(frame, [start, end], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: ease,
  });
export const settle = Easing.bezier(0.22, 0.65, 0.25, 1);

export const Stage = ({children, background}: {children: ReactNode; background: string}) => (
  <svg width={1920} height={1080} viewBox="0 0 1920 1080"
    style={{display: 'block', background, fontFamily: boardFont}}>
    {children}
  </svg>
);

export const Label = ({children, ...props}: SVGProps<SVGTextElement>) => (
  <text textAnchor="middle" dominantBaseline="central" {...props}>{children}</text>
);

export const Caption = ({children, fill, ink}: {children: string; fill: string; ink: string}) => (
  <g>
    <rect x={404} y={948} width={1112} height={76} rx={38} fill={fill}/>
    <Label x={960} y={985} fontSize={34} fontWeight={650} fill={ink}>{children}</Label>
  </g>
);
