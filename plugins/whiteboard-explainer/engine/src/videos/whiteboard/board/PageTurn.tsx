import {type ReactNode} from 'react';
import {AbsoluteFill, Easing, interpolate} from 'remotion';

const WIDTH = 1920;
const HEIGHT = 1080;
const STRIPS = 24;
const GONE = .66;

export function PageTurn({p, children}: {p: number; children: ReactNode}) {
  const turn = interpolate(p * GONE, [0, 1], [0, 1], {easing: Easing.inOut(Easing.quad)});
  const w = WIDTH / STRIPS;
  const base = -112 * interpolate(turn, [.1, 1], [0, 1], {extrapolateLeft: 'clamp'});
  const bend = -110 * Math.sin(Math.PI * Math.min(1, turn * .8 + .02)) / STRIPS;
  let x = 0;
  let z = 0;
  const strips = Array.from({length: STRIPS}, (_, index) => {
    const angle = Math.max(-180, base + bend * index);
    const radians = angle * Math.PI / 180;
    const strip = {index, x, z, angle, back: Math.cos(radians) < 0};
    x += w * Math.cos(radians);
    z += -w * Math.sin(radians);
    return strip;
  });
  return <AbsoluteFill style={{perspective: 4200, perspectiveOrigin: '50% 45%', overflow: 'hidden'}}>
    <div style={{position: 'absolute', inset: 0, background: `rgba(32,48,52,${.22 * (1 - p)})`}}/>
    <div style={{position: 'absolute', inset: 0, transformStyle: 'preserve-3d'}}>
      {strips.map(({index, x: left, z: depth, angle, back}) => {
        const shade = Math.min(.34, Math.abs(Math.sin(angle * Math.PI / 180)) * .34);
        return <div key={index} style={{
          position: 'absolute', left: 0, top: 0, width: w + 1.5, height: HEIGHT, overflow: 'hidden',
          transformOrigin: '0 50%', transform: `translate3d(${left}px,0,${depth}px) rotateY(${angle}deg)`,
          background: '#eef2ee',
        }}>
          {!back && <div style={{position: 'absolute', left: -index * w, top: 0, width: WIDTH, height: HEIGHT}}>{children}</div>}
          <div style={{position: 'absolute', inset: 0, background: `rgba(36,52,58,${shade})`}}/>
        </div>;
      })}
    </div>
  </AbsoluteFill>;
}
