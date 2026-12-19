import {lstat, realpath, symlink} from 'node:fs/promises';
import {homedir} from 'node:os';
import {dirname, join, relative, resolve, sep} from 'node:path';
import {createRequire} from 'node:module';

export const nodeHome = () => resolve(process.env.WHITEBOARD_NODE_HOME ??
  join(homedir(), '.local/share/whiteboard-explainer/node'));

export async function sharedNode(project) {
  const root = await realpath(project);
  let modules;
  try {
    modules = await realpath(join(nodeHome(), 'node_modules'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    throw new Error('Run setup-runtime.mjs to install the shared Node dependencies');
  }
  const location = relative(root, modules);
  if (!location || !(location === '..' || location.startsWith('..' + sep))) {
    throw new Error('Shared Node dependencies must be outside the project');
  }
  const local = join(root, 'node_modules');
  try {
    if (!(await lstat(local)).isSymbolicLink() || await realpath(local) !== modules) {
      throw new Error('Project dependencies must use the shared Node directory: ' + local);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    if (await lstat(local).catch(() => null)) throw new Error('Broken shared Node link: ' + local);
  }
  return {modules, require: createRequire(join(dirname(modules), 'package.json'))};
}

export async function linkSharedNode(project) {
  const {modules} = await sharedNode(project);
  await symlink(modules, join(project, 'node_modules'), 'dir').catch(error => {
    if (error.code !== 'EEXIST') throw error;
  });
}
