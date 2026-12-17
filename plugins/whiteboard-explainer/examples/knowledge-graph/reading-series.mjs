// A series declares visual peers, not every item in an illustration. Connectors,
// marker passes and supplementary annotations are outside the peer sequence.
const series = {
  1: [
    [1, 'opening documents', 'y', 'docs/docs-0 docs/docs-2'],
    [2, 'three numbered documents', 'y', 'documents/documents-0 documents/documents-1 documents/documents-2', true],
    [3, 'two numbered documents', 'y', 'documents/documents-0 documents/documents-1'],
    [3, 'paired names', 'x', 'names/names-0 names/names-1'],
    [4, 'research and award sentences', 'y', 'source-top source-bottom'],
    [4, 'research targets', 'y', 'place matter'],
    [5, 'names being combined', 'y', 'names/names-0 names/names-1'],
    [6, 'path to the answer', 'x', 'prize person place'],
    [7, 'four stages', 'x', 'extract types merge read'],
    [7, 'separate name boxes', 'x', 'stalled/stalled-1 stalled/stalled-2'],
    [8, 'three documents revisited', 'x', 'documents/documents-0 documents/documents-1 documents/documents-2'],
  ],
  2: [
    [1, 'pattern extraction flow', 'x', 'source pattern result'],
    [2, 'three documents', 'x', 'small/small-0 small/small-1 small/small-2'],
    [2, 'from paper to computer', 'x', 'small large reader/reader-0'],
    [3, 'research pattern slots', 'x', 'slots/slots-0 slots/slots-2 slots/slots-4'],
    [4, 'research targets', 'y', 'place thing'],
    [5, 'discovery pattern slots', 'x', 'pattern/pattern-0 pattern/pattern-2'],
    [6, 'paper and tool', 'x', 'author proposal tool'],
    [8, 'two source sentences', 'y', 'top new-source'],
    [9, 'papers in date order', 'x', 'dipre snowball'],
    [10, 'branch results', 'x', 'left right'],
    [11, 'award pattern slots', 'x', 'slots/slots-0 slots/slots-2 slots/slots-4'],
    [12, 'three rows of people', 'y', 'marie wife pierre'],
  ],
  3: [
    [1, 'opening triple fields', 'x', 'triple/intro-person triple/intro-verb triple/intro-object'],
    [2, 'remaining example pairs', 'y', 'research prize'],
    [3, 'method timeline', 'x', 'textrunner reverb corenlp'],
    [4, 'three verbs', 'y', 'discover find identify'],
    [5, 'fact table cells', 'x', 'fact-table/known-person fact-table/known-relation fact-table/known-object'],
    [5, 'stacked examples', 'y', 'example-0 example-1 example-2'],
    [7, 'three confidence methods', 'x', 'nell vault deepdive'],
    [8, 'two names', 'x', 'marie alias'],
    [9, 'model flow', 'x', 'document model triple'],
  ],
};

export const readingSeries = number => series[number].map(([part, name, axis, items, pointAfterAll = false]) =>
  ({part, name, axis, items: items.split(' '), pointAfterAll}));
