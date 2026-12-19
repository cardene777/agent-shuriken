const {readFileSync} = require('node:fs');
const {join, resolve} = require('node:path');
const {checkComparisonMarks} = require('./board-comparison.cjs');

const present = value => typeof value === 'string' && Boolean(value.trim());

function checkResearchInventory(workspace, intake, chapters) {
  if (!intake.researchReview) return;
  const {locations, records} = JSON.parse(readFileSync(join(workspace, 'research-inventory.json'), 'utf8'));
  if (!Array.isArray(locations) || !locations.length || !locations.every(present) || !Array.isArray(records)) {
    throw new Error('Record the locations searched for earlier research and comparisons');
  }
  const sources = new Set(chapters.flatMap(chapter => (chapter.sources ?? []).map(source => source.id)));
  for (const record of records) {
    const {name, status, reason, usedBy} = record;
    if (!present(name) || !present(reason) || !Array.isArray(usedBy) || !usedBy.every(source => sources.has(source)) ||
        !(status === 'used' ? usedBy.length > 0 : status === 'excluded' && usedBy.length === 0)) {
      throw new Error('Resolve the earlier research before first-viewer review: ' + name);
    }
  }
}

function checkResearchEvidence(chapter, plan, artwork, intake) {
  if (!intake.researchReview) return;
  if (!Array.isArray(chapter.evidence)) throw new Error('Declare which studies this chapter explains');
  const seen = new Set();
  for (const {source, part, name, publisher, year, tested, result, boardTest, boardResult} of chapter.evidence) {
    if (seen.has(source) || ![name, publisher, tested, result, boardTest, boardResult].every(present) ||
        !/^\d{4}$/u.test(year)) {
      throw new Error('Supply a named study, publisher, year, test and outcome: ' + source);
    }
    const story = chapter.scenes[part - 1];
    if (!story || !artwork[part] || !plan[part]?.sources?.includes(source) ||
        !chapter.sources?.some(entry => entry.id === source && ['paper', 'official'].includes(entry.kind))) {
      throw new Error('Tie the study to the teaching page and a named primary source: ' + source);
    }
    const spoken = story.captions.map(cue => cue.narration).join(' ');
    const board = artwork[part].flatMap(([, , ...marks]) => marks)
      .filter(mark => ['text', 'text-left', 'box'].includes(mark[0])).map(mark => mark[1]).join(' ');
    if (![name, publisher, year, tested, result].every(piece => spoken.includes(piece)) ||
        ![name, publisher, year, boardTest, boardResult].every(piece => board.includes(piece))) {
      throw new Error('Show the source name, publisher and year and explain the test and outcome: ' + source);
    }
    seen.add(source);
  }
}

function checkEvidenceSequence(chapter, plan, artwork) {
  for (const {part, after, qualitative} of chapter.evidence ?? []) {
    if (!after) continue;
    if (chapter.scenes[part - 2]?.id !== after) {
      throw new Error('Place evidence directly after its explanation: ' + chapter.scenes[part - 1]?.id);
    }
    if (!plan[part].chart && !present(qualitative)) throw new Error('Document why the evidence has no numeric chart');
  }
  for (const [part, page] of plan.entries()) {
    if (!page?.chart) continue;
    const group = artwork[part]?.find(([id]) => id === page.chart.group);
    if (!group) throw new Error('The numeric comparison must be drawn on part ' + part);
    checkComparisonMarks(page.chart, group.slice(2 + (page.chart.startMark ?? 0)));
  }
}

function repeatedDrawingShapes(artwork) {
  // Compare group topology and mark kinds so a new icon or caption cannot hide the same layout.
  const signature = group => JSON.stringify(group.map(([, parents, ...marks]) =>
    [parents.length, marks.map(mark => mark[0] === 'box' ?
      [mark[0], Boolean(mark[6]?.pictureKind ?? mark[5])] : mark[0])]));
  return artwork.flatMap((page, index) => index > 1 && signature(page) === signature(artwork[index - 1]) ?
    [[index - 1, index]] : []);
}

if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: node research-evidence.cjs <workspace>');
    const root = resolve(process.argv[2]);
    const {freeDrawingChapters} = require('./authored-chapter.cjs');
    const intake = JSON.parse(readFileSync(join(root, 'intake.json'), 'utf8'));
    checkResearchInventory(root, intake, freeDrawingChapters(root).map(({chapter}) => chapter));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {checkResearchEvidence, checkResearchInventory, checkEvidenceSequence, repeatedDrawingShapes};
