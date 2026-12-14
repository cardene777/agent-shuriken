const {createHash} = require('node:crypto');
const {readdirSync, readFileSync} = require('node:fs');
const {join} = require('node:path');

function sceneHashes(chapters) {
  const source = join(__dirname, '..', 'src');
  const files = readdirSync(source, {recursive: true})
    .filter(name => /\.(?:ts|tsx|json)$/.test(name)).sort();
  const engine = createHash('sha256');
  for (const name of files) {
    engine.update(JSON.stringify([name, readFileSync(join(source, name), 'utf8')]));
  }
  const drawingHash = engine.digest('hex');
  const hashes = chapters.flatMap(chapter => {
    const hash = createHash('sha256').update(drawingHash).update(JSON.stringify(chapter)).digest('hex');
    return chapter.scenes.map(scene => [scene.id, hash]);
  });
  return Object.fromEntries(hashes);
}

module.exports = {sceneHashes};
