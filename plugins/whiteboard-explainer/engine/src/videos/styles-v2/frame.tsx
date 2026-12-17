import {cancelRender, continueRender, delayRender, Easing, interpolate, staticFile} from 'remotion';
import {useEffect, useLayoutEffect, type ReactNode, type SVGProps} from 'react';
import {boardFont, boardTextInk} from './board-typography.cjs';

export const progress = (frame: number, start: number, end: number, ease = Easing.linear) =>
  interpolate(frame, [start, end], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: ease,
  });
export const settle = Easing.bezier(0.22, 0.65, 0.25, 1);

export const Stage = ({children, background}: {children: ReactNode; background: string}) => (
  <svg width={1920} height={1080} viewBox="0 0 1920 1080"
    style={{display: 'block', background, fontFamily: 'system-ui, sans-serif'}}>
    {children}
  </svg>
);

const useFontEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;
let fontRequested = false;

export const Label = ({children, boardText = true, ...props}: SVGProps<SVGTextElement> & {boardText?: boolean}) => {
  useFontEffect(() => {
    if (!boardText || fontRequested) return;
    fontRequested = true;
    const pending = delayRender('Load the bundled board font');
    const face = new FontFace(boardFont.family, `url(${JSON.stringify(staticFile(boardFont.asset))})`);
    document.fonts.add(face);
    face.load().then(() => continueRender(pending), cancelRender);
  }, [boardText]);
  const styled = boardText ? {
    ...props, fill: boardTextInk(props.fill), fontFamily: `${boardFont.family}, sans-serif`,
    fontWeight: boardFont.weight,
    fontSize: typeof props.fontSize === 'number' ? props.fontSize * boardFont.sizeScale : props.fontSize,
    style: {...props.style, fontSynthesis: 'none' as const},
  } : props;
  return <text textAnchor="middle" dominantBaseline="central" {...styled}>{children}</text>;
};

export const Caption = ({children, fill, ink}: {children: string; fill: string; ink: string}) => (
  <g>
    <rect x={404} y={948} width={1112} height={76} rx={38} fill={fill}/>
    <Label boardText={false} x={960} y={985} fontSize={34} fontWeight={650} fill={ink}>{children}</Label>
  </g>
);
