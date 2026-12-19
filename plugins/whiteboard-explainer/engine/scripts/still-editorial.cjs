const legacyIllustrations = require('./legacy-illustrations.json');
const sentenceEnd = /[\u3002\uff01\uff1f][\u300d\u300f\uff09]*$/u;
const sentenceBoundary = /[\u3002\uff01\uff1f!?][\u300d\u300f\uff09\u201d"'\s]*[^\u3002\uff01\uff1f!?\u300d\u300f\uff09\u201d"'\s]/u;
const pictureCommentary = /(?:\u3053\u306e\u56f3\u3067\u306f|\u3053\u306e\u7d75\u3067\u306f)[^\u3002]*(?:\u63cf\u304d\u307e\u3057\u305f|\u5de6\u304b\u3089\u53f3)/u;
// Match explicit quantities with counters rather than numeral characters inside words.
const kanjiCount = /[\u3007\u96f6\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341\u767e\u5343\u4e07\u5104\u5146]+(?:\u3064|\u679a(?!\u5ca9|\u7d75)|\u4eba(?!\u79f0|\u524d|\u3072\u3068\u308a)|\u500b|\u4ef6|\u56de(?!\u8ee2|\u308a)|\u7ae0|\u518a|\u7a2e\u985e|\u79d2|\u5206\u9593|\u6642\u9593|\u65e5\u9593|\u9031\u9593|\u304b\u6708|\u30f6\u6708|\u5e74\u9593)/u;

function checkStillCopy(lines, headingsAndLabels, aliases = {}) {
  for (const {id, text} of lines) {
    if (!sentenceEnd.test(text)) {
      throw new Error(id + ': end each cue with a full sentence; split long speech at a full stop, not a comma (OF-033)');
    }
    if (sentenceBoundary.test(text)) throw new Error(id + ': use one sentence per cue');
    if (pictureCommentary.test(text)) throw new Error(id + ': explain the subject instead of describing the diagram');
    if (/(?:\u3042\u308b|\u5143\u306e|\u5148\u884c\u306e)(?:\u8ad6\u6587|\u7814\u7a76|\u4e8b\u4f8b)(?:\u3067\u306f|\u306b\u3088\u308b\u3068)/u.test(text)) {
      throw new Error(id + ': name the source instead of introducing an unnamed study');
    }
    const count = text.match(kanjiCount)?.[0];
    if (count) throw new Error(id + ': write quantities with Arabic digits: ' + count);
  }
  for (const [alias, preferred] of Object.entries(aliases)) {
    if (!alias.trim() || typeof preferred !== 'string' || !preferred.trim() || preferred === alias) {
      throw new Error('Supply distinct terminology aliases and preferred spellings');
    }
    if ([...lines.map(line => line.text), ...headingsAndLabels].some(text => text.replaceAll(preferred, '').includes(alias))) {
      throw new Error('Use ' + preferred + ' consistently instead of ' + alias);
    }
  }
}

function heightAt(arrow, x) {
  const samples = arrow?.routeSamples ?? [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    if (a.x !== b.x && x >= Math.min(a.x, b.x) && x <= Math.max(a.x, b.x)) {
      return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
    }
  }
  return NaN;
}

function checkStillLabelGroups(strokes, {arrowLabels = [], illustrationPeers = [], distinctArrivals = [],
  pictureRows = [], pictureCaptions = []}, connectors) {
  const ink = new Map(strokes.map(stroke => [stroke.id, stroke]));
  for (const {arrows, labels, placement} of arrowLabels) {
    if (arrows.length < 2 || new Set(arrows).size !== arrows.length ||
        !['above', 'below', 'shared'].includes(placement) ||
        labels.length !== (placement === 'shared' ? 1 : arrows.length) ||
        arrows.some(id => !ink.get(id)?.connector) || labels.some(id => !ink.get(id)?.text)) {
      throw new Error('Declare the ink for the complete parallel or shared arrow label group');
    }
    if (placement === 'shared') {
      const target = connectors[arrows[0]]?.[1];
      if (!target || arrows.some(id => connectors[id]?.[1] !== target)) {
        throw new Error('A shared label needs a common destination');
      }
    }
    for (const [i, label] of labels.entries()) {
      const {x, y, height, width} = ink.get(label).bounds;
      const routes = placement === 'shared' ? arrows : [arrows[i]];
      for (const position of [x, x + width / 2, x + width]) {
        const heights = routes.map(id => heightAt(ink.get(id), position));
        const upper = placement === 'above' ? -Infinity : Math.min(...heights);
        const lower = placement === 'below' ? Infinity : Math.max(...heights);
        if (heights.some(value => !Number.isFinite(value)) || y < upper + 4 || y + height > lower - 4) {
          throw new Error(label + ': keep the label on the declared side of the arrows');
        }
      }
    }
  }
  for (const peers of illustrationPeers) {
    if (peers.length < 2) throw new Error('An illustration set needs at least two peers');
    const sizes = peers.map(([picture, label]) => {
      const a = ink.get(picture)?.bounds, b = ink.get(label)?.bounds;
      if (!a || !b || a.y + a.height > b.y ||
          Math.abs(a.x + a.width / 2 - b.x - b.width / 2) > 12) {
        throw new Error(picture + ': center each peer illustration above its own label');
      }
      return Math.max(a.width, a.height);
    });
    if (Math.max(...sizes) > Math.min(...sizes) * 1.12) {
      throw new Error('Draw peer illustrations at matching size');
    }
  }
  for (const arrows of distinctArrivals) {
    const target = connectors[arrows[0]]?.[1];
    const ends = arrows.map(id => ink.get(id)?.routeSamples?.at(-1));
    if (arrows.length < 2 || !target || arrows.some(id => connectors[id]?.[1] !== target) ||
        ends.some((end, i) => !end || ends.slice(0, i).some(previous =>
          previous && Math.hypot(previous.x - end.x, previous.y - end.y) < 24))) {
      throw new Error('Separate the arrowheads of alternate return paths');
    }
  }
  for (const rows of pictureRows) {
    let previous;
    for (const [picture, label] of rows) {
      const art = ink.get(picture)?.bounds;
      const own = ink.get(label)?.bounds;
      if (!art || !own) throw new Error('Declare the artwork and box of each picture row');
      const ownGap = own.y - art.y - art.height;
      const precedingGap = previous ? art.y - previous.y - previous.height : Infinity;
      if (ownGap < 8 || precedingGap < ownGap + 12) {
        throw new Error(picture + ': leave a larger gap to the preceding row than to its own box ' +
          '(own: ' + ownGap.toFixed(1) + 'px, above: ' + precedingGap.toFixed(1) + 'px)');
      }
      previous = own;
    }
  }
  for (const [picture, caption, axis] of pictureCaptions) {
    const art = ink.get(picture)?.bounds;
    const label = ink.get(caption)?.bounds;
    const plot = ink.get(axis)?.bounds;
    if (!art || !label || !plot) throw new Error('Declare the artwork, caption and plot axis');
    if (label.y - art.y - art.height < 24 || plot.x - label.x - label.width < 24) {
      throw new Error(caption + ': keep a 24px gap below its illustration and clear of the comparison plot');
    }
  }
}

function checkAuthoredIllustrations(artwork) {
  for (const [part, groups] of artwork.entries()) {
    for (const [group, , ...marks] of groups ?? []) {
      for (const mark of marks) {
        const icon = mark[0] === 'box' ? mark[6] : mark[0] === 'icon' ? mark[1] : null;
        const illustration = mark[0] === 'box' ? mark[7]?.pictureKind : mark[0] === 'illustration' ? mark[1] : null;
        const advice = legacyIllustrations.icons[icon] ?? legacyIllustrations.illustrations[illustration];
        if (advice) {
          throw new Error('Part ' + (part + 1) + ', ' + group + ': legacy artwork ' + (illustration ?? icon) + '. ' + advice);
        }
      }
    }
  }
}

module.exports = {checkStillCopy, checkStillLabelGroups, checkAuthoredIllustrations};
