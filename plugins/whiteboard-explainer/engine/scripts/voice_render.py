"""Build verified Japanese speech and write a manifest for the video timeline."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import wave

from voice_kana import FILES as KANA_FILES, KanaRecognizer, acoustic_verdict
from voice_reading import check_transcript, compare_words, load_readings, prepare, words

STYLE_MARK = "😊"
STYLE = "相手に話しかけるように、楽しそうに、大事な言葉に強弱をつけて話す。"
CAPTION_TAIL = "ラジオ番組のパーソナリティのような自然な会話。"
VOICE = {
    "female": ("明るく親しみやすい成人女性。", 53),
    "male": ("落ち着いた成人男性。", 54),
}
SEED_STEP = 7919
ATTEMPTS = 4
STEPS = 40
GUIDANCE = dict(cfg_scale_speaker=5.0, cfg_scale_caption=3.0, cfg_scale_text=3.0)
CACHE_VERSION = "1"


def file_digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def read_diff(text, spoken, expected):
    try:
        observed = words(spoken)
        # A transcript may spell the accepted reading in kana or restore kanji.
        return compare_words(expected, observed) and check_transcript(text, spoken)
    except ValueError as error:
        return [{"error": str(error)}]


class VoiceRuntime:
    def __init__(self, root):
        import numpy as np
        import torch
        from irodori_tts.inference_runtime import InferenceRuntime, RuntimeKey, SamplingRequest, save_wav
        from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor

        self.np, self.torch = np, torch
        self.request, self.save_wav = SamplingRequest, save_wav
        torch.set_num_threads(4)
        self.device = "mps" if torch.backends.mps.is_available() else "cpu"
        # Half precision on MPS can truncate this model's transcript mid-sentence.
        self.dtype = torch.float32
        self.runtime = InferenceRuntime.from_key(RuntimeKey(
            checkpoint=str(root / "checkpoint/model.safetensors"), model_device=self.device,
            codec_device="cpu", codec_repo=str(root / "checkpoint/codec.pth"),
        ))
        asr = root / "asr"
        self.processor = AutoProcessor.from_pretrained(asr, local_files_only=True)
        self.model = AutoModelForSpeechSeq2Seq.from_pretrained(
            asr, dtype=self.dtype, local_files_only=True,
        ).to(self.device).eval()

    def synthesize(self, items, caption, refs, seed):
        requests = [self.request(
            text=item["input"], caption=caption, ref_wavs=[str(ref) for ref in refs],
            seed=seed, num_steps=STEPS, **GUIDANCE,
        ) for item in items]
        results = self.runtime.synthesize_batch(requests)
        for item, result in zip(items, results, strict=True):
            self.save_wav(item["wav"], result.audio.float(), result.sample_rate)

    def transcribe(self, path, beams):
        raw = subprocess.check_output([
            "ffmpeg", "-nostdin", "-v", "error", "-i", str(path),
            "-ac", "1", "-ar", "16000", "-f", "f32le", "-",
        ])
        audio = self.np.frombuffer(raw, dtype="<f4").copy()
        features = self.processor(audio, sampling_rate=16000, return_attention_mask=True, return_tensors="pt")
        with self.torch.inference_mode():
            ids = self.model.generate(
                features.input_features.to(device=self.device, dtype=self.dtype),
                attention_mask=features.attention_mask.to(self.device),
                language="ja", task="transcribe", max_new_tokens=224, num_beams=beams,
            )
        return self.processor.batch_decode(ids.cpu(), skip_special_tokens=True)[0].strip()


def verify_batch(runtime, refs, voice, items, publish):
    description, base_seed = VOICE[voice]
    caption = description + STYLE + CAPTION_TAIL
    pending = items
    for trial in range(ATTEMPTS):
        if not pending:
            break
        seed = base_seed + trial * SEED_STEP
        runtime.synthesize(pending, caption, refs, seed)
        retry = []
        for item in pending:
            # Whisper on MPS can produce invalid padding IDs for unequal-length batches.
            for beams in (4, 1):
                transcript = runtime.transcribe(item["wav"], beams)
                mismatches = read_diff(item["line"]["text"], transcript, item["expected"])
                verdict = {"seed": seed, "transcript": transcript, "beams": beams, "mismatches": mismatches}
                item["trials"].append(verdict)
                if not mismatches:
                    break
            print(json.dumps({"voice": voice, "id": item["line"]["id"], **verdict}, ensure_ascii=False), flush=True)
            if mismatches:
                retry.append(item)
            else:
                publish(item)
        pending = retry
    return pending


def build(root, voice, lines, output):
    table = load_readings()
    prepared = []
    errors = []
    for line in lines:
        try:
            speech, expected = prepare(line["text"], table)
            if line.get("speechInput"):
                speech, _ = prepare(line["speechInput"], table)
            mismatches = compare_words(expected, words(speech))
            if mismatches:
                raise ValueError("Input reading differs: " + json.dumps(mismatches, ensure_ascii=False))
            prepared.append((line, STYLE_MARK + speech, expected))
        except ValueError as error:
            errors.append(f'{line["id"]} ({line["text"]}): {error}')
    if errors:
        raise ValueError("\n".join(errors))

    refs = sorted((root / "refs" / voice).glob("*.wav"))
    if not refs or not (root / "asr/config.json").is_file() or not (root / "checkpoint/model.safetensors").is_file():
        raise ValueError("Voice assets are missing. Run npm run voice:setup.")
    # The setup pins the audio and recognition model revisions. Changing a reference
    # or synthesis request invalidates its clips. Recheck cached transcripts with the current gate.
    fingerprint = [
        CACHE_VERSION, voice, VOICE[voice], STYLE, CAPTION_TAIL, SEED_STEP, ATTEMPTS, STEPS, GUIDANCE,
        *map(file_digest, refs),
    ]
    cache = root / "clips"
    cache.mkdir(mode=0o700, parents=True, exist_ok=True)
    results = {}
    failures = []
    pending = []

    def remember(line, record, clip):
        results[line["id"]] = {**record, "text": line["text"], "file": str(clip),
                               "speechInput": line.get("speechInput")}

    with tempfile.TemporaryDirectory(dir=cache) as scratch:
        for index, (line, model_input, expected) in enumerate(prepared):
            key = hashlib.sha256(json.dumps([fingerprint, line["text"], model_input]).encode()).hexdigest()
            clip, metadata = cache / f"{key}.wav", cache / f"{key}.json"
            record = json.loads(metadata.read_text()) if metadata.is_file() else None
            if record and clip.is_file() and record["sha256"] == file_digest(clip) and not read_diff(
                line["text"], record["trials"][-1]["transcript"], expected,
            ):
                remember(line, record, clip)
            else:
                pending.append({"line": line, "input": model_input, "expected": expected, "wav": Path(scratch) / f"{index}.wav",
                                "clip": clip, "metadata": metadata, "trials": []})

        def publish(item):
            wav = item["wav"]
            with wave.open(str(wav)) as stream:
                seconds = stream.getnframes() / stream.getframerate()
            record = {"seconds": seconds, "sha256": file_digest(wav), "trials": item["trials"]}
            wav.replace(item["clip"])
            metadata = wav.with_suffix(".json")
            metadata.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
            metadata.replace(item["metadata"])
            remember(item["line"], record, item["clip"])

        if pending:
            runtime = VoiceRuntime(root)
            for offset in range(0, len(pending), 4):
                for item in verify_batch(runtime, refs, voice, pending[offset:offset + 4], publish):
                    line = item["line"]
                    verdict = min(item["trials"], key=lambda trial: len(trial["mismatches"]))
                    failures.append(f'{line["id"]} ({line["text"]}): misheard words after {ATTEMPTS} seeds: '
                                    + json.dumps(verdict["mismatches"], ensure_ascii=False))
            del runtime
    if failures:
        raise ValueError("\n".join(failures))
    folder = root / "kana-asr"
    recognizer = KanaRecognizer(folder) if all((folder / file).is_file() for file in KANA_FILES) else None
    for line, model_input, expected in prepared:
        clip = results[line["id"]]
        clip["voiceInput"] = model_input.removeprefix(STYLE_MARK)
        verdict = acoustic_verdict(recognizer, Path(clip["file"]), expected)
        clip["acoustic"] = verdict
        if verdict["status"] != "match":
            print(json.dumps({"voice": voice, "id": line["id"], "acoustic": verdict}, ensure_ascii=False), flush=True)
    output.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--voice", choices=VOICE, required=True)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    root = Path(os.environ.get("WHITEBOARD_VOICE_HOME", Path.home() / ".local/share/whiteboard-explainer/voices")).expanduser().resolve()
    os.umask(0o077)
    os.environ.setdefault("HF_HOME", str(root / "hf"))
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    build(root, args.voice, json.loads(args.input.read_text()), args.output)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        raise SystemExit(str(error)) from error
