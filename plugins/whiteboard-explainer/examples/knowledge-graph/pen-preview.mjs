import {execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';

const [project, previous, output] = process.argv.slice(2).map(resolvePath => resolve(resolvePath));
if (!project || !previous || !output) throw new Error('Pass the example project, old chapter one video and comparison output');
const require = createRequire(join(project, 'package.json'));
const {bundle} = require('@remotion/bundler');
const {renderMedia, selectComposition} = require('@remotion/renderer');
const {FPS, videoBoards, timeNarration} = require('./scripts/board-model.cjs');
const {narrationLines, narrationTiming} = require('./scripts/narration.cjs');
const {readStory} = require('./scripts/story.cjs');
const story = readStory(), chapter = story.chapters[0];
const {clips} = JSON.parse(await readFile(previous + '.narration.json', 'utf8'));
const timing = narrationTiming(narrationLines(story, chapter), clips);
const board = videoBoards.find(item => item.id === chapter.id);
const {timeline} = timeNarration(board.timeline, timing, FPS);
const start = 6;
const scratch = await mkdtemp(join(project, 'out/.pen-preview-'));
const entry = await mkdtemp(join(project, 'src/.pen-preview-'));
let serveUrl;
try {
  await writeFile(join(entry, 'index.tsx'), `
import React from 'react';
import {Composition, registerRoot, useCurrentFrame} from 'remotion';
import {videoBoards} from '../videoBoards';
import {BoardAt} from '../videos/whiteboard/board/boardKit';
import {SmoothMarkerPath} from '../videos/whiteboard/kit';
const board = videoBoards.find(item => item.id === ${JSON.stringify(chapter.id)})!;
const timeline = ${JSON.stringify(timeline)};
function Preview() {
  return <SmoothMarkerPath.Provider value><BoardAt timeline={timeline as never} inkById={board.ink}
    frame={${start * FPS} + useCurrentFrame()}/></SmoothMarkerPath.Provider>;
}
registerRoot(() => <Composition id="pen-comparison" component={Preview} width={1920} height={1080}
  fps={${FPS}} durationInFrames={${5 * FPS}}/>);`);
  serveUrl = await bundle({entryPoint: join(entry, 'index.tsx')});
  const composition = await selectComposition({serveUrl, id: 'pen-comparison'});
  const motion = join(scratch, 'updated.mp4');
  await renderMedia({serveUrl, composition, outputLocation: motion, codec: 'h264', muted: true,
    concurrency: 3, logLevel: 'error'});
  const picture = 'crop=1920:956:0:0,scale=960:478';
  const filter = `[0:v]${picture}[left];[1:v]${picture}[right];[left][right]hstack,format=yuv420p`;
  await mkdir(resolve(output, '..'), {recursive: true});
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-ss', String(start), '-i', previous,
    '-i', motion, '-filter_complex', filter, '-an', '-t', '5', '-c:v', 'libx264',
    '-movflags', '+faststart', output], {stdio: 'inherit'});
} finally {
  await Promise.all([serveUrl, scratch, entry].filter(Boolean).map(dir => rm(dir, {force: true, recursive: true})));
}
