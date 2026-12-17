import {rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {bundle} from '@remotion/bundler';
import {openBrowser} from '@remotion/renderer';

export async function withRenderer(visit) {
  const browserExecutable = process.env.WHITEBOARD_CHROME || null;
  const serveUrl = await bundle({entryPoint: fileURLToPath(new URL('../src/index.tsx', import.meta.url))});
  try {
    const browser = await openBrowser('chrome', {browserExecutable});
    try {
      return await visit({serveUrl, puppeteerInstance: browser});
    } finally {
      await browser.close({silent: true});
    }
  } finally {
    await rm(serveUrl, {recursive: true, force: true});
  }
}
