const {execFileSync} = require('node:child_process');
const {readFileSync, realpathSync, statSync} = require('node:fs');
const {isAbsolute, join, relative, resolve, sep} = require('node:path');
const {captionLayout} = require('../src/videos/whiteboard/board/captionLayout.cjs');
const {caption} = require('../src/videos/whiteboard/board/presentation-layout.json');

const json = file => JSON.parse(readFileSync(file, 'utf8'));
const supportedSource = /\.(?:md|txt|[cm]?js|jsx|tsx?|py|rs|go|rb|java|cs|kt|swift|sh|vue|svelte)$/iu;
const privatePath = /(?:^|\/)(?:\.[^/]+|node_modules|secrets?|credentials?|keys?|logs?|private|internal|dist)(?:[./_-]|$)/iu;
const sensitive = [
  /-----BEGIN [^-\r\n]*PRIVATE KEY-----/iu,
  /(?:bearer\s+[A-Za-z0-9._~+\/-]{16,}|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bgh[pousr]_[a-z0-9]{20,}\b)/iu,
  /(?:\b(?:api[_-]?key|secret|password|access[_-]?token)\b)\s*["']?\s*[:=]\s*["']?[^\s"']{8,}/iu,
  /[\w.+-]+@[\w.-]+\.[a-z]{2,}/iu,
  /(?:https?:\/\/[^\s]+\.(?:internal|local)\b|\/Users\/|\/home\/)/iu,
];

function inside(parent, child) {
  const from = relative(parent, child);
  return from !== '..' && !from.startsWith('..' + sep) && !isAbsolute(from);
}

function requireLocalOutput(root, directory) {
  const source = realpathSync(root);
  const target = resolve(directory);
  const context = join(source, '.context');
  if (target === context || !inside(context, target)) throw new Error('Write local work under the source folder’s .context');
  let checkout;
  try {
    checkout = execFileSync('git', ['-C', source, 'rev-parse', '--show-toplevel'],
      {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim();
  } catch (error) {
    if (error.status !== 128) throw error;
  }
  if (checkout) {
    try {
      execFileSync('git', ['-C', checkout, 'check-ignore', '-q', '--', target], {stdio: 'ignore'});
    } catch (error) {
      throw new Error('The local output must be ignored by Git', {cause: error});
    }
  }
  return target;
}

function localSource(root, name) {
  if (typeof name !== 'string' || isAbsolute(name) || name.includes('\\') || privatePath.test(name) ||
      !supportedSource.test(name)) throw new Error('Choose a non-hidden code or documentation file explicitly');
  const source = realpathSync(root);
  const candidate = join(source, name);
  const actual = realpathSync(candidate);
  if (!inside(source, actual) || actual !== candidate || !statSync(actual).isFile()) {
    throw new Error('Local sources must be ordinary files under the selected folder');
  }
  return actual;
}

function visibleStrings(data) {
  if (typeof data === 'string') return [data];
  if (Array.isArray(data)) return data.flatMap(visibleStrings);
  if (!data || typeof data !== 'object') return [];
  return Object.entries(data).flatMap(([key, value]) => [key, ...visibleStrings(value)]);
}

function auditLocal(data, {privateTerms, prohibitedQuotes}) {
  if (![privateTerms, prohibitedQuotes].every(list => Array.isArray(list) &&
      list.every(value => typeof value === 'string' && value.trim().length >= 2))) {
    throw new Error('Supply local private-term and verbatim-question/answer lists');
  }
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
  const blocked = [...privateTerms, ...prohibitedQuotes].map(normalize);
  const strings = visibleStrings(data);
  if (strings.some(value => sensitive.some(pattern => pattern.test(value)) ||
      blocked.some(term => normalize(value).includes(term))) ||
      strings.some(value => /^(?:question|answer|prompt|completion|faq|transcript)$/iu.test(value)) ||
      /(?:^|\n)\s*(?:Q|\u8cea\u554f)\s*[:\uff1a][^]*?(?:^|\n)\s*(?:A|\u56de\u7b54)\s*[:\uff1a]/imu.test(strings.join('\n'))) {
    throw new Error('Local material contains a private term, credential-like text or verbatim question/answer data');
  }
  return strings.length;
}

function loadIntake(workspace) {
  const intake = json(join(workspace, 'intake.json'));
  if (intake.mode === 'topic' && typeof intake.theme === 'string' && intake.theme.trim()) {
    const {localReference} = intake;
    if (localReference !== undefined) {
      let folder;
      if (typeof localReference === 'string' && isAbsolute(localReference)) {
        try {
          folder = statSync(localReference);
        } catch {
          // An unavailable path is not a usable reference folder.
        }
      }
      if (!folder?.isDirectory()) throw new Error('A topic localReference must be an absolute folder');
    }
    return intake;
  }
  if (intake.mode !== 'local') throw new Error('Choose topic or local mode');
  requireLocalOutput(intake.source, workspace);
  const context = join(realpathSync(intake.source), '.context');
  if (realpathSync(context) !== context || !inside(context, realpathSync(workspace))) {
    throw new Error('Local workspace resolves outside .context');
  }
  return intake;
}

function usesLocalSources(intake, chapter) {
  return intake.mode === 'local' || chapter.sources?.some(source => source.kind === 'local') === true;
}

function validateSources(workspace, chapter, plan, artwork) {
  const intake = loadIntake(workspace);
  const sources = chapter.sources;
  if (!Array.isArray(sources) || !sources.length) throw new Error('Provide reviewed sources');
  const ids = new Set(sources.map(({id}) => id));
  if (ids.has(undefined) || ids.size !== sources.length ||
      plan.slice(1).some(part => !part.sources?.length || part.sources.some(id => !ids.has(id)))) {
    throw new Error('Each teaching part needs known source IDs');
  }
  for (const source of sources) {
    if (intake.mode === 'local' || source.kind === 'local') {
      const root = intake.mode === 'local' ? intake.source : intake.localReference;
      if (!root) throw new Error('Name the localReference folder in intake.json before citing local files');
      localSource(root, source.file);
      if (!source.anchor || source.url) throw new Error('Local sources need a file and a code or document anchor');
    } else {
      if (!['official', 'paper'].includes(source.kind) || new URL(source.url).protocol !== 'https:' || !source.anchor) {
        throw new Error('Use an HTTPS primary source and cite its section');
      }
    }
  }
  return usesLocalSources(intake, chapter)
    ? auditLocal({chapter, plan, artwork}, json(join(workspace, 'privacy.json'))) : 0;
}

function checkPlannedCaption(text) {
  return captionLayout(text, line => ({left: 0, right: [...line].reduce((width, char) =>
    width + caption.fontSize * (/^[\x20-\x7e]$/u.test(char) ? .9 : 1), 0)})).lines[0].width;
}

function checkChapterRecap(plan, artwork) {
  const index = plan.length - 1;
  const {recapOf} = plan[index] ?? {};
  if (!Array.isArray(recapOf) || recapOf.length < Math.min(2, index - 1) ||
      new Set(recapOf).size !== recapOf.length || recapOf.some(i => !Number.isInteger(i) || i < 1 || i >= index) ||
      plan.slice(0, index).some(part => part.recapOf !== undefined) || index < 2) {
    throw new Error('End the chapter with one distinct recap that cites earlier teaching drawings');
  }
  const subjects = page => new Set((page ?? []).flatMap(([, , ...marks]) => marks.flatMap(mark =>
    mark[0] === 'box' && (mark[7]?.pictureKind || mark[6]) ?
      [JSON.stringify([mark[1], mark[7]?.pictureKind ?? mark[6]])] :
      mark[0] === 'illustration' ? [JSON.stringify(mark.slice(0, 2))] : [])));
  const repeated = subjects(artwork[index]);
  const matches = new Set();
  for (const earlier of recapOf) {
    const fromPart = [...subjects(artwork[earlier])].filter(subject => repeated.has(subject));
    if (!fromPart.length) {
      throw new Error('Reuse the depicted subject and its label from recap part ' + earlier);
    }
    fromPart.forEach(subject => matches.add(subject));
  }
  if (matches.size < Math.min(2, recapOf.length)) throw new Error('Recap needs more than one repeated subject');
  return recapOf;
}

module.exports = {auditLocal, checkChapterRecap, checkPlannedCaption, loadIntake, localSource,
  requireLocalOutput, usesLocalSources, validateSources};
