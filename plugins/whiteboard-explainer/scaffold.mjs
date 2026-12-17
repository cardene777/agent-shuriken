import {cp, lstat, mkdir, mkdtemp, rename, rm, rmdir} from 'node:fs/promises';
import path from 'node:path';

const [folder, option, example, ...extra] = process.argv.slice(2);
if (!folder || extra.length || (option && (option !== '--example' || example !== 'knowledge-graph'))) {
  console.error('Usage: node scaffold.mjs <new folder> [--example knowledge-graph]');
  process.exit(2);
}

const target = path.resolve(folder);
const source = new URL('./engine/', import.meta.url);
const exampleDir = new URL('./examples/knowledge-graph/', import.meta.url);
const story = example ? new URL('story.json', exampleDir) : new URL('./starter.json', import.meta.url);
const staging = await mkdtemp(path.join(path.dirname(target), '.whiteboard-'));
try {
  try {
    await lstat(target);
    throw new Error('Destination already exists: ' + target);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await cp(source, staging, {recursive: true});
  await cp(story, path.join(staging, 'story.json'));
  if (example) {
    await cp(new URL('notes.md', exampleDir), path.join(staging, 'notes.md'));
    await cp(new URL('approved.json', exampleDir), path.join(staging, 'approved.json'));
    await cp(new URL('approved-final-frames.json', exampleDir), path.join(staging, 'approved-final-frames.json'));
    await cp(new URL('chapter-three.json', exampleDir), path.join(staging, 'chapter-three.json'));
    await cp(new URL('terms.json', exampleDir), path.join(staging, 'terms.json'));
    await cp(new URL('documents/', exampleDir), path.join(staging, 'documents'), {recursive: true});
    await cp(new URL('src/', exampleDir), path.join(staging, 'src'), {recursive: true});
  }
  // Reserve the destination before publishing so a concurrent scaffold cannot be overwritten.
  await mkdir(target);
  try {
    await rename(staging, target);
  } catch (error) {
    await rmdir(target);
    throw error;
  }
  console.log(target);
} finally {
  await rm(staging, {recursive: true, force: true});
}
