const {createHash} = require('node:crypto');
const {readdirSync, readFileSync} = require('node:fs');
const {join} = require('node:path');

function compositionRevision() {
  const source = join(__dirname, '..', 'src');
  const files = readdirSync(source, {recursive: true})
    .filter(name => /\.(?:ts|tsx|cts|cjs|json)$/.test(name)).sort();
  const engine = createHash('sha256');
  for (const name of files) {
    engine.update(JSON.stringify([name, readFileSync(join(source, name), 'utf8')]));
  }
  for (const name of ['still-layout.cjs', 'check-presentation.cjs', 'composition-review.cjs']) {
    engine.update(JSON.stringify([name, readFileSync(join(__dirname, name), 'utf8')]));
  }
  return engine.digest('hex');
}

function sceneHashes(chapters, drawingHash = compositionRevision()) {
  const hashes = chapters.flatMap(chapter => {
    const hash = createHash('sha256').update(drawingHash).update(JSON.stringify(chapter)).digest('hex');
    return chapter.scenes.map(scene => [scene.id, hash]);
  });
  return Object.fromEntries(hashes);
}

module.exports = {compositionRevision, sceneHashes};
