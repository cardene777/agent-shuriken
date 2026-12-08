# Changelog

Releases of the mechanism-explainer plugin, newest first.
Versions follow semantic versioning: a major release changes how the plugin is called or what it stores, a minor release adds behavior, and a patch release fixes behavior.

## [Unreleased]

- Each topic page opens with the topic's answer in one sentence, an overview figure of the topic whose boxes open its pages, and two to four sentences on what follows from it, instead of dragon's list of page names and answers
- The overview lists the topics as rows with the chapter's `icon` on a tile in the topic's color, the topic's name, its first sentence, and an Open button, instead of names joined by arrows; every chapter of `outline.json` names an `icon` from the 28 the skill ships, and `scripts/outline.py` refuses a chapter without one
- A figure with a `// still` line before its head line is drawn still in its last step with no play controls; its lines carry nothing (`[carry: none]`) and it ends with a step of only `say`, so the still shows no lit box, line, or envelope
- `scripts/finish.py` makes these changes between `export` and `embed`, hides anything carried in a still figure, keeps the header's buttons on one row on a narrow screen, and centers the column of a topic page beside the menu on a wide screen
- The skill writes no sentence that tells the reader how to use the page or describes the explainer, and the page lead no longer has a paragraph on which topic explains what
- On a Japanese page, bracketed terms written one after another are separated with 、

## [0.8.0] - 2026-11-29

- When the user asks for English as well, the agent writes `<slug>.en.md` beside `<slug>.md` with the same topics, questions, headings, check questions, and terms, and exports both as one guide with a language switch in the header. When the user asks for the explainer in English, it writes only English. Otherwise it keeps writing one explainer in the language the user writes in
- The page is drawn by dragon 0.93.0: the page and its figures open light even when the computer shows dark, the switch at the right end of the header turns them dark together, and the PDF prints light. In the menu, a page row that lists headings or figure titles has an arrow that folds its list

## [0.7.0] - 2026-11-29

- Each question gets one of nine types by what the reader asks: mechanism, exchange, decision, comparison, state, structure, record, procedure, or terms. `references/templates.json` holds one page template per type, naming its `####` headings in order, its figure structure from `article-diagram-styles` with the dragon kind that draws it, and its tables or code, and lists the structures dragon cannot draw yet with the closest kind to draw each in. `examples/<type>.md` holds one page written from each template
- The plan follows the structure of the `explaining` skill and picks figure structures from the `structures` of `article-diagram-styles`, both read through musubi as optional follows, and the plan shown to the user names each question's type and each figure's structure
- Each question uses the examples it needs, instead of one example for the whole explainer
- The page is drawn by dragon 0.91.0: a header holds the title and a tab for the overview and each topic, and the menu on the left lists the questions of the open topic and the headings of the open page, with no numbers and no arrows. Questions are no longer numbered in the page

## [0.6.0] - 2026-11-27

- Before anything is written, the skill writes the outline of the explainer as `outline.json`, draws it as one light HTML page with `scripts/outline.py`, and opens it in a browser. The page shows the title and its point first, then each chapter as a closed toggle with its point, and inside it the pages and their sections as headings with their points under them, with one button that opens and closes every chapter. The explainer is written only after the person approves the outline
- `scripts/outline.py` refuses an outline with a name that has a question mark or starts with a number, an empty point, a point written twice, or a line that starts with a bullet, and writes no page
- The skill gives reader-first writing rules: short noun headings without question marks or numbers, each chapter, page, and section opening with its point in one sentence, no sentence written twice, paragraphs and tables instead of bullet lists, and no lines about the reader, the goals, or the length. It no longer asks who reads the page, and question headings no longer end with a question mark
- `references/outline-design.md` keeps the design rules of the outline page, each with the source it comes from

## [0.5.0] - 2026-11-27

- The page is exported with dragon 0.89.0. It has no tabs at the top: like a documentation site, the side menu lists the topics, their questions, and the headings of the open page, and each level opens and closes with an arrow
- Each question's page is divided by `####` headings and holds one figure that follows the flow or the mechanism, at most two, instead of two to four figures, and lists of values, fields, and commands are written as tables and code

## [0.4.2] - 2026-11-27

- The page is exported with dragon 0.88.0. Each topic tab opens on its map and the one-sentence answers, and each question is its own page. The side menu shows no question numbers and lists the figure titles under the open question, which scroll to the figure when pressed, and each page ends with links to the previous and next pages
- `musubi.json` follows `japanese-writing/rules`, the writing rules of japanese-writing, as an optional follow for Japanese pages only, and the step that checks Japanese prose reads the rules through it, so `musubi check` refuses the skill when the rules changed after its last check. The fingerprints of the dragon formats it follows match dragon's current skill again

## [0.4.1] - 2026-11-27

- The number of questions and the kinds of material decide between one page and topic tabs. Material of one kind with five or fewer questions is one page, and six or more questions or more than one kind of material split the explainer into an overview tab and one tab per topic, so a plan can no longer put many questions into one topic and write one long page

## [0.4.0] - 2026-11-27

- An explainer with two or more topics is split into an overview tab and one tab per topic instead of one page per question. The plan sorts the material into the mechanism, background knowledge, records, and reference material, puts the mechanism first and records and reference material last, and moves a question after the topic it needs
- Every box of the overview figure that a topic explains links to that topic, so pressing the box opens its tab, and each topic tab opens with a map of the overview with that topic's boxes in color and the one-sentence answers of its questions
- The page is exported with dragon 0.87.0, which draws the topic tabs and the maps

## [0.3.0] - 2026-11-26

- An explainer with two or more topics is no longer one long page: it opens on an overview page and shows each question on its own page, with the side menu and links to the previous and next pages. An explainer with one topic stays one page
- The page is exported with dragon 0.85.0, which splits a guide page with two or more topics into pages and prints two steps of a figure to a sheet

## [0.2.0] - 2026-11-26

- The page opens with an overview figure of the whole mechanism, written in the page lead before the first topic
- Every question heading ends with `[menu: <short name>]`, so the side menu lists it on one line
- Every figure has one sentence before it on what to look at and two to four sentences after it on what it shows
- The page is exported with dragon 0.82.0, which lists every question in a side menu numbered per topic, such as `2-1`, and prints the overview and every topic into the PDF with the box cards under each figure

## [0.1.0] - 2026-11-26

- One skill, `mechanism-explainer`, that writes an explainer page where each section answers one question with a one-sentence answer and two to four figures drawn in the dragon notation
- The agent plans the questions and figures first and writes the page only after you agree with the plan
- The page is written as dragon's guide Markdown, checked with `dragon check` and `dragon check --layout`, and exported with dragon 0.80.1 through `npx`, with a copy that opens offline
- `scripts/to-pdf.py` prints the page to a PDF on A3 paper by default with a Chromium-based browser already on the machine
- The skill follows the `plan`, `page`, `notation`, and `cheatsheet` formats of the `dragon` skill through musubi as optional follows

[Unreleased]: https://github.com/cardene777/agent-shuriken/compare/mechanism-explainer--v0.3.0...HEAD
[0.3.0]: https://github.com/cardene777/agent-shuriken/releases/tag/mechanism-explainer--v0.3.0
[0.2.0]: https://github.com/cardene777/agent-shuriken/releases/tag/mechanism-explainer--v0.2.0
[0.1.0]: https://github.com/cardene777/agent-shuriken/releases/tag/mechanism-explainer--v0.1.0
