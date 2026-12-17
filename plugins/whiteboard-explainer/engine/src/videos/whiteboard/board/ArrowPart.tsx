import {getLength, getPointAtLength, getTangentAtLength} from '@remotion/paths';
import {Trace, type Point} from '../kit';
import {arrowWidth, arrowWings, type ArrowRoute} from './arrowDesign.cjs';
import {boardInk} from './teachingDrawingParts';

type Part = {id: string; kind: string; d: string; source?: string; target?: string};
export function designArrow({id, kind, d, source, target}: Part) {
  const length = getLength(d);
  const count = Math.max(2, Math.ceil(length / 7));
  const samples = Array.from({length: count + 1}, (_, i) => getPointAtLength(d, i / count * length)!);
  const tip = samples.at(-1)!;
  const tangent = getTangentAtLength(d, length - .001)!;
  const proof: ArrowRoute = {id, kind, source, target, length, samples, width: arrowWidth,
    wings: target ? arrowWings(tip, tangent) : []};
  return {proof, d, tip};
}

export function ArrowPart({design, progress = 1, color = boardInk}: {
  design: ReturnType<typeof designArrow>; progress?: number; color?: string;
}) {
  const {d, tip, proof} = design;
  const paths = [d, ...proof.wings.map((end: Point) => `M${tip.x} ${tip.y} L${end.x} ${end.y}`)];
  const lengths = paths.map(getLength);
  const traveled = progress * lengths.reduce((sum, length) => sum + length, 0);
  let before = 0;
  return <g data-arrow-design={proof.kind}>{paths.map((path, i) => {
    const amount = progress >= 1 ? 1 : Math.max(0, Math.min(1, (traveled - before) / lengths[i]));
    before += lengths[i];
    return <Trace key={i} d={path} p={amount} color={color} width={arrowWidth} quietInk tip/>;
  })}</g>;
}
