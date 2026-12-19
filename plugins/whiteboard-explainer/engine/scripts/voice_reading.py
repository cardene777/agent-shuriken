"""Prepare Japanese narration and compare its kana readings."""

from dataclasses import dataclass
from functools import lru_cache
import json
import os
from pathlib import Path
import re
import unicodedata

from sudachipy import Dictionary, SplitMode

READINGS = Path(__file__).with_name("voice-readings.json")
KANJI = re.compile(r"[㐀-䶿一-龯々]")


@dataclass(frozen=True)
class Word:
    surface: str
    reading: str
    start: int = 0
    end: int = 0


@lru_cache
def dictionary():
    return Dictionary(dict="core")


@lru_cache
def tokenizer():
    return dictionary().tokenizer()


def katakana(text):
    return "".join(
        chr(ord(char) + 96) if "ぁ" <= char <= "ゖ" else char
        for char in unicodedata.normalize("NFKC", text)
    )


def punctuation(text):
    return all(
        char.isspace() or (unicodedata.category(char).startswith("P") and char != "ー")
        for char in text
    )


def kanji_number(digits):
    names = "〇一二三四五六七八九"
    return "".join(
        (names[int(digit)] if digit != "1" or place == 0 else "") + " 十百千"[place].strip()
        for place, digit in reversed(list(enumerate(reversed(digits)))) if digit != "0"
    )


def token_reading(token):
    surface = token.surface()
    reading = katakana(token.reading_form())
    if token.part_of_speech()[0] == "助詞":
        reading = {"は": "ワ", "へ": "エ", "を": "オ", "ては": "テワ", "では": "デワ"}.get(surface, reading)
    if not re.fullmatch(r"[ァ-ヺー]+", reading):
        raise ValueError(f"No kana reading for {surface!r}: {reading!r}")
    return Word(surface, reading, token.begin(), token.end())


def words(text):
    text = unicodedata.normalize("NFKC", text)
    text = re.sub(r"(?<![0-9])(?:[0-9]{2,4}(?=年)|[1-9](?=つ))", lambda match: kanji_number(match[0]), text)
    return [token_reading(token) for token in tokenizer().tokenize(text, SplitMode.C)
            if not punctuation(token.surface())]


def ends_in_verb_u(surface):
    if not surface.endswith("う"):
        return False
    tokens = tokenizer().tokenize(surface, SplitMode.C)
    return tokens[-1].part_of_speech()[0] == "動詞"


def load_readings(path=None):
    path = path if path is not None else Path(os.environ.get("WHITEBOARD_VOICE_READINGS") or READINGS)
    table = json.loads(path.read_text(encoding="utf-8"))
    if set(table) == {"avoid", "speak"}:
        # Existing projects used one table for both roles. Retain its expected readings.
        table = {"avoid": table["avoid"], "expected": table["speak"], "overrides": {}}
    if set(table) != {"avoid", "expected", "overrides"}:
        raise ValueError("Voice readings require avoid, expected and overrides maps")
    for section in ("avoid", "expected"):
        validate_entries(table[section], section)
    if not isinstance(table["overrides"], dict):
        raise ValueError("Invalid voice-readings.json overrides")
    for line, entries in table["overrides"].items():
        if not line.strip():
            raise ValueError("Reading overrides require the full narration line")
        validate_entries(entries, "overrides")
    return table


def validate_entries(entries, section):
    if not isinstance(entries, dict) or any(
        not key.strip() or not isinstance(value, str) or not value.strip()
        for key, value in entries.items()
    ):
        raise ValueError(f"Invalid voice-readings.json {section} entries")
    if section != "avoid" and any(not re.fullmatch(r"[ァ-ヺー]+", katakana(value)) for value in entries.values()):
        raise ValueError(f"Voice {section} entries must contain only kana")


@lru_cache(maxsize=1024)
def readings_for(surface, pos):
    kind, subtype, _, _, _, form = pos
    return sorted({
        normalize(item.reading_form()) for item in dictionary().lookup(surface)
        if (subtype == "固有名詞" or item.part_of_speech()[1] != "固有名詞")
        and (kind in {"接頭辞", "接尾辞"} or item.part_of_speech()[0] not in {"接頭辞", "接尾辞"})
        and (form == "*" or (item.part_of_speech()[0], item.part_of_speech()[5]) == (kind, form))
    })


def prepare(text, table):
    """Return the voice input and expected kana. Rules only match whole tokens."""
    tokens = list(tokenizer().tokenize(text, SplitMode.C))
    ends = {token.end(): index + 1 for index, token in enumerate(tokens)}
    entries = sorted(table["expected"], key=len, reverse=True)
    expected = []
    issues = [
        f"Avoid {key!r}; write {replacement!r}"
        for key, replacement in table["avoid"].items() for token in tokens
        if token.begin() + len(key) in ends and text.startswith(key, token.begin())
    ]
    index = 0
    while index < len(tokens):
        token = tokens[index]
        start = token.begin()
        surface = token.surface()
        match = next((key for key in entries if start + len(key) in ends and text.startswith(key, start)), None)
        if match:
            kana = table["expected"][match]
            expected.append(Word(match, "".join(item.reading for item in words(kana)), start, start + len(match)))
            index = ends[start + len(match)]
            continue
        if not punctuation(surface):
            pos = token.part_of_speech()
            alternatives = readings_for(surface, pos) if KANJI.search(surface) else []
            if len(alternatives) > 1 and surface not in table["avoid"]:
                issues.append(f"Ambiguous {surface!r} ({' / '.join(alternatives)}); add an expected entry")
            expected.append(token_reading(token))
        index += 1
    if issues:
        raise ValueError("; ".join(dict.fromkeys(issues)))
    return text, expected


# Compare equivalent spellings of long vowels, including engine-expanded kana.
VOWELS = {
    char: vowel
    for vowel, row in {
        "ア": "アァカガサザタダナハバパマヤャラワヮヵ",
        "イ": "イィキギシジチニヒビピミリヰ",
        "ウ": "ウゥクグスズツヌフブプムユュルヴ",
        "エ": "エェケゲセゼテデネヘベペメレヱヶ",
        "オ": "オォコゴソゾトドノホボポモヨョロヲ",
    }.items()
    for char in row
}


def normalize(reading, *, keep_ei=False):
    result = []
    previous = None
    for char in katakana(reading).translate(str.maketrans("ヅヂヲ", "ズジオ")):
        trailing_vowel = {"エ": None if keep_ei else "イ", "オ": "ウ"}.get(previous)
        if char == "ー" or (previous and char in {previous, trailing_vowel}):
            result.append("ー")
        else:
            result.append(char)
            previous = VOWELS.get(char)
    return "".join(result)


def engine_reading(query):
    reading = "".join(
        mora["text"]
        for phrase in query["accent_phrases"]
        for mora in phrase["moras"]
        if not punctuation(mora["text"])
    )
    reading = katakana(reading)
    if not re.fullmatch(r"[ァ-ヺー]*", reading):
        raise ValueError(f"Unexpected engine mora text: {reading!r}")
    return reading


def compare(text, actual_words):
    return compare_words(words(text), actual_words)


def compare_words(expected_words, actual_words):
    expected = normalize("".join(word.reading for word in expected_words))
    actual = normalize("".join(word.reading for word in actual_words))
    return expected != actual
