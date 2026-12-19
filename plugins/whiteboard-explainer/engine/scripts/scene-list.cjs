const {readFileSync, readdirSync} = require('node:fs');
const {join} = require('node:path');
const {escape} = require('./make-page.cjs');

const labels = {
  en: {chapter: 'Chapter', language: 'Language',
    toc: 'Contents', paper: 'Paper', implementation: 'Implementation', reference: 'Reference', previous: 'Previous', next: 'Next', close: 'Close', play: 'Play', pause: 'Pause', seek: 'Position',
    speed: 'Playback speed', volume: 'Volume', fullscreen: 'Full screen', exitFullscreen: 'Exit full screen',
    voice: 'Narration', female: 'Female', male: 'Male'},
  ja: {chapter: '\u7ae0', language: '\u8a00\u8a9e',
    toc: '\u76ee\u6b21', paper: '\u8ad6\u6587', implementation: '\u5b9f\u88c5', reference: '\u8cc7\u6599',
    previous: '\u524d\u3078', next: '\u6b21\u3078', close: '\u9589\u3058\u308b',
    play: '\u518d\u751f', pause: '\u4e00\u6642\u505c\u6b62', seek: '\u518d\u751f\u4f4d\u7f6e',
    speed: '\u518d\u751f\u901f\u5ea6', volume: '\u97f3\u91cf',
    fullscreen: '\u5168\u753b\u9762', exitFullscreen: '\u5168\u753b\u9762\u3092\u7d42\u4e86',
    voice: '\u8aad\u307f\u4e0a\u3052\u97f3\u58f0', female: '\u5973\u6027', male: '\u7537\u6027'},
};
const template = readFileSync(join(__dirname, '..', 'templates', 'scene-list.html'), 'utf8');
function sceneListPage({lang = 'ja', showLanguage = true, ...slots}) {
  const data = {...labels[lang], lang, labels: JSON.stringify(labels), englishSelected: lang === 'en',
    japaneseSelected: lang === 'ja', languageHidden: showLanguage ? '' : ' hidden', ...slots};
  return template.replace(/{{(\w+)}}/g, (_, key) => data[key]);
}

function chapterPlayer(title, variants, ui) {
  if (!variants.length) return '';
  const {cues} = variants[0];
  const tracks = variants.length > 1 ? '<div class="track-switch" role="group" data-tracks aria-label="' + ui.voice + '">' +
    variants.map(({name, src, cues, label}, i) =>
      '<button type="button" data-track="' + name + '" data-source="' + escape(src) + '" data-cues="' +
      escape(JSON.stringify(cues)) + '" aria-pressed="' + !i + '"' + (!i ? ' aria-keyshortcuts="V"' : '') +
      (!label && (name === 'female' || name === 'male') ? ' data-label="' + name + '"' : '') +
      '>' + escape(label ?? ui[name] ?? name) + '</button>').join('') + '</div>' : '';
  const video = '<video playsinline preload="metadata" width="1920" height="1080" data-cues="' +
    escape(JSON.stringify(cues)) + '" src="' + escape(variants[0].src) + '"></video>';
  const button = (action, label, icon) => '<button type="button" data-' + action + ' aria-label="' +
    ui[label] + '" title="' + ui[label] + '">' + icon + '</button>';
  return '<div class="chapter-player" tabindex="0" data-player aria-label="' +
    escape(title) + '"><div class="video-stage">' + video +
    '</div><div class="playback">' + button('play', 'play', '&#9654;') +
    '<input data-seek type="range" min="0" max="0" step="any" aria-label="' + ui.seek + '">' +
    '<output data-position></output><details class="speed-picker" data-speed><summary aria-label="' + ui.speed +
    ' 1×"><span data-speed-value>1×</span><svg class="chevron" viewBox="0 0 20 20" fill="none" aria-hidden="true">' +
    '<path d="m5 8 5 5 5-5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg></summary><ol class="speed-options">' +
    [.5, .75, 1, 1.25, 1.5, 2].map(speed => '<li><button type="button" data-rate="' + speed +
      '" aria-pressed="' + (speed === 1) + '">' + speed + '×</button></li>').join('') +
    '</ol></details><input data-volume type="range" min="0" max="1" step=".01" value="1" aria-label="' + ui.volume +
    '" title="' + ui.volume + '">' + tracks + button('fullscreen', 'fullscreen', '&#x26F6;') + '</div></div>';
}

function assertSingleSceneListTemplate(folders = [__dirname, join(__dirname, '..', 'templates')]) {
  for (const folder of folders) for (const name of readdirSync(folder)) {
    const file = join(folder, name);
    if (!name.endsWith('.html') || file === join(folders[1], 'scene-list.html')) continue;
    const html = readFileSync(file, 'utf8');
    if (name === 'explainer-review.html' || /review-navigation|review-data|class=["'](?:chapter-player|chapter-picker)["']/u.test(html)) {
      throw new Error('Use only the shared scene-list.html template for chapter reviews');
    }
  }
}

module.exports = {labels, sceneListPage, chapterPlayer, assertSingleSceneListTemplate};
