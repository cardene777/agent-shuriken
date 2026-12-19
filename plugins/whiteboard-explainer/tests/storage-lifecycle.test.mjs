import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {finishScratch, scratchUsage, startScratch} from '../engine/scripts/scratch.mjs';
import {linkSharedNode, sharedNode} from '../engine/scripts/shared-node.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'whiteboard-storage-test-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  return root;
}

test('next run removes only abandoned scratch and a successful run leaves no temporary data', async t => {
  const project = await fixture(t);
  for (const name of ['video', 'audio', 'review-log']) {
    await mkdir(join(project, name));
    await writeFile(join(project, name, 'keep'), name);
  }
  const active = await startScratch(project);
  const root = join(project, '.context/whiteboard-tmp');
  const abandoned = join(root, 'run-2147483647-stale0');
  await mkdir(abandoned);
  await symlink(join(project, 'video'), join(abandoned, 'completed'), 'dir');
  await writeFile(join(abandoned, 'frame.jpg'), 'frame');
  await writeFile(join(active, 'bundle.js'), 'bundle');
  assert.equal((await scratchUsage(project)).jobs.length, 2);
  const next = await startScratch(project);
  assert.deepEqual((await scratchUsage(project)).jobs.map(job => job.active), [true, true]);
  assert.equal(await readFile(join(project, 'video/keep'), 'utf8'), 'video');
  assert.equal(await readFile(join(project, 'audio/keep'), 'utf8'), 'audio');
  assert.equal(await readFile(join(project, 'review-log/keep'), 'utf8'), 'review-log');
  await assert.rejects(() => finishScratch(join(project, 'video')), /Not an active scratch job/u);
  await finishScratch(active);
  await finishScratch(next);
  assert.deepEqual(await scratchUsage(project, true), {bytes: 0, jobs: []});
});

test('scratch cleanup rejects a redirected root', async t => {
  const project = await fixture(t);
  await mkdir(join(project, 'keep'));
  await symlink(join(project, 'keep'), join(project, '.context'), 'dir');
  await assert.rejects(() => startScratch(project), /Unsafe scratch directory/u);
});

test('projects share one Node installation and a local copy is rejected', async t => {
  const root = await fixture(t);
  const shared = join(root, 'shared');
  const workspace = join(root, 'project');
  const other = join(root, 'other');
  const previous = process.env.WHITEBOARD_NODE_HOME;
  process.env.WHITEBOARD_NODE_HOME = shared;
  t.after(() => {
    if (previous === undefined) delete process.env.WHITEBOARD_NODE_HOME;
    else process.env.WHITEBOARD_NODE_HOME = previous;
  });
  await mkdir(join(shared, 'node_modules'), {recursive: true});
  await mkdir(workspace);
  await mkdir(other);
  await linkSharedNode(workspace);
  assert.equal((await sharedNode(workspace)).modules, (await sharedNode(other)).modules);
  await mkdir(join(other, 'node_modules'));
  await assert.rejects(() => sharedNode(other), /must use the shared Node directory/u);
});
