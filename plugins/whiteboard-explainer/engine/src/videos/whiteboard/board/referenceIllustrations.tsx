import {getBoundingBox, getLength, getSubpaths, scalePath, translatePath} from '@remotion/paths';
import {Trace, pathSamples, weightedTrace} from '../kit';
import type {Stroke} from '../part1/chapterCore';
import {boardInk} from './teachingDrawingParts';
import peep16 from './reference-assets/peep-16.json';
import peep23 from './reference-assets/peep-23.json';
import flask from './reference-assets/flask.json';
import medal from './reference-assets/medal.json';
import building from './reference-assets/building-community.json';
import generatedIllustrations from './generated-illustrations.json';

const {
  'peep-bun': peepBun,
  'posted-letter': postedLetter,
  'reading-stack': readingStack,
  lectern,
  'sentence-pattern': sentencePattern,
  'linked-evidence': linkedEvidence,
  ...otherGeneratedIllustrations
} = generatedIllustrations;

const drawings = {
  'peep-bun-head': [...peep16.head.slice(0, 3), 'M90 57h1M78 75q6 5 11 -1'],
  'peep-bun': peepBun,
  'peep-curls': [...peep23.head, ...peep23.body],
  'short-haired-person': [
    'M31 51 C27 40 31 30 40 25 C50 16 67 19 77 24 C89 32 90 47 85 57 M30 42 Q37 29 49 37 Q62 29 79 33 L87 45',
    'M32 50 Q24 49 27 60 Q28 69 36 69 Q41 86 56 89 Q77 85 82 69 Q89 67 89 57 Q88 51 84 53',
    'M44 54 L45 56 M69 54 L70 56 M56 58 Q55 63 59 64 M49 74 Q57 77 64 72',
    'M46 86 V96 M72 86 V96 M46 95 Q33 99 22 109 Q13 117 12 143 Q57 155 103 143 Q102 123 92 109 Q82 100 72 95 M46 95 Q59 110 72 95',
  ],
  'research-team': [
    'M5 22 Q7 8 20 8 Q35 8 35 22 Q34 37 20 39 Q8 38 5 22Z M0 65 Q3 44 20 44 Q37 43 42 65Z',
    'M41 19 Q43 2 59 1 Q74 2 76 19 Q76 35 59 36 Q45 34 41 19Z M37 63 Q39 43 60 42 Q80 43 82 63Z',
    'M83 22 Q87 9 99 9 Q111 9 115 22 Q113 37 99 39 Q85 37 83 22Z M78 65 Q82 45 99 44 Q114 45 118 65Z',
  ],
  flask,
  medal,
  building,
  'open-book': [
    'M0 18 Q27 4 51 17 Q75 4 101 18 L99 86 Q73 74 51 87 Q26 74 2 86 Z',
    'M51 17 V87 M9 91 Q27 84 51 95 Q77 84 94 91',
    'M11 31 Q26 25 41 32 M11 43 Q26 37 41 44 M11 55 Q26 49 41 56 M11 67 Q26 61 41 68',
    'M60 32 Q77 25 91 32 M60 45 Q75 39 91 45 M60 58 Q75 52 91 58',
  ],
  'posted-letter': postedLetter,
  'reading-stack': readingStack,
  'magnifying-glass': [
    'M67 36 C67 55 52 69 34 69 C15 69 1 55 1 36 C1 17 15 2 34 2 C52 2 67 17 67 36Z',
    'M12 35 Q14 20 27 15 M20 19 L28 13',
    'M54 66 L79 96 Q85 104 93 97 Q100 92 93 84 L66 56',
  ],
  'trophy-cup': [
    'M25 17 H76 L74 40 Q69 64 51 67 Q29 65 26 41Z M25 23 H7 Q6 52 30 52 M76 23 H94 Q96 51 71 52',
    'M50 67 V83 M28 85 H72 L77 98 H23Z',
    'M51 30 L55 39 L65 40 L57 46 L59 56 L51 50 L42 56 L45 46 L37 40 L47 39Z',
  ],
  'desk-computer': [
    'M4 6 Q51 0 97 7 L96 67 Q50 73 4 66Z M12 13 H88 L88 57 H13Z M44 70 L41 83 H59 L55 70',
    'M24 87 H77 L89 97 H11Z M26 92 H73 M32 31 L43 37 L32 44 M52 45 H70',
  ],
  'desk-calendar': [
    'M4 17 Q55 15 103 18 L101 92 Q55 96 5 92 Z M5 37 H101',
    'M23 9 Q23 0 30 1 Q35 2 35 11 V24 M68 8 Q70 0 77 1 Q83 2 83 12 V24',
    'M26 46 H91 M14 59 H90 M14 73 H90 M34 43 V85 M55 43 V85 M76 43 V85',
    'M59 63 L65 71 L74 60',
  ],
  lectern,
  'sentence-pattern': sentencePattern,
  'linked-evidence': linkedEvidence,
  ...otherGeneratedIllustrations,
};

export type ReferenceDrawing = keyof typeof drawings;
export const referenceDrawingNames = Object.keys(drawings) as ReferenceDrawing[];

export const illustrationInkWidth = 4.5;

export function referenceIllustration(
  id: string, drawing: ReferenceDrawing, x: number, y: number, outlineHeight: number, color = boardInk,
): Stroke & {referenceLibrary: 'Open Peeps' | 'Tabler' | 'Board'; illustrationKind: ReferenceDrawing} {
  const source = drawings[drawing].join(' ');
  const {x1, x2, y1, y2} = getBoundingBox(source);
  const scale = outlineHeight / (y2 - y1);
  const width = (x2 - x1) * scale;
  const paths = getSubpaths(translatePath(scalePath(source, scale, scale),
    x - x1 - width / 2, y - y1 - outlineHeight / 2));
  const paintBleed = illustrationInkWidth + 5;
  return {
    id,
    referenceLibrary: drawing in generatedIllustrations ? 'Board' : drawing.startsWith('peep-') ? 'Open Peeps'
      : ['flask', 'medal', 'building'].includes(drawing) ? 'Tabler' : 'Board',
    illustrationKind: drawing,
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
