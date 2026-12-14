import {cp, lstat, mkdir, mkdtemp, rename, rm, rmdir} from 'node:fs/promises';
import path from 'node:path';

const [folder, option, example, ...extra] = process.argv.slice(2);
if (!folder || extra.length || (option && (option !== '--example' || example !== 'library'))) {
  console.error('Usage: node scaffold.mjs <new folder> [--example library]');
  process.exit(2);
}

const target = path.resolve(folder);
const source = new URL('./engine/', import.meta.url);
const story = new URL(example ? './examples/library.json' : './starter.json', import.meta.url);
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
