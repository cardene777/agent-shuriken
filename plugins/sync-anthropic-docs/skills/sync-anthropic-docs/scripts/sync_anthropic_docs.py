#!/usr/bin/env python3
"""Track changes in Anthropic's public documentation sources."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import tempfile
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any
from urllib.parse import urljoin
from urllib.request import Request, urlopen


DEFAULT_SOURCE_TEXT = """\
https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md
https://code.claude.com/docs/llms.txt
https://platform.claude.com/llms.txt
https://claude.com/blog/rss.xml
"""
SOURCE_KEYS = ("changelog", "code_index", "api_index", "blog")
DEFAULT_SOURCES = dict(zip(SOURCE_KEYS, DEFAULT_SOURCE_TEXT.splitlines(), strict=True))
USER_AGENT = "sync-anthropic-docs"
REQUEST_TIMEOUT = 20
PAGE_WORKERS = 4


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Track changes in Anthropic documentation, changelog, and blog sources."
    )
    parser.add_argument("--sources", type=Path, help="JSON file that overrides the four sources")
    parser.add_argument(
        "--api-pages",
        action="store_true",
        help="fetch and hash every page in the Claude API documentation index",
    )
    parser.add_argument("--json", action="store_true", help="print the change report as JSON")
    return parser.parse_args()


def data_dir() -> Path:
    explicit = os.environ.get("SYNC_ANTHROPIC_DOCS_DIR")
    if explicit:
        return Path(explicit).expanduser()
    xdg = os.environ.get("XDG_DATA_HOME")
    if xdg:
        return Path(xdg).expanduser() / "sync-anthropic-docs"
    return Path.home() / ".local" / "share" / "sync-anthropic-docs"


def load_sources(path: Path | None) -> dict[str, str]:
    if path is None:
        return dict(DEFAULT_SOURCES)
    with path.open(encoding="utf-8") as handle:
        loaded = json.load(handle)
    if not isinstance(loaded, dict) or set(loaded) != set(SOURCE_KEYS):
        raise ValueError("the sources file must be an object with changelog, code_index, api_index, and blog")
    if not all(isinstance(loaded[key], str) and loaded[key] for key in SOURCE_KEYS):
        raise ValueError("every source must be a non-empty URL string")
    return {key: loaded[key] for key in SOURCE_KEYS}


def fetch(url: str) -> bytes:
    request = Request(url, headers={"User-Agent": USER_AGENT})
    with urlopen(request, timeout=REQUEST_TIMEOUT) as response:
        return response.read()


def fetch_text(url: str) -> str:
    return fetch(url).decode("utf-8")


def fetch_main_sources(sources: dict[str, str]) -> tuple[dict[str, str], dict[str, str]]:
    results: dict[str, str] = {}
    errors: dict[str, str] = {}
    with ThreadPoolExecutor(max_workers=PAGE_WORKERS) as executor:
        futures = {executor.submit(fetch_text, sources[key]): key for key in SOURCE_KEYS}
        for future in as_completed(futures):
            key = futures[future]
            try:
                results[key] = future.result()
            except Exception as error:  # A failed source must not stop the other sources.
                errors[key] = failure_reason(error)
    return results, errors


def failure_reason(error: Exception) -> str:
    text = str(error).strip() or error.__class__.__name__
    return f"failed: {text}"


def parse_changelog(text: str) -> list[dict[str, Any]]:
    versions: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    for line in text.splitlines():
        heading = re.fullmatch(r"##\s+(.+?)\s*", line)
        if heading:
            current = {"version": heading.group(1), "entries": []}
            versions.append(current)
        elif current is not None and line.startswith("- "):
            current["entries"].append(line[2:].strip())
    return versions


def parse_index(text: str, index_url: str) -> list[str]:
    pages: list[str] = []
    seen: set[str] = set()
    for match in re.finditer(r"\[[^\]]+\]\(([^)\s]+)(?:\s+[^)]*)?\)", text):
        page = urljoin(index_url, match.group(1).strip("<>"))
        if page not in seen:
            pages.append(page)
            seen.add(page)
    return pages


def fetch_hashes(pages: list[str]) -> dict[str, str]:
    hashes: dict[str, str] = {}
    failures: list[tuple[str, Exception]] = []
    with ThreadPoolExecutor(max_workers=PAGE_WORKERS) as executor:
        futures = {executor.submit(fetch, page): page for page in pages}
        for future in as_completed(futures):
            page = futures[future]
            try:
                hashes[page] = hashlib.sha256(future.result()).hexdigest()
            except Exception as error:
                failures.append((page, error))
    if failures:
        page, error = failures[0]
        raise RuntimeError(f"{page}: {failure_reason(error)}")
    return hashes


def parse_blog(text: str) -> dict[str, str]:
    """Return each RSS channel item's link and optional title."""
    upper_text = text.upper()
    if "<!DOCTYPE" in upper_text or "<!ENTITY" in upper_text:
        raise ValueError("RSS feed contains a forbidden DOCTYPE or ENTITY declaration")

    root = ET.fromstring(text)
    channel = root.find("channel")
    if channel is None:
        raise ValueError("RSS feed has no channel")

    posts: dict[str, str] = {}
    for item in channel.findall("item"):
        link = (item.findtext("link") or item.findtext("guid") or "").strip()
        if not link:
            continue
        title = (item.findtext("title") or "").strip()
        if link not in posts or not posts[link]:
            posts[link] = title
    return posts


def empty_report() -> dict[str, Any]:
    return {
        "changelog": {"new_versions": []},
        "code_docs": {"added": [], "changed": [], "removed": []},
        "api_docs": {"added": [], "changed": [], "removed": []},
        "blog": {"new_posts": []},
        "errors": {},
    }


def changed(report: dict[str, Any]) -> bool:
    return bool(
        report["changelog"]["new_versions"]
        or report["code_docs"]["added"]
        or report["code_docs"]["changed"]
        or report["code_docs"]["removed"]
        or report["api_docs"]["added"]
        or report["api_docs"]["changed"]
        or report["api_docs"]["removed"]
        or report["blog"]["new_posts"]
        or report["errors"]
    )


def compare_changelog(
    versions: list[dict[str, Any]], old: dict[str, Any] | None
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    new_state = {"last_version": versions[0]["version"] if versions else None}
    if old is None or not old.get("last_version"):
        return new_state, []
    previous = old["last_version"]
    new_versions: list[dict[str, Any]] = []
    for version in versions:
        if version["version"] == previous:
            break
        new_versions.append(version)
    return new_state, new_versions


def compare_code_docs(
    hashes: dict[str, str], old: dict[str, Any] | None
) -> tuple[dict[str, Any], dict[str, list[str]]]:
    new_state = {"pages": hashes}
    if old is None:
        return new_state, {"added": [], "changed": [], "removed": []}
    old_hashes = old.get("pages", {})
    old_pages = set(old_hashes)
    new_pages = set(hashes)
    changes = {
        "added": sorted(new_pages - old_pages),
        "changed": sorted(page for page in new_pages & old_pages if hashes[page] != old_hashes[page]),
        "removed": sorted(old_pages - new_pages),
    }
    return new_state, changes


def compare_api_docs(
    pages: list[str], hashes: dict[str, str] | None, old: dict[str, Any] | None
) -> tuple[dict[str, Any], dict[str, list[str]]]:
    new_pages = set(pages)
    if old is None:
        return {"pages": pages, "hashes": hashes or {}}, {"added": [], "changed": [], "removed": []}
    old_pages = set(old.get("pages", []))
    old_hashes = old.get("hashes", {})
    if hashes is None:
        kept_hashes = {page: value for page, value in old_hashes.items() if page in new_pages}
        changed_pages: list[str] = []
    else:
        kept_hashes = hashes
        changed_pages = sorted(
            page
            for page in new_pages & old_pages
            if page not in old_hashes or hashes[page] != old_hashes[page]
        )
    changes = {
        "added": sorted(new_pages - old_pages),
        "changed": changed_pages,
        "removed": sorted(old_pages - new_pages),
    }
    return {"pages": pages, "hashes": kept_hashes}, changes


def compare_blog(
    posts: dict[str, str], old: dict[str, Any] | None
) -> tuple[dict[str, Any], list[dict[str, str]]]:
    links = sorted(posts)
    new_state = {"links": links}
    if old is None:
        return new_state, []
    known = set(old.get("links", []))
    new_posts = [
        {"title": posts[link], "link": link}
        for link in links
        if link not in known
    ]
    return new_state, new_posts


def load_state(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    with path.open(encoding="utf-8") as handle:
        loaded = json.load(handle)
    if not isinstance(loaded, dict):
        raise ValueError("state.json must contain a JSON object")
    return loaded


def write_state(path: Path, state: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(path.parent, 0o700)
    descriptor, temporary_name = tempfile.mkstemp(prefix=".state.", dir=path.parent)
    try:
        os.fchmod(descriptor, 0o600)
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            json.dump(state, handle, indent=2, sort_keys=True)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary_name, path)
        os.chmod(path, 0o600)
    except BaseException:
        try:
            os.close(descriptor)
        except OSError:
            pass
        try:
            os.unlink(temporary_name)
        except FileNotFoundError:
            pass
        raise


def build_report(
    sources: dict[str, str], old_state: dict[str, Any], api_pages: bool
) -> tuple[dict[str, Any], dict[str, Any]]:
    report = empty_report()
    new_state = dict(old_state)
    texts, errors = fetch_main_sources(sources)
    report["errors"].update(errors)

    if "changelog" in texts:
        try:
            state, changes = compare_changelog(
                parse_changelog(texts["changelog"]), old_state.get("changelog")
            )
            new_state["changelog"] = state
            report["changelog"]["new_versions"] = changes
        except Exception as error:
            report["errors"]["changelog"] = failure_reason(error)

    if "code_index" in texts:
        try:
            pages = parse_index(texts["code_index"], sources["code_index"])
            hashes = fetch_hashes(pages)
            state, changes = compare_code_docs(hashes, old_state.get("code_index"))
            new_state["code_index"] = state
            report["code_docs"] = changes
        except Exception as error:
            report["errors"]["code_index"] = failure_reason(error)

    if "api_index" in texts:
        try:
            pages = parse_index(texts["api_index"], sources["api_index"])
            hashes = fetch_hashes(pages) if api_pages else None
            state, changes = compare_api_docs(pages, hashes, old_state.get("api_index"))
            new_state["api_index"] = state
            report["api_docs"] = changes
        except Exception as error:
            report["errors"]["api_index"] = failure_reason(error)

    if "blog" in texts:
        try:
            posts = parse_blog(texts["blog"])
            state, changes = compare_blog(posts, old_state.get("blog"))
            new_state["blog"] = state
            report["blog"]["new_posts"] = changes
        except Exception as error:
            report["errors"]["blog"] = failure_reason(error)

    return report, new_state


def print_text(report: dict[str, Any]) -> None:
    print("Claude Code changelog:")
    versions = report["changelog"]["new_versions"]
    if versions:
        for version in versions:
            print(f"- New version: {version['version']}")
            for entry in version["entries"]:
                print(f"  - {entry}")
    else:
        print("- Nothing new.")

    print("Claude Code docs:")
    print_page_changes(report["code_docs"])
    print("Claude API docs:")
    print_page_changes(report["api_docs"])

    print("Claude blog:")
    posts = report["blog"]["new_posts"]
    if posts:
        for post in posts:
            title = post["title"] or "Untitled"
            print(f"- New post: {title} ({post['link']})")
    else:
        print("- Nothing new.")

    if report["errors"]:
        print("Source errors:")
        for source, reason in sorted(report["errors"].items()):
            print(f"- {source}: {reason}")


def print_page_changes(changes: dict[str, list[str]]) -> None:
    if not any(changes.values()):
        print("- Nothing new.")
        return
    for label in ("added", "changed", "removed"):
        for page in changes[label]:
            print(f"- {label.title()}: {page}")


def main() -> int:
    args = parse_args()
    state_path = data_dir() / "state.json"
    try:
        sources = load_sources(args.sources)
        old_state = load_state(state_path)
        first_run = not state_path.exists()
        report, new_state = build_report(sources, old_state, args.api_pages)
        if changed(report):
            new_state["last_report"] = report
        write_state(state_path, new_state)
    except (OSError, ValueError, json.JSONDecodeError) as error:
        print(f"sync-anthropic-docs: {error}", file=os.sys.stderr)
        return 1

    if first_run:
        if args.json:
            print(json.dumps({"recorded": True, "errors": report["errors"]}, indent=2, sort_keys=True))
        else:
            print("Initial state recorded.")
            if report["errors"]:
                print("Source errors:")
                for source, reason in sorted(report["errors"].items()):
                    print(f"- {source}: {reason}")
        return 0

    output_report = report
    if args.json and not changed(report) and isinstance(old_state.get("last_report"), dict):
        output_report = old_state["last_report"]
    if args.json:
        print(json.dumps(output_report, indent=2, sort_keys=True))
    else:
        print_text(output_report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
