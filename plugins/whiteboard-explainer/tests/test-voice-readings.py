"""Tests for the Japanese narration gate. Run with the voice setup Python."""

import json
from pathlib import Path
import sys
import unittest

PLUGIN = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PLUGIN / "engine/scripts"))

from voice_kana import acoustic_verdict
from voice_reading import compare_words, load_readings, prepare, words


class Recognizer:
    def __init__(self, kana):
        self.kana = kana

    def recognize(self, _):
        return self.kana


class ReadingsTest(unittest.TestCase):
    def setUp(self):
        self.table = load_readings()

    def test_avoid_matches_words_not_compounds(self):
        for text in ("文を読みます。", "文の中を探します。"):
            with self.assertRaisesRegex(ValueError, "Avoid '文'; write '文章'"):
                prepare(text, self.table)
        for text in ("論文を読みます。", "文章を読みます。", "文書を読みます。"):
            self.assertTrue(prepare(text, self.table)[0])

    def test_unknown_ambiguous_words_fail(self):
        for word in ("明日", "今日", "人気"):
            with self.assertRaisesRegex(ValueError, f"Ambiguous '{word}'"):
                prepare(word + "を調べます。", self.table)

    def test_context_specific_reading_uses_longest_match(self):
        table = {**self.table, "speak": {**self.table["speak"], "今日": "きょう", "今日まで": "こんにちまで"}}
        self.assertEqual(prepare("今日まで", table)[0], "こんにちまで")
        self.assertEqual(prepare("今日は", table)[0], "きょうは")

    def test_example_caption_and_speech_share_readings(self):
        chapter = json.loads((PLUGIN / "examples/knowledge-graph/story.json").read_text())["chapters"][0]
        lines = [f'第1章、{chapter["title"]}。{chapter["point"]}']
        lines.extend(caption["narration"] for scene in chapter["scenes"] for caption in scene["captions"])
        self.assertEqual(len(lines), 20)
        for line in lines:
            with self.subTest(line=line):
                speech, expected = prepare(line, self.table)
                self.assertEqual(compare_words(expected, words(speech)), [])
        self.assertEqual(prepare("同じ人を名寄せします。", self.table)[0], "おなじひとをなよせします。")

    def test_acoustic_verdict_preserves_homograph_difference(self):
        expected = words("文の中から")
        verdict = acoustic_verdict(Recognizer("ふみのなかから"), None, expected)
        self.assertEqual(verdict["status"], "review")
        self.assertEqual(verdict["mismatches"], [{"word": "文", "expected": "ブン", "actual": "フミ"}])
        self.assertEqual(acoustic_verdict(Recognizer("ぶんのなかから"), None, expected)["status"], "match")
        self.assertEqual(acoustic_verdict(Recognizer("文の中から"), None, expected)["status"], "review")
        self.assertEqual(acoustic_verdict(None, None, expected)["status"], "unavailable")


if __name__ == "__main__":
    unittest.main()
