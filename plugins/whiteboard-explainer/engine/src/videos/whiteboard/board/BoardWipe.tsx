import {useId, type ReactNode} from 'react';
import {useCurrentFrame} from 'remotion';
import {Eraser, type Area} from '../kit';
import {blackboardEraser} from './teachingDrawingParts';
import {wipeSweep} from './boardInk';
import type {CameraRect} from './timeline';

export const sketchedEraserAsset = 'outlined-board-eraser';
const ERASER = {w: 92, h: 190} as const;

export type WipeShake = 'scrub' | 'updown' | 'tilt';

const clamp = (value: number) => Math.max(0, Math.min(value, 1));
const wave = (frame: number, period: number) => Math.sin(frame / period * Math.PI * 2);

const shakeAt = (shake: WipeShake, frame: number) => {
  if (shake === 'scrub') return {x: 46 * wave(frame, 7), y: 5 * wave(frame, 5), angle: 3 * wave(frame, 7)};
  if (shake === 'updown') return {x: 5 * wave(frame, 5), y: 26 * wave(frame, 6), angle: 2 * wave(frame, 6)};
  return {x: 10 * wave(frame, 7), y: 8 * wave(frame, 5), angle: 11 * wave(frame, 6)};
};

export function BoardWipe({area, p, camera, shake = 'updown', sketched, wholeGroup, children}: {
  area: Area; p: number; camera: CameraRect; shake?: WipeShake; sketched?: boolean; wholeGroup?: boolean; children: ReactNode;
}) {
  const id = useId();
  const frame = useCurrentFrame();
  if (p <= 0) return <>{children}</>;
  if (p >= 1) return null;
  const scale = camera.width / 1920;
  const {clips, edge, reverse, eraserY} = wipeSweep(area, p, camera);
  const exit = clamp((p - .9) / .08);
  const move = shakeAt(shake, frame);
  const margin = Math.hypot(ERASER.w / 2 + 4, ERASER.h / 2 + 5) * scale;
  const exitX = reverse ? camera.x - margin : camera.x + camera.width + margin;
  const x = edge + (exitX - edge) * exit + move.x * scale * (1 - exit);
  const y = eraserY + move.y * scale * (1 - exit);
  return <>
    <defs><clipPath id={id}>
      {clips.map(rect => <rect key={rect.y} {...rect}/>)}
    </clipPath></defs>
    {wholeGroup ? p < .65 && children : <g clipPath={`url(#${id})`}>{children}</g>}
    <g data-eraser-asset={sketched ? sketchedEraserAsset : 'legacy-board-eraser'} transform={`rotate(${move.angle * (1 - exit)} ${x} ${y}) translate(${x} ${y}) scale(${scale})`}>
      {sketched ? blackboardEraser('moving-eraser', 0, 0, ERASER.w, ERASER.h).map(stroke =>
        <g key={stroke.id}>{stroke.draw(1)}</g>) : <Eraser x={0} y={0} w={ERASER.w} h={ERASER.h}/>}
    </g>
  </>;
}
