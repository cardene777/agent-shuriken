import {readFile, realpath, stat, writeFile} from 'node:fs/promises';
import {dirname, resolve, sep} from 'node:path';

const [, , manifestArg, outputArg] = process.argv;
if (!manifestArg || !outputArg || process.argv.length !== 4) {
  throw new Error('Usage: render-male-voice-options.mjs <local-manifest.json> <review-page.html>');
}
const output = resolve(outputArg);
const review = await realpath(dirname(output));
const {lines, candidates} = JSON.parse(await readFile(manifestArg, 'utf8'));
if (lines.length !== 3 || new Set(lines.map(line => line.id)).size !== lines.length) {
  throw new Error('Expected three distinct lines shared by all candidates');
}
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const label = {
  title: '\u7b2c3\u7ae0\u306e\u30ca\u30ec\u30fc\u30b7\u30e7\u30f3\u6bd4\u8f03',
  subtitle: '\u540c\u30583\u6587\u3067\u6bd4\u3079\u308b\u30ed\u30fc\u30ab\u30eb\u5408\u6210\u97f3\u58f0',
  source: '\u914d\u5e03\u30da\u30fc\u30b8', uploader: '\u6295\u7a3f\u8005',
  phonemes: '\u97f3\u7d20\u7167\u5408', match: '\u4e00\u81f4', mismatch: '\u5dee\u3042\u308a',
  expected: '\u671f\u5f85', observed: '\u8a8d\u8b58', unavailable: '\u8a66\u8074\u97f3\u58f0\u306a\u3057',
};

function sourceLink(url, text) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') throw new Error('Model and license links must use HTTPS');
  return '<a href="' + escape(parsed.href) + '">' + escape(text) + '</a>';
}

async function sample(line, clip, candidate) {
  if (!clip) return '<li><p>' + escape(line.text) + '</p><span>' + label.unavailable + '</span></li>';
  if (!/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/[-a-z0-9_]+\.wav$/u.test(clip.file) ||
      !['match', 'mismatch'].includes(clip.status)) {
    throw new Error('Invalid WAV path or phoneme result for ' + line.id);
  }
  const wav = await realpath(resolve(review, clip.file));
  if (!wav.startsWith(review + sep) || !(await stat(wav)).isFile()) {
    throw new Error('Sample WAV needs to be inside the local review folder');
  }
  const description = escape([candidate.name, candidate.style, line.text].join(' '));
  return '<li><p>' + escape(line.text) + '</p><audio controls preload="none" src="' + escape(clip.file) +
    '" aria-label="' + description + '"></audio><span class="verdict ' + clip.status + '">' +
    label.phonemes + ' ' + label[clip.status] + '</span>' + (clip.status === 'mismatch' ?
      '<details><summary>' + label.expected + ' / ' + label.observed + '</summary><dl><dt>' + label.expected +
      '</dt><dd>' + escape(clip.expected) + '</dd><dt>' + label.observed + '</dt><dd>' +
      escape(clip.observed) + '</dd></dl></details>' : '') + '</li>';
}

const cards = await Promise.all(candidates.map(async candidate => {
  const clips = await Promise.all(lines.map(line => sample(line, candidate.clips?.[line.id], candidate)));
  return '<section><header><h2>' + escape(candidate.name) + '</h2><span class="style">' +
    escape(candidate.style) + '</span></header><p class="note">' + escape(candidate.note) +
    '</p><p class="meta">' + label.uploader + ' @' + escape(candidate.uploader) + ' <span>' +
    escape(candidate.pipeline) + '</span></p><p class="links">' + sourceLink(candidate.model, label.source) +
    sourceLink(candidate.license, 'ACML 1.0') + '</p><ol>' + clips.join('') + '</ol></section>';
}));

const page = `<!doctype html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${label.title}</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#181925;background:#f7f7f9;font:15px/1.6 system-ui,sans-serif}
main{max-width:1470px;margin:0 auto;padding:clamp(18px,4vw,44px)}
h1,h2,p{margin:0}h1{font-size:clamp(24px,3vw,36px);letter-spacing:-.03em}
.lead{color:#555663;margin:4px 0 24px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,365px),1fr));gap:16px}
section{background:#fff;border:1px solid #e8e8e8;border-radius:16px;padding:17px;min-width:0}
header{display:flex;align-items:baseline;gap:9px;flex-wrap:wrap}h2{font-size:21px}
.style,.meta span,.verdict{font-size:12px}.style{color:#4539b6;background:#efedff;padding:2px 8px;border-radius:7px}
.note{margin-top:6px}.meta,.links{color:#555663;font-size:13px;margin-top:7px}
.meta span{margin-left:8px;color:#443aa7}.links a{color:#4d42ce;margin-right:13px}
a:focus-visible,audio:focus-visible,summary:focus-visible{outline:2px solid #5b52e0;outline-offset:3px}
ol{list-style:none;margin:13px 0 0;padding:0}li{border-top:1px solid #e8e8e8;padding:11px 0}
li:last-child{padding-bottom:0}li p{font-weight:550;min-height:3.2em}
audio{display:block;width:100%;height:38px;margin:7px 0 3px}.match{color:#216739}.mismatch{color:#9d3528}
details{font-size:12px;color:#555663;overflow-wrap:anywhere}dl{margin:4px 0}dd{margin:0 0 3px}
</style><body><main>
<h1>${label.title}</h1><p class="lead">${label.subtitle}</p>
<div class="grid">${cards.join('\n')}</div>
</main><script>
document.addEventListener('play', event => {
  if (event.target.tagName !== 'AUDIO') return;
  for (const player of document.querySelectorAll('audio')) if (player !== event.target) player.pause();
}, true);
</script></body></html>\n`;
await writeFile(output, page);
