"""Prepare Japanese narration and compare its kana readings."""

from dataclasses import dataclass
from functools import lru_cache
import json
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
        reading = {"は": "ワ", "へ": "エ", "を": "オ"}.get(surface, reading)
    if not re.fullmatch(r"[ァ-ヺー]+", reading):
        raise ValueError(f"No kana reading for {surface!r}: {reading!r}")
    return Word(surface, reading)


def words(text):
    text = unicodedata.normalize("NFKC", text)
    text = re.sub(r"(?<![0-9])(?:[0-9]{2,4}(?=年)|[1-9](?=つ))", lambda match: kanji_number(match[0]), text)
    return [token_reading(token) for token in tokenizer().tokenize(text, SplitMode.C)
            if not punctuation(token.surface())]


def load_readings(path=READINGS):
    table = json.loads(path.read_text(encoding="utf-8"))
    if set(table) != {"avoid", "speak"}:
        raise ValueError("Voice readings require avoid and speak maps")
    for section, entries in table.items():
        if not isinstance(entries, dict) or any(not key.strip() or
                unicodedata.normalize("NFKC", key) != key or not isinstance(value, str) or not value.strip()
                for key, value in entries.items()):
            raise ValueError(f"Invalid voice-readings.json {section} entries")
    for key, value in table["speak"].items():
        if not re.fullmatch(r"[ァ-ヺー]+", katakana(value)):
            raise ValueError(f"{key!r}: speak entries must contain only kana")
    return table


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
    text = unicodedata.normalize("NFKC", text)
    tokens = list(tokenizer().tokenize(text, SplitMode.C))
    ends = {token.end(): index + 1 for index, token in enumerate(tokens)}
    entries = sorted(table["speak"], key=len, reverse=True)
    expected, parts = [], []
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
            kana = table["speak"][match]
            parts.append(kana)
            expected.append(Word(match, "".join(item.reading for item in words(kana))))
            index = ends[start + len(match)]
            continue
        if not punctuation(surface):
            pos = token.part_of_speech()
            alternatives = readings_for(surface, pos) if KANJI.search(surface) else []
            if len(alternatives) > 1 and surface not in table["avoid"]:
                issues.append(f"Ambiguous {surface!r} ({' / '.join(alternatives)}); add a speak entry")
            expected.append(token_reading(token))
        parts.append(surface)
        index += 1
    if issues:
        raise ValueError("; ".join(dict.fromkeys(issues)))
    speech = "".join(parts)
    return speech, expected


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


def normalize(reading):
    result = []
    previous = None
    for char in katakana(reading).translate(str.maketrans("ヅヂヲ", "ズジオ")):
        trailing_vowel = {"エ": "イ", "オ": "ウ"}.get(previous)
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
    if not expected_words:
        raise ValueError("Narration has no readings to check")
    expected_raw = "".join(word.reading for word in expected_words)
    actual_raw = "".join(word.reading for word in actual_words)
    expected, actual = normalize(expected_raw), normalize(actual_raw)
    if expected == actual:
        return []

    # Align the whole readings so an omitted mora cannot offset every later word.
    costs = [list(range(len(actual) + 1))]
    for i, char in enumerate(expected, 1):
        row = [i]
        for j, observed in enumerate(actual, 1):
            row.append(min(
                costs[i - 1][j - 1] + (char != observed),
                costs[i - 1][j] + 1,
                row[j - 1] + 1,
            ))
        costs.append(row)

    word_at = [
        index for index, word in enumerate(expected_words) for _ in word.reading
    ]
    spans = [[] for _ in expected_words]
    changed = set()
    i, j = len(expected), len(actual)
    while i or j:
        index = word_at[max(i - 1, 0)]
        if i and j and costs[i][j] == costs[i - 1][j - 1] + (expected[i - 1] != actual[j - 1]):
            spans[index].append(actual_raw[j - 1])
            if expected[i - 1] != actual[j - 1]:
                changed.add(index)
            i -= 1
            j -= 1
        elif i and costs[i][j] == costs[i - 1][j] + 1:
            changed.add(index)
            i -= 1
        else:
            changed.add(index)
            spans[index].append(actual_raw[j - 1])
            j -= 1
    return [
        {"word": expected_words[index].surface, "expected": expected_words[index].reading,
         "actual": "".join(reversed(spans[index]))}
        for index in sorted(changed)
        if expected_words[index].reading != "".join(reversed(spans[index]))
    ]


def check_transcript(text, transcript):
    return compare(text, words(transcript))
