import {MarkerTip} from '../kit';

const violet = '#5147ba';
const gray = '#617579';
const teal = '#167f8c';

export const entityPalette = {
  person: '#996621',
  place: teal,
  thing: gray,
  award: violet,
  year: violet,
} as const;

export type EntityKind = keyof typeof entityPalette;

export const sourceHighlightColor = (kind: EntityKind) => kind === 'thing' ? teal : entityPalette[kind];
export const sourceHighlightOpacity = .2;

export function SourceHighlight({left, y, width, size, color, progress, showTip = true}: {
  left: number; y: number; width: number; size: number; color: string; progress: number; showTip?: boolean;
}) {
  return <>
    <rect x={left} y={y - size * .56} width={width * progress} height={size * 1.12}
      rx={9} fill={color} opacity={sourceHighlightOpacity}/>
    {showTip && progress < 1 && <MarkerTip x={left + width * progress} y={y} color={color} angle={37}/>}
  </>;
}
