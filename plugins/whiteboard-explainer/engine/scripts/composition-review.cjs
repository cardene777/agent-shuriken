const {execFileSync} = require('node:child_process');
const {copyFile, mkdir} = require('node:fs/promises');
const {join} = require('node:path');

function requireCompositionReview(expectedIds, results) {
  const audited = new Map(results.map(result => [result.id, result]));
  if (results.length !== expectedIds.length || expectedIds.some(id => audited.get(id)?.invalid !== false)) {
    throw new Error('Composition review requires a passing audit of every current view');
  }
}

async function makeContactSheet(files, scratch, output) {
  if (!files.length || files.some(file => !file)) throw new Error('Contact sheet needs every rendered view');
  const input = join(scratch, 'contact-input');
  await mkdir(input, {recursive: true});
  await Promise.all(files.map((file, index) =>
    copyFile(file, join(input, String(index).padStart(3, '0') + '.png'))));
  const columns = 4;
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-framerate', '1', '-i', join(input, '%03d.png'),
    '-vf', `scale=320:180,tile=${columns}x${Math.ceil(files.length / columns)}:padding=4:margin=4:color=white`,
    '-frames:v', '1', output]);
}

function compositionScope(chapters, requested, previousRevision, revision) {
  if (previousRevision && previousRevision !== revision) return chapters;
  const selected = new Set(requested.map(chapter => chapter.id));
  return chapters.filter(chapter => selected.has(chapter.id));
}

module.exports = {compositionScope, makeContactSheet, requireCompositionReview};
