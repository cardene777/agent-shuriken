# Changelog

Releases of the japanese-writing plugin, newest first.
Versions follow semantic versioning: a major release changes how the plugin is called or what it stores, a minor release adds behavior, and a patch release fixes behavior.

## [Unreleased]

## [0.4.0] - 2026-11-30

- `suspects.py` no longer points at the index term or at forget joined to the verb before it as metaphor verbs, while a thing that forgets or adds is still pointed at
- `word_pairs.py` gains `verbs`, which prints the particles and verbs used with a noun weighted toward documents written in Japanese, and the references gain sections on choosing the verb for a noun, building a sentence, and the order after the introduction, plus a new reference for the short text of figures, tables, and buttons, following the Agency for Cultural Affairs guide on writing public documents, so the `rules` content is version 1.0.4
- A new script rebuilds two word-pair count tables as numbered files of at most 256 KiB in two folders, with the MDN files kept in their own folder under CC BY-SA 2.5
- The check-metaphor row now covers every form of the verb except collating and the idioms of an abstract standard, and metaphor words are now looked for in headings, list items, table cells, and code blocks
- `suspects.py` points at a bare verb that likens a check to shining a light as a metaphor verb, with match, compare, or verify as the words to use, and at the noun for a fingerprint used for a hash as a metaphor noun, a new kind of finding, with hash value as the word to use. It leaves alone the set phrase for judging in light of something, the verb for comparing two things side by side, and fingerprint authentication
- `references/rules.md` and `docs/how-it-works.ja.md` call the hashes of `upstream-manifest.txt` hash values instead of fingerprints, so the content `rules` of `musubi.json` is version 1.0.1
- `musubi.json` also declares `references/rules.md` as the content `rules`, version 1.0.0, so that mechanism-explainer follows the writing rules for Japanese pages through musubi and is checked again when they change

## [0.3.0] - 2026-11-23

- The references read in English: every Markdown file under `references/`, the upstream copies included, has an English version beside it named `<name>.en.md`, with the same headings and tables, and a check fails when the two differ. The skill keeps reading the Japanese files and explains each fix in the language the user writes in
- `references/metaphor-words.tsv` has a fourth column, `English`, that glosses each pattern, and `suspects.py` refuses a list without it
- `musubi.json` declares `references/connecting.md` as the content `connecting`, version 1.0.0, so that other skills such as convey follow it through musubi and are checked again when it changes

## [0.2.0] - 2026-11-16

- A new reference, `references/connecting.md`, shows how to cut a long sentence in a message for people and connect the short ones with conjunctions, and how to put the conclusion first. It is edited from two documents of Japan's Agency for Cultural Affairs, credited in `THIRD_PARTY_NOTICES.md`

## [0.1.0] - 2026-11-15

First public release.

- Writes and fixes Japanese text without adding facts, numbers, names, dates, or opinions the original does not hold, following the steps of `coji/natural-japanese` v2.0.0, copied without changes and checked against their fingerprints by the plugin's test
- Runs the upstream scripts that point at translationese, phrases AI tends to use, vague endings, and the paragraphs to check one by one, and adds `suspects.py`, which points at metaphor verbs and eight other forms the upstream lint does not count
- Puts the repository's own instruction files, glossary, and your instructions first, and gives Markdown kept in a repository one sentence per line, short paragraphs, no `label: value` pairs, and no space between Japanese and Latin letters, while notes, blog posts, and essays follow the upstream guide for their kind
- Adds references on rewriting things used as subjects of metaphor verbs, three shapes of AI-like text, building an explanation, writing questions and options, opening an article, and eight sentence forms
- Scores how AI-like a text reads without changing it, when you ask for a score
- Runs the scripts through `uv`, which downloads `sudachipy` and its dictionary on first use, and checks the same points by eye when `uv` is missing. The optional `semantic.py`, which downloads a 1 GB model, is left out
- Starts when you ask to write Japanese or make it natural, or when you call it, in Claude Code, Codex, GitHub Copilot CLI, Gemini CLI, and other agents that read `SKILL.md`

[Unreleased]: https://github.com/cardene777/agent-shuriken/compare/japanese-writing--v0.4.0...HEAD
[0.4.0]: https://github.com/cardene777/agent-shuriken/releases/tag/japanese-writing--v0.4.0
[0.3.0]: https://github.com/cardene777/agent-shuriken/releases/tag/japanese-writing--v0.3.0
[0.2.0]: https://github.com/cardene777/agent-shuriken/releases/tag/japanese-writing--v0.2.0
