import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, realpath, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {requireLocalOutput} from './engine/scripts/explainer-intake.cjs';

const [mode, input, ...rest] = process.argv.slice(2);
const [workingFolder, slug, ...extra] = mode === 'local' ? [input, ...rest] : rest;
if (!['topic', 'local'].includes(mode) || !input?.trim() || !workingFolder ||
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(slug ?? '') || extra.length) {
  throw new Error('Usage: node start-explainer.mjs topic "<theme>" <working-folder> <slug>\n' +
    '       node start-explainer.mjs local <source-folder> <slug>');
}
const folder = await realpath(workingFolder);
const context = join(folder, '.context');
const name = join(context, slug);
if (mode === 'local') requireLocalOutput(folder, name);
await mkdir(context, {recursive: true});
if (await realpath(context) !== context) throw new Error('The .context output folder must not be a symlink');
execFileSync(process.execPath, [fileURLToPath(new URL('./scaffold.mjs', import.meta.url)), name]);
const put = (file, value) => writeFile(join(name, file), JSON.stringify(value, null, 2) + '\n');
await Promise.all([
  put('intake.json', {researchReview: true, ...(mode === 'local' ? {mode, source: folder} : {mode, theme: input})}),
  put('story.json', {title: '', chapters: []}),
  put('research-inventory.json', {locations: [], records: []}),
  copyFile(new URL('./engine/templates/explainer-approvals.json', import.meta.url), join(name, 'approved.json')),
  ...(mode === 'local' ? [put('privacy.json', {privateTerms: [], prohibitedQuotes: []})] : []),
]);
console.log(name);
