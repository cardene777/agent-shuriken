import {getBoundingBox, getLength, getSubpaths, scalePath, translatePath} from '@remotion/paths';
import {Trace, pathSamples, weightedTrace} from '../kit';
import type {Stroke} from '../part1/chapterCore';
import {boardInk} from './teachingDrawingParts';
import peep16 from './reference-assets/peep-16.json';
import peep23 from './reference-assets/peep-23.json';
import flask from './reference-assets/flask.json';
import medal from './reference-assets/medal.json';
import building from './reference-assets/building-community.json';

const drawings = {
  'peep-bun-head': [...peep16.head.slice(0, 3), 'M90 57h1M78 75q6 5 11 -1'],
  'peep-bun': [...peep16.head, ...peep16.body],
  'peep-curls': [...peep23.head, ...peep23.body],
  flask,
  medal,
  building,
};

export const illustrationInkWidth = 4.5;

export function referenceIllustration(
  id: string, drawing: keyof typeof drawings, x: number, y: number, outlineHeight: number, color = boardInk,
): Stroke & {referenceLibrary: 'Open Peeps' | 'Tabler'} {
  const source = drawings[drawing].join(' ');
  const {x1, x2, y1, y2} = getBoundingBox(source);
  const scale = outlineHeight / (y2 - y1);
  const width = (x2 - x1) * scale;
  const paths = getSubpaths(translatePath(scalePath(source, scale, scale),
    x - x1 - width / 2, y - y1 - outlineHeight / 2));
  const paintBleed = illustrationInkWidth + 5;
  return {
    id,
    referenceLibrary: drawing.startsWith('peep-') ? 'Open Peeps' : 'Tabler',
    weight: 1.6,
    inkLength: paths.reduce((total, path) => total + getLength(path), 0),
    mark: {id, x, y, w: width + paintBleed, h: outlineHeight + paintBleed, kind: 'icon', parents: []},
    draw: p => weightedTrace(paths, p).map((progress, i) => {
      if (progress <= 0) return null;
      const path = paths[i];
      const start = pathSamples(path)[0];
      return <g key={i}>
        <Trace d={path} p={progress} color={color} width={illustrationInkWidth} tip/>
        <circle cx={start.x} cy={start.y} r={illustrationInkWidth * .4} fill={color}/>
      </g>;
    }),
  };
}
