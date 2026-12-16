import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const args = process.argv.slice(2);
const chapterOneScreenshotsOnly = args.includes('--chapter-one-screenshots-only');
const [project, reviewPath] = args.filter(arg => arg !== '--chapter-one-screenshots-only').map(path => resolve(path));
if (!project || !reviewPath) throw new Error('Pass the scaffolded project and review directory');
process.chdir(project);
const require = createRequire(join(project, 'package.json'));
const browser = await require('@remotion/renderer').openBrowser('chrome', {
  browserExecutable: process.env.WHITEBOARD_CHROME || null,
});
try {
  const page = (await browser.pages())[0] ?? await browser.newPage({
    context: {}, logLevel: 'error', indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => {},
  });
  await page.setViewport({width: 1280, height: 800, deviceScaleFactor: 1});
  const url = pathToFileURL(join(reviewPath, 'index.html')).href;
  async function captureMenu(chapter, number) {
    const clip = await page.evaluate(({chapter, number}) => {
      const menu = document.querySelector('#toc');
      const active = menu.querySelector('[aria-current]');
      if (active?.dataset.chapterId !== chapter || !active.textContent.startsWith(number + '. ')) {
        throw new Error('The current chapter is missing its number and period');
      }
      if ([...menu.querySelectorAll('[data-scope="scene"]')].some(link => !link.textContent.startsWith('\u30fb'))) {
        throw new Error('A scene heading is missing its bullet');
      }
      const {x, y, width, height} = menu.getBoundingClientRect();
      return {x: x + scrollX, y: y + scrollY, width, height, scale: 1};
    }, {chapter, number});
    const {value: {data}} = await page._client().send('Page.captureScreenshot', {format: 'png', clip});
    await writeFile(join(reviewPath, 'ch' + number + '-menu.png'), Buffer.from(data, 'base64'));
  }
  await page.goto({url: url + '#chapter-extract-with-rules', timeout: 15000});
  if (!chapterOneScreenshotsOnly) await captureMenu('extract-with-rules', 2);
  const played = await page.evaluate(async () => {
    const until = async (test, message) => {
      for (let i = 0; i < 160; i++) {
        if (test()) return;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      throw new Error(message);
    };
    const players = [...document.querySelectorAll('[data-player]')];
    if (players.length !== 2) throw new Error('Expected both chapter players');
    if (document.querySelectorAll('main > section[data-chapter]:not([hidden])').length !== 1 ||
        document.querySelector('#chapter-extract-with-rules').hidden) throw new Error('Only the linked chapter should be visible');
    for (const player of players) {
      const tracks = [...player.querySelectorAll('video')];
      if (tracks.length !== 2 || !player.querySelector('[data-voice]')) throw new Error('Missing voice switch');
      await until(() => tracks.every(track => track.readyState >= 2), 'A review video could not be loaded');
    }
    const player = players[1];
    const active = () => player.querySelector(`[data-track="${player.dataset.player}"]`);
    const stage = player.querySelector('.video-stage');
    const controls = player.querySelector('.playback');
    player.scrollIntoView({block: 'center'});
    for (const video of player.querySelectorAll('video')) video.muted = true;
    const cueId = 'bootstrap-patterns-caption-2';
    const cue = JSON.parse(active().dataset.cues).find(cue => cue.id === cueId);
    const bounds = stage.getBoundingClientRect(), bar = controls.getBoundingClientRect();
    if (bar.top < bounds.bottom - 1 || bar.bottom > innerHeight || bounds.top < 0) {
      throw new Error('The playing picture and controls must fit in separate rows at 1280 × 800');
    }
    active().currentTime = (cue.start + cue.end) / 2;
    await until(() => !active().seeking, 'The mid-chapter seek timed out');
    player.querySelector('[data-play]').click();
    await until(() => !active().paused, 'The female track did not play');
    return {voice: player.dataset.player, cueId, time: active().currentTime, pictureBottom: bounds.bottom, controlsTop: bar.top};
  });
  assert.equal(played.voice, 'female');
  async function screenshot(name) {
    const {value: {data}} = await page._client().send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: false});
    await writeFile(join(reviewPath, name + '.png'), Buffer.from(data, 'base64'));
  }
  async function checkPlayback(chapter, voice) {
    return page.evaluate(async ({chapter, voice}) => {
      const track = document.querySelector(`#chapter-${chapter} [data-track="${voice}"]`);
      const start = track.currentTime;
      const initial = track.getVideoPlaybackQuality().totalVideoFrames;
      let presentedFrames = 0;
      let callback;
      const count = () => {
        presentedFrames++;
        callback = track.requestVideoFrameCallback(count);
      };
      callback = track.requestVideoFrameCallback(count);
      try {
        for (let i = 0; i < 80; i++) {
          if (track.error) throw new Error(track.error.message);
          const decoded = track.getVideoPlaybackQuality().totalVideoFrames - initial;
          const elapsed = track.currentTime - start;
          if (elapsed >= .2 && decoded >= 2 && presentedFrames >= 2) {
            return {elapsed, decoded, presentedFrames, width: track.videoWidth, height: track.videoHeight};
          }
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        throw new Error(chapter + ' ' + voice + ' did not advance and decode video frames');
      } finally {
        track.cancelVideoFrameCallback(callback);
      }
    }, {chapter, voice});
  }
  const chapterTwoFemalePlayback = await checkPlayback('extract-with-rules', 'female');
  if (!chapterOneScreenshotsOnly) await screenshot('ch2-player-female');
  const switched = await page.evaluate(async () => {
    const players = [...document.querySelectorAll('[data-player]')];
    const player = players[1];
    player.querySelector('[data-voice]').click();
    for (let i = 0; i < 160; i++) {
      const video = player.querySelector('[data-track="male"]');
      if (players.every(player => player.dataset.player === 'male') && !video.paused && !video.seeking) {
        const cue = JSON.parse(video.dataset.cues).find(cue => cue.start <= video.currentTime && video.currentTime < cue.end);
        return {voice: 'male', cueId: cue?.id, time: video.currentTime};
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Both chapter players did not switch to the male track');
  });
  assert.equal(switched.cueId, played.cueId);
  const chapterTwoMalePlayback = await checkPlayback('extract-with-rules', 'male');
  if (!chapterOneScreenshotsOnly) await screenshot('ch2-player-male');
  const switchedBack = await page.evaluate(async () => {
    const players = [...document.querySelectorAll('[data-player]')];
    players[0].querySelector('[data-voice]').click();
    for (let i = 0; i < 160; i++) {
      if (players.every(player => player.dataset.player === 'female')) return true;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    return false;
  });
  assert.ok(switchedBack, 'Chapter 1 did not switch both players back to the female track');
  await page.goto({url: url + '#chapter-what-is-a-graph', timeout: 15000});
  await captureMenu('what-is-a-graph', 1);
  const chapterOne = await page.evaluate(async () => {
    const player = document.querySelector('#chapter-what-is-a-graph [data-player]');
    const track = player.querySelector('[data-track="female"]');
    const cues = JSON.parse(track.dataset.cues);
    const cue = cues[Math.floor(cues.length / 2)];
    player.scrollIntoView({block: 'center'});
    track.muted = true;
    track.currentTime = cue.start + .4 * (cue.end - cue.start);
    const picture = player.querySelector('.video-stage').getBoundingClientRect();
    const controls = player.querySelector('.playback').getBoundingClientRect();
    if (picture.top < 0 || controls.top < picture.bottom - 1 || controls.bottom > innerHeight) {
      throw new Error('Chapter 1 picture and controls do not fit in separate rows');
    }
    for (let i = 0; i < 160; i++) {
      if (track.error) throw Error('Chapter 1 video cannot be played: ' + track.error.message);
      if (track.readyState >= 2 && !track.seeking) {
        await track.play();
        return {cueId: cue.id, time: track.currentTime, pictureBottom: picture.bottom, controlsTop: controls.top};
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Chapter 1 mid-chapter seek timed out');
  });
  const chapterOneFemalePlayback = await checkPlayback('what-is-a-graph', 'female');
  await screenshot('ch1-player');
  const chapterOneMale = await page.evaluate(async cueId => {
    const player = document.querySelector('#chapter-what-is-a-graph [data-player]');
    player.querySelector('[data-track="male"]').muted = true;
    player.querySelector('[data-voice]').click();
    for (let i = 0; i < 160; i++) {
      const track = player.querySelector('[data-track="male"]');
      const cue = JSON.parse(track.dataset.cues).find(cue => cue.start <= track.currentTime && track.currentTime < cue.end);
      if (player.dataset.player === 'male' && cue?.id === cueId && !track.paused && !track.seeking) {
        return {cueId: cue.id, time: track.currentTime};
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Chapter 1 did not switch to the same cue in the male track');
  }, chapterOne.cueId);
  const chapterOneMalePlayback = await checkPlayback('what-is-a-graph', 'male');
  await screenshot('ch1-player-male');
  const paged = await page.evaluate(() => {
    const active = () => [...document.querySelectorAll('main > section[data-chapter]:not([hidden])')]
      .map(section => section.dataset.chapter);
    const before = active();
    document.querySelector('#toc a[data-chapter-id="extract-with-rules"]').click();
    const toc = active();
    const picker = document.querySelector('#chapter');
    picker.value = 'what-is-a-graph';
    picker.dispatchEvent(new Event('change'));
    return {before, toc, picker: active()};
  });
  assert.deepEqual(paged, {before: ['what-is-a-graph'], toc: ['extract-with-rules'], picker: ['what-is-a-graph']});
  console.log(JSON.stringify({played, switched, switchedBack, chapterOne, chapterOneMale,
    chapterOneFemalePlayback, chapterOneMalePlayback, chapterTwoFemalePlayback, chapterTwoMalePlayback, paged}));
} finally {
  await browser.close({silent: true});
}
