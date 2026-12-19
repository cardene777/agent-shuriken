import {lstat, mkdir, mkdtemp, readdir, realpath, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const owned = new Set();

async function directory(path, create) {
  if (create) await mkdir(path, {mode: 0o700}).catch(error => {
    if (error.code !== 'EEXIST') throw error;
  });
  const info = await lstat(path).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (info && !info.isDirectory()) throw new Error('Unsafe scratch directory: ' + path);
  return info ? path : null;
}

async function scratchRoot(project, create) {
  const context = await directory(join(await realpath(project), '.context'), create);
  return context && directory(join(context, 'whiteboard-tmp'), create);
}

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    if (error.code === 'EPERM') return true;
    throw error;
  }
}

async function bytesAt(path) {
  const info = await lstat(path).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (!info) return 0;
  if (!info.isDirectory()) return info.size;
  let bytes = 0;
  for (const name of await readdir(path)) bytes += await bytesAt(join(path, name));
  return bytes;
}

export async function scratchUsage(project, clean = false) {
  const root = await scratchRoot(project, false);
  const jobs = [];
  if (!root) return {bytes: 0, jobs};
  for (const name of await readdir(root)) {
    const match = /^run-([1-9]\d*)-[A-Za-z0-9]{6}$/u.exec(name);
    const path = join(root, name);
    const active = match ? isRunning(Number(match[1])) : null;
    if (clean && active === false) {
      const info = await lstat(path).catch(error => {
        if (error.code === 'ENOENT') return null;
        throw error;
      });
      if (!info) continue;
      if (info.isDirectory()) {
        await rm(path, {recursive: true, force: true});
        continue;
      }
    }
    jobs.push({name, active, bytes: await bytesAt(path)});
  }
  return {bytes: jobs.reduce((total, job) => total + job.bytes, 0), jobs};
}

export async function startScratch(project) {
  await scratchUsage(project, true);
  const root = await scratchRoot(project, true);
  const path = await mkdtemp(join(root, `run-${process.pid}-`));
  owned.add(path);
  return path;
}

export async function finishScratch(path) {
  if (!owned.has(path)) throw new Error('Not an active scratch job: ' + path);
  await rm(path, {recursive: true, force: true});
  owned.delete(path);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [action, project, ...extra] = process.argv.slice(2);
  if (!['size', 'clean'].includes(action) || !project || extra.length) {
    throw new Error('Usage: node scratch.mjs <size|clean> <workspace>');
  }
  console.log(JSON.stringify(await scratchUsage(project, action === 'clean'), null, 2));
}
