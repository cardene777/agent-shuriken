"""Read kana acoustically with a pinned, local CTC model."""

import json
from itertools import groupby
import subprocess

from voice_reading import Word, compare_words, katakana


MODEL = "TylorShine/wavlm-base-plus-hiragana-ctc"
REVISION = "47fa985035342365bcec4948bd821aaf58dd778a"
FILES = ("model.safetensors", "config.json", "kana_tokenizer/tokenizer.json")


class KanaRecognizer:
    def __init__(self, folder):
        import numpy
        import torch
        from safetensors.torch import load_file
        from transformers import WavLMConfig, WavLMModel

        self.np, self.torch = numpy, torch
        torch.set_num_threads(4)
        config = json.loads((folder / "config.json").read_text())
        vocabulary = json.loads((folder / "kana_tokenizer/tokenizer.json").read_text())["model"]["vocab"]
        self.kana = {index: char for char, index in vocabulary.items()}
        self.blank = vocabulary["<blank>"]
        self.encoder = WavLMModel(WavLMConfig(**config)).eval()
        weights = load_file(folder / "model.safetensors")
        self.encoder.load_state_dict({key.removeprefix("encoder."): value
                                      for key, value in weights.items() if key.startswith("encoder.")})
        self.head = torch.nn.Linear(config["hidden_size"], config["kana_vocab_size"]).eval()
        self.head.load_state_dict({key.removeprefix("kana_head."): value
                                   for key, value in weights.items() if key.startswith("kana_head.")})
        self.layer = config["kana_ctc_layer"]

    def recognize(self, path):
        raw = subprocess.check_output([
            "ffmpeg", "-nostdin", "-v", "error", "-i", str(path),
            "-ac", "1", "-ar", "16000", "-f", "f32le", "-",
        ])
        samples = self.np.frombuffer(raw, dtype="<f4").copy()
        if samples.size < 400:
            return ""
        return "".join(self.decode(chunk) for chunk in self.speech_chunks(samples))

    def speech_chunks(self, samples):
        # Decode separately across actual pauses. The model can drop the opening
        # sentence when whole clips combine several short utterances.
        block = 320  # 20 ms at 16 kHz
        complete = len(samples) // block * block
        if not complete:
            yield samples
            return
        levels = self.np.abs(samples[:complete].reshape(-1, block)).max(axis=1)
        quiet = levels < max(float(levels.max()) * 0.02, 0.0005)
        start = 0
        for silence, group in groupby(enumerate(quiet), key=lambda item: item[1]):
            if not silence:
                continue
            gap = [index for index, _ in group]
            if len(gap) >= 10:
                split = (gap[0] + gap[-1]) * block // 2
                if split - start >= 16000 and len(samples) - split >= 16000:
                    yield samples[start:split]
                    start = split
        yield samples[start:]

    def decode(self, samples):
        with self.torch.inference_mode():
            states = self.encoder(self.torch.from_numpy(samples[None, :]), output_hidden_states=True)
            indices = self.head(states.hidden_states[self.layer]).argmax(dim=-1)[0].tolist()
        return "".join(self.kana[index] for index, _ in groupby(indices) if index != self.blank)


def acoustic_verdict(recognizer, path, expected):
    reading = "".join(word.reading for word in expected)
    if recognizer is None:
        return {"status": "unavailable", "expected": reading, "reason": "Run npm run voice:setup for kana ASR."}
    heard = recognizer.recognize(path)
    if not heard or not all("ぁ" <= char <= "ゖ" or char == "ー" for char in heard):
        return {"status": "review", "expected": reading, "observed": heard, "reason": "ASR returned no usable kana."}
    mismatches = compare_words(expected, [Word("", katakana(heard))])
    return {"status": "review" if mismatches else "match", "expected": reading,
            "observed": heard, "mismatches": mismatches, "model": f"{MODEL}@{REVISION}"}
