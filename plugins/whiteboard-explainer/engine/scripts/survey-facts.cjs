const {readFileSync} = require('node:fs');

function text(cell) {
  return cell.replace(/<[^>]*>/g, '').replaceAll('&amp;', '&').replaceAll('&quot;', '"')
    .replaceAll('&nbsp;', ' ').replaceAll('&#39;', "'").replace(/\s+/g, ' ').trim();
}

function checkSurveyFacts(sources, file) {
  const surveyed = new Map();
  for (const [row] of readFileSync(file, 'utf8').matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(([, cell]) => text(cell));
    if (cells.length >= 4) surveyed.set(cells[0], cells);
  }
  for (const page of sources) for (const entry of page.entries) {
    if (!['paper', 'tool'].includes(entry.kind) || Object.keys(entry).some(key =>
      !['row', 'kind', 'name', 'title', 'authors', 'year', 'venue', 'detail'].includes(key))) {
      throw new Error('Source pages accept only bibliographic fields and use generic icons');
    }
    const cells = surveyed.get(entry.row);
    const eligible = cells && cells[0].split(' / ');
    const nameMatches = cells && (entry.name === cells[0] || eligible.includes(entry.name));
    if (!nameMatches || !(entry.kind === 'paper' ? cells[3].includes('論文') : cells[3].includes('実装'))) {
      throw new Error('Unknown source in survey: ' + entry.name);
    }
    const facts = {title: cells.join(' '), authors: cells[3], year: cells[1], venue: cells[3], detail: cells[2]};
    for (const [key, value] of Object.entries(facts)) {
      if (entry[key] !== undefined && (typeof entry[key] !== 'string' || !entry[key].trim() || !value.includes(entry[key]))) {
        throw new Error(entry.name + ': survey does not state ' + key);
      }
    }
    if (entry.authors && entry.year && !cells[3].includes(entry.authors + ' ' + entry.year)) {
      throw new Error(entry.name + ': authors and year do not occur together in the survey');
    }
    if (eligible.length > 1 && entry.year && cells[1].split(' / ')[eligible.indexOf(entry.name)] !== entry.year) {
      throw new Error(entry.name + ': year does not match its position in the survey row');
    }
  }
}

module.exports = {checkSurveyFacts};
