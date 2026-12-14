const escape = (value) => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c]);

const labels = {
  en: {review: 'Scene list', storyboard: 'Storyboard', filter: 'Chapter', all: 'All chapters', language: 'Language'},
  ja: {review: '\u5834\u9762\u4e00\u89a7', storyboard: '\u7d75\u30b3\u30f3\u30c6', filter: '\u7ae0', all: '\u5168\u7ae0', language: '\u8a00\u8a9e'},
};

function page({title, kind, chapters, sceneBody, lang = 'en'}) {
  const ui = labels[lang];
  const options = chapters.map(chapter => '<option value="' + escape(chapter.id) + '">' + escape(chapter.title) + '</option>').join('');
  const panels = chapters.map(chapter => '<section data-chapter="' + escape(chapter.id) + '">' +
    '<h2>' + escape(chapter.title) + '</h2>' + chapter.scenes.map(scene =>
      '<article><h3>' + escape(scene.title) + '</h3><div class="cards">' +
      sceneBody(scene, chapter) + '</div></article>').join('') + '</section>').join('\n');

  return '<!doctype html>\n' +
    '<html lang="' + lang + '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + escape(title) + ' — ' + ui[kind] + '</title>' +
    '<style>' +
    ':root{color:#24343a;background:#edf3ef;font:16px/1.55 system-ui,sans-serif}' +
    'body{max-width:1260px;margin:auto;padding:clamp(18px,4vw,54px)}' +
    'header{border-top:6px solid #167f8c;padding-block:24px;border-bottom:1px solid #c3d4cb}' +
    'h1,h2,h3,p,figure{margin:0}h1{font-size:clamp(2rem,5vw,3.9rem);line-height:1.1;max-width:20ch}' +
    'h2{font-size:1.5rem;margin-top:32px}h3{font-size:1.15rem;margin:14px 0 8px}' +
    'header b{display:block;color:#167f8c;margin-bottom:10px}.controls{display:flex;gap:16px;flex-wrap:wrap;margin-top:22px}' +
    'select{font:inherit;padding:.35rem .7rem;margin-left:.5rem;color:inherit;background:#fff;border:1px solid #94aaa0;border-radius:6px}' +
    '.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px}' +
    'figure{overflow:hidden;background:#fff;border:1px solid #cedbd4;border-radius:12px}img{width:100%;height:auto;display:block}' +
    'figure:has(img[data-whole]){grid-column:1/-1}' +
    'figcaption{padding:12px 16px}.board-plan{padding:18px;text-align:center;background:#f6fbf7;border-bottom:1px solid #cedbd4;color:#167f8c}' +
    '.plan-pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}.plan-pair div{border:1px solid currentColor;border-radius:9px;padding:8px}' +
    '.plan-pair b{display:block}.plan-overview{margin:0 auto;max-width:max-content;text-align:left}' +
    '</style><body><header><b data-label="' + kind + '">' + ui[kind] + '</b><h1>' + escape(title) + '</h1>' +
    '<div class="controls"><label><span data-label="filter">' + ui.filter + '</span>' +
    '<select id="chapter"><option data-label="all" value="all">' + ui.all + '</option>' + options + '</select></label>' +
    '<label><span data-label="language">' + ui.language + '</span>' +
    '<select id="language"><option value="en"' + (lang === 'en' ? ' selected' : '') + '>English</option>' +
    '<option value="ja"' + (lang === 'ja' ? ' selected' : '') + '>&#26085;&#26412;&#35486;</option></select></label></div></header>' +
    '<main>' + panels + '</main><script>' +
    'const labels = ' + JSON.stringify(labels) + ';\n' +
    'const chapter = document.getElementById("chapter");\n' +
    'const language = document.getElementById("language");\n' +
    'chapter.addEventListener("change", () => {\n' +
    '  for (const panel of document.querySelectorAll("[data-chapter]")) {\n' +
    '    panel.hidden = chapter.value !== "all" && chapter.value !== panel.dataset.chapter;\n' +
    '  }\n' +
    '});\n' +
    'language.addEventListener("change", () => {\n' +
    '  document.documentElement.lang = language.value;\n' +
    '  for (const label of document.querySelectorAll("[data-label]")) {\n' +
    '    label.textContent = labels[language.value][label.dataset.label];\n' +
    '  }\n' +
    '});\n' +
    '</script></body></html>\n';
}

module.exports = {escape, page};
