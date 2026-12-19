import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {bundle} from '@remotion/bundler';
import {openBrowser} from '@remotion/renderer';
import {finishScratch, startScratch} from './scratch.mjs';
import {sharedNode} from './shared-node.mjs';

export async function withRenderer(visit) {
  const browserExecutable = process.env.WHITEBOARD_CHROME || null;
  const project = fileURLToPath(new URL('../', import.meta.url));
  const {modules} = await sharedNode(project);
  const scratch = await startScratch(project);
  try {
    const serveUrl = await bundle({entryPoint: fileURLToPath(new URL('../src/index.tsx', import.meta.url)),
      outDir: join(scratch, 'bundle'), webpackOverride: config => ({
        ...config, resolve: {...config.resolve, modules: [modules, 'node_modules']},
      })});
    const browser = await openBrowser('chrome', {browserExecutable});
    try {
      return await visit({serveUrl, puppeteerInstance: browser});
    } finally {
      await browser.close({silent: true});
    }
  } finally {
    await finishScratch(scratch);
  }
}
