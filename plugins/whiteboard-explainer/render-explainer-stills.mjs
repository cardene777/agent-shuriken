import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdir, readFile, realpath, symlink, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {authoredLines, freeDrawingChapters} from './engine/scripts/authored-chapter.cjs';
import {authoredDrawingMotion} from './examples/knowledge-graph/chapter-drawing-motion.mjs';
import {auditLocal, checkChapterRecap, checkPlannedCaption, loadIntake, usesLocalSources, validateSources} from './engine/scripts/explainer-intake.cjs';
import {requireChapterStepReview} from './engine/scripts/review-gate.cjs';
import {checkProjectTerms} from './engine/scripts/script-terms.cjs';
import {checkAuthoredIllustrations, checkStillCopy, checkStillLabelGroups} from './engine/scripts/still-editorial.cjs';
import {checkResearchEvidence, checkResearchInventory, checkEvidenceSequence, repeatedDrawingShapes} from './engine/scripts/research-evidence.cjs';
import {headingProblems} from './engine/scripts/free-drawing-reading-order.cjs';
import {checkConnectorEnds} from './engine/scripts/check-connector-ends.cjs';
import {drawingClarityProblems, floatingNodeProblems} from './engine/scripts/free-drawing-nodes.cjs';
import {writeExplainerReview} from './engine/scripts/explainer-review.mjs';
import {finishScratch, startScratch} from './engine/scripts/scratch.mjs';
import {sharedNode} from './engine/scripts/shared-node.mjs';

const [workspace, ...options] = process.argv.slice(2);
const chapterOption = options.find(option => /^--chapter=[1-9]\d*$/u.test(option));
const mode = options.filter(option => option !== chapterOption);
if (!workspace || mode.length > 1 || mode.some(option => !['--check', '--review-only'].includes(option)) ||
    (chapterOption && mode[0] !== '--check')) {
  throw new Error('Usage: node render-explainer-stills.mjs <workspace> [--check [--chapter=N] | --review-only]');
}
const project = await realpath(workspace);
const intake = loadIntake(project);
const entries = freeDrawingChapters(project);
if (!entries.length || entries.some((entry, i) => entry.chapter.number !== i + 1)) {
  throw new Error('List the authored chapters in consecutive order, starting at chapter one');
}
const selected = chapterOption ? entries.filter(({chapter}) =>
  chapter.number === Number(chapterOption.split('=')[1])) : entries;
if (!selected.length) throw new Error('No reviewed stills for ' + chapterOption);
checkProjectTerms(project, true);
checkResearchInventory(project, intake, entries.map(entry => entry.chapter));
const json = async file => JSON.parse(await readFile(join(project, file), 'utf8'));
const review = join(project, 'review');
if (options.includes('--review-only')) {
  const panels = await Promise.all(entries.map(async entry => {
    const {chapter} = entry;
    const lines = authoredLines(chapter);
    const motion = await authoredDrawingMotion(project, entry, lines, {}, {local:true});
    const images = await Promise.all(motion.plan.map(async (part, index) => {
      const file = 'ch' + chapter.number + '-free-drawing/part-' + (index + 1) + '.svg';
      const svg = await readFile(join(review, file));
      return {file, part, digest: createHash('sha256').update(svg).digest('hex'),
        spoken: part.lines.map(id => lines.find(line => line.id === id)?.text)};
    }));
    return {chapter, lines, images, plan:motion.plan};
  }));
  await writeExplainerReview(project, intake, panels);
  console.log('Wrote review for ' + panels.reduce((count, panel) => count + panel.images.length, 0) + ' drawings');
} else {
  await renderStills();
}

async function renderStills() {
const points = await json('pointing.json');
const roles = await json('box-roles.json');
const {preferredLabels} = await json('terms.json');
const {require, modules} = await sharedNode(project);
const {build} = createRequire(require.resolve('@remotion/bundler'))('esbuild');
const example = fileURLToPath(new URL('./examples/knowledge-graph/', import.meta.url));
const chapterLabel = number => '\u7b2c' + number + '\u7ae0';
const scratch = await startScratch(project);
try {
  await symlink(modules, join(scratch, 'node_modules'), 'dir');
  const module = join(scratch, 'drawings.cjs');
  await build({stdin: {contents: "export {videoDrawings,drawingGeometry} from './freeDrawingVideo.tsx'; " +
    "export {stillDrawing} from './chapterDrawings.tsx';", resolveDir: example},
  outfile: module, bundle: true, platform: 'node', packages: 'external', jsx: 'automatic'});
  const {drawingGeometry, stillDrawing, videoDrawings} = require(module);
  const panels = [], audit = [];
  for (const entry of selected) {
    const {chapter, reviewLog} = entry;
    requireChapterStepReview(project, reviewLog, chapter.id, options.length ? 4 : 3);
    const lines = authoredLines(chapter);
    const motion = await authoredDrawingMotion(project, entry, lines, {}, {local: true});
    checkAuthoredIllustrations(motion.chapterArt);
    checkResearchEvidence(chapter, motion.plan, motion.chapterArt, intake);
    checkEvidenceSequence(chapter, motion.plan, motion.chapterArt);
    if (intake.researchReview) {
      for (const parts of repeatedDrawingShapes(motion.chapterArt)) {
        console.warn(chapter.id + ': review repeated drawing shapes in parts ' + parts.join(' and '));
      }
    }
    const scanned = validateSources(project, chapter, motion.plan, motion.chapterArt);
    const recap = checkChapterRecap(motion.plan, motion.chapterArt);
    const captionWidth = Math.max(...lines.map(line => checkPlannedCaption(line.text)));
    const chapterPoints = points[chapter.number] ?? [];
    if (usesLocalSources(intake, chapter)) {
      auditLocal({points: chapterPoints, paths: motion.paths, annotations: motion.annotations,
        markers: motion.markers}, await json('privacy.json'));
    }
    for (const point of chapterPoints) {
      const line = lines.find(line => line.id === point.cue);
      if (!line?.text.includes(point.phrase) || !motion.paths[point.part]?.lines.some(([id]) => id === point.cue)) {
        throw new Error('Pointing needs a spoken phrase in its drawing: ' + point.id);
      }
    }
    const args = [{}, chapter.title, chapterLabel(chapter.number), motion.headings, motion.chapterArt, chapterPoints];
    const groups = videoDrawings(...args);
    const geometry = drawingGeometry(...args);
    const copy = geometry.flatMap(page => page.flatMap(group => group.strokes
      .flatMap(stroke => stroke.text ? [stroke.text.content] : [])));
    checkStillCopy(lines, [chapter.title, chapter.point, ...motion.headings, ...copy], preferredLabels);
    const folders = 'ch' + chapter.number + '-free-drawing';
    const actions = [];
    for (const [part, cues] of motion.paths.entries()) {
      const strokes = geometry[part].flatMap(group => group.strokes.filter(stroke => !stroke.marker));
      const written = new Set();
      for (const [index, [, ...selectors]] of cues.lines.entries()) {
        for (const selector of [...(!index ? ['section-heading'] : []), ...selectors]) {
          const [owner, key] = selector.split('/');
          const group = geometry[part].find(group => group.id === owner);
          if (!group && owner === 'section-heading' && part === 0) continue;
          const selected = group?.strokes.filter(stroke => (!key || stroke.id === key) && !stroke.marker);
          if (!selected?.length) throw new Error('Unknown ink selection: ' + selector);
          for (const stroke of selected) {
            if (written.has(stroke.id)) continue;
            written.add(stroke.id);
            const frame = actions.length * 2;
            actions.push({id: stroke.id, part, start: frame, end: frame + 1});
          }
        }
      }
      if (written.size !== strokes.length) throw new Error('Missing ink in the drawing order for part ' + part);
    }
    const connectors = checkConnectorEnds(geometry, actions, motion.connectorEnds);
    const floating = floatingNodeProblems(geometry, motion.connectorEnds, roles[chapter.number]);
    const clarity = drawingClarityProblems(geometry, motion.connectorEnds);
    const problems = [...connectors.problems, ...connectors.shapeProblems, ...floating.problems, ...clarity.problems];
    if (problems.length) throw new Error(JSON.stringify(problems));
    const images = groups.map((group, i) => {
      const heading = motion.headings[i];
      const violations = headingProblems(heading, [], motion.headlines[i].questionHeading);
      if (violations.length) throw new Error(heading + ' ' + violations.join('; '));
      const part = motion.plan[i];
      checkStillLabelGroups(geometry[i].flatMap(group => group.strokes), part, motion.connectorEnds[i] ?? {});
      const frame = stillDrawing(group, heading, i === 0);
      if (i && !frame.illustrations.length) throw new Error('A teaching drawing needs a meaningful main illustration: ' + heading);
      const file = folders + '/part-' + (i + 1) + '.svg';
      audit.push({chapter: chapter.id, heading, file, scanned, recap, captionWidth, minimumTextPx: frame.smallestText,
        coverage: frame.coverage, illustrations: frame.illustrations});
      const digest = createHash('sha256').update(frame.svg + '\n').digest('hex');
      return {file, digest, svg: frame.svg, part, spoken: part.lines.map(id => lines.find(line => line.id === id).text)};
    });
    const page = renderStillPage([{chapter, images}]);
    const pageFile = join(review, 'ch' + chapter.number + '-free-drawing.html');
    if (!options.length) {
      await mkdir(join(review, folders), {recursive: true});
      for (const {file, svg} of images) await writeFile(join(review, file), svg + '\n');
      await writeFile(pageFile, page);
    } else {
      if (await readFile(pageFile, 'utf8') !== page) throw new Error('The reviewed transcript differs from the current script or plan');
      for (const {file, svg} of images) {
        if (await readFile(join(review, file), 'utf8') !== svg + '\n') {
          throw new Error('Reviewed still differs from current drawing: ' + file);
        }
      }
    }
    panels.push({chapter, images, lines, plan:motion.plan});
  }
  if (!options.length) {
    await writeExplainerReview(project, intake, panels);
    await writeFile(join(review, 'stills-checks.json'), JSON.stringify(audit, null, 2) + '\n');
  }
  console.log('Checked ' + audit.length + ' drawings');
} finally {
  await finishScratch(scratch);
}
}

function renderStillPage(panels) {
  const escape = value => String(value).replace(/[&<>"']/gu, char =>
    ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[char]);
  const title = panels.map(({chapter}) => chapter.title).join(' / ');
  return `<!doctype html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f7f7f9;color:#181925;font:16px/1.65 system-ui,sans-serif}
header,main{max-width:1480px;margin:auto;padding:1rem clamp(1rem,4vw,3rem)}h1,h2,h3{line-height:1.3}
nav a,a:focus-visible{color:#5b52e0}nav{display:flex;flex-wrap:wrap;gap:1rem}
article{display:grid;grid-template-columns:minmax(14rem,1fr) minmax(0,2.5fr);gap:1.3rem;padding:1.25rem;margin-bottom:1.25rem;
background:#fff;border:1px solid #e8e8e8;border-radius:1rem;align-items:start}img{width:100%;height:auto;border-radius:.65rem}
@media(max-width:760px){article{grid-template-columns:1fr}}
</style><header><h1>${escape(title)}</h1><nav>${panels.map(({chapter}) =>
    `<a href="#${escape(chapter.id)}">${escape(chapter.title)}</a>`).join('')}</nav></header><main>
${panels.map(({chapter, images}) => `<section id="${escape(chapter.id)}"><h2>${escape(chapter.title)}</h2>
${images.map(({file, digest, part, spoken}) => `<article><div><h3>${escape(part.title)}</h3>
${spoken.map(text => `<p>${escape(text)}</p>`).join('')}
<p>${escape(part.structure)}</p>
${(part.sources ?? []).map(id => {
    const source = chapter.sources.find(source => source.id === id);
    const label = escape((source.name ?? source.file) + ' ' + source.anchor);
    return source.url ? `<p><a href="${escape(source.url)}">${label}</a></p>` : `<p><code>${label}</code></p>`;
  }).join('')}</div><a href="${file}"><img src="${file}" data-sha256="${digest}" width="1920" height="1080" alt="${escape(part.structure)}"></a></article>`).join('')}
</section>`).join('')}</main></html>\n`;
}
