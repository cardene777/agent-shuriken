"""Tests for the Japanese narration gate. Run with the voice setup Python."""

import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

PLUGIN = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PLUGIN / "engine/scripts"))

from voice_phonemes import phones, reading_verdict, word_phones
from voice_reading import load_readings, prepare, words
from voice_render import STYLE, VoiceRuntime, verify_line, voice_profile
from voice_setup import voice_home


class VoiceStorageTest(unittest.TestCase):
    def test_voice_install_cannot_use_a_project_copy_or_follow_a_scratch_link(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            temporary = root / ".context" / "old-inference"
            temporary.mkdir(parents=True)
            with patch.dict(os.environ, {"WHITEBOARD_VOICE_HOME": str(temporary)}):
                with self.assertRaisesRegex(ValueError, "shared voice installation"):
                    voice_home()
            shared = root / "shared"
            shared.mkdir()
            with patch.dict(os.environ, {"WHITEBOARD_VOICE_HOME": str(shared)}):
                self.assertEqual(voice_home(), shared.resolve())
                (shared / "inference").symlink_to(temporary, target_is_directory=True)
                with self.assertRaisesRegex(ValueError, "shared voice installation"):
                    voice_home()


class ReadingsTest(unittest.TestCase):
    def test_joined_particle_has_the_same_reading_as_a_separate_particle(self):
        attached = words("読み比べてはいません。")
        separate = words("読み比べて、はいません。")
        read = lambda result: [phone for word in result for phone in word_phones(word)]
        self.assertIn(("ては", "テワ"), [(word.surface, word.reading) for word in attached])
        self.assertEqual(read(attached), read(separate))
        self.assertIn("h", read(words("手始めに読みます。")))
    def setUp(self):
        self.table = load_readings()

    def test_avoid_matches_words_not_compounds(self):
        with self.assertRaisesRegex(ValueError, "Avoid '各々'; write 'それぞれ'"):
            prepare("各々を読みます。", self.table)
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

    def test_domain_name_preserves_display_spelling_and_includes_dot_in_reading(self):
        text = "example.com\u3092\u8abf\u3079\u307e\u3059\u3002"
        speech, expected = prepare(text, self.table)
        self.assertEqual(speech, text)
        self.assertEqual(expected[0].surface, "example.com")
        self.assertEqual(expected[0].reading, "\u30a8\u30b0\u30b6\u30f3\u30d7\u30eb\u30c9\u30c3\u30c8\u30b3\u30e0")

    def test_example_captions_keep_their_written_spelling(self):
        chapters = json.loads((PLUGIN / "examples/knowledge-graph/story.json").read_text())["chapters"]
        lines = []
        for chapter in chapters:
            lines.append(chapter["openingNarration"])
            for scene in chapter["scenes"]:
                for caption in scene["captions"]:
                    self.assertEqual(caption["text"], caption["narration"])
                    lines.append(caption["narration"])
        self.assertEqual(len(lines), 40)
        for line in lines:
            with self.subTest(line=line):
                speech, expected = prepare(line, self.table)
                self.assertEqual(speech, line)
                self.assertTrue(all(phones(word.reading) for word in expected))

    def test_phonemes_reject_fumi_and_allow_devoicing_and_split(self):
        speech, expected = prepare("文の中です", self.table)
        self.assertEqual(speech, "文の中です")
        groups = [word_phones(word) for word in expected]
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

    def test_bun_retry_cannot_accept_fumi(self):
        text, expected = prepare("文の型", self.table)
        line = {"id": "bun", "text": text}
        incorrect = "f u m i n o k a t a".split()
        right = "b u N n o k a t a".split()
        for final_reading in (right, incorrect):
            runtime, recognizer = Mock(), Mock()
            recognizer.recognize.side_effect = [(incorrect, None)] * 4 + [(final_reading, None)]
            recognizer.split.return_value = []
            trials = []
            if final_reading == right:
                verify_line(runtime, recognizer, [], "female", line, text, expected, {}, None, trials)
                self.assertEqual(trials[-1]["status"], "match")
            else:
                with self.assertRaisesRegex(ValueError, "phonemes differ"):
                    verify_line(runtime, recognizer, [], "female", line, text, expected, {}, None, trials)
            self.assertEqual([trial["voiceInput"] for trial in trials], ["文の型"] * 4 + ["ぶんの型"])

    def test_verb_ending_keeps_u_beside_sino_japanese_long_vowels(self):
        self.assertEqual(word_phones(words("拾う")[0]), "h i r o u".split())
        self.assertEqual(word_phones(words("情報")[0]), "j o o h o o".split())

    def test_transcribed_latin_name_keeps_ei(self):
        text, expected = prepare("spaCy", self.table)
        self.assertEqual(text, "spaCy")
        self.assertEqual(word_phones(expected[0]), "s u p e i sh i i".split())

    def test_palatalized_ni_preserves_the_following_vowel(self):
        _, expected = prepare("ポロニウム", self.table)
        groups = [word_phones(word) for word in expected]
        recognizer = Mock()
        recognizer.split.return_value = []
        recognizer.recognize.return_value = ("p o r o ny i u m u".split(), None)
        self.assertEqual(reading_verdict(recognizer, None, groups)["status"], "match")
        recognizer.recognize.return_value = ("p o r o ny u u m u".split(), None)
        self.assertEqual(reading_verdict(recognizer, None, groups)["status"], "mismatch")

    def test_v5_references_use_style_captions(self):
        runtime = VoiceRuntime.__new__(VoiceRuntime)
        runtime.style = STYLE
        runtime.request, runtime.runtime, runtime.save_wav = Mock(), Mock(), Mock()
        runtime.synthesize("文章です。", ["one.wav", "two.wav", "three.wav"], 53, None)
        request = runtime.request.call_args.kwargs
        self.assertEqual(request["ref_wavs"], ["one.wav", "two.wav", "three.wav"])
        self.assertEqual(request["num_steps"], 40)
        self.assertNotIn("voice_caption", request)
        self.assertEqual(request["style_caption"], STYLE)

    def test_local_profile_reads_its_own_style_and_ordered_references(self):
        with TemporaryDirectory() as folder:
            home = Path(folder)
            profile = home / "test-voice"
            profile.mkdir()
            names = ["short.wav", "medium.wav", "long.wav"]
            for name in names:
                (profile / name).touch()
            config = profile / "voice.json"
            config.write_text(json.dumps({"styleCaption": "Read calmly", "referenceClips": names}))
            self.assertEqual(voice_profile(home, "test-voice"), ("Read calmly", [profile / name for name in names]))
            self.assertEqual(voice_profile(home, "female")[0], STYLE)
            config.write_text(json.dumps({"styleCaption": "Read calmly", "referenceClips": ["../outside.wav", *names[1:]]}))
            with self.assertRaisesRegex(ValueError, "distinct WAV filenames"):
                voice_profile(home, "test-voice")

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
            verify_line(runtime, recognizer, [], "female", line, text, expected, {}, None, trials)
        self.assertEqual(len(trials), 4)
        self.assertTrue(all(not trial["overrides"] for trial in trials))

    def test_bounded_retries_save_the_closest_failed_clip_without_passing_it(self):
        text, expected = prepare("文書を読みます。", self.table)
        line = {"id": "missing-word", "text": text, "speechInput": text}
        runtime, recognizer = Mock(), Mock()
        recognizer.recognize.side_effect = [
            ("o y o m i m a s u".split(), None),
            ("b u N sh o o y o m i m a".split(), None),
            ("o y o m i m a s u".split(), None),
            ("o y o m i m a s u".split(), None),
            ("o y o m i m a s u".split(), None),
        ]
        recognizer.split.return_value = []
        runtime.synthesize.side_effect = lambda _, __, seed, file: file.write_text(str(seed))
        with TemporaryDirectory() as folder, patch("voice_render.shutil.disk_usage", return_value=Mock(free=20_000_000_000)):
            wav = Path(folder) / "try.wav"
            closest = Path(folder) / "closest.wav"
            trials = []
            self.assertFalse(verify_line(runtime, recognizer, [], "female", line, text,
                                         expected, {}, wav, trials, closest))
            self.assertEqual(len(trials), 5)
            self.assertTrue(all(trial["status"] == "mismatch" for trial in trials))
            self.assertEqual(closest.read_text(), "3525")


if __name__ == "__main__":
    unittest.main()
