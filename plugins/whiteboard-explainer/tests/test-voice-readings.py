"""Tests for the Japanese narration gate. Run with the voice setup Python."""

import json
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock

PLUGIN = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PLUGIN / "engine/scripts"))

from voice_phonemes import phones, reading_verdict, word_phones
from voice_reading import load_readings, prepare, words
from voice_render import STYLE, VoiceRuntime, verify_line


class ReadingsTest(unittest.TestCase):
    def setUp(self):
        self.table = load_readings()

    def test_avoid_matches_words_not_compounds(self):
        for text in ("文を読みます。", "文の中を探します。"):
            with self.assertRaisesRegex(ValueError, "Avoid '文'; write '文章'"):
                prepare(text, self.table)
        for text in ("論文を読みます。", "文章を読みます。", "文書を読みます。"):
            self.assertEqual(prepare(text, self.table)[0], text)

    def test_unknown_ambiguous_words_fail(self):
        for word in ("明日", "今日", "人気"):
            with self.assertRaisesRegex(ValueError, f"Ambiguous '{word}'"):
                prepare(word + "を調べます。", self.table)

    def test_expected_readings_use_longest_match_without_rewriting(self):
        table = {**self.table, "expected": {**self.table["expected"], "今日": "きょう", "今日まで": "こんにちまで"}}
        self.assertEqual(prepare("今日まで", table)[0], "今日まで")
        self.assertEqual(prepare("今日まで", table)[1][0].reading, "コンニチマデ")
        self.assertEqual(prepare("今日は", table)[1][0].reading, "キョウ")

    def test_example_captions_keep_their_written_spelling(self):
        chapter = json.loads((PLUGIN / "examples/knowledge-graph/story.json").read_text())["chapters"][0]
        lines = [f'第1章、{chapter["title"]}。{chapter["point"]}']
        lines.extend(caption["narration"] for scene in chapter["scenes"] for caption in scene["captions"])
        self.assertEqual(len(lines), 20)
        for line in lines:
            with self.subTest(line=line):
                speech, expected = prepare(line, self.table)
                self.assertEqual(speech, line)
                self.assertTrue(all(phones(word.reading) for word in expected))

    def test_phonemes_reject_fumi_and_allow_devoicing_and_split(self):
        groups = [phones(w.reading) for w in words("文の中です")]
        fumi = "f u m i n o n a k a d e s U".split()
        correct = "b u N n o n a k a d e s U".split()
        recognizer = Mock()
        recognizer.recognize.return_value = (fumi, None)
        recognizer.split.return_value = [fumi[:9], fumi[9:]]
        self.assertEqual(reading_verdict(recognizer, None, groups)["status"], "mismatch")
        recognizer.split.return_value = [correct[:7], correct[7:]]
        self.assertEqual(reading_verdict(recognizer, None, groups)["method"], "split")
        recognizer.recognize.return_value = (correct, None)
        recognizer.split.reset_mock()
        self.assertEqual(reading_verdict(recognizer, None, groups)["method"], "whole")
        recognizer.split.assert_not_called()

    def test_verb_ending_keeps_u_beside_sino_japanese_long_vowels(self):
        self.assertEqual(word_phones(words("拾う")[0]), "h i r o u".split())
        self.assertEqual(word_phones(words("情報")[0]), "j o o h o o".split())

    def test_v5_references_use_style_captions(self):
        runtime = VoiceRuntime.__new__(VoiceRuntime)
        runtime.request, runtime.runtime, runtime.save_wav = Mock(), Mock(), Mock()
        for voice in ("female", "male"):
            runtime.synthesize("文章です。", voice, ["one.wav", "two.wav", "three.wav"], 53, None)
            request = runtime.request.call_args.kwargs
            self.assertEqual(request["ref_wavs"], ["one.wav", "two.wav", "three.wav"])
            self.assertEqual(request["num_steps"], 40)
            self.assertNotIn("voice_caption", request)
            if voice == "female":
                self.assertEqual(request["style_caption"], STYLE)
            else:
                self.assertIn("成人男性", request["style_caption"])

    def test_four_original_seeds_before_a_local_override(self):
        table = {**self.table, "expected": {**self.table["expected"], "明日": "あした"}}
        text, expected = prepare("明日を調べます。", table)
        line = {"id": "line-1", "text": text}
        runtime, recognizer = Mock(), Mock()
        wrong = "a s u o sh i r a b e m a s u".split()
        right = "a sh i t a o sh i r a b e m a s u".split()
        recognizer.recognize.side_effect = [(wrong, None)] * 4 + [(right, None)]
        recognizer.split.return_value = []
        trials = []
        verify_line(runtime, recognizer, [], "female", line, text, expected, {"明日": "あした"}, None, trials)
        self.assertEqual([trial["voiceInput"] for trial in trials],
                         ["明日を調べます。"] * 4 + ["あしたを調べます。"])
        self.assertEqual([trial["seed"] for trial in trials], [53, 7972, 15891, 23810, 53])
        self.assertEqual(trials[-1]["overrides"], [{"word": "明日", "kana": "あした"}])

    def test_an_omission_does_not_trigger_a_spelling_override(self):
        text, expected = prepare("文書を読みます。", self.table)
        line = {"id": "missing-word", "text": text}
        runtime, recognizer = Mock(), Mock()
        recognizer.recognize.return_value = ("o y o m i m a s u".split(), None)
        recognizer.split.return_value = []
        trials = []
        with self.assertRaisesRegex(ValueError, "missing-word.*after 4 seeds"):
            verify_line(runtime, recognizer, [], "male", line, text, expected, {}, None, trials)
        self.assertEqual(len(trials), 4)
        self.assertTrue(all(not trial["overrides"] for trial in trials))


if __name__ == "__main__":
    unittest.main()
