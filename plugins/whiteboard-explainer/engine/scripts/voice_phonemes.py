"""Check Japanese narration using the local HuBERT phoneme recognizer."""

from difflib import SequenceMatcher
from itertools import groupby
import json
import subprocess

from voice_reading import ends_in_verb_u, normalize

MODEL = "air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX"
REVISION = "a36617c5fbf7cfde02caa067716961c03cf4d87e"
FILES = ("onnx/model_q4.onnx", "vocab.json")
SAMPLE_RATE = 16000

MORA = {"ン": ("N",), "ッ": ("cl",)}
for kana, consonants in (
    ("アイウエオ", "     "), ("カキクケコ", "kkkkk"), ("ガギグゲゴ", "ggggg"),
    ("サシスセソ", "sssss"), ("ザジズゼゾ", "zzzzz"), ("タチツテト", "ttttt"),
    ("ダヂヅデド", "ddddd"), ("ナニヌネノ", "nnnnn"), ("ハヒフヘホ", "hhhhh"),
    ("バビブベボ", "bbbbb"), ("パピプペポ", "ppppp"), ("マミムメモ", "mmmmm"),
    ("ヤ ユ ヨ", "yyyyy"), ("ラリルレロ", "rrrrr"), ("ワヰ ヱヲ", "w   w"),
):
    MORA.update({char: tuple(filter(str.strip, (consonant, vowel)))
                 for char, consonant, vowel in zip(kana, consonants, "aiueo") if char != " "})
MORA.update({"シ": ("sh", "i"), "ジ": ("j", "i"), "チ": ("ch", "i"),
             "ツ": ("ts", "u"), "フ": ("f", "u"), "ヴ": ("v", "u"),
             "ヲ": ("o",), "ヮ": ("w", "a"), "ヵ": ("k", "a"), "ヶ": ("k", "e")})
for kana, consonant in zip("キギシジチニヒビピミリテデフヴ", (
    "ky", "gy", "sh", "j", "ch", "ny", "hy", "by", "py", "my", "ry", "ty", "dy", "fy", "v",
)):
    MORA.update({kana + ending: (consonant, vowel) for ending, vowel in zip("ャュョ", "auo")})
for kana, consonant, endings, vowels in (
    ("イ", "y", "ェ", "e"), ("ウ", "w", "ィェォ", "ieo"), ("ク", "kw", "ヮァィェォ", "aaieo"),
    ("グ", "gw", "ヮァィェォ", "aaieo"), ("シ", "sh", "ェ", "e"), ("ジ", "j", "ェ", "e"),
    ("チ", "ch", "ェ", "e"), ("ツ", "ts", "ァィェォ", "aieo"), ("テ", "t", "ィ", "i"),
    ("デ", "d", "ィ", "i"), ("ト", "t", "ゥ", "u"), ("ド", "d", "ゥ", "u"),
    ("フ", "f", "ァィェォ", "aieo"), ("ヴ", "v", "ァィェォ", "aieo"),
):
    MORA.update({kana + ending: (consonant, vowel) for ending, vowel in zip(endings, vowels)})
MORA.update({small: (vowel,) for small, vowel in zip("ァィゥェォ", "aiueo")})


def phones(kana, *, verb_u=False, keep_ei=False):
    # A verb ending in /u/ keeps that vowel, as in hirou. Sino-Japanese
    # long vowels, as in jōhō, use two copies of the preceding vowel.
    prefix, final = (kana[:-1], kana[-1]) if verb_u and kana.endswith("ウ") else (kana, "")
    text = normalize(prefix, keep_ei=keep_ei) + final
    result = []
    index = 0
    while index < len(text):
        mora = text[index:index + 2]
        if len(mora) == 2 and mora in MORA:
            index += 2
        else:
            mora = text[index]
            index += 1
        if mora == "ー" and result and result[-1] in "aiueo":
            result.append(result[-1])
        elif mora in MORA:
            result.extend(MORA[mora])
        else:
            raise ValueError(f"No phonemes for {mora!r} in {kana!r}")
    return result


def word_phones(word):
    # A kana transcription of a Latin name can specify a literal /ei/,
    # as in スペイシー, rather than the long vowel used in native compounds.
    latin_name = word.surface.isascii() and word.surface.isalpha()
    return phones(word.reading, verb_u=ends_in_verb_u(word.surface), keep_ei=latin_name)


def canonical(decoded):
    tokens = [token if token == "N" else token.lower()
              for token in decoded if token not in {"sil", "pau", "SP", "sp"}]
    # The recognizer can label the palatalized onset of /ni/ as ny.
    # Keep ny before other vowels, where it can change the word.
    return ["n" if token == "ny" and tokens[index + 1:index + 2] == ["i"] else token
            for index, token in enumerate(tokens)]


def differences(groups, decoded):
    expected = [token for group in groups for token in group]
    word_at = [index for index, group in enumerate(groups) for _ in group]
    observed = canonical(decoded)
    return [
        {"expected": expected[i:j], "observed": observed[k:l], "offset": i,
         "words": sorted(set(word_at[i:j] or word_at[max(0, i - 1):i + 1]))}
        for op, i, j, k, l in SequenceMatcher(None, expected, observed, autojunk=False).get_opcodes()
        if op != "equal"
    ]


def reading_verdict(recognizer, path, groups):
    full, samples = recognizer.recognize(path)
    full_diff = differences(groups, full)
    segments = recognizer.split(samples) if full_diff else []
    split_diff = differences(groups, [token for part in segments for token in part]) if segments else full_diff
    method = "whole" if not full_diff else "split" if not split_diff else None
    return {
        "status": "match" if method else "mismatch", "method": method,
        "expected": " ".join(token for group in groups for token in group),
        "full": " ".join(full), "segments": [" ".join(part) for part in segments],
        "full_diff": full_diff, "segmented_diff": split_diff,
        "mismatches": min((full_diff, split_diff),
                          key=lambda diff: sum(max(len(d["expected"]), len(d["observed"])) for d in diff)),
    }


class PhonemeRecognizer:
    def __init__(self, folder):
        import numpy as np
        import onnxruntime as ort

        self.np = np
        vocab = json.loads((folder / FILES[1]).read_text())
        self.tokens = {value: key for key, value in vocab.items()}
        self.blank = vocab["PAD"]
        options = ort.SessionOptions()
        options.intra_op_num_threads = 4
        self.session = ort.InferenceSession(str(folder / FILES[0]), sess_options=options,
                                            providers=["CPUExecutionProvider"])
        self.inputs = self.session.get_inputs()

    def scores(self, samples):
        padded = self.np.pad(samples, (2400, 2400))[None, :]
        inputs = {self.inputs[0].name: padded}
        if len(self.inputs) > 1:
            inputs[self.inputs[1].name] = self.np.ones_like(padded, dtype=self.np.int64)
        return self.session.run(None, inputs)[0][0]

    def decode(self, samples):
        ids = self.scores(samples).argmax(-1)
        return [self.tokens[index] for index, _ in groupby(ids) if index != self.blank]

    def samples(self, path):
        raw = subprocess.check_output([
            "ffmpeg", "-nostdin", "-v", "error", "-i", str(path),
            "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "f32le", "-",
        ])
        return self.np.frombuffer(raw, dtype="<f4")

    def recognize(self, path):
        samples = self.samples(path)
        return self.decode(samples), samples

    def align(self, path, expected):
        """Find the best CTC path constrained to the verified phoneme sequence."""
        np = self.np
        logits = self.scores(self.samples(path))
        token_ids = {}
        for index, token in self.tokens.items():
            for phone in canonical([token]):
                token_ids.setdefault(phone, []).append(index)
        columns = [logits[:, self.blank]]
        for index, phone in enumerate(expected):
            ids = token_ids[phone]
            if phone == "n" and expected[index + 1:index + 2] == ["i"]:
                ids = ids + token_ids.get("ny", [])
            columns += [logits[:, ids].max(axis=1), columns[0]]
        scores = np.stack(columns, axis=1)
        frames, states = scores.shape
        skip = np.zeros(states, dtype=bool)
        skip[3::2] = [a != b for a, b in zip(expected, expected[1:])]
        back = np.zeros((frames, states), dtype=np.uint8)
        previous = np.full(states, -np.inf)
        previous[0] = 0
        for frame, emission in enumerate(scores):
            choices = np.stack((previous, np.r_[-np.inf, previous[:-1]],
                                np.where(skip, np.r_[[-np.inf, -np.inf], previous[:-2]], -np.inf)))
            back[frame] = choices.argmax(axis=0)
            previous = choices.max(axis=0) + emission
        state = states - 1 - int(previous[-2] > previous[-1])
        if not np.isfinite(previous[state]):
            raise ValueError("Verified phonemes could not be aligned to the audio")
        starts = [0.0] * len(expected)
        for frame in range(frames - 1, -1, -1):
            if state % 2:
                # The model advances by 320 samples, with a 400-sample receptive field.
                starts[state // 2] = max(0.0, (frame * 320 + 200 - 2400) / SAMPLE_RATE)
            state -= int(back[frame, state])
        return starts

    def split(self, samples):
        block = 320
        windows = samples[:len(samples) // block * block].reshape(-1, block)
        if not len(windows):
            return []
        peaks = self.np.abs(windows).max(axis=1)
        quiet = peaks < peaks.max() * .022
        start = 0
        parts = []
        for silent, group in groupby(range(len(quiet)), key=quiet.__getitem__):
            indices = list(group)
            if silent and len(indices) >= 10:
                end = (indices[0] + indices[-1]) * block // 2
                if end - start >= 9000 and len(samples) - end >= 9000:
                    parts.append(self.decode(samples[start:end]))
                    start = end
        return [*parts, self.decode(samples[start:])] if parts else []
