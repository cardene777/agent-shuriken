import {execFileSync} from 'node:child_process';
import {mkdir, readFile, realpath, rmdir, writeFile} from 'node:fs/promises';
import {join, relative, sep} from 'node:path';
import {linkSharedNode, nodeHome} from './engine/scripts/shared-node.mjs';

const [project, ...extra] = process.argv.slice(2);
if (extra.length) throw new Error('Usage: node setup-runtime.mjs [workspace]');
const shared = nodeHome();
if (project) {
  const inside = relative(await realpath(project), shared);
  if (!inside || (inside !== '..' && !inside.startsWith('..' + sep))) {
    throw new Error('WHITEBOARD_NODE_HOME must be outside the project');
  }
}
await mkdir(shared, {recursive: true, mode: 0o700});
const lock = join(shared, '.installing');
await mkdir(lock).catch(error => {
  if (error.code === 'EEXIST') throw new Error('Shared Node setup is locked: ' + lock);
  throw error;
});
try {
  const names = ['package.json', 'pnpm-lock.yaml'];
  const [manifest, dependencies] = await Promise.all(names.map(name =>
    readFile(new URL('./engine/' + name, import.meta.url))));
  const ready = join(shared, '.installed-lock');
  const installed = await readFile(ready).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  const hasDependencies = await readFile(join(shared, 'node_modules/remotion/package.json'))
    .then(() => true, error => {
      if (error.code === 'ENOENT') return false;
      throw error;
    });
  if (!installed?.equals(dependencies) || !hasDependencies) {
    await writeFile(join(shared, names[0]), manifest);
    await writeFile(join(shared, names[1]), dependencies);
    execFileSync('pnpm', ['--dir', shared, 'install', '--frozen-lockfile', '--prefer-offline', '--ignore-scripts'],
      {stdio: 'inherit'});
    await writeFile(ready, dependencies);
  }
  if (project) await linkSharedNode(project);
} finally {
  await rmdir(lock);
}
