"""Compare Japanese narration against AivisSpeech moras or an ASR transcript."""

from dataclasses import dataclass
from functools import lru_cache
import re
import unicodedata

from sudachipy import Dictionary, SplitMode


@dataclass(frozen=True)
class Word:
    surface: str
    reading: str


@lru_cache
def tokenizer():
    return Dictionary(dict="core").tokenizer()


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


def words(text):
    result = []
    text = unicodedata.normalize("NFKC", text)
    text = re.sub(r"(?<![0-9])(?:[0-9]{2,4}(?=年)|[1-9](?=つ))", lambda match: kanji_number(match[0]), text)
    for token in tokenizer().tokenize(text, SplitMode.C):
        surface = token.surface()
        if punctuation(surface):
            continue
        reading = katakana(token.reading_form())
        if token.part_of_speech()[0] == "助詞":
            reading = {"は": "ワ", "へ": "エ", "を": "オ"}.get(surface, reading)
        if not re.fullmatch(r"[ァ-ヺー]+", reading):
            raise ValueError(f"No kana reading for {surface!r}: {reading!r}")
        result.append(Word(surface, reading))
    return result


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
    for char in katakana(reading).translate(str.maketrans("ヅヂ", "ズジ")):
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
    expected_words = words(text)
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
