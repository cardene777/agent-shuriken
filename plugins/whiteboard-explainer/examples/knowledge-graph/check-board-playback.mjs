import {spawn} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const review = resolve(process.argv[2]);
const closing = process.argv.includes('--closing');
const voices = process.argv.includes('--both-voices') ? ['female', 'male'] : ['female'];
const screenshots = !process.argv.includes('--no-screenshots');
const scratch = await mkdtemp(join(review, '.player-'));
const chrome = spawn(process.env.WHITEBOARD_CHROME, ['--headless', '--disable-gpu', '--allow-file-access-from-files',
  '--disable-background-networking', '--remote-debugging-port=0', '--autoplay-policy=no-user-gesture-required',
  '--window-size=1280,800', '--user-data-dir=' + scratch, 'about:blank']);
try {
  const port = await new Promise((resolve, reject) => {
    chrome.stderr.on('data', chunk => {
      const match = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(chunk.toString());
      if (match) resolve(match[1]);
    });
    chrome.once('exit', code => reject(new Error('Chrome exited: ' + code)));
    chrome.once('error', reject);
  });
  const [tab] = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, {once: true});
    socket.addEventListener('error', reject, {once: true});
  });
  let id = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const reply = JSON.parse(event.data);
    const request = pending.get(reply.id);
    if (!request) return;
    pending.delete(reply.id);
    if (reply.error) request.reject(new Error(reply.error.message));
    else request.resolve(reply.result);
  });
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, {resolve, reject});
    socket.send(JSON.stringify({id, method, params}));
  });
  const evaluate = async expression => {
    const result = await call('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await call('Emulation.setDeviceMetricsOverride', {width: 1280, height: 800, deviceScaleFactor: 1, mobile: false});
  await call('Page.navigate', {url: pathToFileURL(join(review, 'index.html')).href});
  const chapters = await evaluate(`(async () => {
    for (let i = 0; i < 120; i++) {
      const options = [...document.querySelectorAll('[data-chapter-option]')];
      if (options.length) return options.map(option => option.dataset.chapterOption);
      await new Promise(done => setTimeout(done, 50));
    }
    throw new Error('Missing chapter options');
  })()`);
  const checks = [];
  for (const [index, chapter] of chapters.entries()) for (const voice of voices) {
    const name = 'ch' + (index + 1) + (voice === 'male' ? '-male' : '');
    const report = JSON.parse(await readFile(join(review, '../video', name + '.mp4.narration.json'), 'utf8'));
    const cue = report.cues[Math.floor(report.cues.length / 2)];
    const at = closing ? report.duration - 1.5 :
      (cue.start + Math.min(report.fps, (cue.end - cue.start) / 2)) / report.fps;
    const result = await evaluate(`(async () => {
      const wait = async condition => {
        for (let i=0;i<120;i++) {
          if (condition()) return;
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        throw new Error('Review state did not load');
      };
      const chapter = ${JSON.stringify(chapter)};
      const voice = ${JSON.stringify(voice)};
      const filename = ${JSON.stringify(name + '.mp4')};
      await wait(() => document.querySelector('[data-chapter-option="' + chapter + '"]'));
      document.querySelector('[data-chapter-option="' + chapter + '"]').click();
      const section = document.querySelector('[data-chapter="' + chapter + '"]');
      await wait(() => !section.hidden);
      const player = section.querySelector('[data-player]');
      const video = player.querySelector('video');
      if (!video || player.querySelectorAll('video').length !== 1 || player.querySelector('[data-voice]')) {
        throw new Error('Expected one video per chapter');
      }
      const switcher = player.querySelector('[data-track="' + voice + '"]');
      if (${JSON.stringify(voices.length > 1)} && !switcher) throw new Error('Missing voice option: ' + voice);
      switcher?.click();
      video.muted = true;
      await wait(() => video.readyState > 0 && video.currentSrc.endsWith('/' + filename));
      video.currentTime = ${at};
      await wait(() => !video.seeking);
      const start = video.currentTime;
      const frames = video.getVideoPlaybackQuality().totalVideoFrames;
      await video.play();
      await wait(() => video.currentTime > start + .25 && video.getVideoPlaybackQuality().totalVideoFrames >= frames + 2);
      video.pause();
      const below = player.querySelector('.playback').getBoundingClientRect().top >=
        player.querySelector('.video-stage').getBoundingClientRect().bottom - 1;
      if (!below) throw new Error('Playback controls cover the video');
      player.scrollIntoView({block: 'center'});
      return {chapter, voice, advance: video.currentTime - start, frames: video.getVideoPlaybackQuality().totalVideoFrames - frames};
    })()`);
    if (screenshots) {
      const png = await call('Page.captureScreenshot', {format: 'png'});
      await writeFile(join(review, name + (closing ? '-closing' : '') + '-player.png'), Buffer.from(png.data, 'base64'));
    }
    checks.push(result);
  }
  socket.close();
  console.log(JSON.stringify(checks, null, 2));
} finally {
  if (chrome.pid && chrome.exitCode === null && chrome.signalCode === null) {
    await new Promise(resolve => { chrome.once('exit', resolve); chrome.kill(); });
  }
  await rm(scratch, {recursive: true, force: true});
}
