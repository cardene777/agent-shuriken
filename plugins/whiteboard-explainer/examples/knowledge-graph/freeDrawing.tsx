import {detachedPunctuation} from '../../engine/src/videos/styles-v2/board-typography.cjs';
import {writingWidth} from '../../engine/src/videos/whiteboard/kit';
import {inkBounds} from '../../engine/src/videos/whiteboard/board/boardInk';
import {entityPalette} from '../../engine/src/videos/whiteboard/board/entityPalette';
import {referenceIllustration} from '../../engine/src/videos/whiteboard/board/referenceIllustrations';
import {
  boardAccent, boardInk, computer, documentStack, highlightedSentence, judgmentStroke, letter, listBullet, paperSheet,
  resultMark, sentenceTypeHighlights, symbol,
} from '../../engine/src/videos/whiteboard/board/teachingDrawingParts';
import {enclosure, pen} from '../../engine/src/videos/whiteboard/part1/chapterCore';
import {arrow, groupingBrace, leader, markedWord, part, type DrawingPart, type Piece} from '../free-drawing/drawings';

export {board} from '../free-drawing/drawings';

type Words = Record<string, string>;
const {person, thing, award} = entityPalette;

function label(id: string, text: string, x: number, y: number, width: number, color = boardInk, size = 30,
  introducesLabel = false, height = 58): Piece[] {
  return [enclosure(id + '-border', x, y, width, height, color),
    {...letter(id, text, x, y, size, color), ...(introducesLabel && {annotation: true as const})}];
}

function source(id: string, w: Words, verb: string, x: number, y: number, size = 32, about = false, pointNames = true,
  alignment: 'center' | 'left' = 'center') {
  const fragments = [w.pierre, w.particleSubject, w.radium, about ? w.about : w.particleObject, verb, w.period];
  const spans = !pointNames ? [fragments.join('')] : about ? [
    fragments[0], fragments[1], fragments[2], fragments.slice(3).join(''),
  ] : fragments;
  if (about && detachedPunctuation(spans)) throw new Error(id + ': attach punctuation to the predicate');
  const words = highlightedSentence(id, spans, x, y, [], size, alignment);
  const types = new Map([[w.pierre, 'person'], [w.radium, 'thing']] as const);
  const highlights = pointNames ? sentenceTypeHighlights(words, types) : [];
  const withBounds = highlights.map(stroke => {
    const parent = words.find(word => word.id === stroke.word)!;
    return {...stroke, highlightFor: parent.id, extent: inkBounds(parent, 1)!};
  });
  const predicate = inkBounds(words[about ? 3 : 4] ?? words[0], 1)!;
  const prefix = about ? writingWidth(w.about, size) : 0;
  return {ink: [...withBounds, ...words], verb: pointNames ? words[4] : words[0],
    verbSpan: {...predicate, x: predicate.x + prefix, width: writingWidth(verb, size)}};
}

function compactTriple(id: string, subject: string, relation: string, object: string, x: number, y: number,
  targetColor = thing): Piece[] {
  return [
    ...label(id + '-subject', subject, x, y, 254, person, 27).map(stroke => ({...stroke, item: id + '-subject'})),
    ...label(id + '-object', object, x + 430, y, 250, targetColor, 27).map(stroke => ({...stroke, item: id + '-object'})),
    letter(id + '-verb', relation, x + 216, y - 28, 27, targetColor),
    arrow(id + '-relation', `M${x+139} ${y} H${x+292}`, 'straight', targetColor),
  ];
}

function opening(w: Words): DrawingPart[] {
  return [
    part('documents', [], ...documentStack('intro-docs', 130, 100, '', .62)
      .map((stroke, i) => i === 0 ? {...stroke, illustrationKind: 'document-stack'} : stroke),
      letter('intro-docs-label', w.documents, 130, 175, 32)),
    part('extraction', ['documents', 'triple'], arrow('intro-result', 'M235 103 H386')),
    part('triple', [], ...label('intro-person', w.person, 450, 100, 100, person),
      ...label('intro-verb', w.relation, 600, 100, 154),
      ...label('intro-object', w.thing, 755, 100, 100, thing),
      groupingBrace('intro-triple-scope', 'M447 138 Q457 154 493 154 H719 Q746 154 758 138'),
      letter('intro-triple-label', w.triples, 600, 191, 32)),
  ];
}

function extract(w: Words): DrawingPart[] {
  const quote = source('discover-sentence', w, w.discovered, 465, 94, 39);
  const verb = inkBounds(quote.verb, 1)!;
  return [
    part('quote', [], ...quote.ink, ...markedWord('source-verb', w.discovered,
      verb.x + verb.width / 2, 94, 39).filter(stroke => stroke.id.endsWith('-marker'))
      .map(stroke => ({...stroke, highlightFor: quote.verb.id}))),
    part('source', ['quote'], symbol('source-paper', 'paper', 35, 95, 65)),
    part('pierre', ['quote'], referenceIllustration('pierre', 'short-haired-person', 245, 248, 197, person),
      ...label('pierre-name', w.pierre, 245, 424, 307, person, 30, true)),
    part('radium', ['quote'], referenceIllustration('radium', 'flask', 680, 253, 150, thing),
      ...label('radium-name', w.radium, 680, 403, 196, thing, 30, true)),
    part('pierre-name-link', ['pierre'], leader('pierre-caption-link', 'M245 347 V395', person)),
    part('radium-name-link', ['radium'], leader('radium-caption-link', 'M680 328 V374', thing)),
    part('discover', ['pierre', 'radium'], arrow('extract-discover', 'M327 254 Q461 236 612 254', 'arc', thing),
      letter('discover-edge', w.discovered, 469, 207, 38)),
    part('research', ['pierre', 'radium'], ...compactTriple('research', w.marie, w.research, w.radioactivity, 245, 523)),
    part('prize', ['research'], ...compactTriple('prize', w.alias, w.received, w.prize, 245, 610, award)),
  ];
}

function lineage(w: Words): DrawingPart[] {
  return [
    part('textrunner', [], ...paperSheet('textrunner', 'TextRunner', 2007, 180, 348, 230, 150, 32, boardInk)),
    part('author', ['textrunner'], referenceIllustration('banko', 'research-team', 180, 139, 104, person),
      letter('banko-label', w.banko, 180, 226, 30, person)),
    part('refinement', ['textrunner', 'reverb'], arrow('reverb-follows', 'M309 350 H436')),
    part('reverb', [], ...paperSheet('reverb', 'ReVerb', 2011, 565, 348, 230, 150, 32, boardInk)),
    part('tool-link', ['reverb', 'corenlp'], arrow('corenlp-follows', 'M695 350 H861'),
      letter('corenlp-now', w.tryNow, 777, 310, 30)),
    part('corenlp', [], symbol('corenlp-robot', 'robot', 1038, 246, 108),
      ...label('corenlp-tool', 'Stanford CoreNLP', 1038, 350, 318)),
  ];
}

function ambiguous(w: Words): DrawingPart[] {
  return [
    part('question', [], referenceIllustration('ambiguous-person-picture', 'short-haired-person', 180, 228, 155, person),
      ...label('ambiguous-question', w.pierre, 180, 375, 340, person, 32, false, 105)),
    part('radium', [], referenceIllustration('ambiguous-flask', 'flask', 980, 233, 145, thing),
      ...label('ambiguous-radium', w.radium, 980, 375, 230, thing, 32, false, 105)),
    part('discover', ['question', 'radium'],
      letter('discovered-variant', w.discovered, 608, 201, 40, thing),
      arrow('variant-one', 'M362 350 Q607.5 105 851 350', 'arc', thing)),
    part('find', ['question', 'radium'],
      letter('found-variant', w.found, 608, 337, 40, thing),
      arrow('variant-two', 'M364 375 H855', 'straight', thing)),
    part('identify', ['question', 'radium'],
      letter('identified-variant', w.identified, 608, 561, 40, thing),
      arrow('variant-three', 'M362 400 Q607.5 645 851 400', 'arc', thing)),
    part('prompt', ['identify'],
      {...letter('ambiguous-prompt', w.decide, 608, 623, 40), annotation: true}),
  ];
}

function learn(w: Words): DrawingPart[] {
  const variants = [w.discovered, w.found, w.identified];
  return [
    part('fact-table', [], enclosure('fact-table', 564, 162, 728, 86, boardInk),
      pen('column-one', 'M534 122 V201', boardInk, 4),
      pen('column-two', 'M688 122 V201', boardInk, 4),
      ...markedWord('known-person', w.pierre, 367, 161, 29),
      letter('known-relation', w.discovered, 612, 161, 32, thing),
      ...markedWord('known-object', w.radium, 806, 161, 29)),
    part('source-tag', ['fact-table'],
      ...paperSheet('mintz-paper', w.mintz, 2009, 785, 36, 212, 108, 26, boardInk, {titleOffset: 0, lineSpacing: 31})),
    part('collect', ['fact-table', 'example-0'], {...pen('collected-list', 'M116 357 Q124 339 160 339 H683 Q718 340 725 357', boardInk, 4), item: 'collected-list', connectorAnchor: true},
      arrow('fact-to-examples', 'M367 218 Q263 249 190 325', 'arc', person),
      arrow('fact-object-to-examples', 'M806 218 Q736 248 630 325', 'arc', thing),
      letter('pick-by-name', w.sameNames, 487, 260, 32)),
    ...variants.map((verb, i) => {
      const y = 386 + 70 * i;
      const id = 'example-' + i;
      const {ink} = source(id, w, verb, 111, y, 28, false, false, 'left');
      return {...part(id, ['merge'], listBullet(ink[0]), ...ink), list: 'training-examples'};
    }),
    part('merge', ['result'], ...[386, 456, 526].map((y, i) =>
      arrow('learn-merge-' + i, `M${[689, 689, 723][i]} ${y} Q816 ${y} 917 ${438 + i * 18}`, 'merge', thing))),
    part('result', [], ...label('learned-relation', w.discovered, 1036, 456, 210, thing, 34)),
  ];
}

function caveat(w: Words): DrawingPart[] {
  const {ink, verbSpan: box} = source('lecture-example', w, w.lectured, 445, 94, 36, true);
  const center = box.x + box.width / 2;
  return [
    part('sentence', [], ...ink),
    part('mismatch', ['sentence', 'expected-verb'],
      {...pen('different-verb-mark', `M${box.x} 127 Q${center} 131 ${box.x+box.width} 127`, boardAccent, 4), item: 'different-verb-mark'},
      leader('lecture-reject-link', `M${center} 128 V222`, boardAccent),
      judgmentStroke('lecture-cross-down', `M${center - 14} 168 L${center + 14} 196`, 6),
      judgmentStroke('lecture-cross-up', `M${center + 14} 168 L${center - 14} 196`, 6)),
    part('expected-verb', [], ...label('suspect-label', '\u300c\u767a\u898b\u3057\u305f\u300d\u306e\u4f8b\u306b\u5165\u308c\u308b', center, 251, 432, thing, 32)),
    part('person', [], ...label('scored-person', w.pierre, 181, 432, 304, person, 32)),
    part('object', [], ...label('scored-object', w.radium, 785, 432, 195, thing, 32)),
    part('certain', ['expected-verb', 'person', 'object'],
      arrow('certain-arrow', 'M345.00 423.00 Q510.25 355.00 675.50 423.00', 'arc', thing),
      letter('certain-verb', w.discovered, 478, 347, 32, thing),
      enclosure('certain-score-border', 617, 347, 126, 46, thing),
      ...markedWord('certain-score', w.certain, 617, 347, 29),
      leader('certain-assessment-link', 'M617 399 V370', thing)),
    part('verify', ['person', 'object'],
      arrow('verify-arrow', 'M345.00 441.00 Q510.25 509.00 675.50 441.00', 'arc', boardAccent),
      letter('verify-verb', w.lectured, 472, 519, 32, boardAccent),
      enclosure('verify-score-border', 790, 549, 395, 100, boardAccent),
      letter('verify-score', w.needsCheck, 790, 522, 30, boardAccent),
      letter('verify-context', '\u767a\u898b\u306e\u6839\u62e0\u306f\u5225\u306b\u78ba\u8a8d', 790, 568, 30, thing),
      leader('verify-assessment-link', 'M635 451 V499', boardAccent)),
  ];
}

function scoring(w: Words): DrawingPart[] {
  const resultY = 488;
  return [
    part('nell', [], letter('nell', 'NELL 2010', 219, 70, 37),
      referenceIllustration('web', 'desk-computer', 219, 156, 127), letter('read-web', w.learnByReading, 219, 239, 31)),
    part('nell-flow', ['nell', 'nell-result'], arrow('read-to-certain', 'M219 270 V445')),
    part('nell-result', [], ...label('certain-examples', w.high, 219, resultY, 285, thing, 30)),
    part('nell-loop', ['nell-result', 'nell'], arrow('iterate-nell', 'M64 483 C-36 416 -38 171 157 165', 'return'),
      letter('nell-iterate-label', w.trainingAgain, 138, 553, 30)),
    part('vault', [], letter('kv', 'Knowledge Vault 2014', 580, 70, 37),
      ...[480, 580, 680].flatMap((x, i) => documentStack('reading-' + i, x, 163, '', .25, 2)),
      letter('kv-read', w.combineReadings, 580, 239, 31)),
    part('vault-flow', ['vault', 'vault-result'],
      ...[480, 580, 680].map((x, i) =>
        arrow('merge-reading-' + i, `M${x} 269 Q${x} 378 ${540 + i * 40} 445`, 'merge'))),
    part('vault-result', ['nell-result'], ...label('vault-confidence', w.certainty, 580, resultY, 282, thing, 30)),
    part('deepdive', [], letter('deepdive', 'DeepDive', 938, 70, 37),
      referenceIllustration('rule-sheet', 'reading-stack', 938, 156, 123),
      letter('rules-label', w.rules, 938, 239, 31)),
    part('deepdive-flow', ['deepdive', 'deepdive-result'], arrow('calculate-confidence', 'M938 270 V445')),
    part('deepdive-result', ['vault-result'],
      ...label('deepdive-confidence', w.calculateCertainty, 938, resultY, 282, thing, 30)),
  ];
}

function names(w: Words): DrawingPart[] {
  return [
    part('marie', [], referenceIllustration('marie', 'reading-stack', 190, 175, 200, person),
      ...label('marie-name', w.marie, 190, 332, 280, person, 30, true)),
    part('alias', [], referenceIllustration('alias', 'reading-stack', 594, 175, 200, person),
      ...label('alias-name', w.alias, 594, 332, 280, person, 30, true)),
    part('question', ['marie', 'alias'],
      {...pen('unresolved-link', 'M330 332 Q392 327 454 332', boardInk, 5),
        connector: true as const, connectorRoute: 'M330 332 Q392 327 454 332'},
      resultMark('same-person-question', '\uff1d\uff1f', 392, 266, 50)),
  ];
}

function next(w: Words): DrawingPart[] {
  return [
    part('document', [], referenceIllustration('whole-document', 'reading-stack', 115, 133, 133),
      letter('whole-document-label', w.readWhole, 115, 238, 30)),
    part('model-input', ['document', 'model'], arrow('model-input', 'M192 133 H325')),
    part('model', [], ...computer('next-model', 448, 138, 'ready', .7)
      .map((stroke, i) => i === 0 ? {...stroke, illustrationKind: 'desk-computer'} : stroke)),
    part('model-output', ['model', 'triple'], arrow('model-output', 'M568 133 H700')),
    part('triple', [], ...label('output-subject', w.person, 766, 133, 102, person),
      ...label('output-verb', w.relation, 906, 133, 154),
      ...label('output-object', w.thing, 1046, 133, 102, thing),
      groupingBrace('output-triple-scope', 'M760 178 Q770 192 808 192 H1004 Q1038 192 1052 178'),
      letter('output-description', w.writeTriples, 906, 238, 30)),
  ];
}

export function drawings(words: Words): DrawingPart[][] {
  return [opening, extract, lineage, ambiguous, learn, caveat, scoring, names, next].map(draw => draw(words));
}
