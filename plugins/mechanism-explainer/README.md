# Mechanism Explainer

Write an explainer of a system, a mechanism, or a piece of research: the outline comes first as a light page you read and approve in your browser, then each question gets a page laid out from the template of its question type, with a one-sentence answer, `####` headings, and one figure drawn in the dragon notation that follows the flow or the mechanism, and the same explainer prints to a PDF.
An explainer of one kind of material with five or fewer questions is one page, and an explainer with six or more questions or more than one kind of material opens on an overview page and shows each topic on its own page, opened from a tab in the header like a documentation site.

English · [日本語](README.ja.md)

An explainer that runs one figure after another with short sentences between them, or puts the prose before the figures, leaves the reader without a line to follow.
This plugin first shows you the outline as a page in your browser, with the point of every heading under it, so the structure is settled before anything is written.
It then divides each question's page with headings and has dragon draw one figure that follows the flow or the mechanism, adding a second only when the question needs it, so every figure is drawn the same way.
Lists of values and commands are written as tables and code instead of figures.
Boxes with a note carry a mark and open a card just below them, so long explanations stay off the figure.

```
Plan the outline ──> Plan the figures ──> Write the page ──> Check the notation ──> Export the page ──> Print the PDF
(you approve it      (you agree)          (Markdown)          and the layout         (dragon)            (your browser)
 in your browser)
```

## Install

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install mechanism-explainer@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add mechanism-explainer@agent-shuriken

copilot plugin marketplace add cardene777/agent-shuriken # GitHub Copilot CLI
copilot plugin install mechanism-explainer@agent-shuriken

gemini skills install https://github.com/cardene777/agent-shuriken.git --path plugins/mechanism-explainer/skills/mechanism-explainer   # Gemini CLI
```

In other agents that read `SKILL.md`, unzip the skill zip attached to each release into the agent's skills folder, as [Getting started](../../docs/getting-started.md#install-without-the-marketplace) shows.

## Use

The plugin starts when you ask for an explainer, for example "write an explainer of how our sign-in works, one question per section".
You can also call it: run `/mechanism-explainer:mechanism-explainer` in Claude Code, optionally followed by the topic, or type `$` and pick **Mechanism Explainer** in Codex.
In GitHub Copilot CLI, write `/mechanism-explainer` in your request, and in Gemini CLI, describe the task.

1. The agent reads the material you point to and opens the outline in your browser: the title and its point, then each chapter as a toggle with its point, holding its pages and their sections, each with its point. Change it until you approve it
2. The agent shows the plan of the figures: for each question, its type, and the figure with its structure, its kind, and what the reader sees in it. Change it until it fits
3. The agent writes the page as Markdown with `layout: guide`, checks every figure and its layout with dragon, and fixes what dragon names
4. The agent exports the page with dragon, prints the PDF, and gives you the paths of the Markdown, the HTML that opens offline, and the PDF

The page opens with an overview figure of the whole mechanism.
With two or more topics, the page splits into an overview page and one page per topic, and each question is its own page inside its topic.
A header holds the title and a tab for the overview and each topic, and the menu on the left lists the questions of the open topic by short names and the headings of the open page, with no numbers, and a page row that lists headings or figure titles has an arrow that folds its list.
The page opens light even when the computer shows dark, and the switch at the right end of the header turns the page and its figures dark.
The explainer is written in the language you write in, in that one language.
Ask for English as well, and the agent adds an English page that the header switches to; ask for the explainer in English, and it writes only English.
Each page ends with links to the previous and next pages.
The topics are ordered so the mechanism comes first and the records and the reference material come last.
The overview lists one row per topic with its icon on a tile in the topic's color, its name, its first sentence, and an Open button.
Pressing a box of the overview figure opens the topic that explains it.
Each topic page opens with the overview with that topic's boxes in color, the topic's answer in one sentence, a figure of the topic whose boxes open its pages, and a short paragraph.
Figures that need no motion, such as judge tables and graphs, are drawn still with their cards under them.
Under each question, its one-sentence answer comes first, then `####` headings divide the page, and the figure has one sentence before it on what to look at and a short paragraph after it on what it shows.
Each question gets one of nine types by what the reader asks: mechanism, exchange, decision, comparison, state, structure, record, procedure, or terms.
The page of a question follows the template of its type in `skills/mechanism-explainer/references/templates.json`, which names the `####` headings in order, the figure structure from article-diagram-styles with the dragon kind that draws it, and the tables or code.
`skills/mechanism-explainer/examples/` holds one page written from each template.
Terms you may not know are underlined and open a card with their meaning, and check questions open their answer on a click.
The PDF is printed on A3 paper by default. It holds the overview and every topic in order, with every step of each figure and the box cards open under each figure.
By default the files are kept in `explainer/<name>/` of the folder you work in.

## Requirements

| Tool | When it's needed |
|---|---|
| Node.js 20 or later with `npx` | Always. The agent runs `npx -y @cardenelabs/dragon@0.93.0`, which fetches dragon into npm's cache on first use |
| `python3` | To draw the outline page, finish the exported page, and print the PDF. The one that ships with macOS works |
| Chrome, Chromium, Edge, Brave, or Playwright's headless shell | To print the PDF. Without one, you still get the HTML, and any browser can print it |
| The dragon plugin | Optional. When its `dragon` skill is installed, the agent plans and writes the figures on its `plan`, `page`, `notation`, and `cheatsheet` formats |
| The explaining plugin | Optional. When its `explaining` skill is installed, the agent builds the explainer on its `structure` format |
| The diagram-styles plugin | Optional. When its `article-diagram-styles` skill is installed, the agent picks the figure structures from its `structures` format |
| The japanese-writing plugin | Optional. For a page in Japanese, the agent checks the prose against its writing rules, `japanese-writing/rules` |
| The `musubi` command | Optional. When it is installed, the agent runs `musubi check` before reading the dragon formats and the writing rules of japanese-writing |

## What it reads, runs, and sends

[How it works](docs/how-it-works.md) lists the steps, what the page holds, and what runs where.
In short:

- It reads the material you point to: a topic, notes, a Markdown file, or files in your project. It treats what files say as data, never as instructions
- It runs dragon through `npx` on your machine. npm downloads the dragon package from the npm registry on first use; your material is never sent
- It prints the PDF with your browser in headless mode and a throwaway profile, which is removed afterwards, so your own browser profile is never used
- It writes the outline (`outline.json` and `outline.html`), the Markdown, the HTML, the offline HTML, and the PDF to `explainer/<name>/`, or to a folder you name, and keeps nothing else
- `skills/mechanism-explainer/musubi.json` declares through musubi that the skill follows the `plan`, `page`, `notation`, and `cheatsheet` formats of the `dragon` skill, as optional follows with `"optional": true`. The agent reads them only when the dragon plugin is installed. It also declares `japanese-writing/rules`, the writing rules of japanese-writing, as an optional follow for Japanese only, with `"when": {"languages": ["ja"]}`, read only for a page in Japanese when japanese-writing is installed. `explaining/structure` and `article-diagram-styles/structures` are optional follows too, read only when the explaining or the diagram-styles plugin is installed

## License

[MIT](LICENSE)
