import {inkBounds} from '../../engine/src/videos/whiteboard/board/boardInk';
import {entityPalette} from '../../engine/src/videos/whiteboard/board/entityPalette';
import {referenceIllustration} from '../../engine/src/videos/whiteboard/board/referenceIllustrations';
import {
  boardAccent, boardInk, computer, documentStack, highlightedSentence, letter, paperSheet,
  resultMark, sentenceTypeHighlights, symbol,
} from '../../engine/src/videos/whiteboard/board/teachingDrawingParts';
import {enclosure, pen} from '../../engine/src/videos/whiteboard/part1/chapterCore';
import {arrow, markedWord, type Piece} from '../free-drawing/drawings';

export {board} from '../free-drawing/drawings';

type Words = Record<string, string>;
const {person, thing, award} = entityPalette;

function label(id: string, text: string, x: number, y: number, width: number, color = boardInk, size = 30): Piece[] {
  return [enclosure(id + '-border', x, y, width, 58, color), letter(id, text, x, y, size, color)];
}

function source(id: string, w: Words, verb: string, x: number, y: number, size = 32, about = false) {
  const words = highlightedSentence(id,
    [w.pierre, w.particleSubject, w.radium, about ? w.about : w.particleObject, verb, w.period],
    x, y, [], size);
  const types = new Map([[w.pierre, 'person'], [w.radium, 'thing']] as const);
  const highlights = sentenceTypeHighlights(words, types);
  const withBounds = highlights.map(stroke => {
    const parent = words.find(word => word.id === stroke.word)!;
    return {...stroke, extent: inkBounds(parent, 1)!};
  });
  return {ink: [...withBounds, ...words], verb: words[4]};
}

function compactTriple(id: string, subject: string, relation: string, object: string, x: number, y: number,
  targetColor = thing): Piece[] {
  return [
    ...label(id + '-subject', subject, x, y, 254, person, 27),
    arrow(id + '-relation', `M${x+139} ${y} H${x+292}`, 'straight', targetColor),
    letter(id + '-verb', relation, x + 216, y - 28, 27, targetColor),
    ...label(id + '-object', object, x + 430, y, 250, targetColor, 27),
  ];
}

function opening(w: Words): Piece[] {
  return [
    ...documentStack('intro-docs', 130, 100, '', .62),
    letter('intro-docs-label', w.documents, 130, 175, 32),
    arrow('intro-result', 'M235 103 H371'),
    ...label('intro-person', w.person, 450, 100, 100, person),
    ...label('intro-verb', w.relation, 600, 100, 154),
    ...label('intro-object', w.thing, 755, 100, 100, thing),
    letter('intro-triple-label', w.triples, 600, 175, 32),
  ];
}

function extract(w: Words): Piece[] {
  const quote = source('discover-sentence', w, w.discovered, 465, 94, 39);
  const verb = inkBounds(quote.verb, 1)!;
  return [
    symbol('source-paper', 'paper', 35, 95, 65),
    ...quote.ink,
    pen('verb-underline', `M${verb.x+3} 124 Q${verb.x+verb.width/2} 127 ${verb.x+verb.width-3} 124`, thing, 4),
    referenceIllustration('pierre', 'peep-curls', 245, 248, 197, person),
    ...label('pierre-name', w.pierre, 245, 403, 307, person),
    referenceIllustration('radium', 'flask', 680, 253, 150, thing),
    ...label('radium-name', w.radium, 680, 403, 196, thing),
    arrow('extract-discover', 'M365 262 Q463 233 581 262', 'arc', thing),
    ...markedWord('discover-edge', w.discovered, 469, 207, 38),
    ...compactTriple('research', w.marie, w.research, w.radioactivity, 245, 523),
    ...compactTriple('prize', w.alias, w.received, w.prize, 245, 610, award),
  ];
}

function lineage(w: Words): Piece[] {
  return [
    referenceIllustration('banko', 'peep-bun', 180, 123, 148, person),
    letter('banko-label', w.banko, 180, 226, 30, person),
    ...paperSheet('textrunner', 'TextRunner', 2007, 180, 348, 230, 150, 32, boardInk),
    arrow('reverb-follows', 'M309 350 H444'),
    ...paperSheet('reverb', 'ReVerb', 2011, 575, 348, 230, 150, 32, boardInk),
    arrow('corenlp-follows', 'M705 350 H847'),
    symbol('corenlp-robot', 'robot', 1020, 246, 108),
    ...label('corenlp-tool', 'Stanford CoreNLP', 1020, 350, 318),
  ];
}

function ambiguous(w: Words): Piece[] {
  return [
    referenceIllustration('questioner', 'peep-bun', 142, 237, 172, person),
    ...label('ambiguous-question', w.decide, 142, 375, 225),
    pen('three-way-trunk', 'M269 375 H340', boardInk, 7),
    // The three routes meet at one junction. The labels sit beside their own routes.
    arrow('variant-one', 'M340 375 Q410 375 437 265 Q458 175 523 175', 'branch'),
    arrow('variant-two', 'M340 375 H523', 'branch'),
    arrow('variant-three', 'M340 375 Q410 375 437 484 Q458 575 523 575', 'branch'),
    ...label('discovered-variant', w.discovered, 639, 175, 204, thing, 32),
    ...label('found-variant', w.found, 639, 375, 204, thing, 32),
    ...label('identified-variant', w.identified, 639, 575, 204, thing, 32),
  ];
}

function learn(w: Words): Piece[] {
  const variants = [w.discovered, w.found, w.identified];
  return [
    letter('fact-heading', w.factTable, 564, 80, 38),
    enclosure('fact-table', 564, 162, 728, 86, boardInk),
    pen('column-one', 'M534 122 V201', boardInk, 4),
    pen('column-two', 'M688 122 V201', boardInk, 4),
    ...markedWord('known-person', w.pierre, 367, 161, 29),
    letter('known-relation', w.discovered, 612, 161, 32, thing),
    ...markedWord('known-object', w.radium, 806, 161, 29),
    arrow('fact-to-examples', 'M564 219 V339'),
    letter('pick-by-name', w.sameNames, 382, 280, 32),
    ...variants.flatMap((verb, i) => {
      const y = 386 + 70 * i;
      return [
        ...source('example-' + i, w, verb, i === 2 ? 412 : 398, y, 28).ink,
        pen('example-branch-' + i, `M709 ${y} Q767 ${y} 798 456`, thing, 7),
      ];
    }),
    arrow('learn-merge', 'M798 456 H918', 'merge', thing),
    ...label('learned-relation', w.discovered, 1036, 456, 210, thing, 34),
    ...paperSheet('mintz-paper', w.mintz, 2009, 1062, 164, 199, 122, 26, boardInk),
  ];
}

function caveat(w: Words): Piece[] {
  const {ink, verb} = source('lecture-example', w, w.lectured, 445, 94, 36, true);
  const box = inkBounds(verb, 1)!;
  const center = box.x + box.width / 2;
  return [
    ...ink,
    pen('different-verb-mark', `M${box.x} 127 Q${center} 131 ${box.x+box.width} 127`, boardAccent, 4),
    pen('different-verb-stem', `M${center} 130 V173`, boardAccent, 4),
    resultMark('lecture-cross', '×', center, 182, 52),
    ...label('suspect-label', w.discovered, center, 262, 223, thing, 35),
  ];
}

function scoring(w: Words): Piece[] {
  return [
    letter('nell', 'NELL 2010', 219, 70, 37),
    symbol('web', 'globe', 219, 165, 92),
    letter('read-web', w.learnByReading, 219, 239, 31),
    arrow('read-to-certain', 'M219 270 V392'),
    ...label('certain-examples', w.high, 219, 437, 285, thing, 30),
    arrow('iterate-nell', 'M64 430 C-36 387 -38 171 157 165', 'return'),
    letter('nell-iterate-label', w.trainingAgain, 185, 514, 30),
    letter('kv', 'Knowledge Vault 2014', 690, 70, 37),
    ...[582, 690, 798].flatMap((x, i) => documentStack('reading-' + i, x, 163, '', .25, 2)),
    letter('kv-read', w.readingMethods, 690, 243, 30),
    ...[590, 690, 790].map((x, i) =>
      pen('reading-branch-' + i, `M${x} 269 Q${x} 316 690 346`, boardInk, 7)),
    arrow('merge-readings', 'M690 346 V467', 'merge'),
    ...label('vault-confidence', w.certainty, 690, 512, 282, thing, 30),
    letter('deepdive', 'DeepDive', 1124, 70, 37),
    symbol('rule-sheet', 'section', 1124, 165, 94),
    letter('rules-label', w.rules, 1124, 239, 31),
    arrow('calculate-confidence', 'M1124 270 V392'),
    ...label('deepdive-confidence', w.certainty, 1124, 437, 282, thing, 30),
  ];
}

function names(w: Words): Piece[] {
  return [
    referenceIllustration('marie', 'peep-curls', 190, 175, 222, person),
    referenceIllustration('alias', 'peep-curls', 594, 175, 222, person),
    ...label('marie-name', w.marie, 190, 332, 280, person),
    ...label('alias-name', w.alias, 594, 332, 280, person),
    ...[298, 323, 439, 464].map((x, i) => pen('unresolved-' + i, `M${x} 215 h14`, boardInk, 5)),
    resultMark('same-person-question', '＝？', 388, 215, 50),
  ];
}

function next(w: Words): Piece[] {
  return [
    symbol('whole-document', 'paper', 115, 137, 117),
    letter('whole-document-label', w.readWhole, 115, 238, 30),
    arrow('model-input', 'M192 133 H325'),
    ...computer('next-model', 448, 138, 'ready', .7),
    arrow('model-output', 'M568 133 H700'),
    ...label('output-subject', w.person, 766, 133, 102, person),
    ...label('output-verb', w.relation, 906, 133, 154),
    ...label('output-object', w.thing, 1046, 133, 102, thing),
    letter('output-description', w.writeTriples, 906, 238, 30),
  ];
}

export function drawings(words: Words): Piece[][] {
  return [opening, extract, lineage, ambiguous, learn, caveat, scoring, names, next].map(draw => draw(words));
}
