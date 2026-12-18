# Starting an explainer

`node start-explainer.mjs topic "<theme>" <working-folder> <slug>` starts from a subject. Research public primary sources. Record each source under `sources` in the chapter with `id`, `name`, `kind` (`official` or `paper`), HTTPS `url` and an `anchor`. Cite the claims as part of narration review.

To add a chapter that applies a public method to a local implementation, set `localReference` in `intake.json` to the absolute path of the source folder. Cite local sources in that chapter with `kind: "local"`, a `file` relative to the source folder, and an `anchor`, and fill in `privacy.json` for the chapter's privacy audit.

`node start-explainer.mjs local <source-folder> <slug>` starts from a mechanism in code. Read a selected set of ordinary source and documentation files directly. Keep artifacts under the source's Git-ignored `.context/<slug>/`. Record only relative `file` and `anchor` references in `sources`. Exclude hidden and private paths, credentials and logs. Fill `privacy.json` with names to exclude in `privateTerms` and verbatim question or answer passages in `prohibitedQuotes`. Keep that file local. Apply the privacy audit before generating or sharing any output. A pattern and vocabulary audit supplements inspection of the proposed script, diagrams and included references.

## Authoring

Before script review, fill in `research-inventory.json` with the locations checked and a record for each earlier survey, test or decision found. Each record has a `name`, `status` (`used` or `excluded`), `reason` and `usedBy` array of source IDs. A used record needs at least one source ID used by the project. An excluded record needs an explanation and an empty array. An empty records array is valid after checking the recorded locations and finding nothing. After writing the chapter files and before first-viewer review, run `node engine/scripts/research-evidence.cjs <workspace>` from the plugin directory.

For each paper or case the chapter teaches, give `chapter.evidence` an entry with `source`, `part` (first teaching page is 1), `name`, `publisher`, `year`, `tested`, `result`, `boardTest` and `boardResult`. Use phrases from the corresponding narration for the test and result. Put the name, publisher, year and shorter test and outcome labels on the board. Keep a source link and exact section beside the explanation. If a chapter teaches no individual studies or cases, use an empty array. New workspaces enable these checks. Existing workspaces can enable them with `researchReview` in `intake.json`.

Install the engine dependencies in the workspace. List one entry per chapter in `free-drawing-chapters.json` with its `story`, `plan`, `artwork`, `motion` and `reviewLog` filenames. Number chapters from 1. Keep `story.json` as the project index with an empty `chapters` array so the authored chapter manifest supplies the chapters.

- The chapter file holds the title, `openingCaptions`, scenes with verbatim cues, and source references. Define field terms in `terms.json` with their first-use cue and definition.
- The Markdown plan and artwork each contain one fenced `~~~json` block. The plan holds each part's title, structure, cue IDs and sources. Include a title card first and a recap last. Set the recap's `recapOf` to the zero-based indices of the teaching pages whose illustrations and labels you reuse. The artwork holds part groups, beginning with `null` for the opening card, followed by groups using the named drawing parts.
- The motion file assigns groups to cues and binds connector endpoints. `pointing.json` and `box-roles.json` are keyed by chapter number. Add pointing only for an existing word and give its exact spoken phrase.
- Declare genuinely ordered groups in the motion file's `series`, with their part index, axis and item order. The video check confirms the reviewed number of declarations for the current workspace.
- Use `preferredLabels` in `terms.json` to map existing alternate spellings to a preferred form. In the plan, declare `arrowLabels` with stroke IDs and an `above`, `below` or `shared` placement. Use `illustrationPeers` for matching picture and label pairs and `distinctArrivals` for paths whose arrowheads must read separately at the same destination.
- Record each stage in `review-log/chN.md`. At the script stage, review whether each result follows from an explained reason. At composition, check the recap and what earlier artwork it reuses. At stills, record the independent and first-viewer reviews, including the artwork hashes for each first glance.

Run `node render-explainer-stills.mjs <workspace>` to generate the stills and one `review/index.html`. Run it again with `--check` after reviews. That command compares the actual illustrations and transcript with the reviewed files. Share this page before proceeding.

## After the owner approves the stills

Record `decision: "approved"`, the still-review `round`, explicit approval `evidence` and the SHA-256 `reviewSha256` of `review/chN-free-drawing.html` in the chapter's `approved.json` entry. Keep the reviewed narration revision and the hashes of the exact displayed page and stills with the decision.

From the plugin directory run `node render-explainer.mjs <workspace> <chapter-number> <voice> voice` for each local reference voice. Fix ambiguous readings in the pronunciation table, including how a literal domain name is spoken. Keep the approved caption spelling. Declare the final reading cue and its essential words in the motion file's `readingTargets`. Run the same command ending in `proof` and review the motion and camera plans. Once stage 4 passes, run it ending in `video` for both voices and then `check` to validate each decoded video against its own workspace. Complete the independent and first-viewer video review.
