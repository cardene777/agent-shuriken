import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {renderStill, selectComposition} from '@remotion/renderer';
import {withRenderer} from './render-project.mjs';
import {finishScratch, startScratch} from './scratch.mjs';

const require = createRequire(import.meta.url);
const {animatedPlan} = require('./check-animated-chapter.cjs');
const {readStory} = require('./story.cjs');
const {videoBoards, FPS, timeNarration} = require('./board-model.cjs');
const {narrationLines, narrationTiming} = require('./narration.cjs');
const {worldBounds} = require('../src/videos/whiteboard/board/continuousSheet');
const {captionBandTop} = require('../src/videos/whiteboard/board/BoardStage');
const {videoFrame} = require('../src/videos/whiteboard/board/pageFrame');
const width = 480;
const height = 270;
const boardBottom = Math.floor(captionBandTop * height / videoFrame.height);
const frameBytes = width * height;
const threshold = 164;

function selectExpression(frames) {
  if (frames.length === 1) return `eq(n,${frames[0]})`;
  const middle = Math.floor(frames.length / 2);
  return `(${selectExpression(frames.slice(0, middle))}+${selectExpression(frames.slice(middle))})`;
}

function decode(file, frames) {
  const select = frames ? [`select='${selectExpression(frames)}'`] : [];
  const data = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-an',
    '-vf', [...select, `scale=${width}:${height},format=gray`].join(','),
    '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], {maxBuffer: frameBytes * (frames?.length ?? 1) + 4096});
  if (data.length !== frameBytes * (frames?.length ?? 1)) throw new Error('Incomplete storyboard or video frames: ' + file);
  return data;
}

function ink(pixels, region) {
  const mask = region ? undefined : new Uint8Array(frameBytes);
  const area = region ?? {left: 0, top: 0, right: width, bottom: height};
  let left = width, top = height, right = 0, bottom = 0, count = 0;
  for (let y = area.top; y < area.bottom; y++) {
    for (let x = area.left; x < area.right; x++) {
      const i = y * width + x;
      if (pixels[i] >= threshold) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
      if (mask) mask[i] = 1;
      count++;
    }
  }
  return {left, top, right, bottom, count, mask, width: right - left, height: bottom - top};
}

function compare(pixels, reference, textMarks, whole) {
  // Read the opaque band at its ends so white caption glyphs do not split it.
  // The scan starts below the drawings on both caption layouts.
  const captionRows = [];
  for (let y = 235; y < height; y++) {
    const row = pixels.subarray(y * width, (y + 1) * width);
    if (row[23] < threshold && row[width - 24] < threshold) captionRows.push(y);
  }
  if (captionRows.length >= 4) {
    for (let y = captionRows[0] - 1; y <= Math.min(height - 1, captionRows.at(-1) + 1); y++) {
      pixels.fill(255, y * width + 17, (y + 1) * width - 17);
    }
  }
  const actual = ink(pixels);
  const expected = reference.board;
  if (!actual.count) return ['missing board ink'];
  const failures = [];
  const fillWidth = actual.width / width;
  const fillHeight = actual.height / boardBottom;
  if ((fillHeight < .40 && fillWidth < .75) || (whole && (fillWidth < .70 || fillHeight < .77))) {
    failures.push(`fill ${Math.round(fillWidth * 100)}% wide and ${Math.round(fillHeight * 100)}% high`);
  }
  if (actual.left < width * .05 - 2 || actual.right > width * .95 + 2 ||
      actual.top < height * .05 - 2 || actual.bottom > boardBottom + 1) failures.push('ink outside the 5% safe area');
  if (['left', 'top', 'right', 'bottom'].some(side => Math.abs(actual[side] - expected[side]) > 5)) {
    failures.push('ink bounds differ from storyboard by more than 20 px');
  }
  if (['width', 'height'].some(axis => Math.abs(actual[axis] - expected[axis]) > Math.max(3, expected[axis] * .05))) {
    failures.push('drawing scale differs from storyboard by more than 5%');
  }
  let difference = 0, union = 0;
  for (let i = 0; i < actual.mask.length; i++) {
    difference += actual.mask[i] ^ expected.mask[i];
    union += actual.mask[i] | expected.mask[i];
  }
  if (difference > union * .16) failures.push('visible ink differs from the storyboard');
  for (const [index, mark] of textMarks.entries()) {
    const {glyph, region, size} = mark;
    const expected = reference.text[index];
    if (!expected.count || !glyph.trim()) continue;
    const found = ink(pixels, region);
    const minimum = mark.minimum - 1;
    const ratio = Math.min(found.width / expected.width, found.height / expected.height);
    // One quarter-resolution pixel at the edge of a glyph can change at the encoder threshold.
    if (!found.count || found.count < expected.count * .75 ||
      (size * ratio < minimum && (expected.width - found.width >= 2 || expected.height - found.height >= 2)) ||
      size < minimum) {
      failures.push(`rendered text “${glyph}” does not meet the ${mark.minimum} px ${mark.role} size`);
      break;
    }
  }
  return failures;
}

function textMarks(beat) {
  const scale = width / beat.camera.width;
  return beat.restingArt.flatMap(art => art.strokes.flatMap(stroke => {
    const mark = stroke.mark;
    if (!mark?.textSize || !mark.text?.trim()) return [];
    const [box] = worldBounds(art, stroke);
    if (!box) return [];
    const x = (box.x - beat.camera.x) * scale, y = (box.y - beat.camera.y) * scale;
    const size = mark.textSize * art.scale * scale * videoFrame.width / width;
    // Part-specific kind tags and short labels are smaller than reading text.
    const role = beat.whole ? 'overview label' : mark.textRole === 'heading' ? 'heading'
      : mark.material || mark.textSize >= 46 ? 'body' : 'label';
    const minimum = {'overview label': 11, heading: 60, body: 48, label: 28}[role];
    return [{size, minimum, role, glyph: mark.text, region: {
      left: Math.max(0, Math.floor(x) - 1), top: Math.max(0, Math.floor(y) - 1),
      right: Math.min(width, Math.ceil(x + box.width * scale) + 1),
      bottom: Math.min(boardBottom, Math.ceil(y + box.height * scale) + 1),
    }}];
  }));
}

const [file, id, timingFile] = process.argv.slice(2);
const story = readStory();
const chapter = story.chapters.find(item => item.id === id);
const board = videoBoards.find(item => item.id === id);
const report = JSON.parse(await readFile(timingFile, 'utf8'));
const narration = narrationTiming(narrationLines(story, chapter), report.clips);
const beats = animatedPlan(board, timeNarration(board.timeline, narration, FPS), FPS);
const positions = beats.map((beat, index) => {
  const start = Math.max(beat.panEnd, beat.wipe?.end ?? 0, beat.draw.at(-1)?.end ?? 0);
  const end = (beats[index + 1]?.start ?? Math.round(report.duration * FPS)) - 1;
  const frames = new Set([start, end]);
  for (let frame = start; frame < end; frame += Math.round(FPS / 2)) frames.add(frame);
  return [...frames].sort((a, b) => a - b);
});
const frames = positions.flat();
const video = decode(file, frames);
const scratch = await startScratch(fileURLToPath(new URL('../', import.meta.url)));
const problems = [];
let offset = 0;
try {
  await withRenderer(async renderer => {
    const inputProps = {narration};
    const composition = await selectComposition({...renderer, id: id + '-resting', inputProps});
    const references = new Map();
    for (const [index, beat] of beats.entries()) {
      const marks = textMarks(beat);
      const key = JSON.stringify([beat.camera, beat.restingArt.map(part => part.id)]);
      let reference = references.get(key);
      if (!reference) {
        const output = join(scratch, index + '.png');
        await renderStill({...renderer, composition, inputProps, frame: index,
          output, imageFormat: 'png', scale: .5});
        const pixels = decode(output);
        reference = {board: ink(pixels), text: marks.map(({region}) => ink(pixels, region))};
        references.set(key, reference);
      }
      const issues = new Set();
      for (const frame of positions[index]) {
        compare(video.subarray(offset, offset + frameBytes), reference, marks, beat.whole).forEach(issue => issues.add(issue));
        offset += frameBytes;
      }
      if (issues.size) problems.push(`${beat.line} at ${(positions[index][0] / FPS).toFixed(2)}s: ${[...issues].join(', ')}`);
    }
  });
} finally {
  await finishScratch(scratch);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else console.log(`Storyboard match, fill, text size and safe area verified on ${frames.length} video frames across ${beats.length} holds`);
