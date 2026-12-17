import {getLength, getPointAtLength, getTangentAtLength} from '@remotion/paths';
import {Trace, pathSamples} from '../kit';
import {brushSides, brushSeries} from './brushProfile.cjs';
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
  const traces = [{d, phase: 0}, ...proof.wings.map((end, i) => ({
    d: `M${tip.x} ${tip.y} L${end.x} ${end.y}`, phase: i === 0 ? 4 : 7,
  }))];
  return {kind, proof, traces, shaft: pathSamples(traces[0].d)};
}

export function ArrowPart({design, progress = 1, color = boardInk}: {
  design: ReturnType<typeof designArrow>; progress?: number; color?: string;
}) {
  const {traces, proof} = design;
  const lengths = traces.map(trace => getLength(trace.d));
  const traveled = progress * lengths.reduce((sum, length) => sum + length, 0);
  let before = 0;
  return <g data-arrow-design={proof.kind}>{traces.map(({d, phase}, i) => {
    const amount = progress >= 1 ? 1 : Math.max(0, Math.min(1, (traveled - before) / lengths[i]));
    before += lengths[i];
    return <Trace key={i} d={d} p={amount} color={color} width={proof.width} inkPhase={phase} tip/>;
  })}</g>;
}

export function traceBrushSeries(d: string, width: number, phase = 0) {
  const points = pathSamples(d);
  return brushSeries(points, brushSides(points, width, phase));
}
