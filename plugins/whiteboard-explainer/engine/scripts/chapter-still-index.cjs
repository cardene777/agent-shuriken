function chapterStillIndexProblems(html, expected) {
  const links = [...html.matchAll(/<a href="#chapter-(\d+)" data-chapter="(\d+)">/gu)];
  const sections = [...html.matchAll(/<section id="still-chapter-(\d+)"[^>]*>([\s\S]*?)<\/section>/gu)];
  const problems = [];
  if (links.length !== expected.length || sections.length !== expected.length) problems.push('Chapter counts differ');
  for (const [i, {number, pages}] of expected.entries()) {
    const link = links[i], section = sections[i];
    if (link?.[1] !== String(number) || link?.[2] !== String(number) || section?.[1] !== String(number)) {
      problems.push('Missing or out-of-order chapter selector: ' + number);
      continue;
    }
    const rows = [...section[2].matchAll(/<article>([\s\S]*?)<\/article>/gu)];
    if (rows.length !== pages.length) problems.push('Missing still or narration row in chapter ' + number);
    for (const [j, {image, narration}] of pages.entries()) {
      const row = rows[j]?.[1];
      if (!row?.includes('<img src="' + image + '"') || narration.some(line => !row.includes('<p>' + line + '</p>'))) {
        problems.push('Still or narration differs on chapter ' + number + ', part ' + (j + 1));
      }
    }
  }
  return problems;
}

module.exports = {chapterStillIndexProblems};
