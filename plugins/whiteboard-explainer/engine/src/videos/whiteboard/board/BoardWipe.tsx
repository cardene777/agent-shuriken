import {useId, type ReactNode} from 'react';
import {useCurrentFrame} from 'remotion';
import {Eraser, type Area} from '../kit';
import type {CameraRect} from './timeline';

const ERASER = {w: 92, h: 190, pitch: 160} as const;

export type WipeShake = 'scrub' | 'updown' | 'tilt';

const clamp = (value: number) => Math.max(0, Math.min(value, 1));
const wave = (frame: number, period: number) => Math.sin(frame / period * Math.PI * 2);

const shakeAt = (shake: WipeShake, frame: number) => {
  if (shake === 'scrub') return {x: 46 * wave(frame, 7), y: 5 * wave(frame, 5), angle: 3 * wave(frame, 7)};
  if (shake === 'updown') return {x: 5 * wave(frame, 5), y: 26 * wave(frame, 6), angle: 2 * wave(frame, 6)};
  return {x: 10 * wave(frame, 7), y: 8 * wave(frame, 5), angle: 11 * wave(frame, 6)};
};

export function BoardWipe({area, p, camera, shake = 'updown', children}: {
  area: Area; p: number; camera: CameraRect; shake?: WipeShake; children: ReactNode;
}) {
  const id = useId();
  const frame = useCurrentFrame();
  if (p <= 0) return <>{children}</>;
  if (p >= 1) return null;
  const scale = camera.width / 1920;
  const left = area.x - area.w / 2;
  const top = area.y - area.h / 2;
  const rows = Math.max(1, Math.ceil(area.h / (ERASER.pitch * scale) - .15));
  const rowHeight = area.h / rows;
  const sweepEnd = .9;
  const sweep = clamp(p / sweepEnd) * rows;
  const exit = clamp((p - sweepEnd) / .08);
  const pass = Math.min(rows - 1, Math.floor(sweep));
  const local = sweep - pass;
  const lastPass = pass === rows - 1;
  const across = lastPass ? local : clamp(local / .88);
  const down = lastPass ? 0 : clamp((local - .88) / .12);
  const reverse = pass % 2 === 1;
  const edge = left + area.w * (reverse ? 1 - across : across);
  const remaining = reverse ? edge - left : left + area.w - edge;
  const move = shakeAt(shake, frame);
  const margin = Math.hypot(ERASER.w / 2 + 4, ERASER.h / 2 + 5) * scale;
  const exitX = reverse ? camera.x - margin : camera.x + camera.width + margin;
  const x = edge + (exitX - edge) * exit + move.x * scale * (1 - exit);
  const y = top + (pass + .5 + down) * rowHeight + move.y * scale * (1 - exit);
  return <>
    <defs><clipPath id={id}>
      <rect x={reverse ? left : edge} y={top + pass * rowHeight} width={remaining} height={rowHeight}/>
      <rect x={left} y={top + (pass + 1) * rowHeight} width={area.w} height={(rows - pass - 1) * rowHeight}/>
    </clipPath></defs>
    <g clipPath={`url(#${id})`}>{children}</g>
    <g transform={`rotate(${move.angle * (1 - exit)} ${x} ${y}) translate(${x} ${y}) scale(${scale})`}>
      <Eraser x={0} y={0} w={ERASER.w} h={ERASER.h}/>
    </g>
  </>;
}
