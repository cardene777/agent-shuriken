import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';

const [oldProject, newProject, previousReview, review] = process.argv.slice(2).map(path => resolve(path));
if (!review) throw new Error('Pass the old and new projects, then the old and new review directories');
const output = join(review, 'caption-sample');
await mkdir(output, {recursive: true});
const require = createRequire(join(newProject, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {renderStill, selectComposition} = require('@remotion/renderer');
const {captionMetrics, captionProblems, rgbFrame} = require('./scripts/check-presentation.cjs');
const story = JSON.parse(await readFile(join(newProject, 'story.json'), 'utf8'));
const chapter1 = story.chapters[0];
const variants = ['Old', 'New'];
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const compareLength = (a, b) => [...a.caption].length - [...b.caption].length;

const entries = chapter1.scenes.flatMap(scene => scene.captions.map(({narration, text}, i) =>
  ({id: `${scene.id}-caption-${i + 1}`, caption: narration ?? text}))).sort(compareLength);
const chapter1Samples = [['Longest', entries.at(-1)], ['Shortest', entries[0]],
  ['Middle', entries[Math.floor(entries.length / 2)]]].map(([label, entry]) => ({...entry, label, chapter: 1}));

for (const [index, project] of [oldProject, newProject].entries()) {
  process.chdir(project);
  const load = createRequire(join(project, 'package.json'));
  const {reviewFrames} = load('./scripts/board-model.cjs');
  const frames = new Map(chapter1.scenes.flatMap(reviewFrames).map(frame => [frame.id, frame.frame]));
  const serveUrl = await bundle({entryPoint: join(project, 'src/index.tsx')});
  const composition = await selectComposition({serveUrl, id: chapter1.id});
  for (const sample of chapter1Samples) {
    await renderStill({serveUrl, composition, frame: frames.get(sample.id),
      output: join(output, `${sample.id}-${variants[index]}.png`), imageFormat: 'png'});
  }
}

const storyboard = JSON.parse(await readFile(join(review, 'ch2-storyboard-checks.json'), 'utf8'));
const chapter2Samples = storyboard.filter(view => view.caption).sort(compareLength).slice(-2).reverse()
  .map((entry, i) => ({...entry, chapter: 2, label: i ? 'Second longest' : 'Longest'}));
for (const sample of chapter2Samples) {
  for (const [index, folder] of [previousReview, review].entries()) {
    await copyFile(join(folder, 'ch2-storyboard', sample.id + '.png'), join(output, `${sample.id}-${variants[index]}.png`));
  }
}

const samples = [...chapter1Samples, ...chapter2Samples];
const results = samples.map(sample => {
  const after = rgbFrame(join(output, sample.id + '-New.png'));
  const metrics = captionMetrics(after, sample.caption);
  const problems = captionProblems(metrics);
  if (problems.length) throw new Error(sample.id + ': ' + problems.join(', '));
  if (sample.chapter === 1) {
    const before = rgbFrame(join(output, sample.id + '-Old.png'));
    const captionBoxes = [{x: 60, y: 940, width: 1800, height: 100}, metrics];
    for (let y = 0; y < 1080; y++) for (let x = 0; x < 1920; x++) {
      if (captionBoxes.some(box => x >= box.x - 2 && x < box.x + box.width + 2 &&
        y >= box.y - 2 && y < box.y + box.height + 2)) continue;
      const offset = (y * 1920 + x) * 3;
      if (before[offset] !== after[offset] || before[offset + 1] !== after[offset + 1] ||
          before[offset + 2] !== after[offset + 2]) {
        throw new Error(`Chapter 1 changed outside the captions at ${x}, ${y}: ${sample.id}`);
      }
    }
  }
  return {...sample, metrics};
});
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Caption comparison</title><style>
body{margin:0;font:16px/1.45 system-ui;color:var(--foreground,#243431)}main{max-width:1500px;margin:auto}
section{margin-bottom:24px}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
img{width:100%;height:auto;display:block}figure{margin:0}h2{font-size:1.1rem}p{margin:.5rem 0}
</style><main><h1>Caption comparison</h1>${results.map(sample => {
  const m = sample.metrics;
  return `<section><h2>Chapter ${sample.chapter} · ${sample.label}</h2><div class="pair">
    ${variants.map(variant => {
      const filename = `${sample.id}-${variant}.png`;
      const data = execFileSync('ffmpeg', ['-v', 'error', '-i', join(output, filename), '-frames:v', '1',
        '-vf', 'scale=960:540', '-c:v', 'mjpeg', '-f', 'image2pipe', '-']).toString('base64');
      return `<figure><a href="caption-sample/${filename}"><img src="data:image/jpeg;base64,${data}"
        alt="${variant} caption" width="960" height="540"></a><figcaption>${variant}</figcaption></figure>`;
    }).join('')}</div><p lang="ja">${escape(sample.caption)}</p>
    <p>Glyphs ${m.lines.map(line => line.height).join(' / ')} px · side padding ${m.padding} px · top and bottom padding ${m.padTop} / ${m.padBottom} px · contrast ${m.contrast.toFixed(2)}:1</p></section>`;
}).join('')}</main></html>`;
await writeFile(join(review, 'caption-sample.html'), html);
await writeFile(join(output, 'checks.json'), JSON.stringify(results, null, 2) + '\n');
