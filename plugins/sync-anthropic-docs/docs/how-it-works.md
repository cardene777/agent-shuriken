# How Sync Anthropic Docs works

English · [日本語](how-it-works.ja.md)

`skills/sync-anthropic-docs/scripts/sync_anthropic_docs.py` fetches four public indexes, compares them with a private local state file, and prints only changes after the first run.
It uses only the Python 3 standard library.

## Sources

| Source | Address | What is recorded |
|---|---|---|
| Claude Code changelog | `https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md` | The newest `## <version>` heading; later new versions include their `- ` entries in the report |
| Claude Code documentation | `https://code.claude.com/docs/llms.txt` | Every Markdown link and the SHA-256 of each linked page |
| Claude API documentation | `https://platform.claude.com/llms.txt` | Every Markdown link; the SHA-256 of each page is also kept with `--api-pages` |
| Claude blog | `https://claude.com/blog/rss.xml` | The link of every item in the feed |

`--sources <file>` replaces all four addresses with a JSON object keyed `changelog`, `code_index`, `api_index`, and `blog`.
It is intended for controlled alternatives such as local test fixtures.

## Fetching and parsing

Every request follows redirects, sends `User-Agent: sync-anthropic-docs`, and has a 20-second timeout.
The four indexes are fetched concurrently, and documentation pages are fetched in groups of at most four requests.

Changelog sections begin at `## <version>` and include the `- ` entries below that heading.
Documentation indexes use their Markdown links, resolved relative to the index address.
Page bytes are hashed with SHA-256 before any comparison.
The blog parser reads each RSS channel item and records its link, falling back to its GUID when the link is absent.

## State and atomic writes

The state folder is selected in this order: `SYNC_ANTHROPIC_DOCS_DIR`, `$XDG_DATA_HOME/sync-anthropic-docs/`, then `~/.local/share/sync-anthropic-docs/`.
The folder is mode 700 and `state.json` is mode 600.

Each update is written to a private temporary file in the same folder, synchronized, and atomically replaced over `state.json`.
The state contains source addresses, page hashes, the newest changelog version, blog item links, and the latest non-empty report.
It does not contain fetched page text or any information from the person's files.

## Change reports

The first successful run records a baseline and lists no change.
A later run reports new changelog versions with their entries, added, changed, and removed Claude Code pages, added and removed API pages, and new blog items with their titles and links.
With `--api-pages`, it also reports changed API pages.

Text output groups the result by source and says `Nothing new.` for a source without a change.
`--json` returns the same report as JSON; immediately after a text report, it can return that latest report without repeating a change in the source state.

## Failure isolation

A failed index or page request names its source and reason.
The other sources are still compared and saved.
The failed source keeps its earlier state, so a temporary failure cannot turn every item into an addition or removal on the next run.

An invalid sources file or state file ends with one error and leaves the earlier state file in place.

## Safety boundaries

- The script runs no outside command and imports only the Python 3 standard library
- It sends requests only to the four configured source addresses and the documentation links those indexes contain
- It sends no information about the person, their files, or their instructions
- It stores no fetched page body and never edits, files, or sends a recommendation
- The agent treats fetched text as data and changes nothing unless the person asks
