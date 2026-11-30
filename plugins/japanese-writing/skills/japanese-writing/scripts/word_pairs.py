# /// script
# requires-python = ">=3.10"
# dependencies = [
#     "sudachipy>=0.6.8",
#     "sudachidict-core>=20240409",
# ]
# ///
"""人が書いた日本語の技術文書から、名詞と助詞と動詞の組を数える。

`pairs`は渡されたfileの組を標準出力へ返す。
`build`は版とライセンスを記録したsource一覧を読み、通常の文書とMDNの数を別々の番号付きTSVへ決定的に書く。
`verbs`は名詞と組み合わせる助詞と動詞を、文書の種類に応じた重みの降順で表示する。
各TSVはcommentとheaderを含むUTF-8のbyte数で分ける。
文化庁の「公用文作成の考え方（建議）」はPDFで配られるため、`pdftotext -enc UTF-8`で文字にしたfileを`--file koyobun=PATH`で渡す。
"""

from __future__ import annotations

import argparse
import ast
import csv
import re
import subprocess
import sys
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable, Iterator

from textcore import get_tokenizer


JAPANESE = re.compile(r"[ぁ-んァ-ヶー一-龠々〆ヵヶ]")
SENTENCE_END = re.compile(r"[。！？!?\r\n]+")
HTML_COMMENT = re.compile(r"<!--.*?-->", re.DOTALL)
TAG = re.compile(r"</?[A-Za-z][A-Za-z0-9:_-]*(?:\s[^<>]*?)?/?>", re.DOTALL)
INLINE_CODE = re.compile(r"``(?:[^`\n]|`(?!`))+``|`[^`\n]+`")
ADDRESS = re.compile(r"https?://[^\s<>]+")
FENCE = re.compile(r"^\s*(`{3,}|~{3,})")
CASE_PARTICLES = {"が", "を", "に", "で", "と", "へ", "から", "より", "まで"}
TABLE_HEADER = "noun\tparticle\tverb\twritten\ttranslated\n"
MDN_TABLE_HEADER = "noun\tparticle\tverb\tcount\n"
TABLE_COMMENTS = (
    "# Counts of noun, particle, and verb pairs from human-written Japanese technical documents.\n"
    "# Sources, licenses, and versions: references/word-pairs-sources.tsv. No text of a source is included.\n"
)
MDN_TABLE_COMMENTS = (
    "# Counts of noun, particle, and verb pairs from MDN Web Docs (Japanese), by Mozilla Contributors.\n"
    "# These counts are licensed under CC BY-SA 2.5, as is the text they were made from. No text of MDN is included.\n"
)
SOURCE_FIELDS = ["name", "kind", "fetch", "version", "license", "paths"]


class SourceError(Exception):
    """sourceを読めない時に、その名前と理由を一行で返すための例外。"""


class VerbTableError(Exception):
    """動詞を引く表を読めない時に、理由を一行で返すための例外。"""


@dataclass(frozen=True)
class Source:
    """版とライセンスを固定した、一つの数え上げ元。"""

    name: str
    kind: str
    fetch: str
    version: str
    license: str
    paths: tuple[str, ...]


def is_noun(morpheme: Any) -> bool:
    """数詞と代名詞を除く名詞なら真を返す。"""
    pos = morpheme.part_of_speech()
    return pos[0] == "名詞" and "数詞" not in pos and "代名詞" not in pos


def is_case_particle(morpheme: Any) -> bool:
    """対象にする格助詞なら真を返す。"""
    pos = morpheme.part_of_speech()
    return pos[0] == "助詞" and pos[1] == "格助詞" and morpheme.dictionary_form() in CASE_PARTICLES


def is_sahen_noun(morpheme: Any) -> bool:
    """動詞の直前で一語にまとめるサ変可能名詞なら真を返す。"""
    pos = morpheme.part_of_speech()
    return pos[0] == "名詞" and "サ変可能" in pos


def verb_after(morphemes: list[Any], start: int) -> str | None:
    """start以後で最初の動詞を、サ変可能名詞と`する`をまとめて返す。"""
    for index in range(start, len(morphemes)):
        morpheme = morphemes[index]
        if is_sahen_noun(morpheme) and index + 1 < len(morphemes):
            following = morphemes[index + 1]
            if following.part_of_speech()[0] == "動詞" and following.dictionary_form() == "する":
                return f"{morpheme.dictionary_form()}する"
        if morpheme.part_of_speech()[0] == "動詞":
            return morpheme.dictionary_form()
    return None


def count_pairs(text: str) -> Counter[tuple[str, str, str]]:
    """文ごとに名詞、直後の格助詞、続く最初の動詞を数える。"""
    from sudachipy import SplitMode

    counts: Counter[tuple[str, str, str]] = Counter()
    tokenizer = get_tokenizer()
    for sentence in SENTENCE_END.split(text):
        if not JAPANESE.search(sentence):
            continue
        morphemes = list(tokenizer.tokenize(sentence, SplitMode.C))
        for index in range(len(morphemes) - 1):
            noun = morphemes[index]
            particle = morphemes[index + 1]
            if not is_noun(noun) or not is_case_particle(particle):
                continue
            verb = verb_after(morphemes, index + 2)
            noun_form = noun.dictionary_form()
            particle_form = particle.dictionary_form()
            if verb and all(JAPANESE.search(field) for field in (noun_form, particle_form, verb)):
                counts[(noun_form, particle_form, verb)] += 1
    return counts


def po_strings(text: str) -> Iterator[str]:
    """POの`msgstr`ごとに、続く引用行をつなげた文字列を返す。"""
    collecting = False
    parts: list[str] = []
    for line in text.splitlines():
        stripped = line.strip()
        match = re.match(r'^msgstr(?:\[\d+\])?\s+(".*")\s*$', stripped)
        if match:
            if collecting:
                yield "".join(parts)
            collecting = True
            parts = []
            try:
                parts.append(ast.literal_eval(match.group(1)))
            except (SyntaxError, ValueError):
                continue
            continue
        if collecting and stripped.startswith('"') and stripped.endswith('"'):
            try:
                parts.append(ast.literal_eval(stripped))
            except (SyntaxError, ValueError):
                continue
            continue
        if collecting:
            yield "".join(parts)
        collecting = False
        parts = []
    if collecting:
        yield "".join(parts)


def without_fenced_code(text: str) -> str:
    """Markdownのfenced code blockを行ごと取り除く。"""
    kept: list[str] = []
    fence_character = ""
    fence_length = 0
    for line in text.splitlines():
        match = FENCE.match(line)
        if not fence_character:
            if match:
                fence_character = match.group(1)[0]
                fence_length = len(match.group(1))
            else:
                kept.append(line)
            continue
        if match and match.group(1)[0] == fence_character and len(match.group(1)) >= fence_length:
            fence_character = ""
            fence_length = 0
    return "\n".join(kept)


def clean_text(text: str, suffix: str) -> str:
    """code等を落とし、通常文書の折返し行をつないで数える文だけ返す。"""
    is_po = suffix.lower() == ".po"
    if is_po:
        text = "\n".join(po_strings(text))
    text = HTML_COMMENT.sub(" ", text)
    text = without_fenced_code(text)
    text = TAG.sub(" ", text)
    text = INLINE_CODE.sub(" ", text)
    text = ADDRESS.sub(" ", text)
    lines = text.splitlines()
    if not is_po:
        joined: list[str] = []
        for line in lines:
            previous = joined[-1].rstrip() if joined else ""
            following = line.lstrip()
            if (
                previous
                and following
                and JAPANESE.fullmatch(previous[-1])
                and JAPANESE.fullmatch(following[0])
            ):
                joined[-1] = previous + following
            else:
                joined.append(line)
        lines = joined
    return "\n".join(line for line in lines if JAPANESE.search(line))


def read_document(path: Path) -> str:
    """一つの文書をUTF-8で読み、数える部分だけを返す。"""
    try:
        return clean_text(path.read_text(encoding="utf-8"), path.suffix)
    except (OSError, UnicodeError) as exc:
        raise SourceError(str(exc)) from exc


def read_sources(path: Path) -> list[Source]:
    """source一覧を読み、列と各行の必須値を確かめる。"""
    try:
        with path.open(encoding="utf-8", newline="") as handle:
            reader = csv.DictReader(handle, delimiter="\t")
            if reader.fieldnames != SOURCE_FIELDS:
                raise SourceError("source一覧の列名が違う")
            sources = []
            for row in reader:
                name = row.get("name", "")
                if not name or row.get("kind") not in {"written", "translated", "mdn"}:
                    raise SourceError(name or str(path))
                if any(not row.get(field) for field in SOURCE_FIELDS):
                    raise SourceError(name)
                sources.append(
                    Source(
                        name=name,
                        kind=row["kind"],
                        fetch=row["fetch"],
                        version=row["version"],
                        license=row["license"],
                        paths=tuple(pattern.strip() for pattern in row["paths"].split(",") if pattern.strip()),
                    )
                )
    except (OSError, UnicodeError, csv.Error) as exc:
        raise SourceError(f"{path}: {exc}") from exc
    return sources


def run_quiet(command: list[str]) -> None:
    """取得用の命令を走らせ、失敗時の詳細をsource単位の一行へ畳む。"""
    subprocess.run(command, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def checkout_repository(source: Source, cache: Path) -> Path:
    """repositoryをcacheへ置き、指定したcommitとpathsだけをcheckoutする。"""
    owner, separator, repository = source.fetch.partition("/")
    if not separator or not owner or not repository:
        raise SourceError("repository名が違う")
    destination = cache / f"{owner}__{repository}"
    try:
        if destination.is_dir():
            result = subprocess.run(
                ["git", "-C", str(destination), "rev-parse", "HEAD"],
                check=False,
                capture_output=True,
                text=True,
            )
            if result.returncode == 0 and result.stdout.strip() == source.version:
                return destination
        else:
            destination.parent.mkdir(parents=True, exist_ok=True)
            run_quiet(
                [
                    "gh",
                    "repo",
                    "clone",
                    source.fetch,
                    str(destination),
                    "--",
                    "--depth",
                    "1",
                    "--filter=blob:none",
                    "--no-checkout",
                ]
            )
        run_quiet(["git", "-C", str(destination), "fetch", "--depth", "1", "origin", source.version])
        run_quiet(
            ["git", "-C", str(destination), "sparse-checkout", "set", "--no-cone", *source.paths]
        )
        run_quiet(["git", "-C", str(destination), "checkout", source.version])
    except (OSError, subprocess.SubprocessError) as exc:
        raise SourceError(str(exc)) from exc
    return destination


def file_argument(value: str) -> tuple[str, Path]:
    """`NAME=PATH`を一組にし、違う形は引数の誤りとして返す。"""
    name, separator, path = value.partition("=")
    if not separator or not name or not path:
        raise argparse.ArgumentTypeError("--file must be NAME=PATH")
    return name, Path(path)


def positive_integer(value: str) -> int:
    """一以上の整数だけを引数として受け取る。"""
    try:
        number = int(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("must be an integer") from exc
    if number < 1:
        raise argparse.ArgumentTypeError("must be at least 1")
    return number


def source_root(source: Source, cache: Path, files: dict[str, Path]) -> Path:
    """取得方法に応じて、sourceのrootか単独fileを返す。"""
    if source.fetch.startswith("dir:"):
        root = Path(source.fetch.removeprefix("dir:"))
    elif source.fetch.startswith("file:"):
        name = source.fetch.removeprefix("file:")
        if name not in files:
            raise SourceError(f"--file {name}=PATHが無い")
        root = files[name]
    else:
        root = checkout_repository(source, cache)
    if not root.exists():
        raise SourceError(f"{root}が無い")
    return root


def source_documents(root: Path, patterns: tuple[str, ...]) -> list[Path]:
    """sourceのpatternに一致するfileをcode point順で返す。"""
    if root.is_file():
        return [root] if patterns == (".",) else []
    documents: set[Path] = set()
    for pattern in patterns:
        if pattern == ".":
            documents.update(path for path in root.rglob("*") if path.is_file())
        else:
            documents.update(path for path in root.glob(pattern) if path.is_file())
    return sorted(documents, key=lambda path: path.relative_to(root).as_posix())


def count_source(source: Source, cache: Path, files: dict[str, Path]) -> Counter[tuple[str, str, str]]:
    """一つのsourceに含まれる全fileの組を合計する。"""
    try:
        root = source_root(source, cache, files)
        documents = source_documents(root, source.paths)
        if not documents:
            raise SourceError("pathsに一致するfileが無い")
        counts: Counter[tuple[str, str, str]] = Counter()
        for document in documents:
            counts.update(count_pairs(read_document(document)))
        return counts
    except SourceError as exc:
        raise SourceError(f"{source.name}: {exc}") from exc


def write_tables(
    out: Path,
    general: dict[tuple[str, str, str], list[int]],
    mdn: Counter[tuple[str, str, str]],
    min_count: int,
    max_bytes: int,
) -> None:
    """一般文書とMDNを混ぜず、組のcode point順で番号付きの表へ書く。"""
    general_rows = []
    for pair in sorted(general):
        written, translated = general[pair]
        if written + translated >= min_count:
            general_rows.append("\t".join((*pair, str(written), str(translated))) + "\n")
    mdn_rows = [
        "\t".join((*pair, str(mdn[pair]))) + "\n"
        for pair in sorted(mdn)
        if mdn[pair] >= min_count
    ]
    tables = (
        ("word-pairs", TABLE_COMMENTS, TABLE_HEADER, general_rows),
        ("word-pairs-mdn", MDN_TABLE_COMMENTS, MDN_TABLE_HEADER, mdn_rows),
    )
    for name, _, _, _ in tables:
        directory = out / name
        directory.mkdir(parents=True, exist_ok=True)
        for path in directory.glob("[0-9][0-9]*.tsv"):
            if path.is_file():
                path.unlink()
    for name, comments, header, rows in tables:
        write_numbered_table(out / name, name, comments, header, rows, max_bytes)


def write_numbered_table(
    directory: Path,
    name: str,
    comments: str,
    header: str,
    rows: list[str],
    max_bytes: int,
) -> None:
    """一つの表をUTF-8のbyte上限で分け、同じ前置きを持つ番号付きfileへ書く。"""
    prefix = (comments + header).encode("utf-8")
    if len(prefix) > max_bytes:
        raise SourceError(f"{name}: commentとheaderが--max-bytes内に収まらない")
    chunks: list[list[bytes]] = [[]]
    size = len(prefix)
    for row in rows:
        encoded = row.encode("utf-8")
        if len(prefix) + len(encoded) > max_bytes:
            raise SourceError(f"{name}: 一行が--max-bytes内に収まらない")
        if chunks[-1] and size + len(encoded) > max_bytes:
            chunks.append([])
            size = len(prefix)
        chunks[-1].append(encoded)
        size += len(encoded)
    width = max(2, len(str(len(chunks))))
    for number, chunk in enumerate(chunks, 1):
        path = directory / f"{number:0{width}}.tsv"
        path.write_bytes(prefix + b"".join(chunk))


def pairs_command(paths: Iterable[Path]) -> int:
    """渡されたfileの組を回数の降順、三つの欄の順で表示する。"""
    counts: Counter[tuple[str, str, str]] = Counter()
    for path in paths:
        try:
            counts.update(count_pairs(read_document(path)))
        except SourceError as exc:
            print(f"word_pairs: {path}: {exc}", file=sys.stderr)
            return 1
    for pair, count in sorted(counts.items(), key=lambda item: (-item[1], *item[0])):
        print(*pair, count, sep="\t")
    return 0


def add_verb_weights(
    path: Path,
    noun: str,
    weights: Counter[tuple[str, str]],
    mdn: bool,
) -> None:
    """一つの表を読み、指定した名詞の助詞と動詞の重みを足す。"""
    try:
        with path.open(encoding="utf-8") as table:
            for number, line in enumerate(table, 1):
                line = line.rstrip("\n")
                if not line or line.startswith("#") or line.startswith("noun\t"):
                    continue
                fields = line.split("\t")
                width = 4 if mdn else 5
                if len(fields) != width:
                    raise VerbTableError(f"{path}:{number}: 列の数が違う")
                if fields[0] != noun:
                    continue
                try:
                    weight = int(fields[3]) if mdn else 10 * int(fields[3]) + int(fields[4])
                except ValueError as exc:
                    raise VerbTableError(f"{path}:{number}: 数が整数ではない") from exc
                weights[(fields[1], fields[2])] += weight
    except (OSError, UnicodeError) as exc:
        raise VerbTableError(f"{path}: {exc}") from exc


def verbs_command(tables: Path, noun: str) -> int:
    """名詞に合う助詞と動詞を、重みの降順で表示する。"""
    general = sorted((tables / "word-pairs").glob("*.tsv"))
    if not general:
        print(f"word_pairs: {tables / 'word-pairs'}にTSVが無い", file=sys.stderr)
        return 1
    weights: Counter[tuple[str, str]] = Counter()
    try:
        for path in general:
            add_verb_weights(path, noun, weights, mdn=False)
        for path in sorted((tables / "word-pairs-mdn").glob("*.tsv")):
            add_verb_weights(path, noun, weights, mdn=True)
    except VerbTableError as exc:
        print(f"word_pairs: {exc}", file=sys.stderr)
        return 1
    for (particle, verb), weight in sorted(
        weights.items(), key=lambda item: (-item[1], item[0][0], item[0][1])
    ):
        print(particle, verb, weight, sep="\t")
    return 0


def build_command(args: argparse.Namespace) -> int:
    """source一覧から一般文書とMDNの表を作る。"""
    try:
        files = dict(args.file)
        sources = read_sources(args.sources)
        general: dict[tuple[str, str, str], list[int]] = {}
        mdn: Counter[tuple[str, str, str]] = Counter()
        for source in sources:
            counts = count_source(source, args.cache, files)
            if source.kind == "mdn":
                mdn.update(counts)
                continue
            column = 0 if source.kind == "written" else 1
            for pair, count in counts.items():
                general.setdefault(pair, [0, 0])[column] += count
        write_tables(args.out, general, mdn, args.min_count, args.max_bytes)
    except (SourceError, ValueError) as exc:
        print(f"word_pairs: {exc}", file=sys.stderr)
        return 1
    return 0


def parser() -> argparse.ArgumentParser:
    """三つのsubcommandの引数を定義する。"""
    argument_parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    subcommands = argument_parser.add_subparsers(dest="command", required=True)
    pairs = subcommands.add_parser("pairs")
    pairs.add_argument("files", nargs="+", type=Path)
    build = subcommands.add_parser("build")
    build.add_argument("--sources", required=True, type=Path)
    build.add_argument("--cache", required=True, type=Path)
    build.add_argument("--out", required=True, type=Path)
    build.add_argument("--file", action="append", default=[], type=file_argument)
    build.add_argument("--min-count", type=positive_integer, default=2)
    build.add_argument("--max-bytes", type=positive_integer, default=262144)
    verbs = subcommands.add_parser("verbs")
    verbs.add_argument(
        "--tables",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "references",
    )
    verbs.add_argument("noun")
    return argument_parser


def main() -> int:
    """引数を読み、選ばれたsubcommandを実行する。"""
    args = parser().parse_args()
    if args.command == "pairs":
        return pairs_command(args.files)
    if args.command == "build":
        return build_command(args)
    return verbs_command(args.tables, args.noun)


if __name__ == "__main__":
    raise SystemExit(main())
